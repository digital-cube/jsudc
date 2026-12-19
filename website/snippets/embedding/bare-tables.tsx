import { UdcDataView } from "@jsudc/react";
import type { ReactNode } from "react";

type Location = { id: string };
declare function LocationDetails(props: { location: Location }): ReactNode;
declare function navigate(to: string): void;

// A location's page: two of its collections as plain tables in the page's flow.
export const LocationPage = ({ location }: { location: Location }) => (
  <div className="overflow-y-auto">
    <LocationDetails location={location} />
    <h2>Devices at the location</h2>
    <UdcDataView
      collection="devices"
      filter={{ field: "location_id", op: "eq", value: location.id }}
      chrome="bare"
      urlState="memory"
      onRowActivate={(row) => navigate(`/devices/${row.__meta.id}`)}
    />
    <h2>Latest tickets</h2>
    <UdcDataView
      collection="tickets"
      filter={{ field: "location_id", op: "eq", value: location.id }}
      chrome="bare"
      urlState="memory"
      defaultSort={[{ field: "created_at", dir: "desc" }]}
      pageSize={10}
    />
  </div>
);
