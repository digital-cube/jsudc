import type { ReactNode } from "react";
import { type LookupBatch, LookupBatchContext } from "./lookupBatch.js";

export {
  type BatchEntry,
  batchCovers,
  keyString,
  type LookupBatch,
  useLookupBatch,
  useLookupBatchContext,
} from "./lookupBatch.js";

export function UdcLookupBatch({ value, children }: { value: LookupBatch; children?: ReactNode }) {
  return <LookupBatchContext.Provider value={value}>{children}</LookupBatchContext.Provider>;
}
