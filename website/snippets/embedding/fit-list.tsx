import { UdcDataView } from "@jsudc/react";

// A pane of a set height: the card ends under ten rows and its pager, and a long list fills the
// pane and scrolls inside. Infinite's "All N rows loaded" is a bar pinned under the rows.
export const ClientsPane = () => (
  <div className="flex h-[734px] flex-col">
    <UdcDataView
      collection="clients"
      chrome={{ header: false, pagingTogglePlacement: "toolbar", footerPlacement: "pinned" }}
      height="fit"
    />
  </div>
);
