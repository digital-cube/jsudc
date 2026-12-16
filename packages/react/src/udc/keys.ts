import type { FilterNode, SortKey } from "@jsudc/core";

export type PagingMode = "infinite" | "pages";

export interface ListKeyParams {
  filter: FilterNode | undefined;
  sort: SortKey[];
  limit: number;
  /**
   * `all`: every row up to `limit`, fetched page by page into one list (`useUdcAllRows`);
   * `count`: one page of `limit` rows asked for its `total` (the data view's `countUnfiltered`).
   */
  mode: PagingMode | "all" | "count";
  page?: number;
  /** The text sent as `ListRequest.search` (a source that answers search); absent otherwise. */
  search?: string;
}

/** What one `useUdcFieldValues` query is keyed by, besides the collection. */
export interface FieldValuesKeyParams {
  field: string;
  filter: FilterNode | undefined;
  limit?: number;
  counts?: boolean;
  /** The search over the values, trimmed; absent when blank. */
  search?: string;
}

/** Every query this app makes sits under `["udc", ...]`. */
export const udcKeys = {
  all: ["udc"] as const,
  collections: () => ["udc", "collections"] as const,
  describe: (collection: string) => ["udc", "describe", collection] as const,
  source: (collection: string) => ["udc", "source", collection] as const,
  lists: (collection: string) => ["udc", "list", collection] as const,
  list: (collection: string, params: ListKeyParams) => ["udc", "list", collection, params] as const,
  lookups: (collection: string) => ["udc", "lookup", collection] as const,
  /**
   * Every `distinct` of a collection (`useUdcFieldValues`): invalidated
   * wherever its lists are. Not under `lists`: the list caches' optimistic
   * patches would read these answers as pages of rows.
   */
  fieldValues: (collection: string) => ["udc", "field-values", collection] as const,
  /** One `distinct`: the collection, the field and what narrows it. */
  fieldValuesOf: (collection: string, params: FieldValuesKeyParams) =>
    ["udc", "field-values", collection, params] as const,
  /** One lookup batch: the target collection, its sorted keys, and the key field when not `id`. */
  lookup: (collection: string, sortedKeys: readonly string[], keyField = "id") =>
    keyField === "id"
      ? (["udc", "lookup", collection, sortedKeys] as const)
      : (["udc", "lookup", collection, sortedKeys, keyField] as const),
  /** The options of a lookup picker (a chip, the inline editor): target, label field, search. */
  lookupOptions: (collection: string, labelField: string, search: string) =>
    ["udc", "lookup-options", collection, labelField, search] as const,
};
