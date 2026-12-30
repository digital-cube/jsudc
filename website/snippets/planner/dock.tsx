import type { FilterNode } from "@jsudc/core";
import { createMemoryUrlStateAdapter, UdcDataView } from "@jsudc/react";
import type { PlannerDockContext } from "@jsudc/react/planner";
import { useCallback, useState } from "react";

const TECHNICIANS = ["Ana", "Marko", "Vesna"];
// Nobody of the roster: an empty array too (`is_null` is a field with no array at all).
const UNASSIGNED: FilterNode = { field: "technicians", op: "not_in", value: TECHNICIANS };

// The work orders nobody has yet, in a panel under the planner. The page keeps the panel's size
// and fold (leave the four out and the planner keeps them, per collection).
export function PlanningPage() {
  const [size, setSize] = useState(0.4);
  const [folded, setFolded] = useState(false);
  // The table's own state, not the planner's `?tab=`, `?preset=` and filters.
  const [tableState] = useState(() => createMemoryUrlStateAdapter({ tab: "table" }));

  const render = useCallback(
    (ctx: PlannerDockContext) => (
      <>
        <h2>Unassigned</h2>
        {ctx.folded ? null : (
          <UdcDataView
            collection="work_orders"
            filter={UNASSIGNED}
            urlState={tableState}
            chrome="embedded"
            height={ctx.narrow ? "content" : "fill"}
          />
        )}
      </>
    ),
    [tableState],
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <UdcDataView
        collection="work_orders"
        planner={{
          rows: TECHNICIANS.map((name) => ({ value: name, label: name })),
          dock: {
            render,
            size,
            onSizeChange: setSize,
            folded,
            onFoldedChange: setFolded,
            defaultSize: 0.4,
            minGrid: 224,
            minSize: 88,
          },
        }}
      />
    </div>
  );
}
