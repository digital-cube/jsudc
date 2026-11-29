import { UdcDataView } from "@jsudc/react";

// The archive opens oldest first; the inbox keeps the view's default_sort (newest first).
export const Archive = () => (
  <UdcDataView
    collection="messages"
    filter={{ field: "folder", op: "eq", value: "archive" }}
    defaultSort={[{ field: "received_at", dir: "asc" }]} // instead of the view's default_sort
  />
);

// No default order at all: the source's own (by id, or its defaultSort).
export const Unsorted = () => <UdcDataView collection="messages" defaultSort={[]} />;
