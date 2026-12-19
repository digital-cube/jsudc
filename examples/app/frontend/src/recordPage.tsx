import type { FilterNode } from "@jsudc/core";
import { type PagingMode, UdcDataView, useUdcCollection } from "@jsudc/react";
import { useMemo } from "react";
import { useSearchParams } from "react-router";

const COMPANIES = "companies";
/** The toolbar of vivex-crm-app's list: search, Filter, Pages · Infinite in the toolbar. */
const CHROME = { header: false, pagingTogglePlacement: "toolbar" } as const;
/** A filter no company matches: the list's empty state. */
const NONE: FilterNode = { field: "pib", op: "eq", value: "-" };

/**
 * `/record/companies` (N11, 0.22.0): a record page that scrolls as a whole, as vivex-crm-app's
 * client page, with a full list between two blocks of text:
 * `<UdcDataView height="content" maxRows={10} />`, as tall as its rows. The query string picks
 * what the list shows: `?rows=N` the first N companies by PIB (`0`: none, the empty state; left
 * out: all 200), `?paging=pages|infinite` the mode it opens in (Pages 10 rows a page),
 * `?maxRows=N` (`0`: none, every row in the page's flow), `?pageSize=N` the rows of each
 * Infinite load (a short one shows the next load inside the capped box) and `?height=fill` the 0.21 layout in
 * a 480 px box, for a comparison. The view keeps its own state in memory, so these never mix
 * with its parameters.
 */
export function RecordPageRoute() {
  const [search] = useSearchParams();
  const rowsParam = search.get("rows");
  const rows = rowsParam === null ? null : Math.max(0, Math.floor(Number(rowsParam) || 0));
  const paging: PagingMode = search.get("paging") === "pages" ? "pages" : "infinite";
  const maxRowsParam = search.get("maxRows");
  const maxRows = maxRowsParam === null ? 10 : Number(maxRowsParam) || undefined;
  const fill = search.get("height") === "fill";
  const pageSize = Number(search.get("pageSize")) || undefined;

  // The first N companies by PIB, as a filter on their PIBs.
  const first = useUdcCollection({
    collection: COMPANIES,
    mode: "pages",
    pageLimit: Math.max(1, rows ?? 1),
    sort: [{ field: "pib", dir: "asc" }],
    enabled: rows !== null && rows > 0,
  });
  const filter = useMemo<FilterNode | undefined>(() => {
    if (rows === null) return undefined;
    if (rows === 0) return NONE;
    return { field: "pib", op: "in", value: first.rows.map((r) => r.pib) };
  }, [rows, first.rows]);
  const ready = rows === null || rows === 0 || first.rows.length > 0;

  const view = ready ? (
    <UdcDataView
      key={`${rows}-${paging}-${maxRows}-${fill}-${pageSize}`}
      collection={COMPANIES}
      urlState="memory"
      chrome={CHROME}
      pagingMode={paging}
      pagesPageSize={10}
      {...(pageSize ? { pageSize } : {})}
      {...(filter ? { filter } : {})}
      {...(fill ? {} : { height: "content" as const, maxRows })}
    />
  ) : null;

  return (
    <div
      className="udc-scroll-thin min-h-0 flex-1 overflow-y-auto"
      data-testid="record-page"
      data-rows={rows ?? "all"}
    >
      <div className="mx-auto max-w-5xl py-6">
        <section data-testid="record-before" className="mx-6 rounded-lg border border-border p-5">
          <h1 className="text-lg font-semibold tracking-tight">Orao Elektro DOO</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            A client's record: its details above, its locations below as a full list (search,
            Filter, Pages · Infinite). The page scrolls as a whole; the list is as tall as its rows,
            at most 10, and scrolls inside past them.
          </p>
        </section>
        <h2 className="mx-6 mt-6 mb-2 text-[15px] font-semibold">Locations</h2>
        {fill ? (
          <div data-testid="record-fill-box" className="flex h-[480px] flex-col">
            {view}
          </div>
        ) : (
          view
        )}
        <section data-testid="record-after" className="mx-6 rounded-lg border border-border p-5">
          <h2 className="text-[15px] font-semibold">Notes</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            The block after the list starts right under it: no blank space under the last row, and
            nothing of the list is clipped, also when the toolbar wraps on a phone.
          </p>
          {Array.from({ length: 6 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: filler text
            <p key={i} className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
              Visit {i + 1}: the account manager walked the site, checked the delivery dock and
              agreed the next order. Follow-up in two weeks.
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}
