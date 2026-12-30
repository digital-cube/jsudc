import type { FilterNode, Row } from "@jsudc/core";
import {
  type CellProps,
  createCellRegistry,
  createMemoryUrlStateAdapter,
  UdcDataView,
} from "@jsudc/react";
import { usePlannerDraggable, usePlannerDropTarget } from "@jsudc/react/planner";
import { TECHNICIANS } from "@jsudc/shared/work-orders";
import { CalendarPlus } from "lucide-react";
import { createContext, useContext, useState } from "react";

/*
 * The work orders nobody has yet, an ordinary table of the planner's own collection, as the
 * source and the target of the planner's drag (R2-R4, TCKKFEXYXE). `/planner/dock` draws it
 * under the grid:
 *
 * - a row's customer cell is a SOURCE (`usePlannerDraggable`): dragged onto a technician's day it
 *   carries a small card (`preview`); the row fades by a CSS rule on `data-drag-source`;
 * - the whole table is a TARGET (`usePlannerDropTarget`): a bar dropped on it is taken off its
 *   technicians;
 * - the button beside the name does the same without a pointer (`handle.openMoveTo`).
 */

/** Nobody of the roster: an order's empty array too (`is_null` is an order without the field). */
const UNASSIGNED: FilterNode = {
  field: "technicians",
  op: "not_in",
  value: TECHNICIANS.map((t) => t.name),
};
/** The dock is short: the views in it are their rows alone. */
export const DOCK_CHROME = {
  header: false,
  frame: false,
  tabs: false,
  docTab: false,
  pagingToggle: false,
  toolbar: false,
} as const;

/** Opens the planner's "Move to…" for a row (the page's `PlannerHandle`). */
const MoveToContext = createContext<(row: Row) => void>(() => {});

/** The view's `render: planner_source` (work_orders' `customer_name`), in this table only. */
function SourceCell({ row, collection }: CellProps) {
  const openMoveTo = useContext(MoveToContext);
  const name = String(row.customer_name ?? "");
  const { props } = usePlannerDraggable({
    collection,
    row,
    preview: () => (
      <div className="border border-border px-2.5 py-1.5 text-xs" data-testid="carried-order">
        <div className="truncate font-medium">{name}</div>
        <div className="truncate text-muted-foreground">{String(row.title ?? "")}</div>
      </div>
    ),
  });
  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        data-row-activate="false"
        data-testid="unassigned-move-to"
        aria-label={`Move ${name} to…`}
        className="rounded p-0.5 text-muted-foreground hover:text-foreground"
        onClick={() => openMoveTo(row)}
      >
        <CalendarPlus className="size-3.5" aria-hidden />
      </button>
      <span
        {...props}
        data-testid="unassigned-source"
        className="min-w-0 flex-1 cursor-grab truncate"
      >
        {name}
      </span>
    </span>
  );
}
const CELLS = createCellRegistry({ name: "planner_source", component: SourceCell });

export function UnassignedTable({
  height,
  openMoveTo,
}: {
  height: "fill" | "content";
  openMoveTo: (row: Row) => void;
}) {
  // The table's own state, not the planner's; it opens on the view's table tab.
  const [state] = useState(() => createMemoryUrlStateAdapter({ tab: "table" }));
  const target = usePlannerDropTarget({ collection: "work_orders" });
  return (
    <MoveToContext value={openMoveTo}>
      <div
        {...target.props}
        data-testid="unassigned-target"
        data-over={target.allowed || undefined}
        className={`relative flex flex-col data-over:after:pointer-events-none data-over:after:absolute data-over:after:inset-0 data-over:after:z-40 data-over:after:border-2 data-over:after:border-primary data-over:after:bg-primary/5 data-over:after:content-[''] [&_tr:has([data-drag-source])]:opacity-45 ${
          height === "fill" ? "min-h-0 flex-1" : ""
        }`}
      >
        <UdcDataView
          collection="work_orders"
          filter={UNASSIGNED}
          urlState={state}
          chrome={DOCK_CHROME}
          cells={CELLS}
          height={height}
        />
      </div>
    </MoveToContext>
  );
}
