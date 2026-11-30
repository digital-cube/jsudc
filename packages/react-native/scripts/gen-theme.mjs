#!/usr/bin/env node
// The native themes from CSS tokens (spec 2026-11-30 §7.3).
//
//   node scripts/gen-theme.mjs
//       writes src/theme/themes.generated.ts: lightTheme and darkTheme from
//       ../react/src/tokens.css (`npm run theme -w @jsudc/react-native`)
//   node scripts/gen-theme.mjs --overrides <brand.css> --out <file.ts> [--light acmeLight] [--dark acmeDark]
//       a host's override file (the shape of examples/app/frontend/src/brand.css) over the
//       same tokens, as a module of two themes for `UdcProvider theme={{ light, dark }}`
//   --check  writes nothing; exits 1 when the file on disk differs (CI, the drift test)
//
// The conversion is src/theme/css.ts, loaded as it is (Node strips its types).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { themeModule, themesFromCss } from "../src/theme/css.ts";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = resolve(here, "..");
const tokensPath = resolve(pkg, "../react/src/tokens.css");

const { values } = parseArgs({
  options: {
    overrides: { type: "string" },
    out: { type: "string" },
    light: { type: "string" },
    dark: { type: "string" },
    check: { type: "boolean", default: false },
  },
});

const out = resolve(values.out ?? resolve(pkg, "src/theme/themes.generated.ts"));
const overrides = values.overrides ? readFileSync(values.overrides, "utf8") : undefined;
const source = values.overrides
  ? `${relative(pkg, values.overrides)} over @jsudc/react/tokens.css`
  : "packages/react/src/tokens.css";
const module = themeModule(themesFromCss(readFileSync(tokensPath, "utf8"), overrides), {
  light: values.light ?? (overrides ? "brandLightTheme" : "lightTheme"),
  dark: values.dark ?? (overrides ? "brandDarkTheme" : "darkTheme"),
  source,
});
// A module outside this package imports the type from the package.
const text =
  values.out === undefined
    ? module
    : module.replace('from "./css.js"', 'from "@jsudc/react-native"');

if (values.check) {
  let current = "";
  try {
    current = readFileSync(out, "utf8");
  } catch {}
  if (current !== text) {
    console.error(
      `${relative(process.cwd(), out)} is out of date: npm run theme -w @jsudc/react-native`,
    );
    process.exit(1);
  }
  console.log(`${relative(process.cwd(), out)} is current`);
} else {
  writeFileSync(out, text);
  console.log(`wrote ${relative(process.cwd(), out)}`);
}
