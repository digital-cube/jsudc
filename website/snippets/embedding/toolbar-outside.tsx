import { UdcDataView } from "@jsudc/react";

// The toolbar is a row of its own above the frame; the pages / infinite toggle sits in it.
export const Teams = () => (
  <UdcDataView
    collection="teams"
    chrome={{ toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" }}
  />
);
