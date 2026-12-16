import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import type { ReactNode } from "react";
import { useDataViewCountNode } from "../data-view/countContext.js";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useUiKit } from "../ui-kit/context.js";
import { pageWindow } from "./pageWindow.js";

export { pageWindow };

/**
 * Page navigation. `total: null` is a source that does not count
 * (`capabilities.total_count: false`): there is no last page to show, so the
 * pager offers the pages seen so far and the next one while `shown` (the rows
 * on this page) fills the page.
 */
export function Pager({
  page,
  limit,
  total,
  shown = 0,
  onPage,
}: {
  page: number;
  limit: number;
  total: number | null;
  /** Rows on the current page; read only when `total` is `null`. */
  shown?: number;
  onPage: (page: number) => void;
}) {
  const { Button, Tip } = useUiKit();
  const { t, intlLocale } = useI18n();
  // L7: inside a data view whose host passed `renderCount`, that in place of the range text.
  const hostCount = useDataViewCountNode();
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
      >
        {icon}
      </Button>
    </Tip>
  );

  return (
    <nav
      aria-label={t("APP", "PAGING")}
      data-testid="pager"
      className="udc-pager udc:flex udc:h-11 udc:shrink-0 udc:items-center udc:justify-between udc:gap-4 udc:border-t udc:border-border udc:bg-surface udc:px-3 udc:text-xs udc:text-muted-foreground"
    >
      <div className="udc:tabular-nums">
        {hostCount !== undefined ? (
          <>
            {hostCount}
            <span className="udc:mx-2 udc:text-border-strong">·</span>
          </>
        ) : counted ? (
          <>
            {t("APP", "SHOWING_RANGE", { from: fmt(from), to: fmt(to), total: fmt(total) })}
            <span className="udc:mx-2 udc:text-border-strong">·</span>
          </>
        ) : shown > 0 ? (
          <>
            {`${fmt(from)}–${fmt(to)}`}
            <span className="udc:mx-2 udc:text-border-strong">·</span>
          </>
        ) : null}
        {t("APP", "PER_PAGE", { n: limit })}
      </div>
      <div className="udc:flex udc:items-center udc:gap-0.5">
        {nav(t("APP", "PAGE_FIRST"), 1, page <= 1, <ChevronsLeft />, "first")}
        {nav(t("APP", "PAGE_PREV"), page - 1, page <= 1, <ChevronLeft />, "prev")}
        {pageWindow(page, pages).map((p, i) =>
          p === null ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: gaps have no identity
            <span key={`gap-${i}`} className="udc:w-7 udc:text-center">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              data-testid={`pager-page-${p}`}
              aria-current={p === page ? "page" : undefined}
              onClick={() => onPage(p)}
              className={cn(
                "udc:h-7 udc:min-w-7 udc:rounded-md udc:px-1.5 udc:text-xs udc:font-medium udc:tabular-nums udc:transition-colors",
                "udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
                p === page
                  ? "udc:bg-primary udc:text-primary-foreground udc:shadow-sm"
                  : "udc:text-foreground udc:hover:bg-hover",
              )}
            >
              {p}
            </button>
          ),
        )}
        {nav(t("APP", "PAGE_NEXT"), page + 1, page >= pages, <ChevronRight />, "next")}
        {counted
          ? nav(t("APP", "PAGE_LAST"), pages, page >= pages, <ChevronsRight />, "last")
          : null}
      </div>
      <div className="udc:tabular-nums" data-testid="pager-status">
        {counted ? t("APP", "PAGE_OF", { page, pages }) : t("APP", "PAGE_N", { page })}
      </div>
    </nav>
  );
}
