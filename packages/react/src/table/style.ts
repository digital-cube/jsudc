import { COLUMN_COLORS, type ColumnColor, type RowColorConfig } from "@jsudc/core";

/**
 * A tone of the palette by name (`"success"`, `"danger"`, …): what the models answer, platform
 * neutral. The web draws a tone with the class maps below (`TEXT_COLOR`, `BG_COLOR`, and
 * `BADGE_TONE` of format.ts); another platform maps the name to its theme's `sem*` colours.
 */
export type UdcTone = ColumnColor;

/**
 * Every tone name, in the palette's order. The names `badgeTone`, `resolveRowColor` and
 * `markerTone` answer are always among these.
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
 * The first rule of a `{ apply?, field, rules }` config the row matches — the view's `row_color`
 * or a column's `cell_color` (N10): `value` (equality), `min`/`max` (inclusive numeric range),
 * or the `else` rule when none of the others did. `null` when there is no config,
 * `apply: false`, or nothing matched.
 */
export function resolveTone(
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

/** The row's tone by the view's `row_color`: `resolveTone`. */
export function resolveRowColor(
  row: Record<string, unknown>,
  cfg: RowColorConfig | undefined,
): RowTone | null {
  return resolveTone(row, cfg);
}

/**
 * The tones one table cell is drawn in, most specific first, each of `color` and `bg` on its
 * own: the column's `cell_color` (N10) for this row, else the column's `color` / `bg`, else the
 * row's tone (`row_color`). `cell` is the `cell_color` tone when one matched, so a caller can
 * mark the cell (`data-cell-tone`).
 */
export function resolveCellTone(
  row: Record<string, unknown>,
  column: {
    color?: ColumnColor | undefined;
    bg?: ColumnColor | undefined;
    cell_color?: RowColorConfig | undefined;
  },
  rowTone: RowTone | null | undefined,
): { color: ColumnColor | undefined; bg: ColumnColor | undefined; cell: RowTone | null } {
  const cell = resolveTone(row, column.cell_color);
  return {
    color: cell?.color ?? column.color ?? rowTone?.color,
    bg: cell?.bg ?? column.bg ?? rowTone?.bg,
    cell,
  };
}
