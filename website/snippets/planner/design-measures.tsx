import { UdcDataView } from "@jsudc/react";

// A design's Week (O7): the priority edge inside the bar's border, the unplaced column's fold
// button at its head's end on hover, no "Today" in the corner, the fold-all on the corner's hover.
export const WorkOrdersPlanner = () => (
  <UdcDataView
    collection="work_orders"
    planner={{
      barEdge: "inside",
      unplacedFoldButton: "end-on-hover",
      cornerToday: false,
      cornerFold: "on-hover",
    }}
  />
);
