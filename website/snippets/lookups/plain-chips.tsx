import { UdcClient } from "@jsudc/core/client";
import { UdcDataView, type UdcLinks, UdcProvider } from "@jsudc/react";
import { RENDERERS } from "@jsudc/react/all";

const client = new UdcClient({ httpUrl: "" });

// One embedded mail list: the app has a screen for messages, none for labels or people.
const links: UdcLinks = {
  // null: no view of that collection, so its chips and labels are plain text and a click on
  // one is the row's (onRowActivate, row_link). A row_link to it does nothing.
  href: (collection, search) => (collection === "messages" ? `/mail?${search}` : null),
  navigate: (href) => window.location.assign(href),
};

export const Mail = () => (
  <UdcProvider client={client} renderers={RENDERERS} links={links}>
    <UdcDataView collection="messages" />
  </UdcProvider>
);
