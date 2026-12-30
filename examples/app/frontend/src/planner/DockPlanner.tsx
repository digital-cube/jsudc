import type { Row } from "@jsudc/core";
import { createMemoryUrlStateAdapter, UdcDataView } from "@jsudc/react";
import { browserZone, dayKey, dayOf } from "@jsudc/react/headless";
import type {
  PlannerChange,
  PlannerDockContext,
  PlannerDockOptions,
  PlannerGroupSpec,
  PlannerHandle,
  PlannerHostOptions,
} from "@jsudc/react/planner";
import { Button, Segmented } from "@jsudc/react/ui";
import { TECHNICIANS, WORK_ORDER_TEAMS } from "@jsudc/shared/work-orders";
import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { DOCK_CHROME, UnassignedTable } from "./UnassignedTable";

/*
 * `/planner/dock` (R1, TCKKJ75MTF): a panel of the page's under the planner's grid
 * (`planner.dock`), as Vivex's planner has it: the page's own tabs over the work orders nobody
 * has yet as a table of the same collection, or over a second planner. The grid's unplaced
 * column is off (`unplaced: false`): the dock is where the unplanned work is. The handle between
 * the two resizes the dock; dragged under 88px it folds to the strip of tabs, whose click opens
 * it again. The table's rows are dragged onto a technician's day and bars back onto the table
 * (`UnassignedTable`, R2-R4); without a pointer, a bar's "Move to…" offers "Unassigned"
 * (`moveToUnplaced`) and a row's button opens it for that row (`handle.openMoveTo`).
 *
 * A technician's name takes a drop too (`rowHeadDrop`, R5): the order is theirs, on the day it
 * has. One with no day yet is planned for today (`beforeChange`), as the page has no list for an
 * order that has a technician and no day.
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

const ROWS = TECHNICIANS.map((t) => ({ value: t.name, label: t.name }));
const GROUPS: PlannerGroupSpec[] = WORK_ORDER_TEAMS.map((team) => ({
  key: team.key,
  label: team.label,
  rows: TECHNICIANS.filter((t) => t.team === team.key).map((t) => t.name),
}));
/** The second planner: the same roster, without groups and with the bars' edge as by default. */
const INNER: PlannerHostOptions = { rows: ROWS, unplaced: false, toolbar: false };

/** A drop on a name: the order keeps its day; one that has none gets today. */
const beforeChange = (change: PlannerChange) =>
  change.rowHead && change.day === ""
    ? { ...change.patch, scheduled_for: dayKey(dayOf(Date.now(), browserZone())) }
    : change.patch;

export function DockPlanner() {
  const [search] = useSearchParams();
  const controlled = search.get("dock") === "controlled";
  const flow = search.get("page") === "flow";
  const height = search.get("height") === "content" ? "content" : "fill";
  const [tab, setTab] = useState<Tab>("unassigned");
  const [size, setSize] = useState(0.4);
  const [folded, setFolded] = useState(false);
  const handle = useRef<PlannerHandle>(null);
  const openMoveTo = useCallback((row: Row) => handle.current?.openMoveTo(row), []);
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
          <UnassignedTable
            height={ctx.narrow || flow ? "content" : "fill"}
            openMoveTo={openMoveTo}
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
    [tab, flow, openMoveTo, plannerState],
  );

  const planner = useMemo<PlannerHostOptions>(() => {
    const dock: PlannerDockOptions = {
      render,
      defaultSize: 0.4,
      minGrid: 224,
      minSize: 88,
      ...(controlled ? { size, onSizeChange: setSize, folded, onFoldedChange: setFolded } : {}),
    };
    return {
      rows: ROWS,
      groups: GROUPS,
      unplaced: false,
      moveToUnplaced: { label: "Unassigned" },
      rowHeadDrop: true,
      beforeChange,
      barEdge: "inside",
      handle,
      dock,
    };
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
