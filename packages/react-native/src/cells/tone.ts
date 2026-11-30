// A palette tone by name (`UdcTone` of headless: what `badgeTone`, `resolveRowColor` and a
// column's `color` / `bg` answer) as the theme's colours: the native drawing of the web's
// `TEXT_COLOR`, `BG_COLOR` and `BADGE_TONE` class maps.
import type { RowTone, UdcTone } from "@jsudc/react/headless";
import { toneColors } from "../kit/styles.js";
import type { UdcTheme } from "../theme/css.js";

/**
 * A tone's text colour and its background. `default` is the foreground on the muted fill, as the
 * web's default badge.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function toneFill(theme: UdcTheme, tone: UdcTone): { fg: string; bg: string } {
  if (tone === "default") return { fg: theme.colors.foreground, bg: theme.colors.muted };
  return toneColors(theme, tone);
}

/**
 * The tones one cell is drawn in: the column's `color` / `bg`, else the row's (`row_color`), as
 * the web's table cell takes them. `undefined` paints nothing of its own.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function cellTone(
  column: { color?: UdcTone | undefined; bg?: UdcTone | undefined },
  rowTone: RowTone | null | undefined,
): { color: UdcTone | undefined; bg: UdcTone | undefined } {
  return { color: column.color ?? rowTone?.color, bg: column.bg ?? rowTone?.bg };
}
