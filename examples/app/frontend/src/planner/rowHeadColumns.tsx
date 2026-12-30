import type { PlannerHostOptions } from "@jsudc/react/planner";
import { Button } from "@jsudc/react/ui";
import { TECHNICIANS } from "@jsudc/shared/work-orders";
import { ListFilter } from "lucide-react";

/*
 * `/planner?rowheads=columns` (TCKUY9FREC, R9): Vivex's row heads with columns — the town (64px),
 * the client, the location, the devices, an RC mark — their names in the corner above them and
 * the page's "Filter" above the names. The planner draws no columns of its own: the page lays the
 * SAME grid (`COLUMNS`, with its `min-width`) in `renderCorner`'s names line and in each
 * `renderRowHead`, and `rowHeadScroll` moves all of them together under the heads' width. The
 * values are made up from the technicians' list.
 */

const COLUMNS =
  "grid w-full min-w-[29rem] grid-cols-[4rem_minmax(7.5rem,1fr)_8rem_4rem_2.5rem] items-center gap-x-2";
const TOWNS = ["Beograd", "Niš", "Kragujevac", "Subotica"];

export const rowHeadColumns = (
  busyOnly: boolean,
  onBusyOnly: (on: boolean) => void,
): Pick<PlannerHostOptions, "rowHeadScroll" | "renderCorner" | "renderRowHead"> => ({
  rowHeadScroll: true,
  renderCorner: ({ narrow }) => (
    <div className="flex h-full flex-col" data-testid="host-corner">
      <Button
        size="sm"
        variant="outline"
        className={`mt-1.5 h-6 self-start text-xs ${narrow ? "w-5 px-0" : "px-2"}`}
        aria-label="Only the busy ones"
        aria-pressed={busyOnly}
        data-testid="host-corner-filter"
        onClick={() => onBusyOnly(!busyOnly)}
      >
        <ListFilter className="size-3" />
        {narrow ? null : "Filter"}
      </Button>
      <div className={`udc-planner-corner-names ${COLUMNS}`} data-testid="host-corner-names">
        <span>Town</span>
        <span>Client</span>
        <span>Location</span>
        <span className="text-right">Devices</span>
        <button type="button" title="Remote control" className="text-right">
          RC
        </button>
      </div>
    </div>
  ),
  renderRowHead: (r) => {
    const n = TECHNICIANS.findIndex((t) => t.name === r.label) + 1;
    return (
      <span className={COLUMNS} data-testid="host-head-columns">
        <span className="truncate">{TOWNS[n % TOWNS.length]}</span>
        <span className="truncate font-medium">{r.label}</span>
        <span className="truncate text-muted-foreground">Bulevar {10 + n * 7}</span>
        <span className="text-right tabular-nums">{1 + ((n * 5) % 9)}</span>
        <span className="text-right">{n % 3 === 0 ? "—" : "RC"}</span>
      </span>
    );
  },
});
