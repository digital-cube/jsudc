// The icon a row action is drawn with (0.5.0; its own module since 0.8.1, so the runner and the
// renderer answer "has an icon" alike): a known `icon` (the host's registered icons first,
// `UdcProvider icons`), else the bin for the kind `delete`.
import type { ActionDef } from "@jsudc/core";
import { Trash2 } from "lucide-react";
import { actionIcon } from "../data-view/BulkBar.js";
import type { IconRegistry } from "../icons/registry.js";

/** `icons`: the host's, from `useIconRegistry()`; without them only the built-in names are known. */
export function rowActionIcon(def: ActionDef, icons?: IconRegistry) {
  return actionIcon(def.icon, icons) ?? (def.kind === "delete" ? Trash2 : null);
}

/** Does `def` draw as an icon button? What `splitRowActions` is given as `hasIcon`. */
export function rowActionHasIcon(def: ActionDef, icons?: IconRegistry): boolean {
  return rowActionIcon(def, icons) !== null;
}
