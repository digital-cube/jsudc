import { UdcDataView } from "@jsudc/react";
import { useState } from "react";

// The width of the technicians' names, kept by the app: one per account.
export function WorkOrders({ saved, save }: { saved: number; save: (px: number) => void }) {
  const [width, setWidth] = useState(saved);
  return (
    <UdcDataView
      collection="work_orders"
      planner={{
        rowHeadWidth: width,
        // Once at the end of a drag, and at each key.
        onRowHeadWidthChange: (px) => {
          setWidth(px);
          save(px);
        },
        rowHeadResize: { min: 140, max: 420, minDays: 480, above: 900 },
      }}
    />
  );
}
