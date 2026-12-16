import {
  type DistinctResponse,
  type FilterNode,
  isUdcError,
  type LookupDef,
  lookupOf,
  type Row,
  supportsDistinct,
} from "@jsudc/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { lookupColor, lookupLabel } from "../lookup/label.js";
import { useUdcLookup } from "../lookup/useUdcLookup.js";
import { useUdcChanges } from "./changes.js";
import { useUdcClient } from "./client.js";
import { listPollInterval, searchPart, useUdcDescribe } from "./hooks.js";
import { type FieldValuesKeyParams, udcKeys } from "./keys.js";

export interface UseUdcFieldValuesArgs {
  collection: string;
  field: string;
  /** Only the rows this matches contribute values (the caller's row scope always applies). */
  filter?: FilterNode | undefined;
  /** Narrows the values by text, case-insensitively (text-like fields only). Blank: none. */
  search?: string | undefined;
  /** At most this many values (the server's default 200, at most 1000); more sets `truncated`. */
  limit?: number | undefined;
  /** Ask for `count` per value and `nullCount`. */
  counts?: boolean | undefined;
  /** `false`: nothing is asked (a closed chip). */
  enabled?: boolean | undefined;
}

/** One value found in the field. */
export interface UdcFieldValue {
  /** As stored: what `{ field, op: "eq", value }` (an array field: `op: "in"`) selects again. */
  value: unknown;
  /** With `counts`: how many matching rows hold it. */
  count?: number;
  /** A lookup field: the target row's `label_field`, resolved as a cell resolves it (once loaded). */
  label?: string;
  /** A lookup field: the target row's `color_field` value (a named palette colour). */
  color?: string;
  /** A lookup field: the target row itself, once loaded. */
  row?: Row;
}

export interface UdcFieldValuesResult {
  /** In the field's own order; `null` is never one of them (see `hasNull`). */
  values: UdcFieldValue[];
  /** More values exist than `limit`: these are the first ones. */
  truncated: boolean;
  /** A matching row has no value: what `is_null` selects (an "empty" chip option). */
  hasNull: boolean;
  /** With `counts`: how many matching rows have no value; `null` otherwise. */
  nullCount: number | null;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  /**
   * Whether the collection answers `distinct` (`capabilities.distinct`):
   * `false` means nothing was asked, so a host falls back (reads the rows,
   * or shows a free-text chip). `undefined` while `describe` loads.
   */
  supported: boolean | undefined;
  refetch: () => Promise<unknown>;
}

const NO_VALUES: DistinctResponse = { values: [], has_null: false, truncated: false };

/**
 * The values found in one field of a collection, for a filter chip ("Any"
 * plus every value): one `distinct` call, cached by TanStack Query under
 * `udcKeys.fieldValues(collection)` and refetched with the collection's
 * lists (a mutation, the change feed). For a lookup field each value comes
 * with its `label` (and `color`), resolved through the same lookup batch the
 * cells use. A source that cannot answer leaves `supported: false` and asks
 * nothing.
 */
export function useUdcFieldValues(args: UseUdcFieldValuesArgs): UdcFieldValuesResult {
  const client = useUdcClient();
  const { collection, field, filter, limit } = args;
  const wanted = (args.enabled ?? true) && collection !== "" && field !== "";
  const describe = useUdcDescribe(collection, { enabled: wanted });
  const capabilities = describe.data?.capabilities;
  const supported = describe.data ? supportsDistinct(capabilities) : undefined;
  const enabled = wanted && supported === true;
  const feed = useUdcChanges(collection, undefined, { capabilities, enabled });

  const searched = searchPart(args.search);
  const counts = args.counts === true;
  const params: FieldValuesKeyParams = {
    field,
    filter,
    ...(limit === undefined ? {} : { limit }),
    ...(counts ? { counts } : {}),
    ...searched,
  };
  const query = useQuery({
    queryKey: udcKeys.fieldValuesOf(collection, params),
    queryFn: ({ signal }) =>
      client.distinct(
        {
          collection,
          field,
          ...(filter === undefined ? {} : { filter }),
          ...(limit === undefined ? {} : { limit }),
          ...(counts ? { counts } : {}),
          ...searched,
        },
        { signal },
      ),
    placeholderData: keepPreviousData,
    enabled,
    refetchInterval: listPollInterval(feed, undefined),
  });

  const data = query.data ?? NO_VALUES;
  const lookup: LookupDef | undefined = lookupOf(describe.data?.schema.fields[field]);
  const keys = useMemo(() => data.values.map((v) => v.value), [data]);
  const lookups = useUdcLookup(lookup ?? "", keys, { enabled: enabled && lookup !== undefined });

  const values = useMemo<UdcFieldValue[]>(
    () =>
      data.values.map((v) => {
        const out: UdcFieldValue =
          v.count === undefined ? { value: v.value } : { value: v.value, count: v.count };
        if (!lookup) return out;
        const row = lookups.row(v.value);
        if (!row) return out;
        const label = lookupLabel(row, lookup);
        const color = lookupColor(row, lookup);
        return {
          ...out,
          row,
          ...(label === undefined ? {} : { label }),
          ...(color === undefined ? {} : { color }),
        };
      }),
    [data, lookup, lookups],
  );

  // A server that refuses the action after all (a source that lost it) reads as unsupported.
  const refused = isUdcError(query.error) && query.error.code === "unsupported_op";
  return {
    values,
    truncated: data.truncated,
    hasNull: data.has_null,
    nullCount: data.null_count ?? null,
    isLoading: (wanted && describe.isLoading) || query.isLoading,
    isFetching: describe.isFetching || query.isFetching,
    error: describe.error ?? query.error,
    supported: refused ? false : supported,
    refetch: () => query.refetch(),
  };
}
