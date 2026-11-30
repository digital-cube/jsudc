// What runs a row action (0.5.0): the action executor (`useActionExecutor`, shared with
// `BulkBar` and a native host) on one row, with the kit's dialog as its `confirm` and the
// kit's toast as its `notify`.
import type { ActionDef, Capabilities } from "@jsudc/core";
import { type ReactNode, useCallback } from "react";
import { actionIcon } from "../data-view/BulkBar.js";
import { useI18n } from "../i18n/i18n.js";
import { useIconRegistry } from "../icons/registry.js";
import type { RowSelection } from "../rows/useRowSelection.js";
import { useUiKit } from "../ui-kit/context.js";
import type { BulkActionHandlers } from "./bulk.js";
import { useRowActions } from "./executor.js";
import type { RowActions, RowActionsDisplay } from "./row.js";
import { useConfirmDialog } from "./useConfirmDialog.js";

export interface UseRowActionRunnerOptions {
  collection: string;
  /** The collection's i18n section (`TBL_<COLLECTION>`). */
  section: string;
  /** What the view declares (`rowActionDefs(view)`); empty: no row actions. */
  defs: readonly ActionDef[];
  display: RowActionsDisplay;
  /** The most buttons of the `hover` bar (`rowActionsMax(view)`); default 4. */
  max?: number | undefined;
  capabilities: Pick<Capabilities, "mutate" | "mutate_many"> | undefined;
  /** The view's own handlers (`UdcDataView actions`), before the provider's. */
  handlers?: BulkActionHandlers | undefined;
  /** The view's selection, when it selects: a deleted row leaves it, a handler may clear it. */
  selection?: RowSelection | undefined;
}

/** Whether the web draws an icon of `name`: the host's registered icons, then the built-in ones. */
export function useWebHasIcon(): (name: string) => boolean {
  const icons = useIconRegistry();
  return useCallback((name: string) => actionIcon(name, icons) !== null, [icons]);
}

/**
 * The `RowActions` a data view hands its renderer (`undefined` when the view
 * declares none) and the confirmation dialog to mount beside it.
 */
export function useRowActionRunner(opts: UseRowActionRunnerOptions): {
  rowActions: RowActions | undefined;
  dialog: ReactNode;
} {
  const { useToast } = useUiKit();
  const { toast } = useToast();
  const { t, tMaybe, intlLocale } = useI18n();
  const hasIcon = useWebHasIcon();
  const { confirm, dialog } = useConfirmDialog();
  const rowActions = useRowActions({
    ...opts,
    t,
    tMaybe,
    intlLocale,
    hasIcon,
    confirm,
    notify: toast,
  });
  return { rowActions, dialog: opts.defs.length === 0 ? null : dialog };
}
