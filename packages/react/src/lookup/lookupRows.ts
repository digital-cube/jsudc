// The labels of a lookup value, without the chip that draws them (React Native 2/19).
import { type FieldDef, type LookupDef, lookupOf, type Row } from "@jsudc/core";
import { lookupLabel } from "./label.js";
import { batchCovers, useLookupBatchContext } from "./lookupBatch.js";
import { useUdcLookup, valueKeys } from "./useUdcLookup.js";

/**
 * The labels of a lookup value, from the batch around (`UdcLookupBatch`) or,
 * outside one, from a `useUdcLookup` of its own. `field` names the batch
 * entry. A key not (yet) resolved maps to `undefined`.
 * @experimental
 */
export function useLookupRows(
  def: FieldDef | undefined,
  value: unknown,
  field?: string,
): { lookup: LookupDef | undefined; keys: string[]; row: (key: string) => Row | undefined } {
  const lookup = lookupOf(def);
  const keys = valueKeys([value]);
  const batch = useLookupBatchContext();
  const fromBatch = lookup ? batchCovers(batch, field, lookup, keys) : undefined;
  const own = useUdcLookup(lookup ?? { collection: "", label_field: "" }, keys, {
    enabled: lookup !== undefined && fromBatch === undefined,
  });
  const res = fromBatch ?? own;
  return { lookup, keys, row: (key) => res.row(key) };
}

/** The labels of a lookup value as strings, the bare key where no label is known. @experimental */
export function useLookupLabels(
  def: FieldDef | undefined,
  value: unknown,
  field?: string,
): string[] {
  const { lookup, keys, row } = useLookupRows(def, value, field);
  if (!lookup) return keys;
  return keys.map((k) => lookupLabel(row(k), lookup) ?? k);
}
