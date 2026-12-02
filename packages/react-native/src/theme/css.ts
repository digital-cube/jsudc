// CSS tokens → a native theme, with no React Native import: `scripts/gen-theme.mjs` runs this
// file directly (Node strips the types), the drift test runs it under Vitest, and a host can call
// `themeFromCss` at build time. Only erasable TypeScript here (no enums, no parameter
// properties) and no imports, so Node can load it as it is.

/** The colour tokens of `@jsudc/react/tokens.css`, by their camel-cased names. */
export const COLOR_TOKENS = [
  "background",
  "foreground",
  "surface",
  "surfaceRaised",
  "muted",
  "mutedForeground",
  "border",
  "borderStrong",
  "input",
  "ring",
  "primary",
  "primaryForeground",
  "hover",
  "selected",
  "shadowPin",
  "semAccent",
  "semSuccess",
  "semWarning",
  "semDanger",
  "semInfo",
  "semMuted",
  "semAccentBg",
  "semSuccessBg",
  "semWarningBg",
  "semDangerBg",
  "semInfoBg",
  "semMutedBg",
  "chart1",
  "chart2",
  "chart3",
  "chart4",
  "chart5",
  "chart6",
  "chart7",
  "chart8",
] as const;

export type UdcColorToken = (typeof COLOR_TOKENS)[number];

/** Every colour of a theme, as `#rrggbb` (or `#rrggbbaa` with an alpha below 1). */
export type UdcThemeColors = Record<UdcColorToken, string>;

/**
 * A native theme: what `tokens.css` says, in values React Native takes.
 */
export interface UdcTheme {
  /** The dark variant: the status bar, the keyboard and the native pickers follow it. */
  dark: boolean;
  colors: UdcThemeColors;
  /** The base corner radius in dp (`--radius`, 1rem = 16). */
  radius: number;
  /**
   * The UI font family, `null` for the platform's system font. React Native takes one family,
   * not a stack, and an unknown one is an error on iOS: the package's own tokens name Inter, a
   * web font, so its themes say `null`; an override file's first family is taken as it is (the
   * host loads that font, e.g. with `expo-font`).
   */
  fontSans: string | null;
  /** The monospace family; `null` for the platform's (Menlo on iOS, `monospace` on Android). */
  fontMono: string | null;
  /**
   * A lookup chip's colour by name, for the names of `lookup.color_field` outside the palette's
   * tones (the web's `--udc-chip-bg` / `--udc-chip-fg` on `.udc-lookup-chip[data-color]`). A
   * name it does not map draws the default chip. One map per theme, so dark has its own.
   */
  chips?: Readonly<Record<string, { bg: string; fg: string }>>;
}

/** `surface-raised` → `surfaceRaised`, `chart-7` → `chart7`. */
export function camelToken(name: string): string {
  return name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

/** `chart7` → `chart-7`, `surfaceRaised` → `surface-raised`. */
export function cssTokenName(token: string): string {
  return token.replace(/([A-Z0-9])/g, (c) => `-${c.toLowerCase()}`);
}

// oklch → sRGB --------------------------------------------------------------------------------

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

/** Linear-light sRGB → the gamma-encoded channel (0..1). */
function encode(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

/**
 * `oklch(L C h)` → sRGB channels 0..255, by Björn Ottosson's OKLab matrices. A colour outside
 * sRGB is clipped per channel, as a browser without wide-gamut output draws it.
 */
export function oklchToRgb(l: number, c: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ ** 3;
  const M = m_ ** 3;
  const S = s_ ** 3;
  const r = 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S;
  const g = -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S;
  const bl = -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S;
  return [r, g, bl].map((v) => Math.round(clamp01(encode(v)) * 255)) as [number, number, number];
}

const hex2 = (n: number) => n.toString(16).padStart(2, "0");

function toHex(rgb: [number, number, number], alpha: number): string {
  const base = `#${rgb.map(hex2).join("")}`;
  return alpha >= 1 ? base : `${base}${hex2(Math.round(clamp01(alpha) * 255))}`;
}

/** A number or a percentage (`50%` → 0.5 of `percentOf`). */
function num(token: string, percentOf = 1): number {
  const t = token.trim();
  return t.endsWith("%") ? (Number.parseFloat(t) / 100) * percentOf : Number.parseFloat(t);
}

/**
 * A CSS colour React Native cannot read, in one it can: `oklch(…)` → `#rrggbb[aa]`; a hex colour
 * is lower-cased (`#abc` stays three digits); anything else (a name, `rgb()`, `hsl()`, which React
 * Native reads) is returned unchanged. `null` for what is not a colour at all (a `var()`).
 */
export function cssColor(value: string): string | null {
  const v = value.trim();
  const ok = /^oklch\(\s*([^)]*)\)$/i.exec(v);
  if (ok) {
    const [channels = "", alphaPart] = (ok[1] ?? "").split("/");
    const parts = channels.trim().split(/\s+/);
    if (parts.length !== 3) return null;
    const [l, c, h] = parts as [string, string, string];
    const lightness = num(l);
    const chroma = num(c, 0.4);
    const hue = h === "none" ? 0 : Number.parseFloat(h);
    if (![lightness, chroma, hue].every(Number.isFinite)) return null;
    const alpha = alphaPart === undefined ? 1 : num(alphaPart);
    return toHex(oklchToRgb(lightness, chroma, hue), Number.isFinite(alpha) ? alpha : 1);
  }
  if (/^#[0-9a-f]{3,8}$/i.test(v)) return v.toLowerCase();
  if (/^var\(/i.test(v)) return null;
  return v;
}

// tokens.css → declarations -------------------------------------------------------------------

/** A rule's custom properties: `--name` (without the dashes) → its value. */
export type CssDeclarations = Record<string, string>;

/** The custom properties of a stylesheet, split by whether the rule's selector names `.dark`. */
export interface CssTokens {
  light: CssDeclarations;
  dark: CssDeclarations;
}

/**
 * The custom properties of `css`, from every plain rule whose selector is `:root`, `html…` or
 * names `.dark` (the shapes of `tokens.css` and of a host's override file such as
 * `brand.css`); at-rules (`@theme`, `@layer`, `@custom-variant`) and other selectors are
 * skipped. Later declarations win, as in the cascade.
 */
export function parseCssTokens(css: string): CssTokens {
  const out: CssTokens = { light: {}, dark: {} };
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    if (open < 0) break;
    const selector = text.slice(i, open).trim();
    // The matching brace, nested blocks included.
    let depth = 1;
    let j = open + 1;
    while (j < text.length && depth > 0) {
      if (text[j] === "{") depth++;
      else if (text[j] === "}") depth--;
      j++;
    }
    const body = text.slice(open + 1, j - 1);
    i = j;
    const last = selector.split(/[;}]/).pop()?.trim() ?? "";
    if (last.startsWith("@")) continue;
    const isDark = /\.dark\b/.test(last);
    if (!isDark && !/^(:root|html)\b/.test(last)) continue;
    const target = isDark ? out.dark : out.light;
    for (const decl of body.split(";")) {
      const m = /^\s*--([a-z0-9-]+)\s*:\s*([\s\S]+?)\s*$/i.exec(decl);
      if (m?.[1] && m[2]) target[m[1]] = m[2].replace(/\s+/g, " ");
    }
  }
  return out;
}

/** `0.5rem` → 8, `2px` → 2, `0` → 0; `null` when it is not a length. */
export function cssLength(value: string): number | null {
  const m = /^(-?[\d.]+)(px|rem|em)?$/.exec(value.trim());
  if (!m?.[1]) return null;
  const n = Number.parseFloat(m[1]);
  return m[2] === "rem" || m[2] === "em" ? n * 16 : n;
}

/** The first family of a font stack, unquoted; `null` for a generic family. */
export function firstFontFamily(stack: string): string | null {
  const first =
    stack
      .split(",")[0]
      ?.trim()
      .replace(/^["']|["']$/g, "") ?? "";
  const generic = /^(ui-[a-z-]+|system-ui|-apple-system|sans-serif|serif|monospace|cursive)$/i;
  return first === "" || generic.test(first) ? null : first;
}

/** The theme `decls` describes (missing colours are an error: a theme is complete). */
export function themeFromDeclarations(
  decls: CssDeclarations,
  dark: boolean,
  fonts: { sans: string | null; mono: string | null },
): UdcTheme {
  const colors = {} as UdcThemeColors;
  for (const token of COLOR_TOKENS) {
    const raw = decls[cssTokenName(token)];
    const color = raw === undefined ? null : cssColor(raw);
    if (color === null) throw new Error(`--${cssTokenName(token)}: no colour (${raw ?? "unset"})`);
    colors[token] = color;
  }
  const radius = decls.radius === undefined ? null : cssLength(decls.radius);
  return { dark, colors, radius: radius ?? 8, fontSans: fonts.sans, fontMono: fonts.mono };
}

/**
 * The light and dark themes a stylesheet describes, over a base: `base` is `tokens.css`
 * (whose fonts are web fonts, so the base themes keep the system font), `overrides` a host's
 * file in the shape of `brand.css`. As the cascade applies them: light = base light + the
 * override's light rule; dark = base light + base dark + the override's light rule + its dark
 * rule (an override's light rule outranks the library's `.dark`).
 */
export function themesFromCss(
  base: string,
  overrides?: string,
): { light: UdcTheme; dark: UdcTheme } {
  const b = parseCssTokens(base);
  const o = overrides === undefined ? { light: {}, dark: {} } : parseCssTokens(overrides);
  const light = { ...b.light, ...o.light };
  const dark = { ...b.light, ...b.dark, ...o.light, ...o.dark };
  const font = (decls: CssDeclarations, name: string) =>
    decls[name] === undefined ? null : firstFontFamily(decls[name]);
  const fontsOf = (over: CssDeclarations) => ({
    sans: font(over, "font-sans"),
    mono: font(over, "font-mono"),
  });
  return {
    light: themeFromDeclarations(light, false, fontsOf(o.light)),
    dark: themeFromDeclarations(dark, true, fontsOf({ ...o.light, ...o.dark })),
  };
}

/** The TypeScript module `scripts/gen-theme.mjs` writes: the two themes as constants. */
export function themeModule(
  themes: { light: UdcTheme; dark: UdcTheme },
  names: { light: string; dark: string; source: string },
): string {
  // Formatted as Biome formats it (unquoted keys, trailing commas), so lint passes the file.
  const value = (v: unknown, indent: string): string => {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    const inner = `${indent}  `;
    const lines = Object.entries(v).map(([k, x]) => `${inner}${k}: ${value(x, inner)},`);
    return `{\n${lines.join("\n")}\n${indent}}`;
  };
  const json = (t: UdcTheme) => value(t, "");
  return [
    `// GENERATED by scripts/gen-theme.mjs from ${names.source}: do not edit. Run`,
    "// `npm run theme -w @jsudc/react-native` after a change to the tokens; a test fails until then.",
    'import type { UdcTheme } from "./css.js";',
    "",
    `export const ${names.light}: UdcTheme = ${json(themes.light)};`,
    "",
    `export const ${names.dark}: UdcTheme = ${json(themes.dark)};`,
    "",
  ].join("\n");
}
