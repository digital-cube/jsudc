#!/usr/bin/env node
/**
 *   npm run check:snippets
 *
 * Every TypeScript snippet the site shows lives in snippets/ and is imported
 * into the pages raw, so the docs cannot drift from the API without this
 * failing:
 *
 *   1. no .md/.mdx page has a ts/tsx/js fence of its own (code comes from snippets/);
 *   2. a scratch project in .snippets/ installs @jsudc/* the way a reader would,
 *      with the peers the quick starts name, and `tsc --noEmit` compiles every
 *      snippet against them;
 *   3. every collection the site shows (each schema.json, view.yaml and source.yaml under
 *      snippets/, and the home page's abridged one in src/home/repos) passes @jsudc/core's
 *      schemas;
 *   4. the server quick start and the SQLite one are started for real on a free port and
 *      answer a `list` of the books collection with `udc.list.ok` (the SQLite one leaves no
 *      books.db-wal once it is stopped); the SQLite page's test suite runs with `node --test`;
 *      with SNIPPETS_DATABASE_URL (a scratch database) the full-stack seed.ts and server.ts
 *      run against Postgres too.
 *
 * SNIPPETS_FROM  npm    the published packages (default); the snippets of a package npm does
 *                       not know yet (snippets/react-native before @jsudc/react-native's first
 *                       publish) are skipped, with a notice
 *                local  `npm pack` of this repository's packages/{core,server,react,react-native}
 *                       (SNIPPETS_LIBS=<dir> for another directory holding core/, server/,
 *                       react/ and react-native/): the code about to be released
 */
import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SNIPPETS = join(ROOT, "snippets");
const WORK = join(ROOT, ".snippets");
const FROM = process.env.SNIPPETS_FROM || "npm";
const LIBS = process.env.SNIPPETS_LIBS || join(ROOT, "..", "packages");
const PACKAGES = ["core", "server", "react", "react-native"];

/** What the quick starts tell a reader to install next to @jsudc/*. */
const PEERS = {
  fastify: "^5",
  zod: "^4",
  "drizzle-orm": "^0.45",
  pg: "^8",
  react: "^19",
  "react-dom": "^19",
  "@tanstack/react-query": "^5",
  "radix-ui": "^1",
  "lucide-react": "*",
  "@tanstack/react-table": "^8",
  leaflet: "^1.9",
  recharts: "^3",
  "@dnd-kit/core": "^6",
  "@dnd-kit/sortable": "^10",
  "@dnd-kit/utilities": "^3",
  // the router of the lookups page's links.tsx
  "react-router": "^7",
  vite: "*",
  "@vitejs/plugin-react": "*",
  typescript: "^5.9",
  "@types/node": "^24",
  "@types/react": "^19",
  "@types/react-dom": "^19",
  // check-snippets' own: parses the YAML it validates
  yaml: "^2",
};

/** What the React Native quick start installs besides (snippets/react-native): an Expo Router app. */
const NATIVE_PEERS = {
  "react-native": "~0.88.1",
  expo: "~58.1.0",
  "expo-router": "~58.0.33",
  "react-native-svg": "^15",
  "lucide-react-native": "*",
  "react-native-gesture-handler": "^3",
  "react-native-reanimated": "^4",
  "react-native-worklets": "*",
  "@react-native-async-storage/async-storage": "^3",
  "@shopify/flash-list": "^2",
};

const failures = [];
const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} exited ${r.status}`);
};
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );

// --- 1. no inline code in the pages -----------------------------------------------------
for (const file of walk(join(ROOT, "src", "content"))) {
  if (!/\.mdx?$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/^```(ts|tsx|js|jsx|typescript|javascript)\b/gm)) {
    const line = text.slice(0, m.index).split("\n").length;
    failures.push(`${relative(ROOT, file)}:${line}: a \`\`\`${m[1]} fence; put it in snippets/`);
  }
}

// --- 2. compile -------------------------------------------------------------------------
mkdirSync(WORK, { recursive: true });
let specs;
/** Whether npm has a version of `@jsudc/<p>` (a new package has none before its first publish). */
const onNpm = (p) =>
  spawnSync("npm", ["view", `@jsudc/${p}`, "version"], { stdio: "ignore" }).status === 0;
// From npm, a package npm does not have yet cannot be installed: its snippets wait for it.
const skipped = FROM === "npm" ? PACKAGES.filter((p) => !onNpm(p)) : [];
const used = PACKAGES.filter((p) => !skipped.includes(p));
for (const p of skipped) {
  console.log(
    `@jsudc/${p} is not on npm yet: snippets/${p} skipped (SNIPPETS_FROM=local compiles them)`,
  );
}
if (FROM === "npm") {
  specs = Object.fromEntries(used.map((p) => [`@jsudc/${p}`, "latest"]));
} else if (FROM === "local") {
  const tarballs = join(WORK, "tarballs");
  rmSync(tarballs, { recursive: true, force: true });
  mkdirSync(tarballs);
  specs = {};
  for (const p of PACKAGES) {
    const dir = join(LIBS, p);
    if (!existsSync(join(dir, "package.json"))) throw new Error(`no checkout at ${dir}`);
    // `npm pack` runs the package's prepack (its build), so the tarball holds a fresh dist.
    const r = spawnSync("npm", ["pack", dir, "--pack-destination", tarballs, "--loglevel=error"], {
      stdio: ["ignore", "ignore", "inherit"],
    });
    if (r.status !== 0) throw new Error(`npm pack ${dir} failed`);
    const tgz = readdirSync(tarballs).find(
      // `jsudc-react-0…`, not `jsudc-react-native-0…`
      (f) => new RegExp(`^jsudc-${p}-\\d.*\\.tgz$`).test(f),
    );
    if (!tgz) throw new Error(`npm pack ${dir} wrote no jsudc-${p}-*.tgz`);
    specs[`@jsudc/${p}`] = `file:${join(tarballs, tgz)}`;
  }
} else {
  throw new Error(`SNIPPETS_FROM=${FROM}: npm or local`);
}

const pkg = {
  name: "jsudc-snippets",
  private: true,
  type: "module",
  dependencies: { ...specs, ...PEERS, ...(used.includes("react-native") ? NATIVE_PEERS : {}) },
};
const pkgText = `${JSON.stringify(pkg, null, 2)}\n`;
const pkgFile = join(WORK, "package.json");
const fresh = !existsSync(pkgFile) || readFileSync(pkgFile, "utf8") !== pkgText || FROM === "local";
writeFileSync(pkgFile, pkgText);
if (FROM === "local") {
  // A tarball of the same version as last time is still another build: npm would keep the copy
  // its lockfile already has.
  rmSync(join(WORK, "node_modules", "@jsudc"), { recursive: true, force: true });
  rmSync(join(WORK, "package-lock.json"), { force: true });
}
if (fresh || !existsSync(join(WORK, "node_modules"))) {
  console.log(`installing @jsudc/* from ${FROM} into .snippets/`);
  run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: WORK });
}

const SRC = join(WORK, "src");
rmSync(SRC, { recursive: true, force: true });
cpSync(SNIPPETS, SRC, { recursive: true });
for (const p of skipped) rmSync(join(SRC, p), { recursive: true, force: true });
// What a Vite app's `vite/client` types give it: CSS imports.
writeFileSync(join(SRC, "env.d.ts"), 'declare module "*.css";\n');
writeFileSync(
  join(WORK, "tsconfig.json"),
  `${JSON.stringify(
    {
      compilerOptions: {
        target: "es2023",
        lib: ["es2023", "dom", "dom.iterable"],
        module: "preserve",
        moduleResolution: "bundler",
        jsx: "react-jsx",
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: ["node"],
        resolveJsonModule: true,
      },
      include: ["src"],
    },
    null,
    2,
  )}\n`,
);
const versions = Object.fromEntries(
  used.map((p) => {
    const f = join(WORK, "node_modules", "@jsudc", p, "package.json");
    return [p, JSON.parse(readFileSync(f, "utf8")).version];
  }),
);
console.log(`tsc --noEmit over snippets/ against ${JSON.stringify(versions)}`);
const tsc = spawnSync(join(WORK, "node_modules", ".bin", "tsc"), ["-p", WORK], {
  stdio: "inherit",
});
if (tsc.status !== 0) failures.push("tsc --noEmit failed (above)");

// --- 3. every collection the site shows is a valid one ----------------------------------
// The directories under snippets/ that hold collection files, and src/home/repos (an abridged
// copy of the live example's repos collection, drawn on the home page).
const collectionDirs = [
  ...new Set(
    walk(SNIPPETS)
      .filter((f) => /\/(schema\.json|view\.yaml|source\.yaml)$/.test(f))
      .map((f) => dirname(f)),
  ),
  join(ROOT, "src", "home", "repos"),
];
const validate = spawnSync(
  process.execPath,
  [
    "--input-type=module",
    "-e",
    `import { existsSync, readFileSync } from "node:fs";
     import { SchemaDocSchema, SourceConfigSchema, ViewConfigSchema } from "@jsudc/core";
     import { parse } from "yaml";
     const checks = [["schema.json", SchemaDocSchema, JSON.parse], ["view.yaml", ViewConfigSchema, parse], ["source.yaml", SourceConfigSchema, parse]];
     let bad = 0;
     for (const dir of process.argv.slice(1)) {
       for (const [file, schema, read] of checks) {
         const path = dir + "/" + file;
         if (!existsSync(path)) continue;
         const res = schema.safeParse(read(readFileSync(path, "utf8")));
         if (res.success) console.log("valid: " + path);
         else { bad++; console.error(path + ": " + res.error.message); }
       }
     }
     process.exit(bad ? 1 : 0);`,
    ...collectionDirs.map((d) => relative(WORK, d)),
  ],
  { cwd: WORK, encoding: "utf8" },
);
if (validate.status === 0) {
  console.log(`collections: ${validate.stdout.trim().split("\n").length} files valid`);
} else failures.push(`a collection the site shows is not valid:\n${validate.stderr}`);

// --- 4. run the quick starts --------------------------------------------------------------
const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, () => {
      const { port } = /** @type {import("node:net").AddressInfo} */ (s.address());
      s.close(() => resolve(port));
    });
  });

/**
 * Start `<dir>/server.ts` on a free port and expect the three books from a `list`; then stop it
 * with SIGTERM and wait for it to exit (`afterExit(dir)` checks what it left behind).
 */
async function serveBooks(name, dir, env = {}, afterExit) {
  const port = await freePort();
  const server = join(dir, "server.ts");
  writeFileSync(server, readFileSync(server, "utf8").replace("port: 5100", `port: ${port}`));
  const child = spawn(process.execPath, [server], {
    cwd: dir,
    env: { ...process.env, ...env },
    stdio: ["ignore", "ignore", "pipe"],
  });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  let stderr = "";
  child.stderr.on("data", (d) => {
    stderr += d;
  });
  try {
    let answer;
    for (let i = 0; i < 50 && !answer; i++) {
      await new Promise((r) => setTimeout(r, 200));
      answer = await fetch(`http://127.0.0.1:${port}/udc/list`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ collection: "books" }),
      })
        .then((r) => r.json())
        .catch(() => undefined);
    }
    if (answer?.kind === "udc.list.ok" && answer.payload.rows.length === 3) {
      console.log(`${name}: udc.list.ok, ${answer.payload.rows.length} books`);
    } else {
      failures.push(`${name}: ${JSON.stringify(answer)}\n${stderr}`);
    }
  } finally {
    child.kill("SIGTERM");
    await Promise.race([exited, new Promise((r) => setTimeout(r, 10_000))]);
  }
  if (afterExit) afterExit(dir);
}

if (tsc.status === 0) {
  await serveBooks("server quick start", join(SRC, "server"));
  // node:sqlite, no database server: always run.
  await serveBooks("sqlite quick start", join(SRC, "sqlite"), {}, (dir) => {
    // SqliteDatabase.close() (0.9.0) folds the WAL in and removes -wal and -shm.
    const left = readdirSync(dir).filter((f) => /^books\.db-(wal|shm)$/.test(f));
    if (left.length) failures.push(`sqlite quick start: left ${left.join(", ")} after SIGTERM`);
    else console.log("sqlite quick start: stopped, books.db alone holds the data");
  });
  const test = spawnSync(process.execPath, ["--test", "books.test.ts"], {
    cwd: join(SRC, "sqlite"),
    encoding: "utf8",
  });
  if (test.status === 0) console.log("sqlite books.test.ts: node --test passed");
  else failures.push(`sqlite books.test.ts failed:\n${test.stdout}\n${test.stderr}`);
  // The Postgres one needs a database it may write to: SNIPPETS_DATABASE_URL.
  const url = process.env.SNIPPETS_DATABASE_URL;
  if (url) {
    const dir = join(SRC, "full-stack");
    const seed = spawnSync(process.execPath, ["seed.ts"], {
      cwd: dir,
      env: { ...process.env, DATABASE_URL: url },
      encoding: "utf8",
    });
    if (seed.status === 0) {
      console.log(`full-stack seed: ${seed.stdout.trim()}`);
      await serveBooks("full-stack server", dir, { DATABASE_URL: url });
    } else failures.push(`full-stack seed.ts failed:\n${seed.stderr}`);
  } else {
    console.log("full-stack: not run (set SNIPPETS_DATABASE_URL to a scratch database)");
  }
}

if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n${failures.map((f) => `  ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("snippets ok");
