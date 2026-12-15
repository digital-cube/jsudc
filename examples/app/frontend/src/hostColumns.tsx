import { UdcColumnsMenu, UdcDataView, type UdcTableColumns } from "@jsudc/react";
import { useState } from "react";

/**
 * `/host-columns/companies` (0.19.0, J4): the companies view, whose `column_visibility` is on,
 * drawn by a host whose toolbar stands outside the view (`chrome.toolbar: false`). The view hands
 * the "Table columns" menu's state to the host (`onTableColumns`) and the host's toolbar draws
 * `<UdcColumnsMenu columns={…} />`. The rows are always windowed (`virtualize`), so a hidden
 * column can be checked against the spacer rows, the sticky header and the sideways scroll.
 */
export function HostColumnsRoute() {
  const [columns, setColumns] = useState<UdcTableColumns | null>(null);
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="host-columns-page">
      <div className="flex items-center gap-3 px-6 pt-5 pb-3" data-testid="host-columns-bar">
        <h2 className="text-lg font-semibold tracking-tight">Companies</h2>
        <span className="ml-auto" />
        <UdcColumnsMenu columns={columns} />
      </div>
      <UdcDataView
        collection="companies"
        chrome={{ header: false, toolbar: false }}
        virtualize
        onTableColumns={setColumns}
      />
    </div>
  );
}
