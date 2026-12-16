import { z } from "zod";
import { UdcError } from "./envelope.js";
import { evaluateFilter } from "./evaluate.js";
import { type FilterNode, FilterNodeSchema } from "./filter.js";
import type { FieldDef, FieldType } from "./schema.js";

/*
 * `distinct`: the values found in one field of a collection, under a filter
 * and the caller's row scope, as a filter chip lists them ("Any" + every
 * value). Each value is one a filter can select again: `{field, op: "eq",
 * value}` matches it (on an array field, `{op: "in", value: [value]}`), and
 * `has_null` says whether `is_null` would match a row.
 */

/** How many values a `distinct` answers when the request names no `limit`. */
export const DEFAULT_DISTINCT_LIMIT = 200;
/** The most values one `distinct` may ask for. */
export const MAX_DISTINCT_LIMIT = 1000;

/**
 * The types with no sensible distinct: a document (`json`), long text
 * (`text`), a picture (`image`). `distinct` on them is a `validation_error`.
 */
export const DISTINCT_REFUSED_TYPES = [
  "json",
  "text",
  "image",
] as const satisfies readonly FieldType[];

/** The types whose values a `distinct` `search` narrows (by text); any other refuses `search`. */
export const DISTINCT_SEARCH_TYPES = [
  "string",
  "enum",
  "relation",
  "string_array",
] as const satisfies readonly FieldType[];

/** Array fields: their elements are the values, each counted once per row. */
const ARRAY_TYPES: ReadonlySet<FieldType> = new Set(["string_array", "lookup_array"]);

export function isDistinctArrayType(type: FieldType | undefined): boolean {
  return type !== undefined && ARRAY_TYPES.has(type);
}

export const DistinctRequestSchema = z.object({
  collection: z.string().min(1),
  /** A live field of the collection's schema that the source lets a client filter by. */
  field: z.string().min(1),
  /** Only the rows this matches contribute values (ANDed with the row scope, as in `list`). */
  filter: FilterNodeSchema.optional(),
  /**
   * Narrows the values (not the rows) to those whose text contains this,
   * case-insensitively. Only for `DISTINCT_SEARCH_TYPES`; blank is ignored.
   */
  search: z.string().optional(),
  /** At most this many values (default `DEFAULT_DISTINCT_LIMIT`); more sets `truncated`. */
  limit: z.number().int().min(1).max(MAX_DISTINCT_LIMIT).optional(),
  /** `true`: each value carries `count`, the rows holding it, and the answer `null_count`. */
  counts: z.boolean().optional(),
});

export type DistinctRequest = z.infer<typeof DistinctRequestSchema>;

export const DistinctValueSchema = z.object({
  /** As stored: a number for a number field, an ISO string for a date, a key for a lookup. Never `null`. */
  value: z.unknown(),
  /** With `counts: true`: how many matching rows hold it. */
  count: z.number().int().min(0).optional(),
});

export type DistinctValue = z.infer<typeof DistinctValueSchema>;

export const DistinctResponseSchema = z.object({
  /** In the field's own order (numbers as numbers, dates by instant, text in the source's text order). */
  values: z.array(DistinctValueSchema),
  /**
   * A matching row has no value for the field: what `is_null` would select.
   * Not in `values`. Always `false` under a `search` (a missing value has no text).
   */
  has_null: z.boolean(),
  /** With `counts: true`: how many matching rows have no value. */
  null_count: z.number().int().min(0).optional(),
  /** More distinct values exist than `limit`: `values` holds the first ones in order. */
  truncated: z.boolean(),
});

export type DistinctResponse = z.infer<typeof DistinctResponseSchema>;

/**
 * Whether a collection answers `distinct` (`capabilities.distinct`). A
 * server older than the action says nothing: `false`.
 */
export function supportsDistinct(capabilities: { distinct?: unknown } | null | undefined): boolean {
  return capabilities?.distinct === true;
}

/**
 * Why `distinct` cannot be asked of a field of this definition, or `null`
 * when it can: no live field, a type in `DISTINCT_REFUSED_TYPES`, or a
 * `search` on a type outside `DISTINCT_SEARCH_TYPES`. The server answers the
 * reason as a `validation_error`.
 */
export function distinctProblem(
  field: string,
  def: FieldDef | undefined,
  opts: { search?: string | undefined } = {},
): string | null {
  if (!def || def.deleted) return `unknown field in distinct: ${JSON.stringify(field)}`;
  if ((DISTINCT_REFUSED_TYPES as readonly string[]).includes(def.type)) {
    return `distinct is not supported on the ${def.type} field ${field}`;
  }
  if (distinctSearch(opts.search) !== undefined) {
    if (!(DISTINCT_SEARCH_TYPES as readonly string[]).includes(def.type)) {
      return `distinct search is not supported on the ${def.type} field ${field} (only ${DISTINCT_SEARCH_TYPES.join(", ")})`;
    }
  }
  return null;
}

/** `distinctProblem` as the `validation_error` the server answers; nothing when the field is fine. */
export function assertDistinctField(
  field: string,
  def: FieldDef | undefined,
  opts: { search?: string | undefined } = {},
): asserts def is FieldDef {
  const problem = distinctProblem(field, def, opts);
  if (problem !== null) {
    throw new UdcError("validation_error", problem, { field, where: "distinct" });
  }
}

/** The search text of a `distinct`, trimmed; `undefined` when absent or blank. */
export function distinctSearch(search: string | undefined): string | undefined {
  const text = search?.trim();
  return text ? text : undefined;
}

/** The `limit` of a `distinct`: the request's, else the default. */
export function distinctLimit(limit: number | undefined): number {
  return limit ?? DEFAULT_DISTINCT_LIMIT;
}

// --- order ------------------------------------------------------------------------------------

const NUMBER_TYPES: ReadonlySet<FieldType> = new Set(["integer", "decimal", "year", "rating"]);
const INSTANT_TYPES: ReadonlySet<FieldType> = new Set(["date", "datetime"]);

const isMissing = (v: unknown): v is null | undefined => v === null || v === undefined;

function asNumber(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : Number.NaN;
}

function asInstant(v: unknown): number {
  return typeof v === "number" ? v : Date.parse(String(v));
}

function byNumber(x: number, y: number): number {
  // An unparseable value sorts after every parseable one, as a NULL would.
  if (Number.isNaN(x) || Number.isNaN(y)) return Number.isNaN(x) ? (Number.isNaN(y) ? 0 : 1) : -1;
  return x - y;
}

const textOf = (v: unknown): string =>
  typeof v === "string" ? v : typeof v === "object" ? JSON.stringify(v) : String(v);

/**
 * Two non-missing values of a field of `type`: numbers numerically, dates
 * and datetimes by instant (`+02:00` and `Z` spellings of one moment are
 * equal), bools false first, everything else as text with `localeCompare`.
 * The order an in-memory source sorts and lists distinct values in.
 */
export function compareFieldValues(type: FieldType | undefined, a: unknown, b: unknown): number {
  if (type && NUMBER_TYPES.has(type)) return byNumber(asNumber(a), asNumber(b));
  if (type && INSTANT_TYPES.has(type)) return byNumber(asInstant(a), asInstant(b));
  if (type === "bool" || (typeof a === "boolean" && typeof b === "boolean")) {
    return Number(a === true) - Number(b === true);
  }
  if (typeof a === "number" && typeof b === "number") return a - b;
  return textOf(a).localeCompare(textOf(b));
}

/**
 * The identity of a value within a field of `type`, as a filter compares
 * it: `1` and `1.0` are one number, two spellings of an instant one
 * datetime, `7` and `"7"` one key of a lookup.
 */
function valueKey(type: FieldType | undefined, v: unknown): string {
  if (type && NUMBER_TYPES.has(type)) {
    const n = asNumber(v);
    if (!Number.isNaN(n)) return `n:${n}`;
  } else if (type && INSTANT_TYPES.has(type)) {
    const t = asInstant(v);
    if (!Number.isNaN(t)) return `t:${t}`;
  } else if (typeof v === "boolean") {
    return `b:${v}`;
  }
  return `s:${textOf(v)}`;
}

// --- in memory --------------------------------------------------------------------------------

/** What `distinctOf` computes, besides the rows. */
export interface DistinctOptions {
  field: string;
  /** The field's type (`schema.fields[field].type`); decides the order and whether elements are values. */
  type: FieldType | undefined;
  /** Only the rows this matches (`evaluateFilter`); absent: every row. */
  filter?: FilterNode | null | undefined;
  search?: string | undefined;
  limit?: number | undefined;
  counts?: boolean | undefined;
}

/**
 * `distinct` over rows in memory: what an array-backed source answers (the
 * rows are those its `list` would serve, the row scope already applied).
 * Values in `compareFieldValues` order, ties by code point, `null` reported
 * as `has_null` only, `limit` of them with `truncated` when there were more.
 * An array field contributes each of its non-null elements, once per row.
 */
export function distinctOf(
  rows: Iterable<Record<string, unknown>>,
  opts: DistinctOptions,
): DistinctResponse {
  const { field, type } = opts;
  const array = isDistinctArrayType(type);
  const elementType: FieldType | undefined =
    type === "string_array" ? "string" : array ? undefined : type;
  const search = distinctSearch(opts.search)?.toLowerCase();
  const limit = distinctLimit(opts.limit);
  const groups = new Map<string, { value: unknown; count: number }>();
  let nulls = 0;
  for (const row of rows) {
    if (!evaluateFilter(opts.filter, row)) continue;
    const v = row[field];
    if (isMissing(v)) {
      // A missing value has no text: a search never matches it.
      if (search === undefined) nulls += 1;
      continue;
    }
    const items = array ? (Array.isArray(v) ? v : []) : [v];
    const seen = new Set<string>();
    for (const item of items) {
      if (isMissing(item)) continue;
      if (search !== undefined && !textOf(item).toLowerCase().includes(search)) continue;
      const key = valueKey(elementType, item);
      if (seen.has(key)) continue;
      seen.add(key);
      const group = groups.get(key);
      if (group) group.count += 1;
      else groups.set(key, { value: item, count: 1 });
    }
  }
  const sorted = [...groups.values()].sort((a, b) => {
    const c = compareFieldValues(elementType, a.value, b.value);
    if (c !== 0) return c;
    const x = textOf(a.value);
    const y = textOf(b.value);
    return x < y ? -1 : x > y ? 1 : 0;
  });
  const values = sorted
    .slice(0, limit)
    .map((g) => (opts.counts ? { value: g.value, count: g.count } : { value: g.value }));
  return {
    values,
    has_null: nulls > 0,
    ...(opts.counts ? { null_count: nulls } : {}),
    truncated: sorted.length > limit,
  };
}
