import { UdcDataView } from "@jsudc/react";
import { useParams, useSearchParams } from "react-router";

/**
 * `/pinned-columns/:collection` (Q6): pinned columns in a table laid out by its content, with the
 * host's `columnResize={{ layout: "auto" }}` over the view's own block. `repos` pins its first
 * column (`?tab=table`: it opens on its cards), `companies` its first two, side by side; both
 * tables are wider than a 1440 px window.
 *
 *   ?select=1       the checkbox column before them
 *   ?virtualize=1   the row window on, whatever the number of rows
 */
export function PinnedColumnsRoute() {
  const { collection = "companies" } = useParams();
  const [params] = useSearchParams();
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="pinned-columns-page">
      <UdcDataView
        key={collection}
        collection={collection}
        chrome={{ header: false }}
        columnResize={{ layout: "auto" }}
        selectable={params.get("select") === "1"}
        {...(params.get("virtualize") === "1" ? { virtualize: true } : {})}
      />
    </div>
  );
}
