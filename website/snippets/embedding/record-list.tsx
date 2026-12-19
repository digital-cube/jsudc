import { UdcDataView } from "@jsudc/react";
import type { ReactNode } from "react";

type Client = { id: string };
declare function ClientDetails(props: { client: Client }): ReactNode;
declare function ClientNotes(props: { client: Client }): ReactNode;

// A client's page that scrolls as a whole: its locations as a full list, at most ten rows tall.
export const ClientPage = ({ client }: { client: Client }) => (
  <div className="overflow-y-auto">
    <ClientDetails client={client} />
    <UdcDataView
      collection="locations"
      filter={{ field: "client_id", op: "eq", value: client.id }}
      chrome={{ header: false, pagingTogglePlacement: "toolbar" }}
      height="content"
      maxRows={10}
    />
    <ClientNotes client={client} />
  </div>
);
