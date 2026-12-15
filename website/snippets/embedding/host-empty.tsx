import { type DataViewEmptyStateContext, UdcDataView } from "@jsudc/react";
import { useState } from "react";

// The host's own empty state (0.19.0, J9), and a filter of the host's that counts as one.
export function Tickets({ me }: { me: string }) {
  const [mine, setMine] = useState(false);
  const empty = ({ filtered, clear }: DataViewEmptyStateContext) =>
    filtered ? (
      <div className="tickets-empty">
        <h3>No ticket fits</h3>
        <p>Try another search, or show everyone's tickets.</p>
        {/* clear() clears the view's search, chips and filter tree; the host clears its own. */}
        <button
          type="button"
          onClick={() => {
            clear();
            setMine(false);
          }}
        >
          Start over
        </button>
      </div>
    ) : (
      <div className="tickets-empty">
        <h3>No tickets yet</h3>
        <p>New tickets land here.</p>
      </div>
    );
  return (
    <>
      <label>
        <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
        Mine only
      </label>
      <UdcDataView
        collection="tickets"
        {...(mine ? { filter: { field: "assignee", op: "eq", value: me } } : {})}
        // "Mine only" narrows the list: the empty state says "nothing matches" without a search.
        filtered={mine}
        emptyState={empty}
      />
    </>
  );
}
