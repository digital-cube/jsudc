// The quick filters' words and drafts without a component: what an applied chip says, how a
// range draft reads as numbers, and which view columns the sort sheet offers.
import type { ColumnConfig, FilterChipConfig, SchemaDoc, SortKey } from "@jsudc/core";
import { type ChipState, type ChipValue, columnSortable, isEmptyChip } from "@jsudc/react/headless";

/**
 * What an applied chip says after its label, as the web's chip trigger: `Beograd`,
 * `Beograd +2`, `100–200`, `≥ 100`, `≤ 200`, `Yes` / `No`; `null` when the chip is not set.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function chipSummary(
  value: ChipValue | undefined,
  fmt: (n: number) => string,
  yesNo: { yes: string; no: string },
): string | null {
  if (!value || isEmptyChip(value)) return null;
  if (value.kind === "select") {
    const [first] = value.values;
    return value.values.length === 1 ? (first ?? "") : `${first} +${value.values.length - 1}`;
  }
  if (value.kind === "range") {
    if (value.min !== null && value.max !== null) return `${fmt(value.min)}–${fmt(value.max)}`;
    return value.min !== null ? `≥ ${fmt(value.min)}` : `≤ ${fmt(value.max ?? 0)}`;
  }
  return value.value ? yesNo.yes : yesNo.no;
}

/** The chips that are set, in the view's order, each with its config. */
export function appliedChips(
  configs: readonly FilterChipConfig[],
  state: ChipState,
): { cfg: FilterChipConfig; value: ChipValue }[] {
  const out: { cfg: FilterChipConfig; value: ChipValue }[] = [];
  for (const cfg of configs) {
    const v = state[cfg.field];
    if (v && v.kind === cfg.kind && !isEmptyChip(v)) out.push({ cfg, value: v });
  }
  return out;
}

/** `state` with `field` set to `v`, or without it when `v` is `null` or empty. */
export function withChip(state: ChipState, field: string, v: ChipValue | null): ChipState {
  const next = { ...state };
  if (v === null || isEmptyChip(v)) delete next[field];
  else next[field] = v;
  return next;
}

/** A number field's text as a range bound: `null` for blank or not a number. */
export function boundOf(text: string): number | null {
  const s = text.trim().replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** A select chip's options as the web lists them (strings), filtered by a needle. */
export function selectOptions(cfg: FilterChipConfig, needle = ""): string[] {
  const all = (cfg.options ?? []).map(String);
  const n = needle.trim().toLocaleLowerCase();
  return n ? all.filter((o) => o.toLocaleLowerCase().includes(n)) : all;
}

/**
 * The columns the sort sheet lists: the view's columns a header would offer a sort on
 * (`columnSortable`: in the schema, not json, taken by the source, not `sortable: false`).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function sortableColumns(
  columns: readonly ColumnConfig[],
  schema: Pick<SchemaDoc, "fields"> | undefined,
  sortable: ReadonlySet<string> | null,
): ColumnConfig[] {
  if (!schema) return [];
  return columns.filter((c) => columnSortable(c, schema.fields[c.field], sortable));
}

/** The sort chip's words: the first key with its arrow, `+n` for the others; `null` unsorted. */
export function sortSummary(
  sort: readonly SortKey[],
  label: (field: string) => string,
): string | null {
  const [first] = sort;
  if (!first) return null;
  const arrow = (first.dir ?? "asc") === "desc" ? "↓" : "↑";
  return `${label(first.field)} ${arrow}${sort.length > 1 ? ` +${sort.length - 1}` : ""}`;
}
