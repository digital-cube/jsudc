import { UdcDataView } from "@jsudc/react";

// A technician reads only their own row: no Unassigned column for them — no strip, no undated
// query — and the orders with nobody are drawn nowhere (not in a no-value row) nor counted.
// A dispatcher gets the view's column (`unplaced` absent).
export function Schedule({ me, isTechnician }: { me: string; isTechnician: boolean }) {
  const planner = isTechnician
    ? { rows: [{ value: me, label: "Me" }], unplaced: false as const }
    : { rows: [{ value: me, label: "Me" }] };
  return <UdcDataView collection="work_orders" planner={planner} />;
}
