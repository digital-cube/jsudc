import type { Row } from "@jsudc/core";
import { UdcDataView } from "@jsudc/react";
import type { PlannerCardContext } from "@jsudc/react/planner";
import { Button } from "@jsudc/react/ui";

// "Assign" across the bottom of each unplaced card: a real button under the card's content,
// outside the card's own button. Tab reaches it after its card; a press on it drags nothing and
// a click on it does not open the order.
export function Dispatch({ onAssign }: { onAssign: (id: string) => void }) {
  const planner = {
    canDrag: (row: Row) => row.status !== "done",
    renderCardActions: (row: Row, ctx: PlannerCardContext) =>
      ctx.placement === "unplaced" ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={ctx.pending}
          onClick={() => onAssign(row.__meta.id)}
        >
          Assign
        </Button>
      ) : null,
  };
  return <UdcDataView collection="work_orders" planner={planner} />;
}
