import { UdcDataView } from "@jsudc/react";
import type { PlannerHostOptions } from "@jsudc/react/planner";

const weekday = (day: string, style: "narrow" | "long") =>
  new Intl.DateTimeFormat("en", { weekday: style, timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );

// The design's heads: "M 07" in the Week with a pill on today, "Tuesday 08/12" with the day's
// work orders in the Day, "Week 50", a team's head with chips, "Free" in an empty day cell.
const heads: PlannerHostOptions = {
  renderDayHead: (day, ctx) =>
    ctx.preset === "weeks" ? (
      <span className={ctx.today ? "today-pill" : undefined}>
        {weekday(day, "narrow")} {day.slice(8, 10)}
      </span>
    ) : (
      <span>
        {weekday(day, "long")} {day.slice(8, 10)}/{day.slice(5, 7)}{" "}
        <span className="chip">{ctx.count} work orders</span>
      </span>
    ),
  renderWeekHead: (week) => `Week ${week.week}`,
  renderEmptyCell: (_day, _row, ctx) => (ctx.weekend ? null : (ctx.label ?? "Free")),
  renderGroupHead: (team, ctx) => (
    <>
      <strong>{team.label}</strong>
      <span className="chip">{ctx.rowCount} people</span>
      <span className="chip">{ctx.itemCount} orders</span>
    </>
  ),
};

export function WorkOrdersPlanner({ teams }: { teams: PlannerHostOptions["groups"] }) {
  return <UdcDataView collection="work_orders" planner={{ ...heads, groups: teams }} />;
}
