import { UdcDataView } from "@jsudc/react";

// The lanes board at phone width as the desktop's grid of lanes × columns (O6), not a lane picker.
export const TicketsBoard = () => (
  <UdcDataView collection="tickets" kanbanLanes={{ lanesNarrow: "grid" }} />
);
