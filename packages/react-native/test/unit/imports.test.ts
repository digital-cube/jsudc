// The import walk (spec 2026-11-30 §7.8, anti-goals of §2): from the package's entry, every
// module it can load. It reaches `@jsudc/react` only through `headless` and `i18n`, and nothing
// it reaches (here or inside those two entries of @jsudc/react) is `react-dom`, a web UI peer or
// a stylesheet. Nor does the package's code touch `window`, `document` or `localStorage`.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, "../../src");
const REACT_DIST = resolve(here, "../../../react/dist");

const SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*|\bexport\s+\*\s+from\s*)["']([^"']+)["']/g;

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

function specifiers(code: string): string[] {
  return [...stripComments(code).matchAll(SPECIFIER)].map((m) => m[1] as string);
}

/** Every file reachable from `entry` by relative imports, and every bare specifier they name. */
function walk(entry: string, resolveRelative: (from: string, spec: string) => string) {
  const files = new Set<string>();
  const bare = new Map<string, string>();
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop() as string;
    if (files.has(file)) continue;
    files.add(file);
    for (const spec of specifiers(readFileSync(file, "utf8"))) {
      if (spec.startsWith(".")) queue.push(resolveRelative(file, spec));
      else if (!bare.has(spec)) bare.set(spec, file);
    }
  }
  return { files, bare };
}

function resolveTs(from: string, spec: string): string {
  const base = resolve(dirname(from), spec).replace(/\.js$/, "");
  for (const ext of [".ts", ".tsx", "/index.ts"]) if (existsSync(base + ext)) return base + ext;
  throw new Error(`${spec} from ${from}: no such module`);
}

function resolveJs(from: string, spec: string): string {
  const p = resolve(dirname(from), spec);
  if (existsSync(p)) return p;
  throw new Error(`${spec} from ${from}: no such module (is @jsudc/react built?)`);
}

const WEB_ONLY =
  /^(react-dom|radix-ui|@radix-ui\/|lucide-react$|leaflet|recharts|@dnd-kit\/|@tanstack\/react-table|react-router)/;

describe("the package's imports", () => {
  const { files, bare } = walk(resolve(SRC, "index.ts"), resolveTs);

  it("reach every source module", () => {
    expect(files.size).toBeGreaterThan(20);
  });

  it("reach @jsudc/react only through headless and i18n", () => {
    const react = [...bare.keys()].filter(
      (s) => s === "@jsudc/react" || s.startsWith("@jsudc/react/"),
    );
    expect(react.sort()).toEqual(["@jsudc/react/headless", "@jsudc/react/i18n"]);
  });

  it("never name react-dom, a web UI peer or a stylesheet", () => {
    const bad = [...bare.entries()].filter(([s]) => WEB_ONLY.test(s) || s.endsWith(".css"));
    expect(bad).toEqual([]);
  });

  it("depend on no navigation library: expo-router is the /expo-router subpath's alone", () => {
    expect([...bare.keys()].filter((s) => /expo-router|@react-navigation/.test(s))).toEqual([]);
    const sub = walk(resolve(SRC, "expo-router/index.tsx"), resolveTs);
    const named = [...sub.bare.keys()].sort();
    expect(named).toContain("expo-router");
    expect(named.filter((s) => s.startsWith("@jsudc/react"))).toEqual(["@jsudc/react/headless"]);
  });

  it("of /all (every renderer subpath) name no web peer and no navigation library either", () => {
    const all = walk(resolve(SRC, "all/index.ts"), resolveTs);
    const bad = [...all.bare.keys()].filter(
      (s) => WEB_ONLY.test(s) || s.endsWith(".css") || /expo-router|@react-navigation/.test(s),
    );
    expect(bad).toEqual([]);
    expect([...all.bare.keys()]).toContain("@maplibre/maplibre-react-native");
  });

  it("do not touch window, document or localStorage", () => {
    const hits: string[] = [];
    for (const file of files) {
      const code = stripComments(readFileSync(file, "utf8"));
      if (/\b(window|document)\s*\.|\blocalStorage\b/.test(code)) hits.push(file);
    }
    expect(hits).toEqual([]);
  });
});

describe("what @jsudc/react's two entries reach", () => {
  for (const entry of ["headless.js", "i18n.js"]) {
    it(`${entry}: no react-dom, web UI peer or stylesheet`, () => {
      const path = resolve(REACT_DIST, entry);
      expect(existsSync(path), `${path}: build @jsudc/react first`).toBe(true);
      const { bare } = walk(path, resolveJs);
      const bad = [...bare.keys()].filter((s) => WEB_ONLY.test(s) || s.endsWith(".css"));
      expect(bad).toEqual([]);
    });
  }
});
