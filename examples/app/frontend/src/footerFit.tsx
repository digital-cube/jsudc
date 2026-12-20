import type { FilterNode } from "@jsudc/core";
import { type PagingMode, UdcDataView, useUdcCollection } from "@jsudc/react";
import { useMemo } from "react";
import { useSearchParams } from "react-router";

const COMPANIES = "companies";
/** Vivex CRM's list chrome: one toolbar row with the search and the paging toggle. */
const VIVEX = {
  header: false,
  pagingTogglePlacement: "toolbar",
  count: false,
  chips: false,
  filterBuilder: false,
} as const;

/**
 * `/footer-fit/companies` (O2, TCK75MTN95): Vivex CRM's list in a box of a set height, for
 * `chrome.footerPlacement` (P1: its `"after-rows"`) and `height="fit"`. The query string picks what it shows:
 *
 *   ?rows=N          the first N companies by PIB (left out: all 200)
 *   ?paging=pages|infinite   the mode it opens in (Pages 10 rows a page; default infinite)
 *   ?height=fit|fill|content the view's `height` (left out: none, `"fill"`)
 *   ?footer=pinned|after-rows|inline   `chrome.footerPlacement` (left out: none, `"inline"`)
 *   ?pagerAt=center  `chrome.pager.afterRows: "center"` (P1, TCK5TPFW2F; left out: none)
 *   ?box=<px>        the parent's height (default 734)
 *   ?pageSize=N      the rows of each Infinite load
 *   ?pagesSize=N     the rows of a page in Pages (default 10)
 *   ?tabs=1          the renderer tabs (table, cards, map) above the toolbar
 *   ?shot=1          the page at 85 % (CSS `zoom`), so a 734 px box fits Cypress's 720 px window
 *
 * The toolbar is Vivex's one row: the search and the Pages · Infinite toggle, no count, chips or
 * filter builder; no title and no tabs unless asked.
 *
 * The view keeps its own state in memory, so these never mix with its parameters.
 */
export function FooterFitRoute() {
  const [search] = useSearchParams();
  const rowsParam = search.get("rows");
  const rows = rowsParam === null ? null : Math.max(1, Math.floor(Number(rowsParam) || 1));
  const paging: PagingMode = search.get("paging") === "pages" ? "pages" : "infinite";
  const heightParam = search.get("height");
  const height =
    heightParam === "fit" || heightParam === "fill" || heightParam === "content"
      ? heightParam
      : undefined;
  const footerParam = search.get("footer");
  const placement =
    footerParam === "pinned" || footerParam === "after-rows" || footerParam === "inline"
      ? footerParam
      : undefined;
  const pagerCenter = search.get("pagerAt") === "center";
  const box = Number(search.get("box")) || 734;
  const pageSize = Number(search.get("pageSize")) || undefined;
  const pagesSize = Number(search.get("pagesSize")) || 10;
  const tabs = search.get("tabs") === "1";
  const zoom = search.get("shot") === "1" ? 0.85 : undefined;

  // The first N companies by PIB, as a filter on their PIBs.
  const first = useUdcCollection({
    collection: COMPANIES,
    mode: "pages",
    pageLimit: Math.max(1, rows ?? 1),
    sort: [{ field: "pib", dir: "asc" }],
    enabled: rows !== null,
  });
  const filter = useMemo<FilterNode | undefined>(
    () =>
      rows === null ? undefined : { field: "pib", op: "in", value: first.rows.map((r) => r.pib) },
    [rows, first.rows],
  );
  const ready = rows === null || first.rows.length > 0;

  return (
    <div
      className="udc-scroll-thin min-h-0 flex-1 overflow-y-auto"
      data-testid="footer-fit-page"
      style={zoom ? { zoom } : undefined}
    >
      <div
        data-testid="footer-fit-box"
        className="flex flex-col bg-muted/40 pt-4"
        style={{ height: box }}
      >
        {ready ? (
          <UdcDataView
            key={`${rows}-${paging}-${height}-${placement}-${pagerCenter}-${pageSize}-${pagesSize}-${tabs}`}
            collection={COMPANIES}
            urlState="memory"
            liveIndicator={false}
            chrome={{
              ...VIVEX,
              tabs,
              ...(placement ? { footerPlacement: placement } : {}),
              ...(pagerCenter ? { pager: { afterRows: "center" as const } } : {}),
            }}
            pagingMode={paging}
            pagesPageSize={pagesSize}
            {...(pageSize ? { pageSize } : {})}
            {...(filter ? { filter } : {})}
            {...(height ? { height } : {})}
          />
        ) : null}
      </div>
      <p data-testid="footer-fit-after" className="px-6 py-4 text-xs text-muted-foreground">
        Under the box.
      </p>
    </div>
  );
}
