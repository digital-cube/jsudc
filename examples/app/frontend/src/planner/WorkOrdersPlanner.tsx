import { UdcDataView, useUdcClient } from "@jsudc/react";
import type {
  PlannerChange,
  PlannerDayRange,
  PlannerGroupSpec,
  PlannerHostOptions,
  PlannerRowSpec,
} from "@jsudc/react/planner";
import { Checkbox, DateRangePicker, Segmented } from "@jsudc/react/ui";
import { FREE_TECHNICIAN, TECHNICIANS, WORK_ORDER_TEAMS } from "@jsudc/shared/work-orders";
import { useMemo, useState } from "react";

/*
 * `/planner` (J8b): the `work_orders` collection with the `planner` renderer and the host's
 * `planner` prop, what a CRM does with it. The roster is the host's (`rows`: every technician,
 * Vesna without a single work order included), the teams too (`groups`: a person's team is not
 * a field of the work order). A holiday is a `nonWorkingDay`, a weekend refuses a drop
 * (`canDrop`), a finished order does not move (`canDrag`), a click on a day is `onDayOpen`, a
 * late order carries a mark (`renderBar`). Writes: "jsudc" lets the planner send its patch;
 * "host" answers `beforeChange` with `"handled"` after writing the change itself, as a CRM's
 * server action would (here the same `mutate`, sent by the page).
 *
 * "Planned days" is the page's own filter, as Vivex's "Planned day": a range set there is the
 * Day preset's `dayRange` — a column per day, an order over several days a card in each (its
 * "2/3" mark is `ctx.day`) — and the Day's ‹ › and "Today" come back through
 * `onDayRangeChange`. Cleared, the Day keeps its days in the URL (`?date=&to=`).
 *
 * "Show free people" is Vivex's check box of the same name: off, the planner's `hideEmptyRows`
 * draws only the technicians with an order in the loaded weeks (or the Day's days), a team with
 * nobody left not at all; "Move to…" still offers everyone.
 */

type Writes = "jsudc" | "host";

const ROWS: PlannerRowSpec[] = [...TECHNICIANS, FREE_TECHNICIAN].map((t) => ({
  value: t.name,
  label: t.name,
  team: t.team,
}));

const GROUPS: PlannerGroupSpec[] = WORK_ORDER_TEAMS.map((team) => ({
  key: team.key,
  label: team.label,
  rows: ROWS.filter((r) => r.team === team.key).map((r) => r.value),
}));

/** Armistice Day, a public holiday in Serbia: shaded as a day off. */
const isHoliday = (day: string) => day.endsWith("-11-11");

/** Saturday or Sunday, of a `YYYY-MM-DD`. */
const weekend = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
};

export function WorkOrdersPlanner() {
  const client = useUdcClient();
  const [writes, setWrites] = useState<Writes>("jsudc");
  const [openedDay, setOpenedDay] = useState<string | null>(null);
  const [last, setLast] = useState<PlannerChange | null>(null);
  const [plannedDays, setPlannedDays] = useState<PlannerDayRange | null>(null);
  const [showFree, setShowFree] = useState(true);

  const planner = useMemo<PlannerHostOptions>(
    () => ({
      rows: ROWS,
      groups: GROUPS,
      hideEmptyRows: !showFree,
      nonWorkingDay: isHoliday,
      onDayOpen: setOpenedDay,
      canDrag: (row) => row.status !== "done",
      canDrop: (_row, target) => !weekend(target.day),
      ...(plannedDays ? { dayRange: plannedDays, onDayRangeChange: setPlannedDays } : {}),
      // A card (the Day, the unplaced column): the bar's content, and which of the order's
      // days the card is when it has several.
      renderCard: (row, ctx) => (
        <>
          <span className="truncate">{ctx.title}</span>
          {ctx.day && ctx.day.of > 1 ? (
            <span
              data-testid="card-day-of"
              className="shrink-0 rounded bg-muted px-1 text-[10px] font-semibold tabular-nums"
            >
              {ctx.day.index}/{ctx.day.of}
            </span>
          ) : null}
          {row.status === "late" ? (
            <span
              data-testid="bar-late"
              className="rounded bg-sem-danger px-1 text-[10px] font-semibold text-white uppercase"
            >
              late
            </span>
          ) : null}
        </>
      ),
      renderBar: (row, ctx) => (
        <>
          <span className="truncate">{ctx.title}</span>
          {row.status === "late" ? (
            <span
              data-testid="bar-late"
              className="rounded bg-sem-danger px-1 text-[10px] font-semibold text-white uppercase"
            >
              late
            </span>
          ) : null}
        </>
      ),
      ...(writes === "host"
        ? {
            beforeChange: async (change: PlannerChange) => {
              setLast(change);
              // The CRM's server action: it writes the change itself.
              await client.mutate({
                collection: "work_orders",
                op: "update",
                id: change.row.__meta.id,
                row: change.patch,
                expected_version: change.row.__meta.version,
              });
              return "handled" as const;
            },
          }
        : {
            beforeChange: (change: PlannerChange) => {
              setLast(change);
              return change.patch;
            },
          }),
    }),
    [client, writes, plannedDays, showFree],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-5" data-testid="planner-page">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold tracking-tight">Work orders</h1>
        <p className="text-[13px] text-muted-foreground">
          The technicians' roster and teams are the host's; drag a bar to another person or day.
        </p>
        <Segmented<Writes>
          aria-label="Writes"
          data-testid="planner-writes"
          value={writes}
          onChange={setWrites}
          options={[
            { value: "jsudc", label: "jsudc", testId: "planner-writes-jsudc" },
            { value: "host", label: "host (handled)", testId: "planner-writes-host" },
          ]}
        />
        <div className="flex items-center gap-2 text-[13px]">
          <Checkbox
            id="planner-show-free"
            data-testid="planner-show-free"
            checked={showFree}
            onCheckedChange={(v) => setShowFree(v === true)}
          />
          <label htmlFor="planner-show-free">Show free people</label>
        </div>
        <div className="w-56" data-testid="planner-planned-days">
          <DateRangePicker
            aria-label="Planned days"
            placeholder="Planned days"
            clearable
            value={plannedDays}
            onChange={(r) => setPlannedDays(r?.from ? { from: r.from, to: r.to ?? r.from } : null)}
          />
        </div>
        <span className="text-xs text-muted-foreground" data-testid="planner-opened-day">
          {openedDay ? `Opened ${openedDay}` : ""}
        </span>
        <span className="text-xs text-muted-foreground" data-testid="planner-last-change">
          {last
            ? `${last.kind}: ${last.fromRow ?? "—"} → ${last.toRow ?? "—"}, ${last.day}..${last.lastDay}`
            : ""}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <UdcDataView collection="work_orders" planner={planner} />
      </div>
    </div>
  );
}
