import { UdcDataView } from "@jsudc/react";
import type { PlannerChange, PlannerHostOptions } from "@jsudc/react/planner";

const TEAMS = ["Team North", "Team South"];
declare function askForDay(): Promise<string | null>; // your own dialog: "2027-03-16", or null

// A drop on a team's name keeps the order's day. An order with none (`day` is "") gets the one
// the planner's person chooses; without a choice nothing is written.
async function beforeChange(change: PlannerChange) {
  if (!change.rowHead || change.day !== "") return change.patch;
  const day = await askForDay();
  return day ? { ...change.patch, scheduled_for: day } : false;
}

const planner: PlannerHostOptions = {
  rows: TEAMS.map((name) => ({ value: name, label: name })),
  rowHeadDrop: true,
  // A finished order is not given to another team; on the days it may still be moved.
  canDrop: (row, { rowHead }) => !rowHead || row.status !== "done",
  beforeChange,
};

export const TeamsPlanner = () => <UdcDataView collection="work_orders" planner={planner} />;
