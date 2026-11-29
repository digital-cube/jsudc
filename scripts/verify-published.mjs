#!/usr/bin/env node
// After a release: install @jsudc/core, @jsudc/server and @jsudc/react at <version> from
// npmjs.org into an empty directory, with every peer they declare, the way a host project
// does, and import every subpath of their `exports` maps (a .css or .json entry is
// resolved, not imported). Exit 1 when one of them fails.
//
//   node scripts/verify-published.mjs 0.10.0
//
// The directory is created under TMPDIR (os.tmpdir()), removed when everything passes and
// kept, for a look, when not. It must not be inside a checkout: Node would then also find
// the checkout's node_modules, and a peer missing from the install would go unnoticed.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version ?? "")) {
  console.error("usage: node scripts/verify-published.mjs <version>, e.g. 0.10.0");
  process.exit(2);
}
const PACKAGES = ["@jsudc/core", "@jsudc/server", "@jsudc/react"];
const npm = (args, cwd, stderr = "inherit") =>
  execFileSync("npm", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", stderr] });

const peers = new Map();
for (const name of PACKAGES) {
  let published = "";
  try {
    published = npm(["view", `${name}@${version}`, "version"], undefined, "ignore").trim();
  } catch {
    // npm exits non-zero (E404) for a version it does not have.
  }
  if (published !== version) {
    console.error(`${name}@${version} is not on npm`);
    process.exit(1);
  }
  // Empty for a package without peers.
  const out = npm(["view", `${name}@${version}`, "peerDependencies", "--json"]).trim();
  for (const [peer, range] of Object.entries(out ? JSON.parse(out) : {})) {
    if (!peer.startsWith("@jsudc/")) peers.set(peer, range);
  }
}

mkdirSync(tmpdir(), { recursive: true });
const dir = mkdtempSync(join(tmpdir(), "jsudc-verify-"));
writeFileSync(join(dir, "package.json"), '{ "private": true, "type": "module" }\n');
console.log(`Installing in ${dir}`);
npm(
  [
    "install",
    "--no-audit",
    "--no-fund",
    ...PACKAGES.map((name) => `${name}@${version}`),
    // A DOM for the imports below: leaflet (the map renderer) reads `window` when loaded.
    "jsdom",
    ...[...peers].map(([peer, range]) => `${peer}@${range}`),
  ],
  dir,
);

// Bare specifiers resolve from the importing file, so the check runs inside `dir`.
writeFileSync(
  join(dir, "check.mjs"),
  `import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { JSDOM } from "jsdom";
const { window } = new JSDOM("<!doctype html><html><head></head><body></body></html>");
globalThis.window = window;
globalThis.document = window.document;
// A renderer may import a stylesheet (map: leaflet.css), which a host's bundler handles.
registerHooks({
  load: (url, context, next) =>
    url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context),
});
let failed = 0;
for (const name of ${JSON.stringify(PACKAGES)}) {
  const pkg = JSON.parse(readFileSync(\`node_modules/\${name}/package.json\`, "utf8"));
  if (pkg.version !== ${JSON.stringify(version)}) {
    failed++;
    console.log(\`FAIL \${name} is \${pkg.version}\`);
  }
  for (const sub of Object.keys(pkg.exports)) {
    const spec = sub === "." ? name : \`\${name}/\${sub.slice(2)}\`;
    try {
      if (/\\.(css|json)$/.test(sub)) import.meta.resolve(spec);
      else await import(spec);
      console.log(\`ok   \${spec}\`);
    } catch (e) {
      failed++;
      console.log(\`FAIL \${spec}: \${e.message}\`);
    }
  }
}
process.exit(failed ? 1 : 0);
`,
);
try {
  execFileSync("node", ["check.mjs"], { cwd: dir, stdio: "inherit" });
} catch {
  console.error(`Some imports failed; the install is kept in ${dir}`);
  process.exit(1);
}
rmSync(dir, { recursive: true, force: true });
console.log(`${PACKAGES.join(", ")} ${version}: every subpath imports.`);
