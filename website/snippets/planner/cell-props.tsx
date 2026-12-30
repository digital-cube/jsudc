import { UdcDataView } from "@jsudc/react";
import type { PlannerHostOptions } from "@jsudc/react/planner";
import { useMemo } from "react";

// The days nobody of a person's team is there, hatched, with who is away in the tooltip. The
// absences are put in a map first: the function is asked for every loaded day of every row.
export function Schedule({
  absences,
}: {
  absences: { person: string; day: string; note: string }[];
}) {
  const cellProps = useMemo<PlannerHostOptions["cellProps"]>(() => {
    const byCell = new Map(absences.map((a) => [`${a.person} ${a.day}`, a.note]));
    return (day, row) => {
      const note = byCell.get(`${row.value} ${day}`);
      return note ? { className: "day-away", title: note } : undefined;
    };
  }, [absences]);
  return <UdcDataView collection="work_orders" planner={{ cellProps }} />;
}
