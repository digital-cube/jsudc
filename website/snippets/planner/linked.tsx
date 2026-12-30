import { createMemoryUrlStateAdapter, UdcDataView } from "@jsudc/react";
import { UdcPlannerLink } from "@jsudc/react/planner";
import { useState } from "react";

// The work orders on top, the regular service visits in their dock: a day of one stands under the
// same day of the other. The first one leads.
export function PlanningPage() {
  // The visits' own filters and tab. The preset and the Day's days are the first planner's.
  const [visitsState] = useState(() => createMemoryUrlStateAdapter());
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <UdcPlannerLink>
        <UdcDataView
          collection="work_orders"
          planner={{
            // An unplaced column in only one of them would make its grid narrower.
            unplaced: false,
            dock: {
              render: ({ narrow }) => (
                <UdcDataView
                  collection="service_visits"
                  urlState={visitsState}
                  // No frame, so both grids start at the same edge.
                  chrome={{ header: false, frame: false, tabs: false, docTab: false }}
                  // One toolbar and one head for both.
                  planner={{ unplaced: false, toolbar: false, head: false }}
                  height={narrow ? "content" : "fill"}
                />
              ),
            },
          }}
        />
      </UdcPlannerLink>
    </div>
  );
}
