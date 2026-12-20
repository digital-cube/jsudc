import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Ellipsis } from "lucide-react";
import { type ReactNode, useRef } from "react";
import type { UdcPagerOptions } from "../data-view/chrome.js";
import { type ResolvedPagerOptions, resolvePagerOptions } from "../data-view/chrome.js";
import { useDataViewCountNode } from "../data-view/countContext.js";
import { useDataViewPagerOptions } from "../data-view/pagerContext.js";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useUiKit } from "../ui-kit/context.js";
import { usePagerCompact } from "./pagerCompact.js";
import {
  PAGER_BAR,
  PAGER_BAR_COMPACT,
  PAGER_CURRENT_OUTLINE,
  PAGER_NAV,
  PAGER_NAV_GAP,
  PAGER_NAV_NEXT_PX,
  PAGER_NAV_PREV_PX,
  PAGER_PAGES_GAP,
  PAGER_RADIUS,
} from "./pagerTokens.js";
import { pageWindow } from "./pageWindow.js";

export { pageWindow };

// Every control of the pager is 28px: the kit's `sm` / `icon-sm` (0.21's size, and the
// design's `xs`).
const NUMBER = "udc:min-w-7 udc:px-1.5 udc:tabular-nums";
// The current page takes no click: no hover change, no pointer (it keeps its focus ring).
const CURRENT = "udc:pointer-events-none";

/**
 * Page navigation. `total: null` is a source that does not count
 * (`capabilities.total_count: false`): there is no last page to show, so the
 * pager offers the pages seen so far and the next one while `shown` (the rows
 * on this page) fills the page.
 *
 * Inside a data view it follows the view's `chrome.pager` (0.22.0); `options` given here wins.
 * Below `compactBelow` of its own width (N1, default 40rem) it is compact: the range on one
 * line, the pages on the next, Previous / Next as chevrons, no First / Last or status, and the
 * window first, last and the current page's neighbours (`data-compact` on the nav).
 */
export function Pager({
  page,
  limit,
  total,
  shown = 0,
  onPage,
  options,
}: {
  page: number;
  limit: number;
  total: number | null;
  /** Rows on the current page; read only when `total` is `null`. */
  shown?: number;
  onPage: (page: number) => void;
  /** The pager's options; left out, the data view's `chrome.pager` (else the 0.21 pager). */
  options?: UdcPagerOptions | undefined;
}) {
  const { Button, Tip } = useUiKit();
  const { t, intlLocale } = useI18n();
  const fromView = useDataViewPagerOptions();
  const o: ResolvedPagerOptions = options ? resolvePagerOptions(options) : fromView;
  // L7: inside a data view whose host passed `renderCount`, that in place of the range text.
  const hostCount = useDataViewCountNode();
  const navRef = useRef<HTMLElement>(null);
  const compact = usePagerCompact(navRef, o.compactBelow);
  // N1: compact, the words, First / Last and the status give way, and the window narrows to the
  // first, the last and the current page's neighbours (a one-page gap still shows that page: a
  // number is as wide as the ellipsis).
  const navLabels = o.navLabels && !compact;
  const ends = o.ends && !compact;
  const status = o.status && !compact;
  const shape = compact ? { all: 0, radius: Math.min(o.window.radius, 1) } : o.window;
  const counted = total !== null;
  const hasMore = !counted && shown >= limit;
  const pages = counted ? Math.max(1, Math.ceil(total / limit)) : hasMore ? page + 1 : page;
  const fmt = (n: number) => new Intl.NumberFormat(intlLocale).format(n);
  const from = counted ? (total === 0 ? 0 : (page - 1) * limit + 1) : (page - 1) * limit + 1;
  const to = counted ? Math.min(total, page * limit) : (page - 1) * limit + shown;

  const nav = (label: string, target: number, disabled: boolean, icon: ReactNode, id: string) => (
    <Tip label={label}>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        data-testid={`pager-${id}`}
        disabled={disabled}
        onClick={() => onPage(target)}
        className={PAGER_NAV}
      >
        {icon}
      </Button>
    </Tip>
  );
  // N3: Previous / Next with their word; no tooltip while the word shows.
  const worded = (
    label: string,
    word: string,
    target: number,
    disabled: boolean,
    icon: ReactNode,
    id: "prev" | "next",
  ) => (
    <Button
      size="sm"
      variant="ghost"
      aria-label={label}
      data-testid={`pager-${id}`}
      disabled={disabled}
      onClick={() => onPage(target)}
      className={cn(
        PAGER_NAV,
        PAGER_NAV_GAP,
        id === "prev" ? PAGER_NAV_PREV_PX : PAGER_NAV_NEXT_PX,
      )}
    >
      {id === "prev" ? icon : null}
      <span data-part="pager-nav-label">{word}</span>
      {id === "next" ? icon : null}
    </Button>
  );
  const prev = navLabels
    ? worded(
        t("APP", "PAGE_PREV"),
        t("APP", "PAGE_PREV_SHORT"),
        page - 1,
        page <= 1,
        <ChevronLeft />,
        "prev",
      )
    : nav(t("APP", "PAGE_PREV"), page - 1, page <= 1, <ChevronLeft />, "prev");
  const next = navLabels
    ? worded(
        t("APP", "PAGE_NEXT"),
        t("APP", "PAGE_NEXT_SHORT"),
        page + 1,
        page >= pages,
        <ChevronRight />,
        "next",
      )
    : nav(t("APP", "PAGE_NEXT"), page + 1, page >= pages, <ChevronRight />, "next");
  const dot = o.perPage ? <span className="udc:mx-2 udc:text-border-strong">·</span> : null;

  return (
    <nav
      ref={navRef}
      aria-label={t("APP", "PAGING")}
      data-testid="pager"
      data-compact={compact || undefined}
      // One row of 2.75rem as in 0.21; the row wraps rather than run off the edge (a long range
      // beside many pages). Compact (N1): the range on the first line, the pages on the second.
      // Its height, padding and text colour are the footer tokens (O3, pagerTokens.ts).
      className={cn(
        "udc-pager udc:flex udc:shrink-0 udc:flex-wrap udc:items-center udc:justify-between udc:border-t udc:border-border udc:bg-surface udc:text-xs",
        PAGER_BAR,
        compact ? cn("udc:gap-x-4 udc:gap-y-2", PAGER_BAR_COMPACT) : "udc:gap-x-4 udc:gap-y-1",
      )}
    >
      <div
        className={cn("udc:tabular-nums", compact && "udc:basis-full udc:empty:hidden")}
        data-part="pager-range"
      >
        {hostCount !== undefined ? (
          <>
            {hostCount}
            {dot}
          </>
        ) : counted ? (
          <>
            {t("APP", "SHOWING_RANGE", { from: fmt(from), to: fmt(to), total: fmt(total) })}
            {dot}
          </>
        ) : shown > 0 ? (
          <>
            {`${fmt(from)}–${fmt(to)}`}
            {dot}
          </>
        ) : null}
        {o.perPage ? t("APP", "PER_PAGE", { n: limit }) : null}
      </div>
      <div
        className={cn("udc:flex udc:min-w-0 udc:flex-wrap udc:items-center", PAGER_PAGES_GAP)}
        data-part="pager-pages"
      >
        {ends ? nav(t("APP", "PAGE_FIRST"), 1, page <= 1, <ChevronsLeft />, "first") : null}
        {prev}
        {pageWindow(page, pages, shape).map((p, i) =>
          p === null ? (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: gaps have no identity
              key={`gap-${i}`}
              data-part="pager-gap"
              className="udc:flex udc:size-7 udc:items-center udc:justify-center udc:text-muted-foreground"
            >
              <Ellipsis aria-hidden className="udc:size-4" />
            </span>
          ) : (
            <Button
              key={p}
              size="sm"
              variant={p !== page ? "ghost" : o.current === "outline" ? "outline" : "primary"}
              data-testid={`pager-page-${p}`}
              {...(p === page
                ? { "aria-current": "page" as const, "aria-disabled": true }
                : { onClick: () => onPage(p) })}
              className={cn(
                NUMBER,
                PAGER_RADIUS,
                p !== page
                  ? "udc:text-foreground"
                  : o.current === "outline"
                    ? cn(CURRENT, PAGER_CURRENT_OUTLINE)
                    : CURRENT,
              )}
            >
              {p}
            </Button>
          ),
        )}
        {next}
        {ends && counted
          ? nav(t("APP", "PAGE_LAST"), pages, page >= pages, <ChevronsRight />, "last")
          : null}
      </div>
      {status ? (
        <div className="udc:tabular-nums" data-testid="pager-status">
          {counted ? t("APP", "PAGE_OF", { page, pages }) : t("APP", "PAGE_N", { page })}
        </div>
      ) : null}
    </nav>
  );
}
