import {
  CalendarOptionsSchema,
  type DescribeResponse,
  evaluateFilter,
  type FilterNode,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CalendarRenderer, prefillFromFilter } from "../src/calendar/CalendarRenderer";
import {
  canCreate,
  computeWindow,
  dragResult,
  eventsOnDay,
  eventsStartingOn,
  isAllDay,
  layoutLanes,
  movePatch,
  moveToDay,
  newEventRow,
  presetDays,
  segmentOf,
  snapMinutes,
  stepAnchor,
  toEvents,
  verticalSpan,
  windowBetween,
  windowFilter,
  windowLabel,
} from "../src/calendar/model";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcReactRouterUrlState } from "../src/react-router";
import { rendererEntry } from "../src/renderers/registry";
import type { RendererProps } from "../src/renderers/types";
import { CellValue } from "../src/table/cells";
import { applyTransforms } from "../src/table/transforms";
import { TimezoneProvider, TZ_STORAGE_KEY, useTimezone } from "../src/time/timezone";
import { dayKey } from "../src/time/zoned";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const BG = "Europe/Belgrade";
const TOKYO = "Asia/Tokyo";
const NY = "America/New_York";
const opts = CalendarOptionsSchema.parse({
  start_field: "start",
  end_field: "end",
  color_field: "doctor",
  color_map: { Ana: "#2563eb" },
  default_preset: "workweek",
  available_presets: ["day", "workweek", "week", "biweekly", "month"],
});
const day = { y: 2026, m: 10, d: 27 };
const keys = (days: { y: number; m: number; d: number }[]) => days.map(dayKey);

describe("calendar window", () => {
  it("lays out the days of each preset, weeks from Monday", () => {
    expect(keys(presetDays("day", day, opts))).toEqual(["2026-10-27"]);
    expect(keys(presetDays("workweek", day, opts))).toEqual([
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
    ]);
    expect(presetDays("week", day, opts).map(dayKey).at(-1)).toBe("2026-11-01");
    expect(presetDays("biweekly", day, opts)).toHaveLength(14);
    const month = presetDays("month", day, opts);
    expect(dayKey(month[0] ?? day)).toBe("2026-09-28");
    expect(dayKey(month.at(-1) ?? day)).toBe("2026-11-01");
    expect(month).toHaveLength(35);
  });

  it("starts the week on Sunday when asked", () => {
    const sunday = { ...opts, week_starts_on: "sunday" as const };
    expect(keys(presetDays("week", day, sunday))[0]).toBe("2026-10-25");
    expect(keys(presetDays("workweek", day, { ...opts, workweek_days: 6 })).at(-1)).toBe(
      "2026-10-31",
    );
  });

  it("asks for 00:00-24:00 of the visible days in the zone", () => {
    const win = computeWindow("workweek", day, opts, BG);
    expect(windowBetween(win, BG)).toEqual([
      "2026-10-26T00:00:00.000+01:00",
      "2026-10-30T23:59:59.999+01:00",
    ]);
    // The same date, Tokyo: other instants, Tokyo's offset.
    const tokyo = computeWindow("workweek", day, opts, TOKYO);
    expect(windowBetween(tokyo, TOKYO)).toEqual([
      "2026-10-26T00:00:00.000+09:00",
      "2026-10-30T23:59:59.999+09:00",
    ]);
    expect(tokyo.from).toBe(win.from - 8 * 3_600_000);
    // A week across the European DST change: summer offset at the start, winter at the end.
    const dst = computeWindow("week", { y: 2026, m: 10, d: 21 }, opts, BG);
    expect(windowBetween(dst, BG)).toEqual([
      "2026-10-19T00:00:00.000+02:00",
      "2026-10-25T23:59:59.999+01:00",
    ]);
    expect(dst.to + 1 - dst.from).toBe(7 * 86_400_000 + 3_600_000);
  });

  it("ANDs the window, asked for overlap, onto the data view's filter", () => {
    const win = computeWindow("day", day, opts, BG);
    const chip: FilterNode = { field: "doctor", op: "in", value: ["Ana"] };
    const from = "2026-10-27T00:00:00.000+01:00";
    const to = "2026-10-27T23:59:59.999+01:00";
    expect(windowFilter(chip, opts, win, BG)).toEqual({
      and: [
        chip,
        {
          and: [
            { field: "start", op: "lte", value: to },
            {
              or: [
                { field: "end", op: "gte", value: from },
                { field: "start", op: "gte", value: from },
              ],
            },
          ],
        },
      ],
    });
    expect(
      windowFilter(undefined, { start_field: "starts_at", end_field: "ends_at" }, win, BG),
    ).toEqual({
      and: [
        { field: "starts_at", op: "lte", value: to },
        {
          or: [
            { field: "ends_at", op: "gte", value: from },
            { field: "starts_at", op: "gte", value: from },
          ],
        },
      ],
    });
  });

  it("lists every row that overlaps the window, and one without an end that starts in it", () => {
    // Sunday 28 March 2027 in Belgrade (the day the clocks go forward).
    const sunday = computeWindow("day", { y: 2027, m: 3, d: 28 }, opts, BG);
    const f = windowFilter(undefined, opts, sunday, BG);
    const listed = (start: string | null, end: string | null) => evaluateFilter(f, { start, end });
    // Saturday 23:00 – Sunday 01:30: began before the window.
    expect(listed("2027-03-27T22:00:00Z", "2027-03-28T00:30:00Z")).toBe(true);
    // Three days from Friday to Monday: covers the window.
    expect(listed("2027-03-26T08:00:00Z", "2027-03-29T08:00:00Z")).toBe(true);
    // Inside, and starting in it but going on.
    expect(listed("2027-03-28T08:00:00Z", "2027-03-28T09:00:00Z")).toBe(true);
    expect(listed("2027-03-28T21:00:00Z", "2027-03-29T01:00:00Z")).toBe(true);
    // No end: listed when its start is in the window, not otherwise.
    expect(listed("2027-03-28T08:00:00Z", null)).toBe(true);
    expect(listed("2027-03-27T08:00:00Z", null)).toBe(false);
    // An end not after the start (drawn an hour long): its start decides, as without one.
    expect(listed("2027-03-28T08:00:00Z", "2027-03-27T08:00:00Z")).toBe(true);
    // Before and after the window.
    expect(listed("2027-03-27T20:00:00Z", "2027-03-27T22:00:00Z")).toBe(false);
    expect(listed("2027-03-28T22:00:00Z", "2027-03-28T23:00:00Z")).toBe(false);
  });

  it("steps by the preset and labels the window", () => {
    expect(dayKey(stepAnchor("day", day, -1))).toBe("2026-10-26");
    expect(dayKey(stepAnchor("workweek", day, 1))).toBe("2026-11-03");
    expect(dayKey(stepAnchor("biweekly", day, 1))).toBe("2026-11-10");
    expect(dayKey(stepAnchor("month", { y: 2026, m: 1, d: 31 }, 1))).toBe("2026-02-01");
    // ICU spaces ranges with thin spaces, and not the same in every version.
    const label = (p: "workweek" | "week") =>
      windowLabel(computeWindow(p, day, opts, BG), "en-GB").replace(/\s+/g, " ");
    expect(label("workweek")).toMatch(/^26 ?– ?30 Oct 2026$/);
    expect(label("week")).toBe("26 Oct – 1 Nov 2026");
    expect(windowLabel(computeWindow("month", day, opts, BG), "en-US")).toBe("October 2026");
  });
});

describe("calendar events", () => {
  const ev = (id: string, start: string, end: string) => ({
    id,
    start: Date.parse(start),
    end: Date.parse(end),
  });

  it("puts three overlapping events in three lanes, and a later one back in the first", () => {
    const lanes = layoutLanes([
      ev("a", "2026-10-27T08:00:00Z", "2026-10-27T10:00:00Z"),
      ev("b", "2026-10-27T08:30:00Z", "2026-10-27T09:30:00Z"),
      ev("c", "2026-10-27T09:00:00Z", "2026-10-27T11:00:00Z"),
      ev("d", "2026-10-27T10:00:00Z", "2026-10-27T10:30:00Z"),
      ev("e", "2026-10-27T12:00:00Z", "2026-10-27T13:00:00Z"),
    ]);
    expect(lanes.get("a")).toEqual({ lane: 0, lanes: 3 });
    expect(lanes.get("b")).toEqual({ lane: 1, lanes: 3 });
    expect(lanes.get("c")).toEqual({ lane: 2, lanes: 3 });
    // Starts as a ends: touching is not overlapping.
    expect(lanes.get("d")).toEqual({ lane: 0, lanes: 3 });
    expect(lanes.get("e")).toEqual({ lane: 0, lanes: 1 });
  });

  it("makes events from rows: colour from the map, no start no event, a missing end an hour", () => {
    const rows: Row[] = [
      row("1", 1, { title: "A", doctor: "Ana", start: "2026-10-27T08:00:00+01:00" }),
      row("2", 1, {
        title: "B",
        doctor: "Bo",
        start: "2026-10-27T07:00:00+01:00",
        end: "2026-10-27T07:30:00+01:00",
      }),
      row("3", 1, { title: "C", start: null }),
    ];
    const events = toEvents(rows, opts);
    expect(events.map((e) => e.id)).toEqual(["2", "1"]);
    expect(events[1]?.color).toBe("#2563eb");
    expect(events[0]?.color).toBeNull();
    expect((events[1]?.end ?? 0) - (events[1]?.start ?? 0)).toBe(3_600_000);
  });

  it("only an event 24 hours or longer goes to the all-day row; crossing midnight does not", () => {
    expect(isAllDay(ev("x", "2026-10-27T07:00:00Z", "2026-10-27T09:00:00Z"), BG)).toBe(false);
    expect(isAllDay(ev("x", "2026-10-27T22:00:00Z", "2026-10-28T01:00:00Z"), BG)).toBe(false);
    expect(isAllDay(ev("x", "2026-10-27T21:00:00Z", "2026-10-27T23:00:00Z"), BG)).toBe(false);
    expect(isAllDay(ev("x", "2026-10-27T08:00:00Z", "2026-10-28T08:00:00Z"), BG)).toBe(true);
    expect(isAllDay(ev("x", "2026-10-27T08:00:00Z", "2026-10-28T09:00:00Z"), BG)).toBe(true);
  });

  it("an event across midnight is a segment in each day it touches, clipped at 00:00 / 24:00", () => {
    // Belgrade, Saturday 27 March 2027 23:00 – Sunday 28 March 01:30.
    const night = ev("n", "2027-03-27T22:00:00Z", "2027-03-28T00:30:00Z");
    const sat = { y: 2027, m: 3, d: 27 };
    const sun = { y: 2027, m: 3, d: 28 };
    const mon = { y: 2027, m: 3, d: 29 };
    expect(eventsOnDay([night], sat, BG)).toEqual([night]);
    expect(eventsOnDay([night], sun, BG)).toEqual([night]);
    expect(eventsOnDay([night], mon, BG)).toEqual([]);
    expect(verticalSpan(night, sat, BG)).toEqual({ top: 23 * 60, bottom: 24 * 60 });
    expect(verticalSpan(night, sun, BG)).toEqual({ top: 0, bottom: 90 });
    expect(segmentOf(night, sat, BG)).toEqual({ before: false, after: true });
    expect(segmentOf(night, sun, BG)).toEqual({ before: true, after: false });
    // The month lists it on its start day only.
    expect(eventsStartingOn([night], sat, BG)).toEqual([night]);
    expect(eventsStartingOn([night], sun, BG)).toEqual([]);
    // Ending at 00:00 exactly: not in the next day, and the bottom is 24:00, not 0.
    const toMidnight = ev("m", "2027-03-27T21:00:00Z", "2027-03-27T23:00:00Z");
    expect(eventsOnDay([toMidnight], sun, BG)).toEqual([]);
    expect(verticalSpan(toMidnight, sat, BG)).toEqual({ top: 22 * 60, bottom: 24 * 60 });
    expect(segmentOf(toMidnight, sat, BG)).toEqual({ before: false, after: false });
  });
});

describe("calendar writes", () => {
  const ev = {
    start: Date.parse("2026-10-27T08:00:00+01:00"),
    end: Date.parse("2026-10-27T08:30:00+01:00"),
  };

  it("snaps to the grid", () => {
    expect(snapMinutes(7, 15)).toBe(0);
    expect(snapMinutes(8, 15)).toBe(15);
    expect(snapMinutes(52, 30)).toBe(60);
  });

  it("moves by snapped minutes and days, keeping the length", () => {
    // 08:00 + 70 min = 09:10, nearest quarter 09:15; one column right.
    const moved = dragResult(ev, "move", 70, 1, opts, BG);
    expect(movePatch(opts, moved.start, moved.end, BG)).toEqual({
      start: "2026-10-28T09:15:00+01:00",
      end: "2026-10-28T09:45:00+01:00",
    });
  });

  it("resizes the end, never under min_event_minutes", () => {
    const longer = dragResult(ev, "resize-end", 60, 0, opts, BG);
    expect(new Date(longer.end).toISOString()).toBe("2026-10-27T08:30:00.000Z");
    const tiny = dragResult(ev, "resize-end", -60, 0, opts, BG);
    expect(tiny.end - tiny.start).toBe(15 * 60_000);
    const top = dragResult(ev, "resize-start", 25, 0, opts, BG);
    expect(top.end - top.start).toBe(15 * 60_000);
  });

  it("moving the second segment of an event across midnight moves the whole event", () => {
    // Belgrade: Sat 27 March 2027 23:00 – Sun 01:30; the Sunday segment dragged an hour down.
    const night = {
      start: Date.parse("2027-03-27T22:00:00Z"),
      end: Date.parse("2027-03-28T00:30:00Z"),
    };
    const moved = dragResult(night, "move", 60, 0, opts, BG);
    expect(new Date(moved.start).toISOString()).toBe("2027-03-27T23:00:00.000Z");
    expect(moved.end - moved.start).toBe(night.end - night.start);
    // Its end, resized on the last segment: Sunday 01:30 + 30 min.
    const longer = dragResult(night, "resize-end", 30, 0, opts, BG);
    expect(new Date(longer.end).toISOString()).toBe("2027-03-28T01:00:00.000Z");
    expect(longer.start).toBe(night.start);
  });

  it("writes the option's field names with the display zone's offset", () => {
    const tickets = CalendarOptionsSchema.parse({ start_field: "starts_at", end_field: "ends_at" });
    expect(movePatch(tickets, ev.start, ev.end, NY)).toEqual({
      starts_at: "2026-10-27T03:00:00-04:00",
      ends_at: "2026-10-27T03:30:00-04:00",
    });
    expect(movePatch(tickets, ev.start, ev.end, TOKYO)).not.toHaveProperty("start");
  });

  it("a month move keeps the wall time and length across a DST change", () => {
    const summer = {
      start: Date.parse("2026-10-23T08:00:00+02:00"),
      end: Date.parse("2026-10-23T09:00:00+02:00"),
    };
    const next = moveToDay(summer, { y: 2026, m: 10, d: 26 }, BG);
    expect(movePatch(opts, next.start, next.end, BG)).toEqual({
      start: "2026-10-26T08:00:00+01:00",
      end: "2026-10-26T09:00:00+01:00",
    });
  });

  it("creates only when every required field can be filled", () => {
    const schema = SchemaDocSchema.parse({
      version: "v1",
      fields: {
        title: { type: "string", required: true },
        doctor: { type: "enum", values: ["Ana", "Bo"], required: true },
        start: { type: "datetime", required: true },
        end: { type: "datetime", required: true },
      },
    });
    const start = Date.parse("2026-10-27T10:00:00+01:00");
    expect(newEventRow({ opts, schema, title: "New", start, timeZone: BG })).toEqual({
      title: "New",
      doctor: "Ana",
      start: "2026-10-27T10:00:00+01:00",
      end: "2026-10-27T11:00:00+01:00",
    });
    const chip: FilterNode = { and: [{ field: "doctor", op: "in", value: ["Bo"] }] };
    expect(
      newEventRow({
        opts,
        schema,
        title: "New",
        start,
        timeZone: BG,
        prefill: prefillFromFilter(chip, schema),
      })?.doctor,
    ).toBe("Bo");
    const relation = SchemaDocSchema.parse({
      version: "v1",
      fields: { ...schema.fields, board_id: { type: "relation", ref: "boards", required: true } },
    });
    expect(canCreate(opts, schema)).toBe(true);
    expect(canCreate(opts, relation)).toBe(false);
  });
});

function Zone({ zone }: { zone: string }) {
  const { setTimeZone } = useTimezone();
  return (
    <button type="button" onClick={() => setTimeZone(zone)}>
      to {zone}
    </button>
  );
}

describe("the display zone in cells", () => {
  it("datetime cells and date_format follow the provider; a date does not move", async () => {
    localStorage.setItem(TZ_STORAGE_KEY, BG);
    render(
      <TimezoneProvider>
        <Zone zone={TOKYO} />
        <span data-testid="dt">
          <CellValue
            value="2026-10-27T08:00:00+01:00"
            column={{ field: "start" }}
            def={{ type: "datetime" }}
            locale="en"
            intlLocale="en-GB"
          />
        </span>
        <span data-testid="fmt">
          <CellValue
            value="2026-10-27T08:00:00+01:00"
            column={{ field: "start", transform: "date_format:DD.MM.YYYY HH:mm" }}
            def={{ type: "datetime" }}
            locale="en"
            intlLocale="en-GB"
          />
        </span>
        <span data-testid="date">
          <CellValue
            value="2026-10-27"
            column={{ field: "due", transform: "date_format:DD.MM.YYYY" }}
            def={{ type: "date" }}
            locale="en"
            intlLocale="en-GB"
          />
        </span>
      </TimezoneProvider>,
    );
    expect(screen.getByTestId("dt")).toHaveTextContent("27 Oct 2026, 08:00");
    expect(screen.getByTestId("fmt")).toHaveTextContent("27.10.2026 08:00");
    act(() => screen.getByText(`to ${TOKYO}`).click());
    expect(screen.getByTestId("dt")).toHaveTextContent("27 Oct 2026, 16:00");
    expect(screen.getByTestId("fmt")).toHaveTextContent("27.10.2026 16:00");
    expect(screen.getByTestId("date")).toHaveTextContent("27.10.2026");
    expect(localStorage.getItem(TZ_STORAGE_KEY)).toBe(TOKYO);
  });

  it("date_format reads a value without a zone literally", () => {
    expect(applyTransforms("2026-10-27T08:00:00", "date_format:HH:mm", "en", TOKYO)).toBe("08:00");
    expect(applyTransforms("2026-10-27T07:00:00Z", "date_format:HH:mm", "en", NY)).toBe("03:00");
  });
});

/** The display zone the calendar's tree sees, last render. */
let tzSeen: ReturnType<typeof useTimezone> | null = null;
function TzProbe() {
  tzSeen = useTimezone();
  return null;
}

describe("CalendarRenderer", () => {
  const schema = SchemaDocSchema.parse({
    version: "v1",
    fields: {
      title: { type: "string", required: true },
      doctor: { type: "enum", values: ["Ana", "Bo"] },
      start: { type: "datetime", required: true },
      end: { type: "datetime", required: true },
    },
  });
  const view = ViewConfigSchema.parse({
    available_renderers: ["calendar", "table"],
    default_renderer: "calendar",
    calendar_options: opts,
  });

  const checkUp = row("e1", 1, {
    title: "Check-up",
    doctor: "Ana",
    start: "2026-10-27T08:00:00+01:00",
    end: "2026-10-27T08:30:00+01:00",
  });

  function renderCalendar(
    mutate: boolean,
    zone = BG,
    {
      rows = [checkUp],
      query = "date=2026-10-27",
      host,
    }: {
      rows?: Row[];
      query?: string;
      /** `TimezoneProvider zone` / `onPick`: the host owns the zone (`zone` is then unused). */
      host?: { zone: string; onPick?: () => void };
    } = {},
  ) {
    if (!host) localStorage.setItem(TZ_STORAGE_KEY, zone);
    const mock = mockUdcFetch({
      list: () => ({ ok: listOf(rows) }),
      mutate: (body) => ({ ok: { row: { ...rows[0], ...(body.row as object) } } }),
    });
    const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
    const describe: DescribeResponse = {
      collection: "appointments",
      capabilities: {
        mutate,
        subscribe: false,
        total_count: true,
        schema_edit: false,
        config_edit: false,
        reindex: false,
        tree_reparent: false,
        source_yaml: false,
        supported_filter_ops: [],
      },
      schema,
      view,
      filterable: { fields: [] },
      source_kind: "postgres_jsonb",
    };
    const props: RendererProps = {
      collection: "appointments",
      describe,
      data: {} as UdcCollectionResult,
      filter: undefined,
      baseFilter: undefined,
      search: "",
      sort: [],
      onSort: () => {},
      mode: "infinite",
      page: 1,
      limit: 50,
      onPage: () => {},
      filtered: false,
      onClearFilters: () => {},
      resetKey: "",
      onCount: vi.fn(),
    };
    const queryClient = createUdcQueryClient();
    const tree = (tz: typeof host) => (
      <UdcI18nProvider>
        <TimezoneProvider {...tz}>
          <TzProbe />
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={queryClient}>
              <TooltipProvider>
                <Toaster>
                  <MemoryRouter initialEntries={[`/udc/appointments?${query}`]}>
                    <UdcReactRouterUrlState>
                      <CalendarRenderer {...props} />
                    </UdcReactRouterUrlState>
                  </MemoryRouter>
                </Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcI18nProvider>
    );
    const { rerender } = render(tree(host));
    /** The same tree with another host zone: an update, not a remount. */
    const setHost = (next: typeof host) => rerender(tree(next));
    return { props, mock, setHost };
  }

  it("is registered without paging", () => {
    expect(rendererEntry(RENDERERS, "calendar")).toMatchObject({ paging: false, editMode: false });
  });

  it("asks for the work week of ?date= in the zone and draws the event there", async () => {
    const { mock, props } = renderCalendar(true, TOKYO);
    const event = await screen.findByTestId("cal-event");
    expect(event).toHaveClass("udc-calendar-event");
    expect(event).toHaveAttribute("data-start", "2026-10-27T16:00:00+09:00");
    const list = mock.calls.find((c) => c.action === "list");
    expect(list?.body.filter).toEqual({
      and: [
        { field: "start", op: "lte", value: "2026-10-30T23:59:59.999+09:00" },
        {
          or: [
            { field: "end", op: "gte", value: "2026-10-26T00:00:00.000+09:00" },
            { field: "start", op: "gte", value: "2026-10-26T00:00:00.000+09:00" },
          ],
        },
      ],
    });
    expect(list?.body.sort).toEqual([{ field: "start" }]);
    expect(screen.getAllByTestId("cal-day-column")).toHaveLength(5);
    await waitFor(() => expect(props.onCount).toHaveBeenCalledWith({ shown: 1, total: 1 }));
    expect(screen.getByTestId("cal-resize-end")).toBeInTheDocument();
  });

  describe("the host's zone (TimezoneProvider zone / onPick)", () => {
    const native = Intl.DateTimeFormat.prototype.resolvedOptions;
    beforeEach(() => {
      // The browser is in New York; the user's account says Kathmandu.
      vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
        this: Intl.DateTimeFormat,
      ) {
        return { ...native.call(this), timeZone: NY };
      });
    });
    afterEach(() => vi.restoreAllMocks());

    it("draws in it, the header reads Kathmandu · UTC+5:45, and udc-tz is never written", async () => {
      const onPick = vi.fn();
      renderCalendar(true, BG, { host: { zone: "Asia/Kathmandu", onPick } });
      const event = await screen.findByTestId("cal-event");
      // 2026-10-27T07:00Z is 12:45 in Kathmandu (+05:45).
      expect(event).toHaveAttribute("data-start", "2026-10-27T12:45:00+05:45");
      expect(screen.getByTestId("cal-zone")).toHaveTextContent("Kathmandu · UTC+5:45");
      expect(localStorage.getItem(TZ_STORAGE_KEY)).toBeNull();
    });

    it("a new zone re-renders the calendar in it, without a remount", async () => {
      const { setHost } = renderCalendar(true, BG, { host: { zone: "Asia/Kathmandu" } });
      await screen.findByTestId("cal-event");
      const root = screen.getByTestId("calendar");
      setHost({ zone: TOKYO });
      await waitFor(() =>
        expect(screen.getByTestId("cal-event")).toHaveAttribute(
          "data-start",
          "2026-10-27T16:00:00+09:00",
        ),
      );
      expect(screen.getByTestId("cal-zone")).toHaveTextContent("Tokyo · UTC+9");
      expect(screen.getByTestId("calendar")).toBe(root);
      expect(tzSeen?.timeZone).toBe(TOKYO);
      expect(localStorage.getItem(TZ_STORAGE_KEY)).toBeNull();
    });

    it("the zone chip calls onPick once and opens no jsudc picker", async () => {
      const onPick = vi.fn();
      renderCalendar(true, BG, { host: { zone: "Asia/Kathmandu", onPick } });
      await screen.findByTestId("cal-event");
      const chip = screen.getByTestId("cal-zone");
      expect(chip.tagName).toBe("BUTTON");
      fireEvent.click(chip);
      expect(onPick).toHaveBeenCalledTimes(1);
      // jsudc's picker (the header's, `pickerOpen`) stays shut.
      expect(tzSeen?.pickerOpen).toBe(false);
    });

    it("without onPick the chip is plain text, not a button", async () => {
      renderCalendar(true, BG, { host: { zone: "Asia/Kathmandu" } });
      await screen.findByTestId("cal-event");
      const chip = screen.getByTestId("cal-zone");
      expect(chip.tagName).toBe("SPAN");
      expect(chip).not.toHaveAttribute("role", "button");
      expect(chip).toHaveTextContent("Kathmandu · UTC+5:45");
    });
  });

  describe("an event across midnight", () => {
    const night = row("n1", 3, {
      title: "Night shift",
      start: "2027-03-27T22:00:00Z",
      end: "2027-03-28T00:30:00Z",
    });
    const segments = async (day: string) => {
      const col = await waitFor(() => {
        const c = screen
          .getAllByTestId("cal-day-column")
          .find((x) => x.getAttribute("data-day") === day);
        if (!c) throw new Error(`no column ${day}`);
        return c;
      });
      return within(col).queryAllByTestId("cal-event");
    };

    it("the week draws 23:00–24:00 on Saturday and 00:00–01:30 on Sunday, none all day", async () => {
      renderCalendar(true, BG, { rows: [night], query: "preset=week&date=2027-03-27" });
      await screen.findAllByTestId("cal-event");
      const [sat] = await segments("2027-03-27");
      const [sun] = await segments("2027-03-28");
      const hh = opts.hour_height_px;
      expect(sat).toHaveStyle({ top: `${23 * hh}px`, height: `${hh}px` });
      expect(sun).toHaveStyle({ top: "0px", height: `${1.5 * hh}px` });
      expect(sat).toHaveAttribute("data-continues-after", "true");
      expect(sat).not.toHaveAttribute("data-continues-before");
      expect(sun).toHaveAttribute("data-continues-before", "true");
      // Resize the start on the first segment only, the end on the last only.
      expect(within(sat as HTMLElement).queryByTestId("cal-resize-start")).not.toBeNull();
      expect(within(sat as HTMLElement).queryByTestId("cal-resize-end")).toBeNull();
      expect(within(sun as HTMLElement).queryByTestId("cal-resize-start")).toBeNull();
      expect(within(sun as HTMLElement).queryByTestId("cal-resize-end")).not.toBeNull();
      expect(screen.getAllByTestId("cal-event")).toHaveLength(2);
      expect(screen.queryByTestId("cal-all-day")).toBeNull();
    });

    it("the day view of Sunday asks for the overlap and draws 00:00–01:30", async () => {
      const { mock } = renderCalendar(true, BG, {
        rows: [night],
        query: "preset=day&date=2027-03-28",
      });
      const [sun] = await segments("2027-03-28");
      expect(sun).toHaveStyle({ top: "0px", height: `${1.5 * opts.hour_height_px}px` });
      const list = mock.calls.find((c) => c.action === "list");
      expect(list?.body.filter).toEqual({
        and: [
          // 23 hours: the clocks go forward at 02:00.
          { field: "start", op: "lte", value: "2027-03-28T23:59:59.999+02:00" },
          {
            or: [
              { field: "end", op: "gte", value: "2027-03-28T00:00:00.000+01:00" },
              { field: "start", op: "gte", value: "2027-03-28T00:00:00.000+01:00" },
            ],
          },
        ],
      });
      expect(JSON.stringify(list?.body.filter)).not.toContain("between");
    });

    it("dragging the Sunday segment an hour down moves the whole event", async () => {
      const { mock } = renderCalendar(true, BG, {
        rows: [night],
        query: "preset=week&date=2027-03-27",
      });
      const [sun] = await segments("2027-03-28");
      const hh = opts.hour_height_px;
      fireEvent.pointerDown(sun as HTMLElement, { button: 0, clientX: 0, clientY: 10 });
      fireEvent.pointerMove(document, { clientX: 0, clientY: 10 + hh });
      fireEvent.pointerUp(document, { clientX: 0, clientY: 10 + hh });
      await waitFor(() => expect(mock.calls.some((c) => c.action === "mutate")).toBe(true));
      const write = mock.calls.find((c) => c.action === "mutate");
      expect(write?.body).toMatchObject({
        op: "update",
        id: "n1",
        expected_version: 3,
        row: { start: "2027-03-28T00:00:00+01:00", end: "2027-03-28T03:30:00+02:00" },
      });
      const patch = write?.body.row as { start: string; end: string };
      expect(new Date(patch.start).toISOString()).toBe("2027-03-27T23:00:00.000Z");
      expect(Date.parse(patch.end) - Date.parse(patch.start)).toBe(150 * 60_000);
    });

    it("a 25-hour event is still in the all-day row", async () => {
      renderCalendar(true, BG, {
        rows: [
          row("long", 1, {
            title: "Conference",
            start: "2027-03-26T08:00:00Z",
            end: "2027-03-27T09:00:00Z",
          }),
        ],
        query: "preset=week&date=2027-03-27",
      });
      expect(await screen.findByTestId("cal-all-day-event")).toHaveAttribute(
        "data-event-id",
        "long",
      );
      expect(screen.queryByTestId("cal-event")).toBeNull();
    });

    it("a row with no end, starting in the window, is drawn an hour long", async () => {
      renderCalendar(true, BG, {
        rows: [row("open", 1, { title: "Call", start: "2027-03-28T08:00:00Z", end: null })],
        query: "preset=day&date=2027-03-28",
      });
      const [call] = await segments("2027-03-28");
      expect(call).toHaveStyle({ height: `${opts.hour_height_px}px` });
      expect(call).toHaveAttribute("aria-label", expect.stringMatching(/10:00.*11:00/));
    });
  });

  it("read-only hides the resize handles", async () => {
    renderCalendar(false);
    await screen.findByTestId("cal-event");
    expect(screen.queryByTestId("cal-resize-end")).toBeNull();
    expect(screen.queryByTestId("cal-resize-start")).toBeNull();
  });
});
