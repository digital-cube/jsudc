import { UdcDataView } from "@jsudc/react";
import { useState } from "react";

const holidays = new Set(["2026-12-25", "2027-01-01", "2027-01-07"]);

// The page's own "planned day" filter drives the Day preset: a column per day of the range.
export function WorkOrdersDays() {
  const [range, setRange] = useState({ from: "2026-12-08", to: "2026-12-12" });
  const planner = {
    // Wins over ?date=&to=; the planner then writes neither.
    dayRange: range,
    // ‹ › (by the range's length), "Today" (one day) and a day of the Week's head.
    onDayRangeChange: (next: { from: string; to: string }) => setRange(next),
    // Shaded in the head and the columns, as in the Week.
    nonWorkingDay: (day: string) => holidays.has(day),
  };
  return <UdcDataView collection="work_orders" planner={planner} />;
}
