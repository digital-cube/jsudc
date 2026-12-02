#!/usr/bin/env node
/**
 *   npm run e2e:mobile [-- <flow file or folder>] [-- --keep] [-- --ios]
 *
 * The phone's end-to-end run, what examples/app/scripts/e2e.mjs does for the web (spec
 * 2026-11-30 §9.5): migrate and reseed the TEST database (SEED_TODAY, default 2026-10-27),
 * start the backend on it with the http_api collections answered from the recorded fixtures
 * (UDC_HTTP_FIXTURES; for quakes the second upstream call fails, see httpFixtures), boot the
 * phone, install the dev client when it is not installed, start Metro with EXPO_PUBLIC_UDC_URL
 * pointing at the backend, run the Maestro flows of e2e/ on that phone, and stop everything it
 * started, whatever happens. The phone is stopped only when this run booted it (`--keep` leaves
 * it running either way).
 *
 * The phone (E2E_PLATFORM, or `--ios`):
 * - android (the default): the emulator of scripts/android.sh (JSUDC_EMULATOR_PORT); the APK
 *   built when there is none, installed when the app is not (E2E_REINSTALL=1 reinstalls);
 *   the backend's and Metro's ports `adb reverse`d onto it.
 * - ios (a Mac): the simulator of scripts/ios.sh (E2E_IOS_DEVICE, default iPhone 17 Pro on
 *   iOS 26.4), booted headless; the Debug .app built by xcodebuild when there is none
 *   (ios/build/e2e/), installed when the app is not (E2E_REINSTALL=1 rebuilds incrementally and
 *   reinstalls). No forwarding: the simulator shares the Mac's network.
 * The flows are the same on both; the steps that must differ branch on Maestro's `platform`
 * (e2e/common/back.yaml, launch.yaml, dismiss.yaml).
 *
 * Output: .thilo/e2e-mobile/ (Maestro's report, logs and every flow's screenshots, the backend's
 * and Metro's logs). Ports: E2E_BACKEND_PORT (5110), E2E_METRO_PORT (8091), so `npm run dev`
 * and `npm run dev:mobile` (Metro on 8081) may keep running. TEST_DATABASE_URL comes from the
 * environment, else backend/.env, else the backend's default.
 */
import { spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), "..");
const EXAMPLE = join(MOBILE, "..");
const REPO = join(EXAMPLE, "..", "..");
const ANDROID_SH = join(MOBILE, "scripts", "android.sh");
const IOS_SH = join(MOBILE, "scripts", "ios.sh");
const APK = join(MOBILE, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
/** Where scripts/ios.sh builds the dev client (its own derived data under the generated ios/). */
const IOS_APP = join(
  MOBILE,
  "ios",
  "build",
  "e2e",
  "Build",
  "Products",
  "Debug-iphonesimulator",
  "jsudc.app",
);
const envFile = join(EXAMPLE, "backend", ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

// The Android toolchain (JDK 17 for Maestro and Gradle, adb, the emulator) is user-space:
// ~/Android/env.sh puts it on the PATH. Read once, so every child of the run has it.
const androidEnv = join(homedir(), "Android", "env.sh");
if (existsSync(androidEnv)) {
  const out = spawnSync("bash", ["-c", `source "${androidEnv}" && env -0`], { encoding: "utf8" });
  for (const line of out.stdout?.split("\0") ?? []) {
    const eq = line.indexOf("=");
    const key = line.slice(0, eq);
    if (eq > 0 && ["PATH", "JAVA_HOME", "ANDROID_HOME", "ANDROID_SDK_ROOT"].includes(key)) {
      process.env[key] = line.slice(eq + 1);
    }
  }
}

const testDb = process.env.TEST_DATABASE_URL || "postgresql://jsudc:123@localhost/jsudc_test";
const backendPort = Number(process.env.E2E_BACKEND_PORT || 5110);
const metroPort = Number(process.env.E2E_METRO_PORT || 8091);
const SEED_TODAY = process.env.SEED_TODAY || "2026-10-27";
const HTTP_FIXTURES = join(EXAMPLE, "backend", "test", "fixtures", "http");
const OUT = join(REPO, ".thilo", "e2e-mobile");
const SERIAL = `emulator-${process.env.JSUDC_EMULATOR_PORT || 5560}`;
const MAESTRO = process.env.MAESTRO_BIN || join(homedir(), ".maestro", "bin", "maestro");

const argv = process.argv.slice(2);
const keep = argv.includes("--keep");
const PLATFORM = argv.includes("--ios") ? "ios" : process.env.E2E_PLATFORM || "android";
if (!["android", "ios"].includes(PLATFORM)) {
  console.error(`[e2e:mobile] E2E_PLATFORM is android or ios, not ${PLATFORM}`);
  process.exit(2);
}
const flows = argv.filter((a) => !a.startsWith("--")).map((a) => resolve(a));
const target = flows.length > 0 ? flows : [join(MOBILE, "e2e")];

const children = [];
let bootedHere = false;
/** The phone of the run: the Android emulator or the iOS simulator (`androidDevice`, `iosDevice`). */
let device = null;

function log(msg) {
  console.log(`\n[e2e:mobile] ${msg}`);
}

function redact(url) {
  return url.replace(/:[^:@/]+@/, ":***@");
}

/** A long-running child, its output in a log file of the run; stopped by `stopAll`. */
function start(name, cmd, args, opts = {}) {
  const out = createWriteStream(join(OUT, `${name}.log`));
  const child = spawn(cmd, args, { ...opts, stdio: ["ignore", "pipe", "pipe"], detached: true });
  child.stdout.pipe(out);
  child.stderr.pipe(out);
  child.name = name;
  children.push(child);
  return child;
}

/** A step that ends, its output on the terminal; rejects on a non-zero exit. */
function run(cmd, args, opts = {}) {
  return new Promise((ok, fail) => {
    const child = spawn(cmd, args, { stdio: "inherit", ...opts });
    child.on("exit", (code) =>
      code === 0 ? ok() : fail(new Error(`${cmd} ${args.join(" ")} exited ${code}`)),
    );
  });
}

function android(...args) {
  return run(ANDROID_SH, args);
}

function stopAll() {
  for (const c of children) {
    if (c.exitCode !== null || c.signalCode !== null) continue;
    try {
      process.kill(-c.pid, "SIGTERM");
    } catch {
      // Already gone.
    }
  }
}

async function waitFor(url, label, timeoutMs = 120_000, accept = (r) => r.ok) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      if (accept(await fetch(url))) return;
    } catch {
      // Not up yet.
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${label} did not answer ${url} within ${timeoutMs / 1000}s`);
}

function databaseName(url) {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}

/** Creates the test database when it is missing (through the server's `postgres` database). */
async function ensureDatabase(url) {
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const name = databaseName(url);
    const { rowCount } = await client.query("select 1 from pg_database where datname = $1", [name]);
    if (rowCount === 0) {
      await client.query(`create database "${name.replaceAll('"', '""')}"`);
      return true;
    }
    return false;
  } finally {
    await client.end();
  }
}

/**
 * The recorded upstream answers of the run: the backend's fixtures, and for quakes a series in
 * which the first call answers and every later one fails (e2e/fixtures/quakes.2.json is not
 * JSON). With quakes' cache at 3 s (UDC_QUAKES_CACHE_TTL_MS) the server serves its first copy
 * marked stale from the second refresh on: what freshness.yaml asserts (sources.cy.ts "marks a
 * stale copy", which the web fakes by rewriting the response).
 */
function httpFixtures() {
  const dir = join(OUT, "http-fixtures");
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(HTTP_FIXTURES)) {
    if (f.endsWith(".json")) copyFileSync(join(HTTP_FIXTURES, f), join(dir, f));
  }
  copyFileSync(join(HTTP_FIXTURES, "quakes.json"), join(dir, "quakes.1.json"));
  copyFileSync(join(MOBILE, "e2e", "fixtures", "quakes.2.json"), join(dir, "quakes.2.json"));
  return dir;
}

function adb(...args) {
  return spawnSync("adb", ["-s", SERIAL, ...args], { encoding: "utf8" });
}

function emulatorBooted() {
  return adb("shell", "getprop", "sys.boot_completed").stdout?.trim() === "1";
}

/**
 * The emulator (scripts/android.sh): the dev client installed when it is not (the APK built when
 * there is none), and the backend's and Metro's ports `adb reverse`d onto the device.
 */
function androidDevice() {
  return {
    id: SERIAL,
    booted: emulatorBooted,
    boot: () => android("boot"),
    async install() {
      const installed = adb("shell", "pm", "list", "packages", "dev.jsudc.mobile").stdout ?? "";
      if (!installed.includes("dev.jsudc.mobile") || process.env.E2E_REINSTALL === "1") {
        if (!existsSync(APK)) await android("build");
        await android("install");
      }
    },
    forward: (...ports) => android("reverse", ...ports.map(String)),
    stop: () => spawnSync(ANDROID_SH, ["stop"], { stdio: "inherit" }),
  };
}

function ios(...args) {
  return run(IOS_SH, args);
}

function simctl(...args) {
  return spawnSync("xcrun", ["simctl", ...args], { encoding: "utf8" });
}

/**
 * The simulator (scripts/ios.sh, E2E_IOS_DEVICE): the dev client built when there is no .app
 * (or E2E_REINSTALL=1, an incremental xcodebuild) and installed when it is not. No forwarding:
 * the simulator shares the Mac's network, `localhost` on it is the Mac's.
 */
function iosDevice() {
  const udid = spawnSync(IOS_SH, ["udid"], { encoding: "utf8" }).stdout?.trim();
  if (!udid) throw new Error("no simulator: scripts/ios.sh udid found none");
  return {
    id: udid,
    booted: () => /\(Booted\)/.test(simctl("list", "devices", udid).stdout ?? ""),
    boot: () => ios("boot"),
    async install() {
      const installed = simctl("get_app_container", udid, "dev.jsudc.mobile").status === 0;
      const rebuild = process.env.E2E_REINSTALL === "1";
      if (!installed || rebuild) {
        if (!existsSync(IOS_APP) || rebuild) await ios("build");
        await ios("install");
      }
    },
    forward: async () => {},
    stop: () => spawnSync(IOS_SH, ["stop"], { stdio: "inherit" }),
  };
}

/**
 * Every flow's `takeScreenshot`, gathered from Maestro's output
 * (`maestro/<run>/<flow>/takeScreenshot/<name>.png`) as `screenshots/<flow>-<name>.png`.
 */
function collectScreenshots(dir) {
  const shots = join(OUT, "screenshots");
  mkdirSync(shots, { recursive: true });
  if (!existsSync(dir)) return shots;
  for (const f of readdirSync(dir, { recursive: true })) {
    const parts = String(f).split(sep);
    if (!f.endsWith(".png") || parts.at(-2) !== "takeScreenshot") continue;
    const flow = parts.at(-3);
    copyFileSync(join(dir, f), join(shots, `${flow}-${parts.at(-1)}`));
  }
  return shots;
}

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  if (!existsSync(MAESTRO)) {
    throw new Error(
      `no Maestro at ${MAESTRO}: curl -fsSL https://get.maestro.mobile.dev | bash (or MAESTRO_BIN)`,
    );
  }
  const env = { ...process.env };

  log(`test database ${redact(testDb)}`);
  if (await ensureDatabase(testDb)) log(`created ${databaseName(testDb)}`);
  await run("npm", ["run", "db:migrate:test", "--silent", "-w", "@jsudc/backend"], {
    cwd: REPO,
    env: { ...env, TEST_DATABASE_URL: testDb },
  });
  const tasksDb = join(OUT, "tasks.db");
  log(`seeding every collection around ${SEED_TODAY}`);
  await run(
    "npm",
    ["run", "seed", "--silent", "-w", "@jsudc/backend", "--", "--reset", "--db", testDb],
    { cwd: REPO, env: { ...env, SEED_TODAY, TASKS_DB: tasksDb } },
  );

  const backendUrl = `http://127.0.0.1:${backendPort}`;
  log(`backend on ${backendUrl} (HTTP fixtures)`);
  start("backend", "npx", ["tsx", "backend/src/main.ts"], {
    cwd: EXAMPLE,
    env: {
      ...env,
      DATABASE_URL: testDb,
      TASKS_DB: tasksDb,
      PORT: String(backendPort),
      LOG_LEVEL: "warn",
      UDC_HTTP_FIXTURES: httpFixtures(),
      UDC_HTTP_SOURCES: "on",
      UDC_FLIGHTS_CACHE_TTL_MS: "1000",
      UDC_QUAKES_CACHE_TTL_MS: "3000",
    },
  });
  await waitFor(`${backendUrl}/healthz`, "backend");

  log(`platform ${PLATFORM}`);
  device = PLATFORM === "ios" ? iosDevice() : androidDevice();
  bootedHere = !device.booted();
  await device.boot();
  await device.install();
  await device.forward(backendPort, metroPort);

  const metroUrl = `http://localhost:${metroPort}`;
  log(`metro on ${metroUrl}, EXPO_PUBLIC_UDC_URL=http://localhost:${backendPort}`);
  start("metro", "npx", ["expo", "start", "--dev-client", "--port", String(metroPort)], {
    cwd: MOBILE,
    env: { ...env, CI: "1", EXPO_PUBLIC_UDC_URL: `http://localhost:${backendPort}` },
  });
  await waitFor(`${metroUrl}/status`, "metro", 180_000, (r) => r.ok);

  log(`maestro: ${target.map((t) => relative(REPO, t)).join(", ")}`);
  const work = join(OUT, "work");
  mkdirSync(work, { recursive: true });
  let failed = null;
  try {
    await run(
      MAESTRO,
      [
        "--device",
        device.id,
        "test",
        ...target,
        "--format",
        "junit",
        "--output",
        join(OUT, "report.xml"),
        "--test-output-dir",
        join(OUT, "maestro"),
        "-e",
        `METRO_URL=${encodeURIComponent(metroUrl)}`,
        // The flows' scripts ask the backend for the totals a count must show.
        "-e",
        `BACKEND_URL=${backendUrl}`,
      ],
      {
        cwd: work,
        env: {
          ...env,
          MAESTRO_CLI_NO_ANALYTICS: "1",
          MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true",
        },
      },
    );
  } catch (error) {
    failed = error;
  }
  const shots = collectScreenshots(join(OUT, "maestro"));
  log(`screenshots in ${relative(REPO, shots)}, report ${relative(REPO, join(OUT, "report.xml"))}`);
  if (failed) throw failed;
}

let status = 0;
try {
  await main();
  log("all flows passed");
} catch (error) {
  console.error(`\n[e2e:mobile] FAILED: ${error instanceof Error ? error.message : error}`);
  status = 1;
} finally {
  stopAll();
  if (device && bootedHere && !keep) device.stop();
}
process.exit(status);
