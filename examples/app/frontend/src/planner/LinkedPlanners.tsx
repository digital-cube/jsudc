import type { Row } from "@jsudc/core";
import { createMemoryUrlStateAdapter, UdcDataView, useUdcMutate } from "@jsudc/react";
import {
  type PlannerDockContext,
  type PlannerGroupSpec,
  type PlannerHandle,
  type PlannerHostOptions,
  UdcPlannerLink,
} from "@jsudc/react/planner";
import { Button } from "@jsudc/react/ui";
import { TECHNICIANS, WORK_ORDER_TEAMS } from "@jsudc/shared/work-orders";
import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { DOCK_CHROME } from "./UnassignedTable";

/*
 * `/planner/linked` (R7, TCKXCHNXQX): two planners of two collections on the same days. The work
 * orders stand on top, a row per technician; the clinic's appointments in their dock, a row per
 * doctor. `<UdcPlannerLink>` round both is all it takes: scroll either, load weeks at an end,
 * switch to the Day, step it, and a day of one stays under the same day of the other. The first
 * one leads: the appointments' view asks for 8 weeks and gets the work orders' 16.
 *
 * What the page keeps: both grids are as wide and start at the same edge (no unplaced column, no
 * frame round the second data view). The second planner has no toolbar (the first one's switch is
 * for both) and, with `?head=off`, no head of its own (`head: false`).
 *
 * The line between the names and the days is dragged in either (`rowHeadResize`, R8) and both
 * follow: each planner keeps the width itself, or, with `?rowheads=page`, the page keeps one for
 * the two (`rowHeadWidth` / `onRowHeadWidthChange`), as Vivex does per account.
 *
 * An appointment, or a doctor by the name, is dragged onto a technician's day (R6): not a move but
 * a new work order there, made by `onOutsideDrop`; not on a weekend (`canDropOutside`). Within the
 * second planner an appointment is still moved. Without a pointer: `M` on a doctor's name, or
 * "Place in another planner…" in an appointment's menu.
 *
 * "Hide the appointments" unmounts the second planner; shown again, it joins where the first is.
 */

const ROWS = TECHNICIANS.map((t) => ({ value: t.name, label: t.name }));
const GROUPS: PlannerGroupSpec[] = WORK_ORDER_TEAMS.map((team) => ({
  key: team.key,
  label: team.label,
  rows: TECHNICIANS.filter((t) => t.team === team.key).map((t) => t.name),
}));

/** What an appointment, or a doctor's whole row, is to the work orders' planner. */
type Visit = { title: string; customer: string };
const visitOf = (row: Row): Visit => ({
  title: `Follow-up: ${row.title}`,
  customer: String(row.patient ?? row.title),
});

const ROW_HEAD_RESIZE = { min: 120, max: 420, minDays: 320 };

export function LinkedPlanners() {
  const [search] = useSearchParams();
  const pageKeeps = search.get("rowheads") === "page";
  const [rowHeadWidth, setRowHeadWidth] = useState(220);
  /** The same for both planners. */
  const rowHeads = useMemo<PlannerHostOptions>(
    () => ({
      rowHeadResize: ROW_HEAD_RESIZE,
      ...(pageKeeps ? { rowHeadWidth, onRowHeadWidthChange: setRowHeadWidth } : {}),
    }),
    [pageKeeps, rowHeadWidth],
  );
  const orders = useRef<PlannerHandle>(null);
  const { mutateAsync } = useUdcMutate("work_orders");
  /** The source: the appointments' planner. */
  const visits = useMemo<PlannerHostOptions>(
    () => ({
      dragPayload: visitOf,
      rowDragPayload: (r): Visit | undefined =>
        r.value ? { title: `Equipment check: ${r.label}`, customer: r.label } : undefined,
      renderDragPayload: (payload) => (
        <span className="block px-3 py-2 text-xs font-medium" data-testid="carried-visit">
          {(payload as Visit).title}
        </span>
      ),
      onPayloadMenu: (payload) =>
        orders.current?.openDropTo(payload, { title: (payload as Visit).title }),
    }),
    [],
  );
  const head = search.get("head") !== "off";
  const [shown, setShown] = useState(true);
  // The second data view's own tab and filters, not the first one's `?tab=`.
  const [visitsState] = useState(() => createMemoryUrlStateAdapter({ tab: "planner" }));

  const render = useCallback(
    (ctx: PlannerDockContext) => (
      <>
        <div className="flex flex-none items-center gap-3 px-2 py-1">
          <h2 className="text-sm font-semibold">Appointments</h2>
          <Button
            size="sm"
            variant="ghost"
            data-testid="linked-toggle"
            onClick={() => setShown((s) => !s)}
          >
            {shown ? "Hide the appointments" : "Show the appointments"}
          </Button>
        </div>
        {ctx.folded || !shown ? null : (
          <UdcDataView
            collection="appointments"
            urlState={visitsState}
            chrome={DOCK_CHROME}
            planner={{ head, toolbar: false, ...rowHeads, ...visits }}
            height={ctx.narrow ? "content" : "fill"}
          />
        )}
      </>
    ),
    [shown, head, visitsState, rowHeads, visits],
  );
  const planner = useMemo<PlannerHostOptions>(
    () => ({
      rows: ROWS,
      groups: GROUPS,
      unplaced: false,
      dock: { render, defaultSize: 0.45 },
      handle: orders,
      canDropOutside: (_payload, { day }) =>
        ![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay()),
      onOutsideDrop: async (payload, { rowValue, day }) => {
        const { title, customer } = payload as Visit;
        await mutateAsync({
          op: "insert",
          row: {
            title,
            customer_name: customer,
            technicians: rowValue ? [rowValue] : [],
            scheduled_for: day,
            scheduled_to: day,
            status: "planned",
          },
        });
      },
      ...rowHeads,
    }),
    [render, rowHeads, mutateAsync],
  );

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-5 max-md:px-3"
      data-testid="planner-linked-page"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold tracking-tight">Work orders and appointments</h1>
        <p className="text-[13px] text-muted-foreground">
          Two collections on the same days: scroll either one. Drag an appointment, or a doctor,
          onto a technician's day for a work order there.
        </p>
        {pageKeeps ? (
          <span className="text-xs text-muted-foreground tabular-nums" data-testid="row-head-width">
            {`Names ${rowHeadWidth}px`}
          </span>
        ) : null}
      </div>
      <UdcPlannerLink>
        <UdcDataView
          collection="work_orders"
          chrome={{ header: false, tabs: false, docTab: false }}
          planner={planner}
          height="fill"
        />
      </UdcPlannerLink>
    </div>
  );
}
