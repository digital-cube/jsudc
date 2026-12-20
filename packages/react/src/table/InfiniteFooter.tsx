import type { CSSProperties } from "react";
import type { UdcDataViewFooterPlacement } from "../data-view/chrome.js";
import { useDataViewCountNode } from "../data-view/countContext.js";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useUiKit } from "../ui-kit/context.js";
import { INFINITE_FOOTER_INLINE, INFINITE_FOOTER_PINNED } from "./pagerTokens.js";

/**
 * Infinite mode's last line, the table's and the cards': "Loading more…" while a next page
 * loads, nothing while one is still to come, then "All N rows loaded" (or the host's
 * `renderCount`, L7). O2 (0.23.0): `inline` is the last thing inside the scrolling list, as
 * before; `pinned` is a bar under it, where the pager stands, with the pager's box (its top
 * line, ground and 2.75rem row), so it is always in view and keeps its height whatever it says.
 * P1 (0.24.0): `after-rows` is drawn as `pinned` (the renderer places it right under the rows).
 */
export function InfiniteFooter({
  placement,
  loading,
  more,
  total,
  className,
  style,
}: {
  placement: UdcDataViewFooterPlacement;
  /** A next page is loading. */
  loading: boolean;
  /** A next page is still to come. */
  more: boolean;
  /** The rows of the list, for "All N rows loaded". */
  total: number;
  className?: string | undefined;
  style?: CSSProperties | undefined;
}) {
  const { Spinner } = useUiKit();
  const { t, intlLocale } = useI18n();
  // L7: the host's `renderCount`, in place of the count text.
  const hostCount = useDataViewCountNode();
  const pinned = placement !== "inline";
  return (
    <div
      data-testid="infinite-footer"
      data-part="infinite-footer"
      data-placement={placement}
      className={cn(
        "udc:flex udc:items-center udc:justify-center udc:gap-2 udc:text-xs",
        // O3: its height, padding and text colour are the footer tokens (pagerTokens.ts).
        pinned
          ? cn("udc:shrink-0 udc:border-t udc:border-border udc:bg-surface", INFINITE_FOOTER_PINNED)
          : INFINITE_FOOTER_INLINE,
        className,
      )}
      style={style}
    >
      {loading ? (
        <>
          <Spinner />
          {t("APP", "LOADING_MORE")}
        </>
      ) : more ? null : hostCount !== undefined ? (
        hostCount
      ) : (
        t("APP", "ALL_LOADED", { total: new Intl.NumberFormat(intlLocale).format(total) })
      )}
    </div>
  );
}
