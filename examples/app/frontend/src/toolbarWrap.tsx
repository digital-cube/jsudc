import { UdcDataView } from "@jsudc/react";
import { useSearchParams } from "react-router";

/*
 * `/toolbar-wrap/companies` (O1, TCK35NTT3Q): Vivex CRM's list toolbar at a narrow width. The
 * toolbar stands outside the frame, the pages / infinite toggle in it, no count, no chips and no
 * filter builder of the view's, the toolbar tokens at 28 px / 12 px (`.toolbar-density`), a
 * 70 px "Filter" button of the host's after the search. Under 640 px the search takes a line of
 * its own (`.toolbar-wrap` in index.css). What follows the search shares one wrapping row: two
 * rows at 390 px, one in a 720 px pane.
 *
 *   ?pane=<px>      the view in a pane that wide (a record page's list)
 *   ?overview=1     a 28 px "Overview" button before the paging toggle (`toolbarBeforePaging`)
 *   ?columns=1      the view's "Table columns" menu (`columnVisibility`; off by default here)
 *   ?columns=icon   a 28 px "Table columns" icon button of the host's before the toggle instead
 *   ?after=wrap     the Filter button inside a wrapping flex row of the host's (`flex flex-wrap`)
 *   ?after=full     … inside a 100%-wide block of the host's (`w-full`)
 *   ?after=grow     … inside a block that grows (`flex-1`)
 *   ?after=input    … beside an `<input>` of the browser's default size (wider than it looks)
 *   ?after=text     … with a long label that truncates (its max-content is the whole text)
 *   ?after=long     … with a label wider than a phone's row, that truncates
 *   ?placement=inside  the toolbar inside the frame, the toggle above it (the default chrome)
 */
const OUTSIDE = {
  header: false,
  toolbarPlacement: "outside",
  pagingTogglePlacement: "toolbar",
  count: false,
  chips: false,
  filterBuilder: false,
  columnsMenu: false,
} as const;

export function ToolbarWrapRoute() {
  const [params] = useSearchParams();
  const pane = Number(params.get("pane")) || 0;
  const after = params.get("after");
  const columns = params.get("columns");
  const inside = params.get("placement") === "inside";
  const filter = (
    <button
      type="button"
      data-testid="host-filter"
      className="h-7 w-[70px] shrink-0 rounded-md border border-border text-xs"
    >
      Filter
    </button>
  );
  const afterSearch =
    after === "wrap" ? (
      <div className="flex flex-wrap items-center gap-2">{filter}</div>
    ) : after === "full" ? (
      <div className="w-full">{filter}</div>
    ) : after === "grow" ? (
      <div className="flex-1">{filter}</div>
    ) : after === "input" ? (
      <>
        {filter}
        <input aria-label="Quick filter" className="h-7 rounded-md border border-border text-xs" />
      </>
    ) : after === "text" ? (
      <button
        type="button"
        data-testid="host-filter"
        className="h-7 min-w-0 truncate rounded-md border border-border px-2 text-xs"
      >
        Filter · status is open · priority is high · assigned to me
      </button>
    ) : after === "long" ? (
      <button
        type="button"
        data-testid="host-filter"
        className="h-7 min-w-0 truncate rounded-md border border-border px-2 text-xs"
      >
        Filter · status is open · priority is high · assigned to me · created this week · in Beograd
      </button>
    ) : (
      filter
    );
  const beforePaging = [
    params.get("overview") === "1" ? (
      <button
        key="overview"
        type="button"
        data-testid="host-overview"
        aria-label="Overview"
        className="size-7 rounded-md border border-border text-xs"
      >
        ◎
      </button>
    ) : null,
    columns === "icon" ? (
      <button
        key="columns"
        type="button"
        data-testid="host-columns"
        aria-label="Table columns"
        className="size-7 rounded-md border border-border text-xs"
      >
        ▥
      </button>
    ) : null,
  ].filter(Boolean);
  const view = (
    <UdcDataView
      collection="companies"
      chrome={
        inside
          ? { header: false, columnsMenu: columns === "1" }
          : { ...OUTSIDE, columnsMenu: columns === "1" }
      }
      liveIndicator={false}
      pagingMode="pages"
      pageSize={20}
      toolbarAfterSearch={afterSearch}
      {...(beforePaging.length > 0 ? { toolbarBeforePaging: <>{beforePaging}</> } : {})}
    />
  );
  return (
    <div
      className="toolbar-density toolbar-wrap flex min-h-0 flex-1 flex-col"
      data-testid="toolbar-wrap-page"
    >
      {pane > 0 ? (
        <div
          data-testid="toolbar-wrap-pane"
          className="flex min-h-0 flex-1 flex-col"
          style={{ width: pane }}
        >
          {view}
        </div>
      ) : (
        view
      )}
    </div>
  );
}
