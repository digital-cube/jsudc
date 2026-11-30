import type { FilterChipConfig } from "@jsudc/core";
import { humanize } from "../lib/storage.js";

/**
 * A chip's label when the host gives none: its `label`, else the field humanized.
 * @experimental
 */
export function defaultChipLabel(cfg: FilterChipConfig): string {
  return cfg.label ?? humanize(cfg.field);
}
