import { camelToken, cssColor, type UdcTheme } from "./css.js";
import { lightTheme } from "./themes.generated.js";

/**
 * A colour as a view or headless names it, in the theme: `var(--chart-7)` → `theme.colors.chart7`
 * (`var(--x, <fallback>)` falls back when `--x` is not a theme colour), `oklch(…)` → hex; any
 * other colour (`#2a78d6`, `red`, `rgb(…)`) passes through. An unknown token without a fallback
 * draws as the theme's `foreground`.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function resolveToken(value: string, theme: UdcTheme = lightTheme): string {
  const v = value.trim();
  const ref = /^var\(\s*--([a-z0-9-]+)\s*(?:,\s*([\s\S]+))?\)$/i.exec(v);
  if (ref) {
    const name = camelToken(ref[1] ?? "") as keyof UdcTheme["colors"];
    if (Object.hasOwn(theme.colors, name)) return theme.colors[name];
    return ref[2] === undefined ? theme.colors.foreground : resolveToken(ref[2], theme);
  }
  return cssColor(v) ?? theme.colors.foreground;
}
