import type { FilterNode, Row } from "@jsudc/core";
import { UdcDataView } from "@jsudc/react";
import { useState } from "react";

const COMPANIES = "companies";
/** The location's scope: the companies of one city, as vivex-crm-app's devices of a location. */
const IN_CITY: FilterNode = { field: "city", op: "eq", value: "Beograd" };
/** "The newest 10", here the 10 largest employers: a default sort and a page size, nothing else. */
const LARGEST = [{ field: "employees", dir: "desc" }] as const;

/**
 * `/record/bare` (N12, 0.22.0): a record page that scrolls as a whole, as vivex-crm-app's location
 * page, with two plain tables in its flow: `<UdcDataView chrome="bare" />`. No toolbar, footer,
 * frame or inner scroll; the view's columns, cells and colours; a row click is the host's
 * (`onRowActivate`). `?pageSize=N` the rows of the first table (default 8). Each view keeps its
 * state in memory.
 */
export function BareRecordPageRoute() {
  const [opened, setOpened] = useState<Row | null>(null);
  return (
    <div className="udc-scroll-thin min-h-0 flex-1 overflow-y-auto" data-testid="record-page">
      <div className="mx-auto max-w-5xl px-6 py-6">
        <section data-testid="record-before" className="rounded-lg border border-border p-5">
          <h1 className="text-lg font-semibold tracking-tight">Beograd, Knez Mihailova 12</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            A location's record: its details here, then two plain tables in the page's flow. The
            page scrolls as a whole; a wide table scrolls sideways in its own box.
          </p>
          <p className="mt-2 text-[13px]" data-testid="opened-row">
            {opened ? `Opened: ${String(opened.name)}` : "Click a row to open it."}
          </p>
        </section>

        <h2 className="mt-6 mb-2 text-[15px] font-semibold" data-testid="heading-companies">
          Companies at the location
        </h2>
        <div data-testid="bare-companies">
          <UdcDataView
            collection={COMPANIES}
            urlState="memory"
            chrome="bare"
            filter={IN_CITY}
            pageSize={8}
            onRowActivate={setOpened}
          />
        </div>

        <h2 className="mt-6 mb-2 text-[15px] font-semibold" data-testid="heading-largest">
          Largest employers
        </h2>
        <div data-testid="bare-largest">
          <UdcDataView
            collection={COMPANIES}
            urlState="memory"
            chrome="bare"
            defaultSort={LARGEST}
            pageSize={10}
            onRowActivate={setOpened}
          />
        </div>

        <section data-testid="record-after" className="mt-6 rounded-lg border border-border p-5">
          <h2 className="text-[15px] font-semibold">Notes</h2>
          {Array.from({ length: 4 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: filler text
            <p key={i} className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
              Visit {i + 1}: the technician checked the devices on site and agreed the next service.
              Follow-up in two weeks.
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}
