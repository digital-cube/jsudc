import { UdcDataView } from "@jsudc/react";
import type { PlannerDayRange } from "@jsudc/react/planner";
import { useState } from "react";

// The page's own "planned day" filter: the Week scrolls to its days and marks them.
export function WorkOrdersWeek() {
  const [planned, setPlanned] = useState<PlannerDayRange | null>({
    from: "2027-02-01",
    to: "2027-02-03",
  });
  // An inline object is fine: the planner scrolls when the days change, not on every render.
  const planner = planned ? { focusRange: planned } : {};
  return (
    <>
      <button type="button" onClick={() => setPlanned(null)}>
        Clear planned days
      </button>
      <UdcDataView collection="work_orders" planner={planner} />
    </>
  );
}
