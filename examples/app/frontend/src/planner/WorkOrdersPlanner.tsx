import type { Row } from "@jsudc/core";
import { UdcDataView, useUdcClient, useUdcMutate } from "@jsudc/react";
import type {
  PlannerBarContext,
  PlannerBoxProps,
  PlannerCardContext,
  PlannerChange,
  PlannerDayRange,
  PlannerGroupSpec,
  PlannerHandle,
  PlannerHostOptions,
  PlannerRowSpec,
  PlannerView,
} from "@jsudc/react/planner";
import {
  Button,
  Checkbox,
  DateRangePicker,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  Segmented,
} from "@jsudc/react/ui";
import { FREE_TECHNICIAN, TECHNICIANS, WORK_ORDER_TEAMS } from "@jsudc/shared/work-orders";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { rowHeadColumns } from "./rowHeadColumns";

/*
 * `/planner` (J8b): the `work_orders` collection with the `planner` renderer and the host's
 * `planner` prop, what a CRM does with it. The roster is the host's (`rows`: every technician,
 * Vesna without a single work order included), the teams too (`groups`: a person's team is not
 * a field of the work order). A holiday is a `nonWorkingDay`, a weekend refuses a drop
 * (`canDrop`), a finished order does not move (`canDrag`), a click on a day is `onDayOpen`, a
 * late order carries a mark (`renderBar`). Writes: "jsudc" lets the planner send its patch;
 * "host" answers `beforeChange` with `"handled"` after writing the change itself, as a CRM's
 * server action would (here the same `mutate`, sent by the page).
 *
 * "Planned days" is the page's own filter, as Vivex's "Planned day": a range set there is the
 * Day preset's `dayRange` — a column per day, an order over several days a card in each (its
 * "2/3" mark is `ctx.day`) — and the Day's ‹ › and "Today" come back through
 * `onDayRangeChange`. Cleared, the Day keeps its days in the URL (`?date=&to=`). The same range
 * is the Week's `focusRange`: the strip scrolls to it (loading the weeks that hold it) and marks
 * its days; cleared, the marks go and the strip stays. A link may carry it
 * (`/planner?planned=2027-02-01..2027-02-03`), as a CRM's saved filter would.
 *
 * "Show free people" is Vivex's check box of the same name: off, the planner's `hideEmptyRows`
 * draws only the technicians with an order in the loaded weeks (or the Day's days), a team with
 * nobody left not at all; "Move to…" still offers everyone.
 *
 * "Assign" is Vivex's ghost button across the bottom of a card (`renderCardActions`): on the
 * unplaced column's cards, a real button outside the card's own — Tab reaches it after its card,
 * a press on it drags nothing, a click on it opens a menu of the technicians, not the order.
 *
 * "Unassigned column" off is Vivex's technician, who reads only their own row: the host's
 * `unplaced: false` draws no column (no strip, no undated query), and the orders with nobody are
 * drawn nowhere — not in a no-value row — nor counted. Its side is the view's
 * (`planner_options.unplaced.side` in `view.yaml`: `end` here, `start` puts it before the people).
 *
 * "Priority look" is Vivex's Work orders design (`?look=priority`): every bar and card carries the
 * order's priority as `data-priority` (`barProps` / `cardProps`; a work order has no priority
 * field, so the page derives one from its id), and the page's stylesheet (`index.css`,
 * `[data-look="priority"]`) colours a bar's edge and fill by it over the status tone, sets its
 * padding and gap, and puts the Day's cells and day heads on a grey — the people and the corner
 * stay white.
 *
 * "Host layout" is Vivex's M10 design (`?layout=host`, TCKQYP9UPK): the planner's own toolbar off
 * (`toolbar: false`) and the page's above it driving the planner through `handle` (`setPreset`,
 * `today`, `step`) and `onViewChange` (the preset, the Day's label); the data view without its
 * card (`chrome.frame: false`) in a panel of the page's, the planner flat in it
 * (`--udc-planner-padding: 0`) and its teams further apart (`--udc-frame-gap`); the unplaced
 * column as one list (`unplacedSections: false`) under a head of the page's
 * (`renderUnplacedHead`, the fold button staying the library's); a row head with an avatar that
 * goes in the narrow layout (`ctx.narrow`); and a preview line that follows the focus of a bar
 * or a card (`barProps` / `cardProps`' `onFocus` / `onBlur`), the arrows' as a click's. Under
 * 768px of the planner's own width (a phone) the column stacks above the grid either way.
 *
 * "Host heads" is the second half of Vivex's M10 design (`?heads=host`, TCK6Q65QUP): the Week's
 * day heads as "M 07" with a pill on today and its weeks as "Week 50" (`renderDayHead`,
 * `renderWeekHead`), the Day's head as "Tuesday 08/12" with the number of work orders that day
 * (`ctx.count`), "No work orders" in a technician's empty day cell (`renderEmptyCell`; a view
 * may say it in YAML instead, `planner_options.empty_cell_label`), a team's head with chips for
 * its people and orders beside the library's fold button (`renderGroupHead`), and the page's
 * stylesheet (`[data-heads="host"]`) setting the bar's tokens — 28px tall in a 34px line, a 1px
 * border, 6px corners — a Week weekend shade of its own and the team heads' ground.
 *
 * `?design=o7` (TCKJ2WMDM6, O7 + O8): Vivex's Week as its design measures it — rows of at least
 * 72px with the name block at the top (`--udc-planner-row-min-height`, `-row-padding`,
 * `-row-head-align` / `-padding`), 46px bars in a 56px day (`--udc-planner-bar-inset`) with the
 * priority edge inside the 1px border (`barEdge: "inside"`), an "Unassigned" head of 60px
 * without its line, its sentence below and the fold button at its end on hover
 * (`unplacedFoldButton`), an empty corner at rest (`cornerToday: false`, `cornerFold:
 * "on-hover"`), an 82px head (`--udc-planner-head-day-height`) and the Day's one column the
 * width of a phone (`--udc-planner-day-column-min: 0`). The stylesheet is `[data-design="o7"]`.
 *
 * `?design=p7` (TCKUYC2MJ5, P7 + P13): O7's page with the rest of the design — the "Unassigned"
 * head's fold button out of the flow, 10px from the head's top (`unplacedFoldButton:
 * "end-overlay"`, `--udc-planner-unplaced-fold-top`), so its sentence runs the head's width; a
 * 290px column (272px cards: its 1px borders, the list's 8px padding) whose cards have the
 * design's padding with the ⋯ on the title's line only (`cardMenuRoom: "title-line"`,
 * `--udc-planner-card-padding`) and a second line of their own; the Day's cells with 8px padding and gap; a line under each team's band and a 16px
 * chevron. The stylesheet is `[data-design="p7"]` (O7's tokens too).
 *
 * `?rowheads=resize` (TCKMMM5YRU, R8): the line between the technicians and the days is dragged
 * (`rowHeadResize`), beside the "Unassigned" column; the planner keeps the width itself, and
 * under 800px of its own width there is neither the handle nor the width.
 * `?rowheads=columns` (TCKUY9FREC, R9): the heads as five columns with their names in the corner,
 * scrolled sideways on their own (`rowHeadColumns.tsx`), beside the same handle.
 */

type Writes = "jsudc" | "host";

const ROWS: PlannerRowSpec[] = [...TECHNICIANS, FREE_TECHNICIAN].map((t) => ({
  value: t.name,
  label: t.name,
  team: t.team,
}));

const GROUPS: PlannerGroupSpec[] = WORK_ORDER_TEAMS.map((team) => ({
  key: team.key,
  label: team.label,
  rows: ROWS.filter((r) => r.team === team.key).map((r) => r.value),
}));

/** Armistice Day, a public holiday in Serbia: shaded as a day off. */
const isHoliday = (day: string) => day.endsWith("-11-11");

/** The page's "Planned days" from a link (`?planned=YYYY-MM-DD..YYYY-MM-DD`), else none. */
function plannedFromUrl(): PlannerDayRange | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:\.\.(\d{4}-\d{2}-\d{2}))?$/.exec(
    new URLSearchParams(window.location.search).get("planned") ?? "",
  );
  return m?.[1] ? { from: m[1], to: m[2] ?? m[1] } : null;
}

/** An order's priority: a done one has none (the plain surface); else one of three, by its id. */
const PRIORITIES = ["high", "normal", "low"] as const;
function priorityOf(row: Row): string {
  if (row.status === "done") return "none";
  let h = 0;
  for (const ch of String(row.__meta.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PRIORITIES[h % PRIORITIES.length] as string;
}
const priorityBox = (row: Row): PlannerBoxProps => ({ "data-priority": priorityOf(row) });

/** The page's M10 layout from a link (`?layout=host`). */
const hostLayoutFromUrl = () =>
  new URLSearchParams(window.location.search).get("layout") === "host";

/** A technician's initials, for the host layout's avatar. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2);

/** The page's M10 (2/2) heads from a link (`?heads=host`). */
const hostHeadsFromUrl = () => new URLSearchParams(window.location.search).get("heads") === "host";

const WEEKDAY = new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" });
/** "Tuesday" of a `YYYY-MM-DD`. */
const weekdayOf = (day: string) => WEEKDAY.format(new Date(`${day}T12:00:00Z`));
/** "08/12" (day / month) of a `YYYY-MM-DD`. */
const dayMonth = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** The design's day heads: "M 07" in the Week (a pill on today), "Tuesday 08/12 · 5" in the Day. */
const designDayHead: NonNullable<PlannerHostOptions["renderDayHead"]> = (day, ctx) =>
  ctx.preset === "weeks" ? (
    <span
      data-testid="host-day-head"
      className={
        ctx.today
          ? "rounded-full bg-primary px-1.5 py-px text-[11px] font-semibold text-primary-foreground tabular-nums"
          : "text-[11px] tabular-nums"
      }
    >
      {weekdayOf(day).slice(0, 1)} {day.slice(8, 10)}
    </span>
  ) : (
    <span data-testid="host-day-head" className="flex min-w-0 items-center gap-2">
      <span className="truncate">
        {weekdayOf(day)} {dayMonth(day)}
      </span>
      <span
        data-testid="host-day-count"
        className="rounded-full bg-muted px-1.5 text-[11px] font-medium text-muted-foreground tabular-nums"
      >
        {ctx.count} {ctx.count === 1 ? "work order" : "work orders"}
      </span>
    </span>
  );

/** The page's O7 design from a link (`?design=o7`), or with P7 + P13 over it (`?design=p7`). */
const designFromUrl = (): "o7" | "p7" | null => {
  const d = new URLSearchParams(window.location.search).get("design");
  return d === "o7" || d === "p7" ? d : null;
};

/** The page's look from a link (`?look=priority`). */
const lookFromUrl = () => new URLSearchParams(window.location.search).get("look") === "priority";

/** Saturday or Sunday, of a `YYYY-MM-DD`. */
const weekend = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
};

/** The unplaced card's "Assign": a technician picked writes `technicians` (the data view's mutate). */
function AssignAction({
  row,
  ctx,
  onAssigned,
}: {
  row: Row;
  ctx: PlannerCardContext;
  onAssigned: (text: string) => void;
}) {
  const mutate = useUdcMutate("work_orders");
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          data-testid="planner-assign"
          className="h-6 w-full justify-center px-2 text-xs"
          disabled={ctx.pending || ctx.dragging || mutate.isPending}
        >
          Assign
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" data-testid="planner-assign-menu">
        <DropdownMenuLabel>Assign {ctx.title} to</DropdownMenuLabel>
        {ROWS.map((r) => (
          <DropdownMenuItem
            key={r.value}
            data-testid="planner-assign-to"
            // The card leaves the column (this button with it) before the write settles: the
            // promise, not mutate's per-call callbacks, which an unmounted caller never hears.
            onSelect={() =>
              void mutate
                .mutateAsync({
                  op: "update",
                  id: row.__meta.id,
                  row: { technicians: [r.value] },
                  expected_version: row.__meta.version,
                })
                .then(
                  () => onAssigned(`${ctx.title} → ${r.label}`),
                  (e: unknown) => onAssigned(`${ctx.title}: failed (${String(e)})`),
                )
            }
          >
            {r.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The names' width dragged (`?rowheads=resize`), and as columns (`?rowheads=columns`). */
const rowHeadsFromUrl = () => new URLSearchParams(window.location.search).get("rowheads");
const ROW_HEAD_RESIZE = { min: 120, max: 400, minDays: 240, above: 800 };

export function WorkOrdersPlanner() {
  const client = useUdcClient();
  const [writes, setWrites] = useState<Writes>("jsudc");
  const [openedDay, setOpenedDay] = useState<string | null>(null);
  const [last, setLast] = useState<PlannerChange | null>(null);
  const [plannedDays, setPlannedDays] = useState<PlannerDayRange | null>(plannedFromUrl);
  const [showFree, setShowFree] = useState(true);
  const [unplaced, setUnplaced] = useState(true);
  const [assigned, setAssigned] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [priorityLook, setPriorityLook] = useState(lookFromUrl);
  const [hostLayout] = useState(hostLayoutFromUrl);
  const [hostHeads] = useState(hostHeadsFromUrl);
  const [design] = useState(designFromUrl);
  const [rowHeads] = useState(rowHeadsFromUrl);
  const handle = useRef<PlannerHandle>(null);
  const [view, setView] = useState<PlannerView | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const previewBox = useCallback(
    (row: Row, ctx: PlannerBarContext | PlannerCardContext): PlannerBoxProps => ({
      ...priorityBox(row),
      onFocus: () => setPreview(ctx.title),
      onBlur: () => setPreview(null),
    }),
    [],
  );

  const planner = useMemo<PlannerHostOptions>(
    () => ({
      rows: ROWS,
      groups: GROUPS,
      hideEmptyRows: !showFree,
      ...(unplaced ? {} : { unplaced: false as const }),
      ...(rowHeads === "resize" || rowHeads === "columns"
        ? { rowHeadResize: ROW_HEAD_RESIZE }
        : {}),
      ...(rowHeads === "columns"
        ? rowHeadColumns(!showFree, (busyOnly) => setShowFree(!busyOnly))
        : {}),
      nonWorkingDay: isHoliday,
      onDayOpen: setOpenedDay,
      canDrag: (row) => row.status !== "done",
      canDrop: (_row, target) => !weekend(target.day),
      // The order's priority on the box of its bar and its cards, for the page's stylesheet; in
      // the host layout, the preview line follows the focus (a click, Tab or the arrows).
      barProps: hostLayout ? (row, ctx) => previewBox(row, ctx) : priorityBox,
      cardProps: hostLayout ? (row, ctx) => previewBox(row, ctx) : priorityBox,
      ...(hostLayout
        ? {
            toolbar: false,
            handle,
            onViewChange: setView,
            unplacedSections: false,
            renderUnplacedHead: (ctx) => (
              <span
                data-testid="host-unplaced-head"
                className="flex min-w-0 flex-1 items-center gap-2 font-semibold"
              >
                {ctx.folded && !ctx.narrow ? null : <span className="truncate">To plan</span>}
                <span className="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground tabular-nums">
                  {ctx.count}
                </span>
              </span>
            ),
            renderRowHead: (r, ctx) => (
              <span data-testid="host-row-head" className="flex min-w-0 items-center gap-2">
                {ctx.narrow ? null : (
                  <span
                    data-testid="host-avatar"
                    className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-[10px] font-semibold"
                  >
                    {initials(r.label)}
                  </span>
                )}
                <span className="truncate">{r.label}</span>
              </span>
            ),
          }
        : {}),
      ...(hostHeads
        ? {
            renderDayHead: designDayHead,
            renderWeekHead: (w) => <span data-testid="host-week-head">Week {w.week}</span>,
            renderEmptyCell: () => "No work orders",
            renderGroupHead: (g, ctx) => (
              <span data-testid="host-group-head" className="flex min-w-0 items-center gap-2">
                <span className="truncate font-semibold">{g.label}</span>
                <span
                  data-testid="host-group-people"
                  className="rounded-full border border-border bg-surface px-2 text-[11px] font-medium tabular-nums"
                >
                  {ctx.rowCount} people
                </span>
                <span
                  data-testid="host-group-orders"
                  className="rounded-full bg-primary/10 px-2 text-[11px] font-medium text-primary tabular-nums"
                >
                  {ctx.itemCount} orders
                </span>
              </span>
            ),
          }
        : {}),
      ...(design
        ? {
            barEdge: "inside" as const,
            unplacedFoldButton:
              design === "p7" ? ("end-overlay" as const) : ("end-on-hover" as const),
            ...(design === "p7" ? { cardMenuRoom: "title-line" as const } : {}),
            cornerToday: false,
            cornerFold: "on-hover" as const,
            renderUnplacedHead: (ctx) => (
              <span data-testid="design-unplaced-head" className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold tracking-wide uppercase">Unassigned</span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {ctx.count}
                  </span>
                </span>
                {ctx.folded ? null : (
                  <span className="truncate text-xs font-normal text-muted-foreground">
                    Drag onto a technician to assign
                  </span>
                )}
              </span>
            ),
            renderRowHead: (r, ctx) => (
              <span data-testid="design-row-head" className="flex min-w-0 flex-col">
                <span className="truncate text-[13px] font-semibold">{r.label}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {ctx.count} {ctx.count === 1 ? "work order" : "work orders"}
                </span>
              </span>
            ),
          }
        : {}),
      // The page's filter: the Day's days, and the Week's range to scroll to and mark.
      ...(plannedDays
        ? { dayRange: plannedDays, onDayRangeChange: setPlannedDays, focusRange: plannedDays }
        : {}),
      // A card (the Day, the unplaced column): the bar's content, and which of the order's
      // days the card is when it has several.
      renderCard: (row, ctx) =>
        design === "p7" ? (
          // P13: the title's line (the ⋯'s room) and a line under it at the card's full width.
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="udc-planner-card-title-line truncate font-semibold">{ctx.title}</span>
            <span
              data-testid="card-second-line"
              className="truncate text-[11px] font-normal text-muted-foreground"
            >
              {String(row.status ?? "")} · Bulevar kralja Aleksandra 73, Beograd, Srbija
            </span>
          </span>
        ) : (
          <>
            <span className="truncate">{ctx.title}</span>
            {ctx.day && ctx.day.of > 1 ? (
              <span
                data-testid="card-day-of"
                className="shrink-0 rounded bg-muted px-1 text-[10px] font-semibold tabular-nums"
              >
                {ctx.day.index}/{ctx.day.of}
              </span>
            ) : null}
            {row.status === "late" ? (
              <span
                data-testid="bar-late"
                className="rounded bg-sem-danger px-1 text-[10px] font-semibold text-white uppercase"
              >
                late
              </span>
            ) : null}
          </>
        ),
      // Vivex's "Assign" across the bottom of an unplaced card, under a divider.
      renderCardActions: (row, ctx) =>
        ctx.placement === "unplaced" ? (
          <AssignAction row={row} ctx={ctx} onAssigned={setAssigned} />
        ) : null,
      renderBar: (row, ctx) => (
        <>
          <span className="truncate">{ctx.title}</span>
          {row.status === "late" ? (
            <span
              data-testid="bar-late"
              className="rounded bg-sem-danger px-1 text-[10px] font-semibold text-white uppercase"
            >
              late
            </span>
          ) : null}
        </>
      ),
      ...(writes === "host"
        ? {
            beforeChange: async (change: PlannerChange) => {
              setLast(change);
              // The CRM's server action: it writes the change itself.
              await client.mutate({
                collection: "work_orders",
                op: "update",
                id: change.row.__meta.id,
                row: change.patch,
                expected_version: change.row.__meta.version,
              });
              return "handled" as const;
            },
          }
        : {
            beforeChange: (change: PlannerChange) => {
              setLast(change);
              return change.patch;
            },
          }),
    }),
    [
      client,
      writes,
      plannedDays,
      showFree,
      unplaced,
      hostLayout,
      hostHeads,
      design,
      previewBox,
      rowHeads,
    ],
  );

  return (
    <div
      // A phone: the page scrolls and the planner keeps a screen's height of its own.
      className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-5 max-md:overflow-y-auto max-md:px-3"
      data-testid="planner-page"
      data-look={priorityLook ? "priority" : undefined}
      data-heads={hostHeads ? "host" : undefined}
      data-design={design ?? undefined}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold tracking-tight">Work orders</h1>
        <p className="text-[13px] text-muted-foreground">
          The technicians' roster and teams are the host's; drag a bar to another person or day.
        </p>
        <Segmented<Writes>
          aria-label="Writes"
          data-testid="planner-writes"
          value={writes}
          onChange={setWrites}
          options={[
            { value: "jsudc", label: "jsudc", testId: "planner-writes-jsudc" },
            { value: "host", label: "host (handled)", testId: "planner-writes-host" },
          ]}
        />
        <div className="flex items-center gap-2 text-[13px]">
          <Checkbox
            id="planner-show-free"
            data-testid="planner-show-free"
            checked={showFree}
            onCheckedChange={(v) => setShowFree(v === true)}
          />
          <label htmlFor="planner-show-free">Show free people</label>
        </div>
        <div className="flex items-center gap-2 text-[13px]">
          <Checkbox
            id="planner-unplaced-switch"
            data-testid="planner-unplaced-switch"
            checked={unplaced}
            onCheckedChange={(v) => setUnplaced(v === true)}
          />
          <label htmlFor="planner-unplaced-switch">Unassigned column</label>
        </div>
        <div className="flex items-center gap-2 text-[13px]">
          <Checkbox
            id="planner-priority-look"
            data-testid="planner-priority-look"
            checked={priorityLook}
            onCheckedChange={(v) => setPriorityLook(v === true)}
          />
          <label htmlFor="planner-priority-look">Priority look</label>
        </div>
        <div className="w-56" data-testid="planner-planned-days">
          <DateRangePicker
            aria-label="Planned days"
            placeholder="Planned days"
            clearable
            value={plannedDays}
            onChange={(r) => setPlannedDays(r?.from ? { from: r.from, to: r.to ?? r.from } : null)}
          />
        </div>
        <span className="text-xs text-muted-foreground" data-testid="planner-opened-day">
          {openedDay ? `Opened ${openedDay}` : ""}
        </span>
        <span className="text-xs text-muted-foreground" data-testid="planner-assigned">
          {assigned ? `Assigned ${assigned}` : ""}
        </span>
        <span className="text-xs text-muted-foreground" data-testid="planner-opened">
          {opened ? `Opened ${opened}` : ""}
        </span>
        <span className="text-xs text-muted-foreground" data-testid="planner-last-change">
          {last
            ? `${last.kind}: ${last.fromRow ?? "—"} → ${last.toRow ?? "—"}, ${last.day}..${last.lastDay}`
            : ""}
        </span>
      </div>
      {hostLayout ? (
        // The page's own toolbar: the planner's controls through its handle, its label from
        // onViewChange.
        <div className="flex flex-wrap items-center gap-2" data-testid="host-planner-toolbar">
          {view && view.presets.length > 1 ? (
            <Segmented<string>
              aria-label="Planner view"
              data-testid="host-presets"
              value={view.preset}
              onChange={(p) => handle.current?.setPreset(p as PlannerView["preset"])}
              options={view.presets.map((p) => ({
                value: p,
                label: p === "day" ? "Day" : "Weeks",
                testId: `host-preset-${p}`,
              }))}
            />
          ) : null}
          <Button
            size="sm"
            variant="outline"
            data-testid="host-today"
            disabled={view?.navLocked}
            onClick={() => handle.current?.today()}
          >
            Today
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Back"
            data-testid="host-prev"
            disabled={view?.navLocked}
            onClick={() => handle.current?.step(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="On"
            data-testid="host-next"
            disabled={view?.navLocked}
            onClick={() => handle.current?.step(1)}
          >
            <ChevronRight />
          </Button>
          <span className="text-sm font-semibold" data-testid="host-label">
            {view?.label ?? "Weeks"}
          </span>
          <span className="ml-auto text-xs text-muted-foreground" data-testid="host-preview">
            {preview ? `Preview: ${preview}` : ""}
          </span>
        </div>
      ) : null}
      <div
        className={
          hostLayout
            ? "flex min-h-0 flex-1 flex-col rounded-xl border border-border bg-surface p-2 max-md:min-h-[56rem]"
            : "flex min-h-0 flex-1 flex-col max-md:min-h-[56rem]"
        }
        data-layout={hostLayout ? "host" : undefined}
      >
        <UdcDataView
          collection="work_orders"
          planner={planner}
          {...(hostLayout ? { chrome: { frame: false, header: false } } : {})}
          onRowActivate={(row) => setOpened(String(row.customer_name ?? row.__meta.id))}
        />
      </div>
    </div>
  );
}
