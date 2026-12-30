import type { FilterNode } from "@jsudc/core";
import { createMemoryUrlStateAdapter, UdcDataView } from "@jsudc/react";
import type {
  PlannerDockContext,
  PlannerDockOptions,
  PlannerGroupSpec,
  PlannerHostOptions,
} from "@jsudc/react/planner";
import { Button, Segmented } from "@jsudc/react/ui";
import { TECHNICIANS, WORK_ORDER_TEAMS } from "@jsudc/shared/work-orders";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router";

/*
 * `/planner/dock` (R1, TCKKJ75MTF): a panel of the page's under the planner's grid
 * (`planner.dock`), as Vivex's planner has it: the page's own tabs over the work orders nobody
 * has yet as a table of the same collection, or over a second planner. The grid's unplaced
 * column is off (`unplaced: false`): the dock is where the unplanned work is. The handle between
 * the two resizes the dock; dragged under 88px it folds to the strip of tabs, whose click opens
 * it again.
 *
 * The planner keeps the dock's size and fold itself; `?dock=controlled` has the page keep them
 * (`size` / `onSizeChange`, `folded` / `onFoldedChange`), shown above the planner.
 * `?page=flow` gives the planner no height (a page that scrolls as a whole): the dock is as tall
 * as its content and there is no handle. `?height=content` is the data view's own box
 * (`--udc-data-view-fill-height`), which the split shares.
 *
 * The data views in the dock keep their state in memory (`urlState`), so the two planners do not
 * read each other's `?preset=`.
 */

type Tab = "unassigned" | "planner";

/** Nobody of the roster: an order's empty array too (`is_null` is an order without the field). */
const UNASSIGNED: FilterNode = {
  field: "technicians",
  op: "not_in",
  value: TECHNICIANS.map((t) => t.name),
};
/** The dock is short: the views in it are their rows alone. */
const DOCK_CHROME = {
  header: false,
  frame: false,
  tabs: false,
  docTab: false,
  pagingToggle: false,
  toolbar: false,
} as const;
const ROWS = TECHNICIANS.map((t) => ({ value: t.name, label: t.name }));
const GROUPS: PlannerGroupSpec[] = WORK_ORDER_TEAMS.map((team) => ({
  key: team.key,
  label: team.label,
  rows: TECHNICIANS.filter((t) => t.team === team.key).map((t) => t.name),
}));
/** The second planner: the same roster, without groups and with the bars' edge as by default. */
const INNER: PlannerHostOptions = { rows: ROWS, unplaced: false, toolbar: false };

export function DockPlanner() {
  const [search] = useSearchParams();
  const controlled = search.get("dock") === "controlled";
  const flow = search.get("page") === "flow";
  const height = search.get("height") === "content" ? "content" : "fill";
  const [tab, setTab] = useState<Tab>("unassigned");
  const [size, setSize] = useState(0.4);
  const [folded, setFolded] = useState(false);
  // One of each per mounted page: the table's opens on the view's table tab.
  const [tableState] = useState(() => createMemoryUrlStateAdapter({ tab: "table" }));
  const [plannerState] = useState(() => createMemoryUrlStateAdapter());

  const render = useCallback(
    (ctx: PlannerDockContext) => (
      <>
        <div className="flex flex-none items-center gap-3 px-2 py-1" data-testid="dock-tabs">
          <Segmented<Tab>
            aria-label="Dock"
            value={tab}
            onChange={setTab}
            options={[
              { value: "unassigned", label: "Unassigned", testId: "dock-tab-unassigned" },
              { value: "planner", label: "Planner", testId: "dock-tab-planner" },
            ]}
          />
          <Button size="sm" variant="ghost" data-testid="dock-button">
            New work order
          </Button>
        </div>
        {ctx.folded ? null : tab === "unassigned" ? (
          <UdcDataView
            collection="work_orders"
            filter={UNASSIGNED}
            urlState={tableState}
            chrome={DOCK_CHROME}
            height={ctx.narrow || flow ? "content" : "fill"}
          />
        ) : (
          <UdcDataView
            collection="work_orders"
            urlState={plannerState}
            chrome={DOCK_CHROME}
            planner={INNER}
            height={ctx.narrow || flow ? "content" : "fill"}
          />
        )}
      </>
    ),
    [tab, flow, tableState, plannerState],
  );

  const planner = useMemo<PlannerHostOptions>(() => {
    const dock: PlannerDockOptions = {
      render,
      defaultSize: 0.4,
      minGrid: 224,
      minSize: 88,
      ...(controlled ? { size, onSizeChange: setSize, folded, onFoldedChange: setFolded } : {}),
    };
    return { rows: ROWS, groups: GROUPS, unplaced: false, barEdge: "inside", dock };
  }, [render, controlled, size, folded]);

  return (
    <div
      className={
        flow || height === "content"
          ? "min-h-0 flex-1 overflow-y-auto px-6 py-5 max-md:px-3"
          : "flex min-h-0 flex-1 flex-col gap-3 px-6 py-5 max-md:px-3"
      }
      data-testid="planner-dock-page"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold tracking-tight">Work orders</h1>
        <p className="text-[13px] text-muted-foreground">
          The panel under the grid is the page's: drag the line between the two.
        </p>
        {controlled ? (
          <>
            <span className="text-xs text-muted-foreground tabular-nums" data-testid="dock-state">
              {`${Math.round(size * 100)}% ${folded ? "folded" : "open"}`}
            </span>
            <Button
              size="sm"
              variant="outline"
              data-testid="dock-toggle"
              onClick={() => setFolded((f) => !f)}
            >
              {folded ? "Open the panel" : "Fold the panel"}
            </Button>
          </>
        ) : null}
      </div>
      <UdcDataView
        collection="work_orders"
        chrome={{ header: false, tabs: false, docTab: false }}
        planner={planner}
        height={height}
      />
    </div>
  );
}
