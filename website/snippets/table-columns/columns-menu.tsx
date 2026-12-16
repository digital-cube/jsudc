import { UdcColumnsMenu, UdcDataView, type UdcTableColumns } from "@jsudc/react";
import { useState } from "react";

// A host with a toolbar of its own (0.19.0, J4): the view hands it the columns menu's state, the
// host's toolbar draws the menu. The hidden ids are the host's too: kept with its other settings.
export function Companies({ saved }: { saved: string[] }) {
  const [columns, setColumns] = useState<UdcTableColumns | null>(null);
  const [hidden, setHidden] = useState<string[]>(saved);
  return (
    <>
      <div className="my-toolbar">
        <h2>Companies</h2>
        <UdcColumnsMenu columns={columns} />
      </div>
      <UdcDataView
        collection="companies"
        chrome={{ toolbar: false }}
        columnVisibility
        hiddenColumns={hidden}
        onHiddenColumnsChange={setHidden}
        onTableColumns={setColumns}
      />
    </>
  );
}
