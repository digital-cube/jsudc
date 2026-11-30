import { COLUMN_COLORS, type ColumnColor, type RowColorConfig } from "@jsudc/core";

/**
 * A tone of the palette by name (`"success"`, `"danger"`, …): what the models answer, platform
 * neutral. The web draws a tone with the class maps below (`TEXT_COLOR`, `BG_COLOR`, and
 * `BADGE_TONE` of format.ts); another platform maps the name to its theme's `sem*` colours.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export type UdcTone = ColumnColor;

/**
 * Every tone name, in the palette's order. The names `badgeTone`, `resolveRowColor` and
 * `markerTone` answer are always among these.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export const UDC_TONES: readonly UdcTone[] = COLUMN_COLORS;

/**
 * Semantic text colour tokens → classes (the web's drawing of a tone name). Literal strings so
 * Tailwind sees them.
 */
export const TEXT_COLOR: Record<ColumnColor, string> = {
  default: "udc:text-foreground",
  accent: "udc:text-sem-accent",
  success: "udc:text-sem-success",
  warning: "udc:text-sem-warning",
  danger: "udc:text-sem-danger",
  info: "udc:text-sem-info",
  muted: "udc:text-sem-muted",
};

/** Semantic background tokens → classes; `default` paints nothing. */
export const BG_COLOR: Record<ColumnColor, string> = {
  default: "",
  accent: "udc:bg-sem-accent-bg",
  success: "udc:bg-sem-success-bg",
  warning: "udc:bg-sem-warning-bg",
  danger: "udc:bg-sem-danger-bg",
  info: "udc:bg-sem-info-bg",
  muted: "udc:bg-sem-muted-bg",
};

/** A row's colour as tone names (`row_color`), not classes: `TEXT_COLOR` / `BG_COLOR` draw it. */
export interface RowTone {
  color?: ColumnColor;
  bg?: ColumnColor;
}

/**
 * The first `row_color` rule the row matches: `value` (equality), `min`/`max`
 * (inclusive numeric range), or the `else` rule when none of the others did.
 * `null` when there is no config, `apply: false`, or nothing matched.
 */
export function resolveRowColor(
  row: Record<string, unknown>,
  cfg: RowColorConfig | undefined,
): RowTone | null {
  if (!cfg || cfg.apply === false) return null;
  const v = row[cfg.field];
  const tone = (r: (typeof cfg.rules)[number]): RowTone => ({
    ...(r.color ? { color: r.color } : {}),
    ...(r.bg ? { bg: r.bg } : {}),
  });
  for (const rule of cfg.rules) {
    if (rule.else) continue;
    if ("value" in rule && rule.value !== undefined) {
      if (rule.value === v || (v !== null && v !== undefined && String(rule.value) === String(v))) {
        return tone(rule);
      }
      continue;
    }
    if (rule.min !== undefined || rule.max !== undefined) {
      const n = typeof v === "number" ? v : typeof v === "string" && v !== "" ? Number(v) : NaN;
      if (!Number.isFinite(n)) continue;
      if (rule.min !== undefined && n < rule.min) continue;
      if (rule.max !== undefined && n > rule.max) continue;
      return tone(rule);
    }
  }
  const fallback = cfg.rules.find((r) => r.else);
  return fallback ? tone(fallback) : null;
}
