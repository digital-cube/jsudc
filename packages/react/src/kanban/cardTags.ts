// A kanban card's tags (TCKUMW3YPU), without the markup that draws them: the web's
// `KanbanCardBody` and React Native's both read them here. `card.tags_field` may be an array
// (`string_array`, `lookup_array`) or a scalar (a string, an enum, a lookup key — one tag);
// `card.tags_color: field` colours a tag as its value is coloured elsewhere in jsudc: a lookup's
// `color_field` (its chip), else the view column's `render_options.map` (its badge), else grey.
import {
  type ColumnColor,
  type ColumnConfig,
  type KanbanOptions,
  lookupOf,
  type SchemaDoc,
} from "@jsudc/core";
import { lookupColor, lookupLabel } from "../lookup/label.js";
import { useLookupRows } from "../lookup/lookupRows.js";
import { badgeTone, isTone } from "../table/format.js";

/** One tag as a card draws it. */
export interface CardTag {
  /** The value (a lookup's key): the React key and a test's handle. */
  key: string;
  /** What the tag reads: the value, a lookup's label (its key until the label arrives). */
  label: string;
  /** A palette tone: drawn as that tone's badge. `null` with `color` unset: today's grey tag. */
  tone: ColumnColor | null;
  /**
   * A lookup's colour that is no tone (`red`, `teal`, …): drawn as the lookup chip draws it,
   * `data-color` plus the host's `--udc-chip-bg` / `--udc-chip-fg` (web) or `theme.chips` (native).
   */
  color: string | undefined;
}

/**
 * The values of a tags field: an array's non-empty strings and numbers, a scalar string or number
 * as one value, nothing else (`null`, a boolean, an object).
 */
export function cardTagValues(value: unknown): string[] {
  const one = (v: unknown): string | null =>
    typeof v === "string" ? (v === "" ? null : v) : Number.isFinite(v) ? String(v) : null;
  if (Array.isArray(value)) return value.map(one).filter((v): v is string => v !== null);
  const v = one(value);
  return v === null ? [] : [v];
}

/**
 * The `render_options` of the view's column for `field` that carries a `map` (a badge column,
 * hidden or not): where a tag of `tags_color: field` takes its tone from. `undefined` when no
 * column of the view has one.
 */
export function tagColumnOptions(
  field: string | undefined,
  columns: readonly ColumnConfig[] | undefined,
): ColumnConfig["render_options"] | undefined {
  if (!field || !columns) return undefined;
  const col = columns.find(
    (c) =>
      c.field === field &&
      typeof c.render_options?.map === "object" &&
      c.render_options.map !== null,
  );
  return col?.render_options;
}

/**
 * The tags `row`'s card draws, every one of them (the card shows `cards.tags_max_visible`, then
 * "+N"). `columns` is the view's (`describe.view.columns`), read for `render_options.map` only
 * under `tags_color: field`.
 */
export function useCardTags(
  value: unknown,
  opts: KanbanOptions,
  schema: SchemaDoc,
  columns: readonly ColumnConfig[] | undefined,
): CardTag[] {
  const field = opts.card.tags_field;
  const def = field ? schema.fields[field] : undefined;
  const isLookup = lookupOf(def) !== undefined;
  // A lookup's tags read as its labels, coloured or not; the batch around the board answers.
  const lookups = useLookupRows(isLookup ? def : undefined, field ? value : undefined, field);
  if (!field) return [];
  const colored = opts.card.tags_color === "field";
  const { lookup } = lookups;
  if (lookup) {
    return lookups.keys.map((key) => {
      const target = lookups.row(key);
      const color = colored ? lookupColor(target, lookup) : undefined;
      const tone = isTone(color) ? color : null;
      return {
        key,
        label: lookupLabel(target, lookup) ?? key,
        tone,
        color: tone ? undefined : color,
      };
    });
  }
  const badge = colored ? tagColumnOptions(field, columns) : undefined;
  return cardTagValues(value).map((key) => ({
    key,
    label: key,
    tone: badge ? badgeTone(key, badge) : null,
    color: undefined,
  }));
}
