import { UdcDataView } from "@jsudc/react";

// The lanes board's corner prints "Prioritet" instead of the lane field's name.
export function TicketsBoard() {
  return <UdcDataView collection="tickets" kanbanLanes={{ cornerLabel: "Prioritet" }} />;
}
