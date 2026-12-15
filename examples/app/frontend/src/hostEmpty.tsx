import { type DataViewEmptyStateContext, UdcDataView } from "@jsudc/react";
import { SearchX } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";

/** The host's own filter that leaves nothing: no company has fewer than 0 employees. */
const NONE = { field: "employees", op: "lt", value: 0 } as const;

/**
 * `/host-empty/companies` (0.19.0, J9): a host page whose view's empty state is the host's. With
 * `?custom=1` it passes `emptyState`: its own tile, title, text and a "Start over" button that
 * clears jsudc's search and filters (`ctx.clear()`) and its own "No companies" filter. Without it
 * the built-in empty state draws. "No companies" is a filter of the host's that matches nothing,
 * passed with `filtered`, so the empty state says "nothing matches" without any search. The view
 * selects (`selectable`): the empty row spans the checkbox column too.
 */
export function HostEmptyRoute() {
  const [params] = useSearchParams();
  const [none, setNone] = useState(false);
  const custom = params.get("custom") === "1";
  const emptyState = (ctx: DataViewEmptyStateContext) => (
    <div
      data-testid="host-empty"
      data-filtered={String(ctx.filtered)}
      className="flex flex-col items-center gap-2 px-6 py-12 text-center"
    >
      <div className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
        <SearchX className="size-5" />
      </div>
      <h3 className="text-sm font-semibold" data-testid="host-empty-title">
        {ctx.filtered ? "No company fits" : "No companies yet"}
      </h3>
      <p className="max-w-sm text-xs text-muted-foreground" data-testid="host-empty-text">
        {ctx.filtered ? "Try another search, or start over." : "Add the first one."}
      </p>
      {ctx.filtered ? (
        <button
          type="button"
          data-testid="host-empty-reset"
          className="rounded-md border border-border px-2 py-1 text-xs"
          onClick={() => {
            ctx.clear();
            setNone(false);
          }}
        >
          Start over
        </button>
      ) : null}
    </div>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="host-empty-page">
      <div className="flex items-center gap-3 px-6 pt-5">
        <h2 className="text-lg font-semibold tracking-tight">Companies</h2>
        <button
          type="button"
          data-testid="host-none"
          className="ml-auto rounded-md border border-border px-2 py-1 text-xs"
          onClick={() => setNone((on) => !on)}
        >
          {none ? "All companies" : "No companies"}
        </button>
      </div>
      <UdcDataView
        collection="companies"
        chrome={{ header: false }}
        searchDebounceMs={0}
        selectable
        {...(none ? { filter: NONE, filtered: true } : {})}
        {...(custom ? { emptyState } : {})}
      />
    </div>
  );
}
