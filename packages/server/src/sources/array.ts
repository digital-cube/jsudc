import {
  type Capabilities,
  compareFieldValues,
  type DistinctResponse,
  distinctOf,
  evaluateFilter,
  type FieldType,
  type FilterNode,
  isRowIdField,
  type ListResponse,
  ROW_ID,
  type Row,
  type SchemaDoc,
  type SortKey,
  UdcError,
} from "@jsudc/core";
import { assertQueryFields, filterFields, notFound } from "./fields.js";
import {
  ALL_FILTER_OPS,
  DEFAULT_PAGE_SIZE,
  type Source,
  type SourceAddField,
  type SourceContext,
  type SourceDistinctRequest,
  type SourceListRequest,
  type SourceMutation,
  type SourceUpdateField,
} from "./source.js";

const isMissing = (v: unknown) => v === null || v === undefined;

/**
 * Two non-missing values of a field of `type`: numbers numerically, dates
 * and datetimes by instant (`+02:00` and `Z` spellings of one moment are
 * equal), bools false first, everything else as text with `localeCompare`.
 * `compareFieldValues` of `@jsudc/core`, under its old name.
 */
export function compareByType(type: FieldType | undefined, a: unknown, b: unknown): number {
  return compareFieldValues(type, a, b);
}

/** `rows` in `sort` order: NULLS LAST both ways, then `__meta.id` ascending, as the SQL source. */
export function sortRows(rows: readonly Row[], sort: readonly SortKey[], schema: SchemaDoc): Row[] {
  const keys = sort.map((k) => ({ ...k, type: schema.fields[k.field]?.type }));
  const byId = (a: Row, b: Row) =>
    a.__meta.id < b.__meta.id ? -1 : a.__meta.id > b.__meta.id ? 1 : 0;
  return [...rows].sort((a, b) => {
    for (const { field, dir, type } of keys) {
      const x = a[field];
      const y = b[field];
      if (isMissing(x) || isMissing(y)) {
        if (isMissing(x) && isMissing(y)) continue;
        return isMissing(x) ? 1 : -1;
      }
      const c = compareByType(type, x, y);
      if (c !== 0) return dir === "desc" ? -c : c;
    }
    return byId(a, b);
  });
}

export interface ArrayQuery {
  filter?: FilterNode | undefined;
  sort?: SortKey[] | undefined;
  offset?: number | undefined;
  limit: number;
  /** Rows placed first, outside filter and sort (the filesystem's `..`); counted and paged. */
  head?: readonly Row[] | undefined;
  /** Without sort keys, keep the array's own order instead of ordering by id. */
  keepOrder?: boolean | undefined;
}

/**
 * Filter (`evaluateFilter`), sort (`sortRows`) and one offset page of
 * `rows`, with the total of what matched (the head included).
 */
export function queryRows(
  rows: readonly Row[],
  schema: SchemaDoc,
  q: ArrayQuery,
): { rows: Row[]; total: number } {
  // `id` in a filter is the row id when the schema stores no such field (as in SQL).
  const byId = isRowIdField(schema, ROW_ID) && filterFields(q.filter).includes(ROW_ID);
  const matched = rows.filter((r) =>
    evaluateFilter(q.filter, byId ? { ...r, [ROW_ID]: r.__meta.id } : r),
  );
  const sorted = q.keepOrder && !q.sort?.length ? matched : sortRows(matched, q.sort ?? [], schema);
  const ordered = [...(q.head ?? []), ...sorted];
  const offset = Math.max(0, q.offset ?? 0);
  return { rows: ordered.slice(offset, offset + q.limit), total: ordered.length };
}

/** What a subclass hands the array core for one `list`. */
export interface ArrayLoad {
  rows: Row[];
  /** The filter to apply in memory; defaults to the request's. */
  filter?: FilterNode | undefined;
  /** Rows placed first, outside filter and sort (the filesystem's `..`). */
  head?: Row[];
  /** Extra fields of the answer (`fetched_at`, `stale`). */
  extra?: Partial<ListResponse>;
}

export const READ_ONLY_ARRAY_CAPABILITIES: Capabilities = {
  mutate: false,
  subscribe: false,
  total_count: true,
  schema_edit: false,
  config_edit: false,
  reindex: false,
  tree_reparent: false,
  source_yaml: false,
  paging: ["offset"],
  distinct: true,
  supported_filter_ops: ALL_FILTER_OPS,
};

/**
 * A source whose rows are an array in memory: subclasses say where the
 * array comes from (`load`), this class filters it with udc-core's
 * `evaluateFilter`, sorts it by schema type and pages it by offset. A cursor
 * is refused (`paging: ["offset"]`), so the UI walks it by offset. Read-only
 * by default: `mutate` and the schema edits answer `unsupported_op`.
 */
export abstract class ArraySource implements Source {
  abstract readonly capabilities: Capabilities;
  protected readonly schema: SchemaDoc;
  protected readonly pageSizeDefault: number;
  /** For error messages: "the memory source", "collection files". */
  protected abstract readonly label: string;

  constructor(opts: { schema: SchemaDoc; pageSizeDefault?: number | undefined }) {
    this.schema = opts.schema;
    this.pageSizeDefault = opts.pageSizeDefault ?? DEFAULT_PAGE_SIZE;
  }

  /** The rows of one `list` (or `read`); `sctx` says who asks, for a subclass that cares. */
  protected abstract load(req: SourceListRequest, sctx?: SourceContext): Promise<ArrayLoad>;

  /** The order of a `list` that asks for none (ties are always broken by id). */
  protected readonly defaultSort: SortKey[] = [];
  /** Without a sort (and no `defaultSort`), serve the rows in the order `load` gave them. */
  protected readonly keepOrder: boolean = false;

  async describe(_sctx?: SourceContext): Promise<SchemaDoc> {
    return this.schema;
  }

  async list(req: SourceListRequest, sctx?: SourceContext): Promise<ListResponse> {
    assertQueryFields(this.schema, req.filter, req.sort);
    if (req.page?.cursor != null) {
      throw new UdcError("unsupported_op", `${this.label} pages by offset only (paging: offset)`);
    }
    const loaded = await this.load(req, sctx);
    const offset = req.page?.offset ?? 0;
    const limit = req.page?.limit ?? this.pageSizeDefault;
    const page = queryRows(loaded.rows, this.schema, {
      filter: "filter" in loaded ? loaded.filter : req.filter,
      sort: req.sort?.length ? req.sort : this.defaultSort,
      offset,
      limit,
      head: loaded.head,
      keepOrder: this.keepOrder,
    });
    return { ...loaded.extra, rows: page.rows, next_cursor: null, total: page.total };
  }

  /**
   * `distinct` over exactly the rows `list` filters (what `load` gives for
   * this filter, the head row left out), in memory (`distinctOf`). The row
   * scope of `sctx` is evaluated on every row as well: the generic layer
   * cannot check values row by row, and a subclass may drop a condition
   * from the filter (the filesystem's `path` selector).
   */
  async distinct(req: SourceDistinctRequest, sctx?: SourceContext): Promise<DistinctResponse> {
    assertQueryFields(this.schema, req.filter, undefined);
    const loaded = await this.load({ filter: req.filter }, sctx);
    const filter = "filter" in loaded ? loaded.filter : req.filter;
    const scope = sctx?.rowScope;
    // `id` in a filter is the row id when the schema stores no such field (as in `list`).
    const byId = isRowIdField(this.schema, ROW_ID);
    const rows = loaded.rows
      .map((r) => (byId ? { ...r, [ROW_ID]: r.__meta.id } : r))
      .filter((r) => evaluateFilter(scope, r));
    return distinctOf(rows, {
      field: req.field,
      type: req.def.type,
      filter,
      search: req.search,
      limit: req.limit,
      counts: req.counts,
    });
  }

  async read(id: string, sctx?: SourceContext): Promise<Row> {
    const { rows } = await this.load({}, sctx);
    const row = rows.find((r) => r.__meta.id === id);
    if (!row) throw notFound(id);
    return row;
  }

  async mutate(_m: SourceMutation, _sctx?: SourceContext): Promise<Row> {
    throw this.readOnly("mutate: false");
  }

  addField(_req: SourceAddField, _sctx?: SourceContext): Promise<SchemaDoc> {
    return Promise.reject(this.readOnly("schema_edit: false"));
  }

  updateField(_req: SourceUpdateField, _sctx?: SourceContext): Promise<SchemaDoc> {
    return Promise.reject(this.readOnly("schema_edit: false"));
  }

  softDeleteField(_field: string, _sctx?: SourceContext): Promise<SchemaDoc> {
    return Promise.reject(this.readOnly("schema_edit: false"));
  }

  protected readOnly(what: string): UdcError {
    return new UdcError("unsupported_op", `${this.label} is read-only (${what})`);
  }
}
