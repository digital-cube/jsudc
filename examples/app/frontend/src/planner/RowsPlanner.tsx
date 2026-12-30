import { createMemoryUrlStateAdapter, UdcDataView } from "@jsudc/react";
import type {
  PlannerGroupSpec,
  PlannerHandle,
  PlannerHostOptions,
  PlannerView,
} from "@jsudc/react/planner";
import { Button } from "@jsudc/react/ui";
import { FREE_TECHNICIAN, TECHNICIANS, WORK_ORDER_TEAMS } from "@jsudc/shared/work-orders";
import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { DOCK_CHROME } from "./UnassignedTable";

/*
 * `/planner/rows` (R10–R13, TCKY77Q2DW): a design's row heights by the tokens alone
 * (`[data-design="rows"]` in `index.css`): the work orders' rows at least 52px, their lines of bars
 * 34px with 6px under the last one, the head a panel of its own 12px above the rows; the
 * appointments under them, a planner without groups, in rows of 40px.
 *
 * Team North has a course on Fridays: its people's Fridays are hatched and say so on hover
 * (`cellProps`). The page's own toolbar names the week in sight and turns "Today" off while the
 * strip stands there (`onViewChange`'s `visible` and `atToday`). `?pan=off`: `pan: false`.
 */

const PEOPLE = [...TECHNICIANS, FREE_TECHNICIAN];
const ROWS = PEOPLE.map((t) => ({ value: t.name, label: t.name }));
const GROUPS: PlannerGroupSpec[] = WORK_ORDER_TEAMS.map((team) => ({
  key: team.key,
  label: team.label,
  rows: PEOPLE.filter((t) => t.team === team.key).map((t) => t.name),
}));

const NORTH = new Set(PEOPLE.filter((t) => t.team === "north").map((t) => t.name));
const isFriday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay() === 5;
/** One function for every render: the rows are drawn again only when it is another one. */
const courseDays: NonNullable<PlannerHostOptions["cellProps"]> = (day, row) =>
  row.value !== null && NORTH.has(row.value) && isFriday(day)
    ? { className: "day-away", title: `${row.label}: on a course`, "data-away": "course" }
    : undefined;

export function RowsPlanner() {
  const [search] = useSearchParams();
  const pan = search.get("pan") !== "off";
  const handle = useRef<PlannerHandle>(null);
  const [view, setView] = useState<PlannerView | null>(null);
  /** How many times the planner told: for the e2e. */
  const told = useRef(0);
  const onViewChange = useCallback((v: PlannerView) => {
    told.current += 1;
    setView(v);
  }, []);
  const planner = useMemo<PlannerHostOptions>(
    () => ({
      rows: ROWS,
      groups: GROUPS,
      unplaced: false,
      toolbar: false,
      cornerToday: false,
      cellProps: courseDays,
      handle,
      onViewChange,
      pan,
    }),
    [onViewChange, pan],
  );
  const [visitsState] = useState(() => createMemoryUrlStateAdapter({ tab: "planner" }));
  const visits = useMemo<PlannerHostOptions>(() => ({ toolbar: false }), []);
  const seen = view?.visible;

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-5 max-md:px-3"
      data-testid="planner-rows-page"
      data-design="rows"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold tracking-tight">Work orders, a design's rows</h1>
        <Button
          size="sm"
          variant="outline"
          data-testid="rows-today"
          disabled={view?.atToday}
          onClick={() => handle.current?.today()}
        >
          Today
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-testid="rows-preset"
          onClick={() => handle.current?.setPreset(view?.preset === "day" ? "weeks" : "day")}
        >
          {view?.preset === "day" ? "Weeks" : "Day"}
        </Button>
        <span
          className="text-sm font-semibold tabular-nums"
          data-testid="rows-view"
          data-from={seen?.from}
          data-to={seen?.to}
          data-told={told.current}
        >
          {seen ? `Week ${seen.week}: ${seen.from} – ${seen.to}` : ""}
        </span>
      </div>
      <div className="flex min-h-0 flex-[3] flex-col" data-testid="rows-orders">
        <UdcDataView
          collection="work_orders"
          planner={planner}
          chrome={{ header: false, frame: false, tabs: false, docTab: false, toolbar: false }}
        />
      </div>
      <div className="flex min-h-0 flex-[2] flex-col" data-testid="rows-visits" data-rows="second">
        <UdcDataView
          collection="appointments"
          urlState={visitsState}
          planner={visits}
          chrome={DOCK_CHROME}
        />
      </div>
    </div>
  );
}
