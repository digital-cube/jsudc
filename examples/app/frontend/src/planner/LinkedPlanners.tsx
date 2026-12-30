import { createMemoryUrlStateAdapter, UdcDataView } from "@jsudc/react";
import {
  type PlannerDockContext,
  type PlannerGroupSpec,
  type PlannerHostOptions,
  UdcPlannerLink,
} from "@jsudc/react/planner";
import { Button } from "@jsudc/react/ui";
import { TECHNICIANS, WORK_ORDER_TEAMS } from "@jsudc/shared/work-orders";
import { useCallback, useMemo, useState } from "react";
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
 * "Hide the appointments" unmounts the second planner; shown again, it joins where the first is.
 */

const ROWS = TECHNICIANS.map((t) => ({ value: t.name, label: t.name }));
const GROUPS: PlannerGroupSpec[] = WORK_ORDER_TEAMS.map((team) => ({
  key: team.key,
  label: team.label,
  rows: TECHNICIANS.filter((t) => t.team === team.key).map((t) => t.name),
}));

export function LinkedPlanners() {
  const [search] = useSearchParams();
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
            planner={{ head, toolbar: false }}
            height={ctx.narrow ? "content" : "fill"}
          />
        )}
      </>
    ),
    [shown, head, visitsState],
  );
  const planner = useMemo<PlannerHostOptions>(
    () => ({ rows: ROWS, groups: GROUPS, unplaced: false, dock: { render, defaultSize: 0.45 } }),
    [render],
  );

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-5 max-md:px-3"
      data-testid="planner-linked-page"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold tracking-tight">Work orders and appointments</h1>
        <p className="text-[13px] text-muted-foreground">
          Two collections on the same days: scroll either one.
        </p>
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
