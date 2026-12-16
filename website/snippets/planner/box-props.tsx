import type { Row } from "@jsudc/core";
import { UdcDataView } from "@jsudc/react";
import type { PlannerBoxProps } from "@jsudc/react/planner";

// The order's priority on the box of its bar and of its cards (the Day's, the unplaced
// column's, the drop preview): the page's stylesheet colours them by it, over the status tone.
const priorityBox = (row: Row): PlannerBoxProps => ({
  "data-priority": row.status === "done" ? "none" : String(row.priority ?? "normal"),
});

export function WorkOrdersByPriority() {
  const planner = { barProps: priorityBox, cardProps: priorityBox };
  return (
    <div className="work-orders">
      <UdcDataView collection="work_orders" planner={planner} />
    </div>
  );
}
