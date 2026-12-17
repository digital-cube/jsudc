import { UdcDataView } from "@jsudc/react";
import { QrCode } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";

/**
 * `/host-selection/companies` (M9, TCKRQRJJEQ): a page that holds the table's selection itself
 * (`selection` / `onSelectionChange`), the way a "Generate QR labels" page of devices does. The
 * button in the page header, outside the data view, shows how many rows are selected and acts on
 * their ids. The selection survives a new search or city filter, so rows picked from several
 * filtered views are all kept. The view draws no bulk bar (`chrome.bulkBar: false`), and the
 * header checkbox has a name of the host's. `?visibility=hover` shows the checkboxes only on a
 * row's hover or focus (`selectVisibility="hover"`).
 */
export function HostSelectionRoute() {
  const [params] = useSearchParams();
  const [ids, setIds] = useState<readonly string[]>([]);
  const [printed, setPrinted] = useState<readonly string[] | null>(null);
  const hover = params.get("visibility") === "hover";
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="host-selection-page">
      <div className="flex items-center gap-3 px-6 pt-5">
        <h2 className="text-lg font-semibold tracking-tight">Companies</h2>
        {printed ? (
          <span data-testid="host-printed" className="text-xs text-muted-foreground">
            Labels for {printed.length}
          </span>
        ) : null}
        <button
          type="button"
          data-testid="host-generate"
          data-count={ids.length}
          disabled={ids.length === 0}
          onClick={() => setPrinted(ids)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
        >
          <QrCode className="size-3.5" />
          Generate QR labels
          <span
            data-testid="host-selected-count"
            className="rounded bg-primary-foreground/20 px-1.5 tabular-nums"
          >
            {ids.length}
          </span>
        </button>
        <button
          type="button"
          data-testid="host-clear"
          disabled={ids.length === 0}
          onClick={() => setIds([])}
          className="rounded-md border border-border px-2 py-1.5 text-xs disabled:opacity-50"
        >
          Clear
        </button>
      </div>
      <UdcDataView
        collection="companies"
        urlState="memory"
        chrome={{ header: false, bulkBar: false }}
        searchDebounceMs={0}
        selectable
        selection={ids}
        onSelectionChange={setIds}
        selectionLabels={{
          all: "Select every company shown",
          row: (row) => `Select ${String(row.name ?? row.__meta.id)}`,
        }}
        {...(hover ? { selectVisibility: "hover" as const } : {})}
      />
    </div>
  );
}
