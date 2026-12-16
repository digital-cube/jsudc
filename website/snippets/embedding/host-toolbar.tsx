import { type DataViewHostCount, type Messages, UdcDataView, UdcI18nProvider } from "@jsudc/react";
import { useState } from "react";

// The host draws the title with the count; the data view draws the rows alone (0.19.0, J1).
export function SupportQueue({ queue }: { queue: string }) {
  const [count, setCount] = useState<DataViewHostCount | null>(null);
  // `total` is null when the source does not count: say what is loaded instead.
  const shown = count ? (count.total ?? count.loaded) : "…";
  return (
    <section>
      <h2>
        {queue} ({shown})
      </h2>
      <UdcDataView
        collection="tickets"
        filter={{ field: "queue", op: "eq", value: queue }}
        chrome={{ preset: "embedded", toolbar: false }}
        onCount={setCount}
      />
    </section>
  );
}

// A toolbar of the view's own, with the host's control right after the search (J2), every
// keystroke searched at once (J3) and the search named for this collection.
export function MyTickets({ mine, onMine }: { mine: boolean; onMine: (on: boolean) => void }) {
  return (
    <UdcDataView
      collection="tickets"
      {...(mine ? { filter: { field: "assignee", op: "eq", value: "me" } } : {})}
      searchDebounceMs={0}
      toolbarAfterSearch={
        <label>
          <input type="checkbox" checked={mine} onChange={(e) => onMine(e.target.checked)} /> Mine
          only
        </label>
      }
    />
  );
}

// An "Overview" button before the paging toggle (L6), and the count drawn by the host with the
// rows there are without the user's search (L7): "7 of 23 clients".
export function Clients({ onOverview }: { onOverview: () => void }) {
  return (
    <UdcDataView
      collection="clients"
      countUnfiltered
      toolbarBeforePaging={
        <button type="button" onClick={onOverview}>
          Overview
        </button>
      }
      renderCount={({ total, filtered, unfiltered_total }) =>
        filtered && unfiltered_total !== null
          ? `${total} of ${unfiltered_total} clients`
          : `${total ?? "…"} clients`
      }
    />
  );
}

// The input's accessible name: `TBL_<COLLECTION>.SEARCH_LABEL`, else the app's "Search".
const messages: Messages = {
  TBL_TICKETS: {
    SEARCH_LABEL: { en: "Search tickets", sr: "Pretraga tiketa" },
    SEARCH_PLACEHOLDER: { en: "Title, number or customer…" },
  },
};

export const Tickets = () => (
  <UdcI18nProvider messages={messages}>
    <SupportQueue queue="Support" />
  </UdcI18nProvider>
);
