import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readmeIntro } from "../scripts/readme.mjs";

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), "..");
const run = (args: string[]) =>
  execFileSync(process.execPath, args, { cwd: MOBILE, encoding: "utf8", stdio: "pipe" });

describe("the generated modules stay current", () => {
  it("src/brand.generated.ts is brand.css over the package's tokens (npm run brand)", () => {
    expect(() =>
      run([
        "../../../packages/react-native/scripts/gen-theme.mjs",
        "--overrides",
        "../frontend/src/brand.css",
        "--out",
        "src/brand.generated.ts",
        "--light",
        "acmeLightTheme",
        "--dark",
        "acmeDarkTheme",
        "--check",
      ]),
    ).not.toThrow();
  });

  it("src/about.generated.ts is the README's first section (npm run about)", () => {
    expect(() => run(["scripts/gen-about.mjs", "--check"])).not.toThrow();
  });
});

describe("readmeIntro: the README's first section, as the web's /about cuts it", () => {
  it("stops at the first ## heading; repository links become text; images point at the demo", () => {
    const md = [
      "# Title",
      "See [the docs](docs/demo.md) and [the site](https://jsudc.dev).",
      "![shot](frontend/public/screenshots/a.png)",
      "## Next",
      "more",
    ].join("\n");
    expect(readmeIntro(md)).toBe(
      [
        "# Title",
        "See the docs and [the site](https://jsudc.dev).",
        "![shot](https://examples.jsudc.dev/screenshots/a.png)",
      ].join("\n"),
    );
  });
});
