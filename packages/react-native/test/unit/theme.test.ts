import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  COLOR_TOKENS,
  cssColor,
  oklchToRgb,
  parseCssTokens,
  themeModule,
  themesFromCss,
} from "../../src/theme/css.ts";
import { resolveToken } from "../../src/theme/resolve.ts";
import { darkTheme, lightTheme } from "../../src/theme/themes.generated.ts";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const TOKENS = read("../../../react/src/tokens.css");

describe("the generated themes", () => {
  it("are what the script makes of tokens.css today (no drift)", () => {
    // Regenerates in memory and compares with the committed file: a change to tokens.css
    // without `npm run theme -w @jsudc/react-native` fails here.
    const regenerated = themeModule(themesFromCss(TOKENS), {
      light: "lightTheme",
      dark: "darkTheme",
      source: "packages/react/src/tokens.css",
    });
    expect(read("../../src/theme/themes.generated.ts")).toBe(regenerated);
  });

  it("carry every colour token of tokens.css, in both schemes", () => {
    const css = parseCssTokens(TOKENS);
    for (const theme of [lightTheme, darkTheme]) {
      expect(Object.keys(theme.colors).sort()).toEqual([...COLOR_TOKENS].sort());
      for (const v of Object.values(theme.colors))
        expect(v).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/);
    }
    // Every colour custom property of the web's :root has a native name (nothing forgotten),
    // but the web-only ones: `--chart-N-ink` (M15) colours a value label inside a bar, which the
    // native chart does not draw.
    const webColors = Object.keys(css.light).filter(
      (k) => !/^(radius|font-)/.test(k) && !/^chart-\d+-ink$/.test(k),
    );
    expect(webColors.length).toBe(COLOR_TOKENS.length);
    expect(lightTheme.dark).toBe(false);
    expect(darkTheme.dark).toBe(true);
    expect(lightTheme.radius).toBe(8);
    expect(lightTheme.fontSans).toBeNull();
  });

  it("differ between light and dark, and dark keeps light's radius", () => {
    expect(darkTheme.colors.background).not.toBe(lightTheme.colors.background);
    expect(darkTheme.radius).toBe(lightTheme.radius);
    // The chart palette's hex values pass through unchanged.
    expect(lightTheme.colors.chart7).toBe("#6250d6");
    expect(darkTheme.colors.chart7).toBe("#9085e9");
  });
});

describe("oklch → sRGB", () => {
  it("converts the ends and known values", () => {
    expect(oklchToRgb(1, 0, 0)).toEqual([255, 255, 255]);
    expect(oklchToRgb(0, 0, 0)).toEqual([0, 0, 0]);
    // Tailwind's gray-50 and blue-500 (outside sRGB, clipped), as its docs give their hex.
    expect(cssColor("oklch(0.985 0.002 247.839)")).toBe("#f9fafb");
    expect(cssColor("oklch(62.3% 0.214 259.815)")).toBe("#2b7fff");
  });

  it("keeps an alpha as #rrggbbaa, passes other colours through", () => {
    expect(cssColor("oklch(0 0 0 / 0.45)")).toBe("#00000073");
    expect(cssColor("#ABCDEF")).toBe("#abcdef");
    expect(cssColor("rgb(1, 2, 3)")).toBe("rgb(1, 2, 3)");
    expect(cssColor("var(--x)")).toBeNull();
  });
});

describe("a host's override file", () => {
  it("becomes a theme pair over the tokens (the example's Acme brand)", () => {
    const brand = read("../../../../examples/app/frontend/src/brand.css");
    const { light, dark } = themesFromCss(TOKENS, brand);
    expect(light.radius).toBe(2);
    expect(dark.radius).toBe(2);
    expect(light.fontSans).toBe("Iowan Old Style");
    expect(light.colors.chart1).toBe("#c0522b");
    expect(dark.colors.chart1).toBe("#de7148");
    expect(light.colors.background).not.toBe(lightTheme.colors.background);
  });

  it("keeps the base value of what it leaves out", () => {
    const { light, dark } = themesFromCss(TOKENS, ":root { --primary: #ff0000; }");
    expect(light.colors.primary).toBe("#ff0000");
    expect(light.colors.background).toBe(lightTheme.colors.background);
    // An override's light rule outranks the library's .dark, as in the cascade.
    expect(dark.colors.primary).toBe("#ff0000");
    expect(dark.colors.background).toBe(darkTheme.colors.background);
  });
});

describe("resolveToken", () => {
  it("maps token references to the theme's colours", () => {
    expect(resolveToken("var(--chart-7)", lightTheme)).toBe(lightTheme.colors.chart7);
    expect(resolveToken("var(--chart-7)", darkTheme)).toBe(darkTheme.colors.chart7);
    expect(resolveToken("var(--sem-success-bg)", darkTheme)).toBe(darkTheme.colors.semSuccessBg);
    expect(resolveToken(" var( --primary ) ", lightTheme)).toBe(lightTheme.colors.primary);
  });

  it("passes a plain colour through, converts oklch, falls back", () => {
    expect(resolveToken("#2a78d6")).toBe("#2a78d6");
    expect(resolveToken("red")).toBe("red");
    expect(resolveToken("oklch(1 0 0)")).toBe("#ffffff");
    expect(resolveToken("var(--nope, #123456)")).toBe("#123456");
    expect(resolveToken("var(--nope, var(--chart-2))")).toBe(lightTheme.colors.chart2);
    expect(resolveToken("var(--nope)", darkTheme)).toBe(darkTheme.colors.foreground);
  });
});
