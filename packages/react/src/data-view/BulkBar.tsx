import type { ActionDef, FilterNode } from "@jsudc/core";
import {
  Archive,
  Check,
  Clock,
  Flag,
  FolderInput,
  type LucideIcon,
  Mail,
  MailOpen,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { type BulkActionHandlers, bulkActionEligible } from "../actions/bulk.js";
import { useActionExecutor } from "../actions/executor.js";
import { useConfirmDialog } from "../actions/useConfirmDialog.js";
import { useI18n } from "../i18n/i18n.js";
import {
  bareIconName,
  type IconRegistry,
  registeredIcon,
  useIconRegistry,
} from "../icons/registry.js";
import { FALLBACK_ICON, resolveIcon } from "../icons/resolve.js";
import { cn } from "../lib/utils.js";
import type { RowSelection } from "../rows/useRowSelection.js";
import { useUiKit } from "../ui-kit/context.js";
import type { ButtonVariant } from "../ui-kit/types.js";

export interface BulkBarProps {
  collection: string;
  /** The collection's i18n section (`TBL_<COLLECTION>`). */
  section: string;
  /** `view.bulk_actions`; none: the bar only counts and clears. */
  defs: readonly ActionDef[];
  selection: RowSelection;
  /** The list's filter, composed: what "all that match" sends. */
  filter: FilterNode | undefined;
  /** More rows match than are loaded: "select all that match" is worth offering. */
  moreThanLoaded: boolean;
  /** The list's total; `null` when the source does not count. */
  total: number | null;
  /** The view's own handlers (`UdcDataView actions`), before the provider's. */
  handlers?: BulkActionHandlers | undefined;
  /**
   * `false`: "select all that match" is not offered, and a short hint says
   * why. `UdcDataView` sets it while the source answers the search (0.5.0):
   * `mutate_many` by filter cannot carry the search text, so it could not
   * name the same set. Default `true`.
   */
  allMatching?: boolean | undefined;
  /** Classes laid over the bar's own (the data view's outside toolbar draws it as a card). */
  className?: string | undefined;
}

const VARIANT: Record<NonNullable<ActionDef["variant"]>, ButtonVariant> = {
  default: "primary",
  outline: "outline",
  destructive: "danger",
};

/** The icons a mailbox's bulk actions name most, beyond the bundled `LUCIDE_ICONS`. */
const ACTION_ICONS: Readonly<Record<string, LucideIcon>> = {
  archive: Archive,
  check: Check,
  clock: Clock,
  flag: Flag,
  "folder-input": FolderInput,
  mail: Mail,
  "mail-open": MailOpen,
  star: Star,
  tag: Tag,
  "trash-2": Trash2,
};

/**
 * A def's `icon` (`lucide:<name>` or a bare name), or none when the name is not known: the
 * host's registered icon of that name (`icons`, from `useIconRegistry()`: `UdcProvider
 * icons`) first, then the built-in ones.
 */
export function actionIcon(name: string | undefined, icons?: IconRegistry): LucideIcon | null {
  if (!name) return null;
  const registered = registeredIcon(icons, name);
  if (registered) return registered;
  const bare = bareIconName(name);
  const own = ACTION_ICONS[bare];
  if (own) return own;
  const icon = resolveIcon(`lucide:${bare}`);
  return icon === FALLBACK_ICON ? null : icon;
}

/**
 * The bar over the list while rows are selected: the count (or "all
 * matching"), the offer to select every row that matches, one button per
 * `view.bulk_actions` entry, and a clear button. Runs an action through the
 * host's handler for its `kind`, else on the server (`planBulkAction`).
 */
export function BulkBar({
  collection,
  section,
  defs,
  selection,
  filter,
  moreThanLoaded,
  total,
  handlers,
  allMatching = true,
  className,
}: BulkBarProps) {
  const { Button, Spinner, useToast } = useUiKit();
  const { toast } = useToast();
  const { t, tMaybe, intlLocale } = useI18n();
  const icons = useIconRegistry();
  const { confirm, dialog } = useConfirmDialog();
  // The executor runs it: the host's handler, else the server; asks through the kit's dialog,
  // reports through its toast.
  const executor = useActionExecutor({
    collection,
    section,
    t,
    tMaybe,
    intlLocale,
    handlers,
    confirm,
    notify: toast,
  });
  const running = executor.running?.kind ?? null;
  const fmt = (n: number) => new Intl.NumberFormat(intlLocale).format(n);
  const labelOf = executor.label;

  const { count, mode } = selection;
  const countText =
    mode === "ids"
      ? t("APP", "SELECTED_COUNT", { count: fmt(count ?? 0) })
      : count === null
        ? t("APP", "SELECTED_ALL_MATCHING")
        : t("APP", "SELECTED_ALL_COUNT", { count: fmt(count) });
  // M9: a selection the host controls by id cannot be "every row that matches": no offer, no hint.
  const couldOfferAll =
    mode === "ids" &&
    selection.pageState === "all" &&
    moreThanLoaded &&
    selection.canSelectAllMatching !== false;
  const offerAll = couldOfferAll && allMatching;

  const run = (def: ActionDef) => void executor.runBulk(def, selection, filter);

  return (
    <>
      <div
        role="toolbar"
        aria-label={t("APP", "BULK_ACTIONS")}
        data-testid="bulk-bar"
        data-mode={mode}
        className={cn(
          "udc-bulk-bar udc:flex udc:flex-wrap udc:items-center udc:gap-2 udc:border-b udc:border-border udc:bg-selected udc:px-3 udc:py-1.5 udc:text-[13px]",
          className,
        )}
      >
        <span
          data-testid="bulk-count"
          data-count={count ?? undefined}
          aria-live="polite"
          className="udc:font-medium udc:tabular-nums"
        >
          {countText}
        </span>
        {offerAll ? (
          <Button
            size="sm"
            variant="ghost"
            data-testid="select-all-matching"
            className="udc:text-primary"
            onClick={selection.selectAllMatching}
          >
            {total === null
              ? t("APP", "SELECT_ALL_MATCHING")
              : t("APP", "SELECT_ALL_MATCHING_COUNT", { count: fmt(total) })}
          </Button>
        ) : couldOfferAll ? (
          <span data-testid="select-all-matching-off" className="udc:text-muted-foreground">
            {t("APP", "SELECT_ALL_MATCHING_SEARCH")}
          </span>
        ) : null}
        <div className="udc:ml-auto udc:flex udc:flex-wrap udc:items-center udc:gap-1.5">
          {defs.map((def) => {
            const label = labelOf(def);
            const eligible = bulkActionEligible(def, selection);
            const Icon = actionIcon(def.icon, icons);
            return (
              <span key={def.kind} title={eligible ? undefined : t("APP", "BULK_NOT_ELIGIBLE")}>
                <Button
                  size="sm"
                  variant={
                    def.variant
                      ? VARIANT[def.variant]
                      : def.kind === "delete"
                        ? "danger"
                        : "outline"
                  }
                  data-testid={`bulk-action-${def.kind}`}
                  disabled={!eligible || running !== null}
                  onClick={() => run(def)}
                >
                  {running === def.kind ? <Spinner /> : Icon ? <Icon /> : null}
                  {label}
                </Button>
              </span>
            );
          })}
          <Button
            size="icon-sm"
            variant="ghost"
            data-testid="bulk-clear"
            aria-label={t("APP", "SELECTION_CLEAR")}
            onClick={selection.clear}
          >
            <X />
          </Button>
        </div>
      </div>
      {dialog}
    </>
  );
}
