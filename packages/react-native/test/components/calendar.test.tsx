// The calendar renderer (spec 2026-11-30 §5.4, §8.4; React Native 12/19) over the fake server, the
// phone's calendar.cy.ts (seed day 2026-10-27, Europe/Belgrade): the work week opens with the
// window's count; previous, next and Today move the window and its overlap condition; the month's dots and
// count, the agenda, a second tap opening the day; the gesture-to-`dragResult` wiring (a
// long-press lifts an event, the grid takes the touch, a move an hour down, a move a day over, a
// resize by the end handle, a long-press let go); optimistic, and a conflict snaps back to the
// server's value with a toast; the detail sheet edits the room; "Move…" moves and resizes without a
// drag; delete; the doctor chip leaves one colour; a new event at the tapped time, prefilled from
// the chip; the zone switch; the lanes at a phone's width; the tickets calendar on its board.
import type { Row } from "@jsudc/core";
import type {
  CalendarChange,
  CalendarChangeAnswer,
  CalendarHostOptions,
} from "@jsudc/react/headless";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { UdcDataView } from "../../src";
import { calendarRenderer } from "../../src/calendar";
import { kanbanRenderer } from "../../src/kanban";
import { createRendererRegistry } from "../../src/renderers/types";
import { tableRenderer } from "../../src/table";
import { describeOf, fakeServer, type MutateHook, renderServer } from "./backend";
import { memoryStorage } from "./harness";

const RENDERERS = createRendererRegistry(calendarRenderer, tableRenderer, kanbanRenderer);
const BG = "Europe/Belgrade";
const HOUR = 64;
const ANA = "#2563eb";
const BOJAN = "#16a34a";

const appt = (
  id: string,
  start: string,
  end: string,
  title: string,
  doctor = "Ana Vuković",
  extra: Record<string, unknown> = {},
): Row => ({
  __meta: { id, version: 1 },
  title,
  start,
  end,
  doctor,
  patient: `Patient ${id}`,
  room: "A1",
  status: "scheduled",
  ...extra,
});

// 2026-10-27 is a Tuesday; Belgrade is on +01:00 from 2026-10-25.
const ROWS = (): Row[] => [
  appt("a1", "2026-10-27T08:00:00+01:00", "2026-10-27T08:30:00+01:00", "Pregled — J. Nikolić"),
  appt("a2", "2026-10-27T08:15:00+01:00", "2026-10-27T09:00:00+01:00", "Kontrola", "Bojan Simić"),
  appt(
    "a3",
    "2026-10-27T11:00:00+01:00",
    "2026-10-27T11:30:00+01:00",
    "Konsultacija",
    "Bojan Simić",
  ),
  appt("a4", "2026-10-27T15:00:00+01:00", "2026-10-27T16:00:00+01:00", "Ultrazvuk"),
  appt("a5", "2026-10-26T13:00:00+01:00", "2026-10-26T14:00:00+01:00", "Monday visit"),
  appt("a6", "2026-10-28T10:00:00+01:00", "2026-10-28T11:00:00+01:00", "Wednesday", "Bojan Simić"),
  appt("a7", "2026-10-29T00:00:00+01:00", "2026-10-30T00:00:00+01:00", "Conference"),
  appt("a8", "2026-11-03T09:00:00+01:00", "2026-11-03T10:00:00+01:00", "Next week"),
  appt("a9", "2026-10-21T09:00:00+02:00", "2026-10-21T10:00:00+02:00", "Week before"),
];
/** The rows of the work week of 2026-10-27 (Mon 26 – Fri 30). */
const WEEK_IDS = ["a1", "a2", "a3", "a4", "a5", "a6", "a7"];

const CALENDAR = {
  start_field: "start",
  end_field: "end",
  title_field: "title",
  color_field: "doctor",
  color_map: { "Ana Vuković": ANA, "Bojan Simić": BOJAN },
  default_preset: "workweek",
  available_presets: ["day", "workweek", "week", "month"],
  workweek_days: 5,
  week_starts_on: "monday",
  business_hours: [8, 20],
  hour_height_px: HOUR,
  scroll_to_hour: 7.5,
  snap_minutes: 15,
  min_event_minutes: 15,
  detail: {
    fields: ["title", "doctor", "patient", { field: "room", editable: true }],
    delete: true,
  },
};

function server(
  opts: {
    calendar?: Record<string, unknown>;
    mutate?: boolean;
    onMutate?: MutateHook;
    /** More fields in the schema (a row's own look: `label_color`, `display_style`, `can_edit`). */
    fields?: Record<string, unknown>;
  } = {},
) {
  const rows = ROWS();
  const s = fakeServer(
    {
      appointments: {
        rows,
        describe: describeOf(
          "appointments",
          {
            title: { type: "string", required: true },
            doctor: { type: "enum", values: ["Ana Vuković", "Bojan Simić"], required: true },
            patient: { type: "string" },
            room: { type: "enum", values: ["A1", "A2", "B2"] },
            start: { type: "datetime", required: true },
            end: { type: "datetime", required: true },
            status: { type: "enum", values: ["scheduled", "done"] },
            ...opts.fields,
          },
          {
            available_renderers: ["calendar", "table"],
            default_renderer: "calendar",
            columns: [
              { field: "start" },
              { field: "title" },
              { field: "doctor" },
              { field: "room" },
            ],
            calendar_options: { ...CALENDAR, ...opts.calendar },
            filters: [
              {
                field: "doctor",
                kind: "select",
                label: "Doctor",
                options: ["Ana Vuković", "Bojan Simić"],
              },
            ],
          },
          { mutate: opts.mutate ?? true },
        ),
      },
    },
    opts.onMutate ? { onMutate: opts.onMutate } : {},
  );
  return { ...s, rows };
}
type Server = ReturnType<typeof server>;

async function open(
  s: Server,
  {
    params = { date: "2026-10-27" },
    zone = BG,
    filter,
    count = WEEK_IDS.length,
    now,
    host,
    calendar,
  }: {
    /** `UdcDataView calendar`: the host's `beforeChange`. */
    calendar?: CalendarHostOptions;
    params?: Record<string, string>;
    zone?: string;
    filter?: Parameters<typeof UdcDataView>[0]["filter"];
    count?: number | null;
    /** `UdcProvider now`: the host's clock. */
    now?: () => number;
    /** `UdcProvider zone` / `onPick`: the host owns the zone; nothing is stored (`zone` unused). */
    host?: { zone: string; onPick?: () => void };
  } = {},
) {
  const storage = memoryStorage(host ? {} : { "udc-tz": zone });
  const r = await renderServer(
    <UdcDataView
      collection="appointments"
      initialParams={params}
      {...(filter ? { filter } : {})}
      {...(calendar ? { calendar } : {})}
    />,
    s,
    { renderers: RENDERERS, storage, ...(now ? { now } : {}), ...host },
  );
  if (count !== null) await screen.findByText(`Showing ${count} of ${count}`);
  return r;
}

/** The window's `list` condition: every event that overlaps [from, to] (`windowFilter`). */
const overlap = (start: string, end: string, from: string, to: string) => ({
  and: [
    { field: start, op: "lte", value: to },
    {
      or: [
        { field: end, op: "gte", value: from },
        { field: start, op: "gte", value: from },
      ],
    },
  ],
});

const root = () => screen.getByTestId("calendar");
const data = () => root().props.dataSet as Record<string, string>;
const eventIds = () =>
  screen.queryAllByTestId(/^cal-event:/).map((e) => String(e.props.testID).slice(10));
const event = (id: string) => screen.getByTestId(`cal-event:${id}`);
const frame = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(`cal-event-frame:${id}`).props.style);
const lists = (s: Server) =>
  s.calls.filter((c) => c.action === "list").map((c) => c.body as Record<string, unknown>);
const mutates = (s: Server) => s.calls.filter((c) => c.action === "mutate").map((c) => c.body);
const press = async (el: Parameters<typeof fireEvent.press>[0]) => {
  await act(async () => {
    fireEvent.press(el);
  });
};

/** The pane a phone gives the grid: 412 dp → 3 columns of 120 dp (412 − 52 = 360). */
async function lay(width = 412) {
  await act(async () => {
    fireEvent(screen.getByTestId("cal-timegrid"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 700 } },
    });
  });
}

const at = (x: number, y: number, locationY = 10) => ({
  nativeEvent: { pageX: x, pageY: y, locationX: 10, locationY },
});

/** A long-press on an event, then the finger through `points`, then let go: a real drag's events. */
async function drag(id: string, points: [number, number][], release = true) {
  const grid = screen.getByTestId("cal-grid");
  const [x0, y0] = points[0] ?? [0, 0];
  await act(async () => {
    fireEvent(event(id), "longPress", at(x0, y0));
  });
  // The first move: the grid asks for the touch in the capture phase and takes it.
  expect(grid.props.onMoveShouldSetResponderCapture()).toBe(true);
  await act(async () => {
    fireEvent(grid, "responderGrant", at(x0, y0));
    fireEvent(event(id), "pressOut", at(x0, y0));
  });
  for (const [x, y] of points.slice(1)) {
    await act(async () => {
      fireEvent(grid, "responderMove", at(x, y));
    });
  }
  if (release) {
    await act(async () => {
      fireEvent(grid, "responderRelease", at(0, 0));
    });
  }
}

/** A handle of the selected event pressed and dragged by `dy`. */
async function resize(kind: "resize-start" | "resize-end", dy: number) {
  const grid = screen.getByTestId("cal-grid");
  const handle = screen.getByTestId(`cal-${kind}`);
  await act(async () => {
    expect(handle.props.onStartShouldSetResponder()).toBe(true);
    fireEvent(handle, "responderGrant", at(100, 400));
  });
  expect(grid.props.onMoveShouldSetResponderCapture()).toBe(true);
  await act(async () => {
    fireEvent(grid, "responderGrant", at(100, 400));
  });
  await act(async () => {
    fireEvent(grid, "responderMove", at(100, 400 + dy));
  });
  await act(async () => {
    fireEvent(grid, "responderRelease", at(100, 400 + dy));
  });
}

describe("the calendar", () => {
  it("opens on the work week of 2026-10-27 with the window's count, in the zone", async () => {
    const s = server();
    await open(s);
    expect(data()).toMatchObject({
      preset: "workweek",
      date: "2026-10-27",
      from: "2026-10-26T00:00:00.000+01:00",
      to: "2026-10-30T23:59:59.999+01:00",
      tz: BG,
    });
    expect(screen.getAllByTestId(/^cal-day-column:/)).toHaveLength(5);
    // The all-day Conference is a bar, the rest blocks.
    expect(eventIds().sort()).toEqual(WEEK_IDS.filter((id) => id !== "a7"));
    expect(screen.getByTestId("cal-all-day-event:a7")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-label")).toHaveTextContent("Oct 26 – 30, 2026");
    expect(screen.getByTestId("cal-zone-label")).toHaveTextContent("Belgrade · UTC+1");
    expect(screen.getByTestId("cal-preset-workweek").props.accessibilityState.selected).toBe(true);
    // No paging on the calendar tab.
    expect(screen.queryByTestId("pager")).toBeNull();
    expect(lists(s).at(-1)?.filter).toEqual(
      overlap("start", "end", "2026-10-26T00:00:00.000+01:00", "2026-10-30T23:59:59.999+01:00"),
    );
    expect(lists(s).at(-1)?.sort).toEqual([{ field: "start" }]);
  });

  it("UdcProvider now: today and the now line are the host's clock's, and follow it without a remount", async () => {
    // 2027-03-25T08:40Z is 09:40 in Belgrade (+01:00 until 28 March 2027); the machine is elsewhere.
    const host = Date.parse("2027-03-25T08:40:00Z");
    const s = server();
    const r = await open(s, { params: {}, count: null, now: () => host });
    await screen.findByTestId("cal-now-line");
    expect(data()).toMatchObject({ preset: "workweek", date: "2027-03-25" });
    const today = screen
      .getAllByTestId(/^cal-day-header:/)
      .filter((h) => h.props.dataSet?.today === "true")
      .map((h) => String(h.props.testID).slice("cal-day-header:".length));
    expect(today).toEqual(["2027-03-25"]);
    const top = () => StyleSheet.flatten(screen.getByTestId("cal-now-line").props.style).top;
    expect(top()).toBeCloseTo(((9 * 60 + 40) / 60) * HOUR);
    // An hour later: the line moves, the grid is the same one.
    const grid = screen.getByTestId("cal-timegrid");
    await act(async () => {
      r.update({ now: () => host + 60 * 60_000 });
    });
    expect(top()).toBeCloseTo(((10 * 60 + 40) / 60) * HOUR);
    expect(screen.getByTestId("cal-timegrid")).toBe(grid);
  });

  it("previous, next and Today move the window and the overlap condition of the request", async () => {
    const s = server();
    await open(s);
    await press(screen.getByTestId("cal-next"));
    await waitFor(() =>
      expect(lists(s).at(-1)?.filter).toEqual(
        overlap("start", "end", "2026-11-02T00:00:00.000+01:00", "2026-11-06T23:59:59.999+01:00"),
      ),
    );
    expect(data().date).toBe("2026-11-03");
    await screen.findByText("Showing 1 of 1");
    await press(screen.getByTestId("cal-prev"));
    await press(screen.getByTestId("cal-prev"));
    // A week before the DST change: Belgrade was on +02:00.
    await waitFor(() => expect(data().from).toBe("2026-10-19T00:00:00.000+02:00"));
    expect(data().to).toBe("2026-10-23T23:59:59.999+02:00");
    await screen.findByText("Showing 1 of 1");
    await press(screen.getByTestId("cal-today"));
    expect(data().date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("the presets: day is one column filling the pane, week seven, two weeks fourteen", async () => {
    const s = server({
      calendar: { available_presets: ["day", "workweek", "week", "biweekly", "month"] },
    });
    await open(s);
    await press(screen.getByTestId("cal-preset-day"));
    await screen.findByText("Showing 4 of 4");
    await lay(412);
    expect(screen.getAllByTestId(/^cal-day-column:/)).toHaveLength(1);
    expect(
      StyleSheet.flatten(screen.getByTestId("cal-day-column:2026-10-27").props.style).width,
    ).toBe(360);
    expect(screen.getByTestId("cal-columns-scroll").props.scrollEnabled).toBe(false);
    expect(screen.getByTestId("cal-label")).toHaveTextContent("Tue, Oct 27, 2026");
    await press(screen.getByTestId("cal-preset-week"));
    await waitFor(() => expect(screen.getAllByTestId(/^cal-day-column:/)).toHaveLength(7));
    expect(data().to).toBe("2026-11-01T23:59:59.999+01:00");
    await press(screen.getByTestId("cal-preset-biweekly"));
    await waitFor(() => expect(screen.getAllByTestId(/^cal-day-column:/)).toHaveLength(14));
  });

  it("at a phone's width: three columns of 120 dp that scroll sideways, the lanes side by side", async () => {
    await open(server());
    await lay(412);
    const scroll = screen.getByTestId("cal-columns-scroll");
    expect(scroll.props.scrollEnabled).toBe(true);
    expect(scroll.props.snapToInterval).toBe(120);
    expect(
      StyleSheet.flatten(screen.getByTestId("cal-day-column:2026-10-28").props.style),
    ).toMatchObject({
      left: 240,
      width: 120,
    });
    // Opens on the anchor's column: Tuesday is the second of five, so one column in.
    expect(scroll.props.contentOffset).toEqual({ x: 120, y: 0 });
    // a1 (08:00–08:30) and a2 (08:15–09:00) overlap: two lanes of 60 dp, 1 dp in from each side.
    expect(frame("a1")).toMatchObject({ left: 1, width: 58, top: 8 * HOUR, height: HOUR / 2 });
    expect(frame("a2")).toMatchObject({ left: 61, width: 58, top: 8.25 * HOUR });
    // a3 does not overlap: the whole column.
    expect(frame("a3")).toMatchObject({ left: 1, width: 118 });
    // The hours outside business hours are shaded; the grid opens at 07:30.
    expect(screen.getByTestId("cal-scroll").props.contentOffset).toEqual({
      x: 0,
      y: 7.5 * HOUR - 8,
    });
    // A wider pane fits all five.
    await lay(800);
    expect(screen.getByTestId("cal-columns-scroll").props.scrollEnabled).toBe(false);
  });

  it("the month: a dot per event in its colour, then the count; the agenda; a second tap opens the day", async () => {
    const s = server();
    await open(s, { params: { date: "2026-10-27", preset: "month" }, count: 8 });
    expect(screen.getAllByTestId(/^cal-month-day:/)).toHaveLength(35);
    // Four on the 27th: the count, no dots.
    const d27 = screen.getByTestId("cal-month-marks:2026-10-27");
    expect(within(d27).getByTestId("cal-month-count")).toHaveTextContent("4");
    expect(within(d27).queryAllByTestId("cal-month-dot")).toHaveLength(0);
    // One on the 28th: Bojan's colour.
    const d28 = within(screen.getByTestId("cal-month-marks:2026-10-28")).getAllByTestId(
      "cal-month-dot",
    );
    expect(d28).toHaveLength(1);
    expect(StyleSheet.flatten(d28[0]?.props.style).backgroundColor).toBe(BOJAN);
    // The anchor's day is selected: its agenda, in order.
    expect(screen.getByTestId("cal-agenda-day")).toHaveTextContent("TUESDAY, OCTOBER 27");
    const agenda = screen.getAllByTestId(/^cal-agenda-event:/).map((e) => e.props.testID);
    expect(agenda).toEqual([
      "cal-agenda-event:a1",
      "cal-agenda-event:a2",
      "cal-agenda-event:a3",
      "cal-agenda-event:a4",
    ]);
    expect(screen.getByTestId("cal-agenda-event:a1")).toHaveTextContent(/Ana Vuković · Patient a1/);
    // A tap selects the 28th; a second tap opens its day.
    await press(screen.getByTestId("cal-month-day:2026-10-28"));
    expect(screen.getAllByTestId(/^cal-agenda-event:/)).toHaveLength(1);
    expect(data().preset).toBe("month");
    await press(screen.getByTestId("cal-month-day:2026-10-28"));
    await waitFor(() => expect(data().preset).toBe("day"));
    expect(data().date).toBe("2026-10-28");
    // An agenda row opens the detail.
  });

  it("an agenda row opens the event's detail", async () => {
    await open(server(), { params: { date: "2026-10-27", preset: "month" }, count: 8 });
    await press(screen.getByTestId("cal-agenda-event:a3"));
    expect(await screen.findByTestId("cal-detail")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-detail-when")).toHaveTextContent(
      "Tue, Oct 27, 11:00 AM – 11:30 AM",
    );
  });
});

describe("move and resize", () => {
  it("a long-press lifts the event; an hour down moves it, optimistic, and the move persists", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const s = server();
    const realFetch = s.fetch;
    // Holds the mutate until the test lets it go: the event is drawn where it was dropped.
    (s as { fetch: typeof fetch }).fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      if (String(input).endsWith("/mutate")) await gate;
      return realFetch(input, init);
    }) as typeof fetch;
    await open(s);
    await lay();
    expect(event("a1").props.dataSet.start).toBe("2026-10-27T08:00:00+01:00");
    await drag("a1", [
      [100, 300],
      [100, 300 + HOUR / 2],
      [100, 300 + HOUR],
    ]);
    // Drawn at 09:00 before the server answers.
    expect(event("a1").props.dataSet.start).toBe("2026-10-27T09:00:00+01:00");
    expect(event("a1").props.accessibilityLabel).toBe("Pregled — J. Nikolić, 9:00 AM – 9:30 AM");
    await act(async () => release());
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        {
          collection: "appointments",
          op: "update",
          id: "a1",
          row: { start: "2026-10-27T09:00:00+01:00", end: "2026-10-27T09:30:00+01:00" },
          expected_version: 1,
        },
      ]),
    );
    await waitFor(() =>
      expect(s.rows.find((r) => r.__meta.id === "a1")).toMatchObject({
        start: "2026-10-27T09:00:00+01:00",
        end: "2026-10-27T09:30:00+01:00",
      }),
    );
    expect(event("a1").props.dataSet.start).toBe("2026-10-27T09:00:00+01:00");
  });

  it("a move snaps to snap_minutes and goes across days, a column a day", async () => {
    const s = server();
    await open(s);
    await lay();
    // 120 dp right is the next day; 20 dp down is 18.75 minutes → 15.
    await drag("a1", [
      [100, 300],
      [160, 310],
      [220, 320],
    ]);
    await waitFor(() =>
      expect(mutates(s)[0]?.row).toEqual({
        start: "2026-10-28T08:15:00+01:00",
        end: "2026-10-28T08:45:00+01:00",
      }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByTestId("cal-day-column:2026-10-28")).getByTestId("cal-event:a1"),
      ).toBeOnTheScreen(),
    );
  });

  it("a move never leaves the window: far right lands on its last day", async () => {
    const s = server();
    await open(s);
    await lay();
    await drag("a1", [
      [100, 300],
      [100 + 120 * 9, 300],
    ]);
    await waitFor(() =>
      expect(String((mutates(s)[0]?.row as { start?: string } | undefined)?.start)).toMatch(
        /^2026-10-30T08:00/,
      ),
    );
  });

  it("the end handle of the selected event resizes it; the start stays", async () => {
    const s = server();
    await open(s);
    await lay();
    // A long-press let go selects it: its handles show, nothing is written.
    await act(async () => {
      fireEvent(event("a1"), "longPress", at(100, 300));
    });
    await act(async () => {
      fireEvent(event("a1"), "pressOut", at(100, 300));
    });
    expect(screen.getByTestId("cal-event:a1").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("cal-resize-end")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-grid").props.onMoveShouldSetResponderCapture()).toBe(false);
    expect(mutates(s)).toEqual([]);
    await resize("resize-end", HOUR / 2);
    await waitFor(() =>
      expect(mutates(s)[0]?.row).toEqual({
        start: "2026-10-27T08:00:00+01:00",
        end: "2026-10-27T09:00:00+01:00",
      }),
    );
  });

  it("the start handle moves the start; neither handle goes under min_event_minutes", async () => {
    const s = server();
    await open(s);
    await lay();
    await act(async () => {
      fireEvent(event("a1"), "longPress", at(100, 300));
      fireEvent(event("a1"), "pressOut", at(100, 300));
    });
    // Two hours down on a 30-minute event's start: it stops 15 minutes before the end.
    await resize("resize-start", 2 * HOUR);
    await waitFor(() =>
      expect(mutates(s)[0]?.row).toEqual({
        start: "2026-10-27T08:15:00+01:00",
        end: "2026-10-27T08:30:00+01:00",
      }),
    );
  });

  it("a drop where it was lifted sends nothing; a tap on empty time lets the selection go", async () => {
    const s = server();
    await open(s);
    await lay();
    await drag("a1", [
      [100, 300],
      [104, 303],
    ]);
    expect(mutates(s)).toEqual([]);
    expect(event("a1").props.accessibilityState.selected).toBe(true);
    await press(screen.getByTestId("cal-empty:2026-10-27"));
    expect(event("a1").props.accessibilityState.selected).toBe(false);
    // That tap did not open the new-event sheet.
    expect(screen.queryByTestId("cal-new")).toBeNull();
  });

  it("a conflicting edit: the toast, and the event snaps back to the server's value", async () => {
    const s = server();
    await open(s);
    await lay();
    // Someone else moved it to 10:00 while this screen still has version 1.
    const at1 = s.rows.findIndex((r) => r.__meta.id === "a1");
    s.rows[at1] = {
      ...(s.rows[at1] as Row),
      start: "2026-10-27T10:00:00+01:00",
      end: "2026-10-27T10:30:00+01:00",
      __meta: { id: "a1", version: 2 },
    };
    await drag("a1", [
      [100, 300],
      [100, 300 + HOUR],
    ]);
    expect(
      await screen.findByText(
        "Someone else changed this event. It is back where the server has it now.",
      ),
    ).toBeOnTheScreen();
    await waitFor(() => expect(event("a1").props.dataSet.start).toBe("2026-10-27T10:00:00+01:00"));
    expect(s.rows[at1]?.start).toBe("2026-10-27T10:00:00+01:00");
  });

  it("read-only: a long-press lifts nothing, no handles, no Move… or Delete", async () => {
    const s = server({ mutate: false });
    await open(s);
    await lay();
    await act(async () => {
      fireEvent(event("a1"), "longPress", at(100, 300));
    });
    expect(screen.queryByTestId("cal-resize-end")).toBeNull();
    expect(screen.getByTestId("cal-grid").props.onMoveShouldSetResponderCapture()).toBe(false);
    await press(event("a1"));
    expect(await screen.findByTestId("cal-detail")).toBeOnTheScreen();
    expect(screen.queryByTestId("cal-move")).toBeNull();
    expect(screen.queryByTestId("cal-delete")).toBeNull();
    expect(screen.queryByTestId("editor-room")).toBeNull();
    // Nor does a tap on empty time add anything.
    await press(screen.getByTestId("cal-detail-close"));
    await press(screen.getByTestId("cal-empty:2026-10-27"));
    expect(screen.queryByTestId("cal-new")).toBeNull();
  });
});

describe("the sheets", () => {
  it("the detail sheet: detail.fields; the room edits and saves with expected_version", async () => {
    const s = server();
    await open(s);
    await press(event("a1"));
    const sheet = await screen.findByTestId("cal-detail");
    expect(within(sheet).getByTestId("cal-detail-when")).toHaveTextContent(
      "Tue, Oct 27, 8:00 AM – 8:30 AM",
    );
    expect(within(sheet).getByTestId("record-field-doctor")).toHaveTextContent(/Ana Vuković/);
    expect(within(sheet).getByTestId("record-field-patient")).toHaveTextContent(/Patient a1/);
    // Only the room edits.
    expect(within(sheet).queryByTestId("editor-doctor")).toBeNull();
    await press(within(sheet).getByTestId("editor-room"));
    await press(await screen.findByTestId("editor-room-picker-option-B2"));
    await press(screen.getByTestId("cal-detail-save"));
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        {
          collection: "appointments",
          op: "update",
          id: "a1",
          row: { room: "B2" },
          expected_version: 1,
        },
      ]),
    );
    await waitFor(() => expect(screen.getByTestId("editor-room")).toHaveTextContent("B2"));
    expect(s.rows.find((r) => r.__meta.id === "a1")?.room).toBe("B2");
  });

  it("Move…: steps of snap_minutes move it an hour later, the length kept, through movePatch", async () => {
    const s = server();
    await open(s);
    await press(event("a1"));
    await press(await screen.findByTestId("cal-move"));
    expect(await screen.findByTestId("cal-move-sheet")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-move-save").props.accessibilityState.disabled).toBe(true);
    for (let i = 0; i < 4; i++) await press(screen.getByTestId("cal-move-start-more"));
    expect(screen.getByTestId("cal-move-when")).toHaveTextContent("Tue, Oct 27, 9:00 AM – 9:30 AM");
    await press(screen.getByTestId("cal-move-save"));
    await waitFor(() =>
      expect(mutates(s)[0]?.row).toEqual({
        start: "2026-10-27T09:00:00+01:00",
        end: "2026-10-27T09:30:00+01:00",
      }),
    );
    expect(screen.queryByTestId("cal-move-sheet")).toBeNull();
  });

  it("Move…: the end steps resize it, never under min_event_minutes; the day steps move the date", async () => {
    const s = server();
    await open(s);
    await press(event("a1"));
    await press(await screen.findByTestId("cal-move"));
    // Down to the minimum and no further: 08:00–08:15.
    for (let i = 0; i < 4; i++) await press(screen.getByTestId("cal-move-end-less"));
    expect(screen.getByTestId("cal-move-when")).toHaveTextContent(/8:00 AM – 8:15 AM$/);
    for (let i = 0; i < 3; i++) await press(screen.getByTestId("cal-move-end-more"));
    await press(screen.getByTestId("cal-move-day-more"));
    expect(screen.getByTestId("cal-move-when")).toHaveTextContent("Wed, Oct 28, 8:00 AM – 9:00 AM");
    await press(screen.getByTestId("cal-move-save"));
    await waitFor(() =>
      expect(mutates(s)[0]?.row).toEqual({
        start: "2026-10-28T08:00:00+01:00",
        end: "2026-10-28T09:00:00+01:00",
      }),
    );
  });

  it("Move…: a change made elsewhere while the sheet is open is a conflict, not overwritten", async () => {
    const s = server();
    await open(s);
    await press(event("a1"));
    await press(await screen.findByTestId("cal-move"));
    // Someone else moves it to 10:00, and this screen hears of it (the change feed, a refetch).
    const at1 = s.rows.findIndex((r) => r.__meta.id === "a1");
    s.rows[at1] = {
      ...(s.rows[at1] as Row),
      start: "2026-10-27T10:00:00+01:00",
      end: "2026-10-27T10:30:00+01:00",
      __meta: { id: "a1", version: 2 },
    };
    await press(screen.getByTestId("cal-next"));
    await press(screen.getByTestId("cal-prev"));
    await waitFor(() => expect(event("a1").props.dataSet.start).toBe("2026-10-27T10:00:00+01:00"));
    for (let i = 0; i < 4; i++) await press(screen.getByTestId("cal-move-start-more"));
    await press(screen.getByTestId("cal-move-save"));
    await waitFor(() => expect(mutates(s)[0]).toMatchObject({ expected_version: 1 }));
    expect(
      await screen.findByText(
        "Someone else changed this event. It is back where the server has it now.",
      ),
    ).toBeOnTheScreen();
    await waitFor(() => expect(event("a1").props.dataSet.start).toBe("2026-10-27T10:00:00+01:00"));
    expect(s.rows[at1]?.start).toBe("2026-10-27T10:00:00+01:00");
  });

  it("Move… cancelled goes back to the detail", async () => {
    await open(server());
    await press(event("a1"));
    await press(await screen.findByTestId("cal-move"));
    await press(screen.getByTestId("cal-move-cancel"));
    expect(await screen.findByTestId("cal-detail")).toBeOnTheScreen();
  });

  it("delete asks first, then removes the event", async () => {
    const s = server();
    await open(s);
    await press(event("a1"));
    await press(await screen.findByTestId("cal-delete"));
    expect(screen.getByTestId("cal-delete-dialog")).toBeOnTheScreen();
    expect(mutates(s)).toEqual([]);
    await press(screen.getByTestId("cal-delete-dialog-confirm"));
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        { collection: "appointments", op: "delete", id: "a1", expected_version: 1 },
      ]),
    );
    await waitFor(() => expect(screen.queryByTestId("cal-event:a1")).toBeNull());
    expect(screen.queryByTestId("cal-detail")).toBeNull();
  });

  it("no Delete without detail.delete", async () => {
    await open(server({ calendar: { detail: { fields: ["title"] } } }));
    await press(event("a1"));
    await screen.findByTestId("cal-detail");
    expect(screen.queryByTestId("cal-delete")).toBeNull();
    expect(screen.getByTestId("cal-move")).toBeOnTheScreen();
  });

  it("a tap on empty time: the new-event sheet at the snapped time; Add inserts newEventRow's row", async () => {
    const s = server();
    await open(s);
    await act(async () => {
      fireEvent.press(screen.getByTestId("cal-empty:2026-10-27"), at(0, 0, 14.6 * HOUR));
    });
    expect(await screen.findByTestId("cal-new")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-new-when")).toHaveTextContent("Tue, Oct 27, 2:30 PM");
    expect(screen.getByTestId("cal-new-save").props.accessibilityState.disabled).toBe(true);
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("cal-new-title"), "Walk-in");
    });
    await press(screen.getByTestId("cal-new-save"));
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        {
          collection: "appointments",
          op: "insert",
          row: {
            title: "Walk-in",
            start: "2026-10-27T14:30:00+01:00",
            end: "2026-10-27T15:30:00+01:00",
            // A required enum without a chip: its first value, as on the web.
            doctor: "Ana Vuković",
          },
        },
      ]),
    );
  });
});

describe("filters, zones and boards", () => {
  it("the doctor chip leaves one colour, and a new event is that doctor's", async () => {
    const s = server();
    const filter = { field: "doctor", op: "in" as const, value: ["Bojan Simić"] };
    await open(s, { filter, count: 3 });
    expect(eventIds().sort()).toEqual(["a2", "a3", "a6"]);
    for (const id of eventIds()) expect(event(id).props.dataSet.color).toBe(BOJAN);
    expect(screen.getByTestId("cal-summary").props.accessibilityLabel).toBe(
      "3 events in 1 colours",
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId("cal-empty:2026-10-29"), at(0, 0, 9 * HOUR));
    });
    expect(screen.getByTestId("cal-new-prefill-doctor")).toHaveTextContent("Doctor: Bojan Simić");
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("cal-new-title"), "Follow-up");
    });
    await press(screen.getByTestId("cal-new-save"));
    await waitFor(() => expect(mutates(s)[0]?.row).toMatchObject({ doctor: "Bojan Simić" }));
  });

  it("without the chip the grid has several colours", async () => {
    await open(server());
    expect(screen.getByTestId("cal-summary").props.accessibilityLabel).toBe(
      "7 events in 2 colours",
    );
    expect(event("a1").props.dataSet.color).toBe(ANA);
    expect(StyleSheet.flatten(event("a2").props.style).borderLeftColor).toBe(BOJAN);
  });

  it("the zone label opens the picker: New York moves every time and the window, and is stored", async () => {
    const s = server();
    const { storage } = await open(s);
    await press(screen.getByTestId("cal-zone"));
    // Found as it reads: "new york".
    await act(async () => {
      fireEvent.changeText(await screen.findByTestId("cal-tz-search"), "new york");
    });
    expect(screen.getByTestId("cal-tz-option-America/New_York")).toHaveTextContent(
      /America\/New York/,
    );
    expect(screen.queryByTestId("cal-tz-option-Europe/Belgrade")).toBeNull();
    await press(screen.getByTestId("cal-tz-option-America/New_York"));
    // 2026-10-27: New York is still on summer time (−04:00), Belgrade already on +01:00.
    await waitFor(() => expect(data().tz).toBe("America/New_York"));
    expect(data().from).toBe("2026-10-26T00:00:00.000-04:00");
    await waitFor(() =>
      expect(lists(s).at(-1)?.filter).toEqual(
        overlap("start", "end", "2026-10-26T00:00:00.000-04:00", "2026-10-30T23:59:59.999-04:00"),
      ),
    );
    await waitFor(() => expect(event("a1").props.dataSet.start).toBe("2026-10-27T03:00:00-04:00"));
    expect(event("a1").props.accessibilityLabel).toBe("Pregled — J. Nikolić, 3:00 AM – 3:30 AM");
    expect(screen.getByTestId("cal-zone-label")).toHaveTextContent("New York · UTC−4");
    expect((storage as ReturnType<typeof memoryStorage>).data.get("udc-tz")).toBe(
      "America/New_York",
    );
  });

  describe("UdcProvider zone / onPick: the host owns the zone", () => {
    const native = Intl.DateTimeFormat.prototype.resolvedOptions;
    beforeEach(() => {
      // The device is in New York; the user's account says Kathmandu.
      jest.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
        this: Intl.DateTimeFormat,
      ) {
        return { ...native.call(this), timeZone: "America/New_York" };
      });
    });
    afterEach(() => jest.restoreAllMocks());
    const stored = (storage: unknown) => (storage as ReturnType<typeof memoryStorage>).data;

    it("draws in it, the label reads Kathmandu · UTC+5:45, and udc-tz is never written", async () => {
      const s = server();
      const { storage } = await open(s, { host: { zone: "Asia/Kathmandu", onPick: jest.fn() } });
      expect(data()).toMatchObject({ tz: "Asia/Kathmandu", from: "2026-10-26T00:00:00.000+05:45" });
      // 2026-10-27T07:00Z is 12:45 in Kathmandu.
      expect(event("a1").props.dataSet.start).toBe("2026-10-27T12:45:00+05:45");
      expect(screen.getByTestId("cal-zone-label")).toHaveTextContent("Kathmandu · UTC+5:45");
      expect(stored(storage).has("udc-tz")).toBe(false);
    });

    it("a new zone re-renders in it, without a remount", async () => {
      const s = server();
      const r = await open(s, { host: { zone: "Asia/Kathmandu" } });
      const grid = screen.getByTestId("cal-timegrid");
      await act(async () => {
        r.update({ zone: "Asia/Tokyo" });
      });
      await waitFor(() => expect(data().tz).toBe("Asia/Tokyo"));
      await waitFor(() =>
        expect(event("a1").props.dataSet.start).toBe("2026-10-27T16:00:00+09:00"),
      );
      expect(screen.getByTestId("cal-zone-label")).toHaveTextContent("Tokyo · UTC+9");
      expect(screen.getByTestId("cal-timegrid")).toBe(grid);
      expect(stored(r.storage).has("udc-tz")).toBe(false);
    });

    it("the zone label calls onPick once and opens no picker of the package", async () => {
      const onPick = jest.fn();
      await open(server(), { host: { zone: "Asia/Kathmandu", onPick } });
      expect(screen.getByTestId("cal-zone").props.accessibilityRole).toBe("button");
      await press(screen.getByTestId("cal-zone"));
      expect(onPick).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("cal-tz-search")).toBeNull();
    });

    it("without onPick the label is plain text, not a button", async () => {
      await open(server(), { host: { zone: "Asia/Kathmandu" } });
      const label = screen.getByTestId("cal-zone");
      expect(label.props.accessibilityRole).toBe("text");
      expect(label.props.onPress).toBeUndefined();
      expect(screen.getByTestId("cal-zone-label")).toHaveTextContent("Kathmandu · UTC+5:45");
    });
  });

  it("no calendar_options: the message", async () => {
    const s = server();
    (s.calls as unknown[]).length = 0;
    const collections = fakeServer({
      appointments: {
        rows: [],
        describe: describeOf(
          "appointments",
          { title: { type: "string" } },
          {
            available_renderers: ["calendar"],
            default_renderer: "calendar",
            columns: [{ field: "title" }],
          },
        ),
      },
    });
    await renderServer(<UdcDataView collection="appointments" />, collections, {
      renderers: RENDERERS,
    });
    expect(await screen.findByTestId("calendar-missing")).toHaveTextContent(
      "This view has no calendar_options.",
    );
  });
});

describe("the tickets calendar", () => {
  const BOARDS: Row[] = [
    { __meta: { id: "b1", version: 1 }, name: "Product roadmap", order: 100 },
    { __meta: { id: "b2", version: 1 }, name: "Web", order: 200 },
  ];
  const ticket = (id: string, board: string, starts: string, priority: string): Row => ({
    __meta: { id, version: 1 },
    board_id: board,
    bucket_id: "x",
    order: 100,
    title: `Ticket ${id}`,
    priority,
    starts_at: starts,
    ends_at: null,
  });
  const PRIORITY = { low: "#64748b", normal: "#2563eb", high: "#d97706", urgent: "#dc2626" };

  function tickets() {
    return fakeServer({
      tickets: {
        rows: [
          ticket("t1", "b1", "2026-10-27T09:00:00+01:00", "high"),
          ticket("t2", "b2", "2026-10-27T10:00:00+01:00", "urgent"),
          ticket("t3", "b2", "2026-10-29T14:00:00+01:00", "low"),
          ticket("t4", "b2", "2026-11-12T14:00:00+01:00", "low"),
        ],
        describe: describeOf(
          "tickets",
          {
            board_id: { type: "lookup", lookup: { collection: "boards", label_field: "name" } },
            bucket_id: { type: "string" },
            order: { type: "integer" },
            title: { type: "string" },
            priority: { type: "enum", values: ["low", "normal", "high", "urgent"] },
            starts_at: { type: "datetime" },
            ends_at: { type: "datetime" },
          },
          {
            available_renderers: ["kanban", "calendar", "table"],
            default_renderer: "kanban",
            columns: [{ field: "title" }],
            kanban_options: {
              bucket_collection: "buckets",
              bucket_filter_field: "board_id",
              bucket_order_field: "order",
              bucket_label_field: "name",
              ticket_board_field: "board_id",
              ticket_bucket_field: "bucket_id",
              ticket_order_field: "order",
              card: { title_field: "title" },
            },
            calendar_options: {
              start_field: "starts_at",
              end_field: "ends_at",
              title_field: "title",
              color_field: "priority",
              color_map: PRIORITY,
              default_preset: "week",
              available_presets: ["week", "month"],
            },
          },
          { mutate: true },
        ),
      },
      boards: {
        rows: BOARDS,
        describe: describeOf(
          "boards",
          { name: { type: "string" }, order: { type: "integer" } },
          {
            columns: [{ field: "name" }],
          },
        ),
      },
      buckets: {
        rows: [],
        describe: describeOf(
          "buckets",
          { name: { type: "string" } },
          { columns: [{ field: "name" }] },
        ),
      },
    });
  }

  it("the board's scheduled tickets coloured by priority, the switcher in the toolbar, board kept", async () => {
    const s = tickets();
    await renderServer(
      <UdcDataView
        collection="tickets"
        initialParams={{ tab: "calendar", date: "2026-10-27", board: "b2" }}
      />,
      s,
      { renderers: RENDERERS, storage: memoryStorage({ "udc-tz": BG }) },
    );
    await screen.findByText("Showing 2 of 2");
    expect(await screen.findByTestId("board-switcher-value")).toHaveTextContent("Web");
    expect(data().preset).toBe("week");
    expect(eventIds().sort()).toEqual(["t2", "t3"]);
    expect(event("t2").props.dataSet.color).toBe(PRIORITY.urgent);
    expect(event("t3").props.dataSet.color).toBe(PRIORITY.low);
    const list = s.calls
      .filter((c) => c.action === "list" && c.body.collection === "tickets")
      .at(-1);
    expect(list?.body.filter).toEqual({
      and: [
        { field: "board_id", op: "eq", value: "b2" },
        overlap(
          "starts_at",
          "ends_at",
          "2026-10-26T00:00:00.000+01:00",
          "2026-11-01T23:59:59.999+01:00",
        ),
      ],
    });
    // The board tab: the same board.
    await press(screen.getByTestId("tab-kanban"));
    expect(await screen.findByTestId("board-switcher-value")).toHaveTextContent("Web");
  });
});

describe("an event across midnight", () => {
  // Belgrade, Saturday 27 March 2027 23:00 – Sunday 28 March 01:30 (the night the clocks go forward).
  const NIGHT = appt("n1", "2027-03-27T22:00:00Z", "2027-03-28T00:30:00Z", "Night shift");
  const inColumn = (day: string, testID: string) =>
    within(screen.getByTestId(`cal-day-column:${day}`)).queryByTestId(testID);
  const frameIn = (day: string) => {
    const f = inColumn(day, "cal-event-frame:n1");
    if (!f) throw new Error(`no segment on ${day}`);
    return StyleSheet.flatten(f.props.style);
  };

  async function openWeek(s: Server) {
    s.rows.push(NIGHT);
    await open(s, { params: { preset: "week", date: "2027-03-27" }, count: 1 });
    await lay();
  }

  it("is a segment on Saturday 23:00–24:00 and on Sunday 00:00–01:30, not in the all-day row", async () => {
    const s = server();
    await openWeek(s);
    expect(frameIn("2027-03-27")).toMatchObject({ top: 23 * HOUR, height: HOUR });
    expect(frameIn("2027-03-28")).toMatchObject({ top: 0, height: 1.5 * HOUR });
    expect(inColumn("2027-03-26", "cal-event:n1")).toBeNull();
    expect(screen.queryByTestId("cal-all-day-event:n1")).toBeNull();
    expect(inColumn("2027-03-27", "cal-event:n1")?.props.dataSet).toMatchObject({
      continuesBefore: "false",
      continuesAfter: "true",
    });
    expect(inColumn("2027-03-28", "cal-event:n1")?.props.dataSet).toMatchObject({
      continuesBefore: "true",
      continuesAfter: "false",
    });
    expect(lists(s).at(-1)?.filter).toEqual(
      overlap("start", "end", "2027-03-22T00:00:00.000+01:00", "2027-03-28T23:59:59.999+02:00"),
    );
  });

  it("selected, its start handle is on the first segment and its end handle on the last", async () => {
    const s = server();
    await openWeek(s);
    const sunday = inColumn("2027-03-28", "cal-event:n1");
    if (!sunday) throw new Error("no Sunday segment");
    await act(async () => {
      fireEvent(sunday, "longPress", at(100, 300));
    });
    await act(async () => {
      fireEvent(sunday, "pressOut", at(100, 300));
    });
    expect(inColumn("2027-03-27", "cal-resize-start")).toBeOnTheScreen();
    expect(inColumn("2027-03-27", "cal-resize-end")).toBeNull();
    expect(inColumn("2027-03-28", "cal-resize-start")).toBeNull();
    expect(inColumn("2027-03-28", "cal-resize-end")).toBeOnTheScreen();
  });

  it("dragging the Sunday segment an hour down moves the whole event, its length kept", async () => {
    const s = server();
    await openWeek(s);
    const sunday = inColumn("2027-03-28", "cal-event:n1");
    if (!sunday) throw new Error("no Sunday segment");
    const grid = screen.getByTestId("cal-grid");
    await act(async () => {
      fireEvent(sunday, "longPress", at(100, 300));
    });
    expect(grid.props.onMoveShouldSetResponderCapture()).toBe(true);
    await act(async () => {
      fireEvent(grid, "responderGrant", at(100, 300));
      fireEvent(sunday, "pressOut", at(100, 300));
    });
    await act(async () => {
      fireEvent(grid, "responderMove", at(100, 300 + HOUR));
    });
    await act(async () => {
      fireEvent(grid, "responderRelease", at(100, 300 + HOUR));
    });
    // Sunday 00:00 in Belgrade is 2027-03-27T23:00Z; 2 h 30 min later is after the clocks moved.
    await waitFor(() =>
      expect(mutates(s)[0]).toMatchObject({
        op: "update",
        id: "n1",
        row: { start: "2027-03-28T00:00:00+01:00", end: "2027-03-28T03:30:00+02:00" },
      }),
    );
  });
});

describe("a row's own look (color_value_field, style_field, editable_field)", () => {
  const LOOK = {
    color_value_field: "label_color",
    style_field: "display_style",
    editable_field: "can_edit",
  };
  const FIELDS = {
    label_color: { type: "string" },
    display_style: { type: "string" },
    can_edit: { type: "bool" },
  };
  const lookRows = (): Row[] => [
    appt(
      "busy",
      "2026-10-27T09:00:00+01:00",
      "2026-10-27T10:00:00+01:00",
      "Root canal",
      undefined,
      {
        display_style: "busy",
        label_color: "#e11d48",
      },
    ),
    appt("locked", "2026-10-27T11:00:00+01:00", "2026-10-27T12:00:00+01:00", "Review", undefined, {
      can_edit: false,
    }),
    appt(
      "maybe",
      "2026-10-27T13:00:00+01:00",
      "2026-10-27T14:00:00+01:00",
      "Maybe lunch",
      undefined,
      {
        display_style: "tentative",
        label_color: "#2563eb",
      },
    ),
    appt(
      "off",
      "2026-10-27T15:00:00+01:00",
      "2026-10-27T16:00:00+01:00",
      "Old meeting",
      undefined,
      {
        display_style: "cancelled",
        label_color: "red; background:url(x)",
      },
    ),
  ];

  async function openLook(params: Record<string, string> = { date: "2026-10-27", preset: "day" }) {
    const s = server({ calendar: LOOK, fields: FIELDS });
    s.rows.splice(0, s.rows.length, ...lookRows());
    await open(s, { params, count: 4 });
    if (params.preset !== "month") await lay();
    return s;
  }
  const title = (id: string) =>
    StyleSheet.flatten(within(event(id)).getByTestId("cal-event-title").props.style);
  const body = (id: string) => StyleSheet.flatten(event(id).props.style);

  it("a busy row: 'Busy', hatched, its title nowhere, no detail, no lift", async () => {
    const s = await openLook();
    expect(event("busy")).toHaveTextContent(/^Busy/);
    expect(event("busy").props.dataSet).toMatchObject({ look: "busy", color: "#e11d48" });
    expect(within(event("busy")).getByTestId("cal-hatch")).toBeOnTheScreen();
    expect(event("busy").props.accessibilityLabel).toMatch(/^Busy, /);
    expect(JSON.stringify(screen.toJSON())).not.toContain("Root canal");
    await act(async () => {
      fireEvent(event("busy"), "longPress", at(100, 300));
    });
    expect(screen.queryByTestId("cal-resize-end")).toBeNull();
    expect(screen.getByTestId("cal-grid").props.onMoveShouldSetResponderCapture()).toBe(false);
    await press(event("busy"));
    expect(screen.queryByTestId("cal-detail")).toBeNull();
    expect(mutates(s)).toEqual([]);
  });

  it("a busy row in the month: a ring dot, a 'Busy' agenda row that opens nothing", async () => {
    await openLook({ date: "2026-10-27", preset: "month" });
    const dots = within(screen.getByTestId("cal-month-marks:2026-10-27")).queryAllByTestId(
      "cal-month-dot",
    );
    // Four events: the count, not dots. The agenda draws each look.
    expect(dots).toHaveLength(0);
    const row = screen.getByTestId("cal-agenda-event:busy");
    expect(row).toHaveTextContent(/Busy/);
    expect(row).not.toHaveTextContent(/Patient/);
    expect(JSON.stringify(screen.toJSON())).not.toContain("Root canal");
    await press(row);
    expect(screen.queryByTestId("cal-detail")).toBeNull();
    // Tentative's bar is dashed; cancelled's title struck through.
    const bar = within(screen.getByTestId("cal-agenda-event:maybe")).getByTestId("cal-agenda-bar");
    expect(StyleSheet.flatten(bar.props.style).borderStyle).toBe("dashed");
    const struck = within(screen.getByTestId("cal-agenda-event:off")).getByTestId(
      "cal-agenda-title",
    );
    expect(StyleSheet.flatten(struck.props.style).textDecorationLine).toBe("line-through");
  });

  it("the month's dots: a dashed ring for tentative, faint for cancelled, a ring for busy", async () => {
    const s = server({ calendar: LOOK, fields: FIELDS });
    const [busy, , maybe, off] = lookRows();
    s.rows.splice(0, s.rows.length, busy as Row, maybe as Row, off as Row);
    await open(s, { params: { date: "2026-10-27", preset: "month" }, count: 3 });
    const dots = within(screen.getByTestId("cal-month-marks:2026-10-27")).getAllByTestId(
      "cal-month-dot",
    );
    expect(dots.map((d) => d.props.dataSet.look)).toEqual(["busy", "tentative", "cancelled"]);
    const [b, t, c] = dots.map((d) => StyleSheet.flatten(d.props.style));
    expect(b).toMatchObject({ borderColor: "#e11d48", borderWidth: 1.5 });
    expect(b?.backgroundColor).toBeUndefined();
    expect(t).toMatchObject({ borderStyle: "dashed", borderColor: "#2563eb" });
    expect(c).toMatchObject({ opacity: 0.35 });
  });

  it("can_edit false in a collection that can mutate: no lift, no handles, a read-only detail", async () => {
    const s = await openLook();
    await act(async () => {
      fireEvent(event("locked"), "longPress", at(100, 300));
    });
    expect(screen.queryByTestId("cal-resize-end")).toBeNull();
    expect(screen.getByTestId("cal-grid").props.onMoveShouldSetResponderCapture()).toBe(false);
    await press(event("locked"));
    expect(await screen.findByTestId("cal-detail")).toBeOnTheScreen();
    expect(screen.queryByTestId("cal-move")).toBeNull();
    expect(screen.queryByTestId("cal-delete")).toBeNull();
    expect(screen.queryByTestId("editor-room")).toBeNull();
    expect(screen.getByTestId("cal-detail-close")).toBeOnTheScreen();
    expect(mutates(s)).toEqual([]);
  });

  it("an editable row beside it keeps Move…, Delete and its editor", async () => {
    await openLook();
    await press(event("maybe"));
    expect(await screen.findByTestId("cal-detail")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-move")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-delete")).toBeOnTheScreen();
    expect(screen.getByTestId("editor-room")).toBeOnTheScreen();
  });

  it("colours from the row; an injection falls back to the accent", async () => {
    await openLook();
    expect(event("maybe").props.dataSet.color).toBe("#2563eb");
    expect(event("busy").props.dataSet.color).toBe("#e11d48");
    // `red; background:url(x)` is no colour: color_map (its doctor's), not the row's text.
    expect(event("off").props.dataSet.color).toBe(ANA);
    expect(JSON.stringify(screen.toJSON())).not.toContain("url(x)");
  });

  it("tentative is dashed, cancelled struck through; the text stays foreground", async () => {
    await openLook();
    expect(body("maybe")).toMatchObject({ borderStyle: "dashed", borderColor: "#2563eb" });
    expect(title("maybe").textDecorationLine).toBeUndefined();
    expect(title("off").textDecorationLine).toBe("line-through");
    expect(body("off").borderStyle).toBeUndefined();
    expect(title("off").color).toBe(title("maybe").color);
    expect(title("locked")).not.toHaveProperty("textDecorationLine");
    expect(body("locked").borderStyle).toBeUndefined();
  });

  it("a view without the three keys draws exactly as before", async () => {
    const s = server({ fields: FIELDS });
    s.rows.splice(0, s.rows.length, ...lookRows());
    await open(s, { params: { date: "2026-10-27", preset: "day" }, count: 4 });
    await lay();
    for (const id of ["busy", "locked", "maybe", "off"]) {
      expect(event(id).props.dataSet).toMatchObject({ look: "solid", color: ANA });
      expect(body(id).borderStyle).toBeUndefined();
    }
    expect(event("busy")).toHaveTextContent(/Root canal/);
    await act(async () => {
      fireEvent(event("locked"), "longPress", at(100, 300));
    });
    expect(screen.getByTestId("cal-resize-end")).toBeOnTheScreen();
  });
});

// The legend (TCK2EEYK7J): `group_field` puts a "Calendars" button in the toolbar; its sheet has
// one switch per value. A value switched off is in the view's URL state (`hide`) and left out of
// the `list` (`in` on the field with the values still shown).
describe("the legend (group_field)", () => {
  const GROUPED = { group_field: "doctor" };
  const groupOf = (body: Record<string, unknown> | undefined) =>
    ((body?.filter as { and?: unknown[] } | undefined)?.and ?? []).find(
      (n) => (n as { field?: string }).field === "doctor",
    );

  it("switching a calendar off sends `in` without it, and its events go", async () => {
    const s = server({ calendar: GROUPED });
    await open(s);
    expect(groupOf(lists(s).at(-1))).toBeUndefined();
    await press(screen.getByTestId("cal-legend-open"));
    expect(screen.getByTestId("cal-legend-Ana Vuković")).toBeOnTheScreen();
    // The group is the colour field: the swatch is color_map's.
    expect(
      StyleSheet.flatten(screen.getByTestId("cal-legend-swatch-Bojan Simić").props.style),
    ).toMatchObject({ backgroundColor: BOJAN, borderColor: BOJAN });
    await press(screen.getByTestId("cal-legend-Bojan Simić"));
    await waitFor(() =>
      expect(groupOf(lists(s).at(-1))).toEqual({
        field: "doctor",
        op: "in",
        value: ["Ana Vuković"],
      }),
    );
    await waitFor(() => expect(eventIds()).not.toContain("a2"));
    expect(eventIds()).toContain("a1");
    // Hollow while hidden; "Show all" brings it back.
    expect(
      StyleSheet.flatten(screen.getByTestId("cal-legend-swatch-Bojan Simić").props.style),
    ).toMatchObject({ backgroundColor: "transparent" });
    await press(screen.getByTestId("cal-legend-all"));
    await waitFor(() => expect(groupOf(lists(s).at(-1))).toBeUndefined());
  });

  it("the hidden ones come from the URL state: the first list already leaves them out", async () => {
    const s = server({ calendar: GROUPED });
    await open(s, { params: { date: "2026-10-27", hide: "Bojan Simić" }, count: 4 });
    const first = lists(s).find((b) => b.collection === "appointments");
    expect(groupOf(first)).toEqual({ field: "doctor", op: "in", value: ["Ana Vuković"] });
    expect(screen.getByTestId("cal-legend-open").props.accessibilityLabel).toBe("Calendars (1/2)");
  });

  it("without group_field there is no legend", async () => {
    await open(server());
    expect(screen.queryByTestId("cal-legend-open")).toBeNull();
  });
});

describe("the agenda preset (TCKFW2NY2Q)", () => {
  const AGENDA = {
    default_preset: "agenda",
    available_presets: ["week", "agenda"],
    agenda_days: 7,
  };
  const listed = () =>
    screen.getAllByTestId(/^cal-agenda-list-day:/).map((d) => [
      String(d.props.testID).slice("cal-agenda-list-day:".length),
      within(d)
        .getAllByTestId(/^cal-agenda-event:/)
        .map((e) => String(e.props.testID).slice("cal-agenda-event:".length)),
    ]);

  it("opens on it: the days with events, all-day first, then by start; an empty day is left out", async () => {
    const s = server({ calendar: AGENDA });
    s.rows.push(
      appt("hol", "2026-10-27T00:00:00+01:00", "2026-10-28T00:00:00+01:00", "Holiday"),
      appt("trip", "2026-10-31T08:00:00+01:00", "2026-11-02T08:00:00+01:00", "Trip"),
    );
    await open(s, { params: { date: "2026-10-27" }, count: 8 });
    expect(data().preset).toBe("agenda");
    expect(data().from).toBe("2026-10-27T00:00:00.000+01:00");
    expect(data().to).toBe("2026-11-02T23:59:59.999+01:00");
    expect(screen.getByTestId("cal-label")).toHaveTextContent(/Oct 27\s–\sNov 2, 2026/);
    expect(listed()).toEqual([
      ["2026-10-27", ["hol", "a1", "a2", "a3", "a4"]],
      ["2026-10-28", ["a6"]],
      ["2026-10-29", ["a7"]],
      ["2026-10-31", ["trip"]],
      ["2026-11-01", ["trip"]],
      ["2026-11-02", ["trip"]],
    ]);
    expect(screen.getByTestId("cal-agenda-list-head:2026-10-27")).toHaveTextContent(
      "TUESDAY, OCTOBER 27",
    );
    // The all-day one says so; a timed one shows its times and the detail's next fields.
    const tuesday = screen.getByTestId("cal-agenda-list-day:2026-10-27");
    expect(within(tuesday).getByTestId("cal-agenda-event:hol")).toHaveTextContent(/^All day/);
    expect(within(tuesday).getByTestId("cal-agenda-event:a1")).toHaveTextContent(
      /8:00 AM8:30 AM.*Ana Vuković · Patient a1/,
    );
    // Nothing is dragged or created: no time grid.
    expect(screen.queryByTestId("cal-timegrid")).toBeNull();
    expect(screen.queryByTestId("cal-agenda-list-empty")).toBeNull();
  });

  it("a row opens the event's detail", async () => {
    await open(server({ calendar: AGENDA }), { params: { date: "2026-10-27" }, count: 6 });
    await press(screen.getByTestId("cal-agenda-event:a3"));
    expect(await screen.findByTestId("cal-detail")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-detail-when")).toHaveTextContent(
      "Tue, Oct 27, 11:00 AM – 11:30 AM",
    );
  });

  it("an empty window says so, translated", async () => {
    await open(server({ calendar: AGENDA }), { params: { date: "2026-12-01" }, count: null });
    expect(await screen.findByTestId("cal-agenda-list-empty")).toHaveTextContent(
      "Nothing in this period",
    );
    expect(screen.queryAllByTestId(/^cal-agenda-list-day:/)).toHaveLength(0);
  });

  it("next and previous move the window by agenda_days", async () => {
    const s = server({ calendar: AGENDA });
    await open(s, { params: { date: "2026-10-27" }, count: 6 });
    await press(screen.getByTestId("cal-next"));
    await waitFor(() => expect(data().date).toBe("2026-11-03"));
    await waitFor(() => expect(listed()).toEqual([["2026-11-03", ["a8"]]]));
    await press(screen.getByTestId("cal-prev"));
    await press(screen.getByTestId("cal-prev"));
    await waitFor(() => expect(data().date).toBe("2026-10-20"));
    expect(data().to).toBe("2026-10-26T23:59:59.999+01:00");
  });

  it("the preset is URL state: ?preset=agenda opens it, the toolbar switches to it", async () => {
    await open(server({ calendar: { ...AGENDA, default_preset: "week" } }), {
      params: { date: "2026-10-29", preset: "agenda" },
      count: 2,
    });
    expect(data().preset).toBe("agenda");
    expect(listed()[0]).toEqual(["2026-10-29", ["a7"]]);
    await press(screen.getByTestId("cal-preset-week"));
    await waitFor(() => expect(data().preset).toBe("week"));
    expect(screen.queryByTestId("cal-agenda-list")).toBeNull();
    await press(screen.getByTestId("cal-preset-agenda"));
    await waitFor(() => expect(data().preset).toBe("agenda"));
    expect(screen.getByTestId("cal-preset-agenda")).toHaveTextContent("Agenda");
  });

  it("a view that names no agenda ignores ?preset=agenda", async () => {
    await open(server(), { params: { date: "2026-10-27", preset: "agenda" } });
    expect(data().preset).toBe("workweek");
    expect(screen.queryByTestId("cal-preset-agenda")).toBeNull();
    expect(screen.queryByTestId("cal-agenda-list")).toBeNull();
  });
});

// All-day events as dates (TCKFCUF6WK): with `all_day_field`, `start_date_field` and
// `end_date_field` a flagged row is a bar over its dates in every zone; the window asks for the
// dates' overlap next to the timed one; "Move…" of an all-day event writes its two dates; a tap on
// an empty day of the all-day row adds an all-day event of that day.
describe("all-day events as dates (all_day_field)", () => {
  const ALL_DAY = {
    all_day_field: "is_all_day",
    start_date_field: "start_date",
    end_date_field: "end_date",
  };
  // The timestamps are optional: an all-day row leaves them empty.
  const FIELDS = {
    start: { type: "datetime" },
    end: { type: "datetime" },
    is_all_day: { type: "bool" },
    start_date: { type: "date" },
    end_date: { type: "date" },
  };
  const holiday = (id: string, start_date: string, end_date: string | null, title = id): Row =>
    appt(id, null as never, null as never, title, "Ana Vuković", {
      is_all_day: true,
      start_date,
      end_date,
    });
  async function openWith(rows: Row[], params: Record<string, string>, zone = BG, count = 1) {
    const s = server({ calendar: ALL_DAY, fields: FIELDS });
    s.rows.splice(0, s.rows.length, ...rows);
    await open(s, { params, zone, count });
    if (params.preset !== "month") await lay();
    return s;
  }
  const barLeft = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(`cal-all-day-event:${id}`).props.style).left;

  for (const zone of ["Pacific/Kiritimati", "America/Los_Angeles"]) {
    it(`a 1 May all-day event is on 1 May only, in ${zone}`, async () => {
      await openWith(
        [holiday("h1", "2027-05-01", "2027-05-01")],
        { preset: "week", date: "2027-05-01" },
        zone,
      );
      // The week of Monday 26 April at 120 dp a column: Saturday is the sixth.
      expect(barLeft("h1")).toBe(5 * 120 + 2);
      expect(StyleSheet.flatten(screen.getByTestId("cal-all-day-event:h1").props.style).width).toBe(
        120 - 4,
      );
      expect(eventIds()).toEqual([]);
    });
  }

  it("an all-day 28 March 2027 is in the all-day row on the 23-hour Sunday in Belgrade", async () => {
    await openWith([holiday("dst", "2027-03-28", null)], { preset: "week", date: "2027-03-28" });
    expect(barLeft("dst")).toBe(6 * 120 + 2);
    expect(eventIds()).toEqual([]);
  });

  it("a timed 30-hour row is drawn in the time grid over its columns, not in the all-day row", async () => {
    await openWith(
      [
        appt(
          "long",
          "2027-05-03T08:00:00+02:00",
          "2027-05-04T14:00:00+02:00",
          "Long",
          "Ana Vuković",
          {
            is_all_day: false,
          },
        ),
      ],
      { preset: "week", date: "2027-05-03" },
    );
    expect(screen.queryByTestId("cal-all-day-event:long")).toBeNull();
    for (const day of ["2027-05-03", "2027-05-04"]) {
      expect(
        within(screen.getByTestId(`cal-day-column:${day}`)).getByTestId("cal-event:long"),
      ).toBeOnTheScreen();
    }
  });

  it("lists by the timed overlap or the dates' overlap; one begun before the window is drawn from its first day", async () => {
    const s = await openWith([holiday("three", "2027-05-01", "2027-05-03")], {
      preset: "week",
      date: "2027-05-05",
    });
    expect(lists(s).at(-1)?.filter).toEqual({
      or: [
        overlap("start", "end", "2027-05-03T00:00:00.000+02:00", "2027-05-09T23:59:59.999+02:00"),
        {
          and: [
            { field: "is_all_day", op: "eq", value: true },
            { field: "start_date", op: "lte", value: "2027-05-09" },
            {
              or: [
                { field: "end_date", op: "gte", value: "2027-05-03" },
                { field: "start_date", op: "gte", value: "2027-05-03" },
              ],
            },
          ],
        },
      ],
    });
    expect(barLeft("three")).toBe(2);
  });

  it("Move…: a day later writes start_date and end_date a day later and no timestamp", async () => {
    const s = await openWith([holiday("trip", "2027-04-27", "2027-04-28", "Trip")], {
      preset: "week",
      date: "2027-05-01",
    });
    await press(screen.getByTestId("cal-all-day-event:trip"));
    expect(await screen.findByTestId("cal-detail-when")).toHaveTextContent(
      /Tue, Apr 27\s–\sWed, Apr 28, 2027/,
    );
    await press(screen.getByTestId("cal-move"));
    expect(await screen.findByTestId("cal-move-sheet")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-move-save").props.accessibilityState.disabled).toBe(true);
    await press(screen.getByTestId("cal-move-first-more"));
    expect(screen.getByTestId("cal-move-when")).toHaveTextContent(
      /Wed, Apr 28\s–\sThu, Apr 29, 2027/,
    );
    await press(screen.getByTestId("cal-move-save"));
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        {
          collection: "appointments",
          op: "update",
          id: "trip",
          expected_version: 1,
          row: { start_date: "2027-04-28", end_date: "2027-04-29" },
        },
      ]),
    );
    // Its end steps resize it, never before its first day.
    await press(screen.getByTestId("cal-all-day-event:trip"));
    await press(await screen.findByTestId("cal-move"));
    for (let i = 0; i < 3; i++) await press(screen.getByTestId("cal-move-last-less"));
    expect(screen.getByTestId("cal-move-when")).toHaveTextContent("Wed, Apr 28, 2027");
  });

  it("a tap on an empty day of the all-day row adds an all-day event of that day", async () => {
    const s = await openWith([], { preset: "week", date: "2027-05-01" }, BG, 0);
    await press(screen.getByTestId("cal-all-day-cell:2027-04-30"));
    expect(await screen.findByTestId("cal-new")).toBeOnTheScreen();
    expect(screen.getByTestId("cal-new-when")).toHaveTextContent("Fri, Apr 30, All day");
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("cal-new-title"), "Holiday");
    });
    await press(screen.getByTestId("cal-new-save"));
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        {
          collection: "appointments",
          op: "insert",
          row: {
            title: "Holiday",
            is_all_day: true,
            start_date: "2027-04-30",
            end_date: "2027-04-30",
            doctor: "Ana Vuković",
          },
        },
      ]),
    );
  });

  it("the month: a dot on every day it covers; the day's agenda says All day", async () => {
    await openWith([holiday("span", "2027-05-03", "2027-05-05", "Congress")], {
      preset: "month",
      date: "2027-05-04",
    });
    for (const day of ["2027-05-03", "2027-05-04", "2027-05-05"]) {
      expect(
        within(screen.getByTestId(`cal-month-marks:${day}`)).getAllByTestId("cal-month-dot"),
      ).toHaveLength(1);
    }
    expect(
      within(screen.getByTestId("cal-month-marks:2027-05-06")).queryAllByTestId("cal-month-dot"),
    ).toHaveLength(0);
    expect(screen.getByTestId("cal-agenda-event:span")).toHaveTextContent(/All day/);
  });
});

describe("a series and the host's beforeChange (TCK3JWFQ96)", () => {
  const SERIES = {
    series_field: "series_id",
    default_preset: "day",
    available_presets: ["day", "week", "agenda"],
  };
  const FIELDS = { series_id: { type: "string" } };
  // The host's server expands the series: an occurrence is a row with an id of its own.
  const seriesRows = (): Row[] => [
    appt(
      "s1@0800",
      "2026-10-27T08:00:00+01:00",
      "2026-10-27T09:00:00+01:00",
      "Standup",
      undefined,
      {
        series_id: "S1",
      },
    ),
    appt(
      "s1@1100",
      "2026-10-27T11:00:00+01:00",
      "2026-10-27T12:00:00+01:00",
      "Standup",
      undefined,
      {
        series_id: "S1",
      },
    ),
    appt("one", "2026-10-27T14:00:00+01:00", "2026-10-27T15:00:00+01:00", "Dentist", undefined, {
      series_id: "",
    }),
  ];
  async function openSeries(
    calendar?: CalendarHostOptions,
    params: Record<string, string> = { date: "2026-10-27", preset: "day" },
  ) {
    const s = server({ calendar: SERIES, fields: FIELDS });
    s.rows.splice(0, s.rows.length, ...seriesRows());
    await open(s, { params, count: 3, ...(calendar ? { calendar } : {}) });
    if (params.preset !== "agenda") await lay();
    return s;
  }
  /** A `beforeChange` that answers `answer` and records what it was asked. */
  const host = (answer: CalendarChangeAnswer | (() => Promise<CalendarChangeAnswer>)) => ({
    beforeChange: jest.fn(async (_c: CalendarChange) =>
      typeof answer === "function" ? answer() : answer,
    ),
  });
  const asked = (h: ReturnType<typeof host>) =>
    h.beforeChange.mock.calls.map(([c]) => ({ id: c.row.__meta.id, kind: c.kind, patch: c.patch }));
  const anHourDown = () =>
    drag("s1@0800", [
      [100, 300],
      [100, 300 + HOUR / 2],
      [100, 300 + HOUR],
    ]);

  it("two occurrences of one series are two blocks, each with the repeat mark; an empty one has none", async () => {
    await openSeries();
    expect(eventIds()).toEqual(["s1@0800", "s1@1100", "one"]);
    for (const id of ["s1@0800", "s1@1100"]) {
      expect(event(id).props.dataSet.series).toBe("true");
      expect(within(event(id)).getByTestId("cal-series")).toBeOnTheScreen();
      expect(event(id).props.accessibilityLabel).toMatch(/, Repeats$/);
    }
    expect(event("one").props.dataSet.series).toBe("false");
    expect(within(event("one")).queryByTestId("cal-series")).toBeNull();
  });

  it("the agenda row carries the mark", async () => {
    await openSeries(undefined, { date: "2026-10-27", preset: "agenda" });
    const row = screen.getByTestId("cal-agenda-event:s1@1100");
    expect(row.props.dataSet.series).toBe("true");
    expect(within(row).getByTestId("cal-series")).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("cal-agenda-event:one")).queryByTestId("cal-series"),
    ).toBeNull();
  });

  it("false: asked with the move's patch, nothing sent, the block snaps back", async () => {
    const h = host(false);
    const s = await openSeries(h);
    await anHourDown();
    await waitFor(() => expect(h.beforeChange).toHaveBeenCalledTimes(1));
    expect(asked(h)).toEqual([
      {
        id: "s1@0800",
        kind: "move",
        patch: { start: "2026-10-27T09:00:00+01:00", end: "2026-10-27T10:00:00+01:00" },
      },
    ]);
    await waitFor(() =>
      expect(event("s1@0800").props.dataSet.start).toBe("2026-10-27T08:00:00+01:00"),
    );
    expect(mutates(s)).toEqual([]);
  });

  it("a handle is asked as a resize; while the host decides the block stays where it was dropped", async () => {
    let answer!: (a: CalendarChangeAnswer) => void;
    const h = host(() => new Promise<CalendarChangeAnswer>((r) => (answer = r)));
    const s = await openSeries(h);
    await act(async () => {
      fireEvent(event("s1@0800"), "longPress", at(100, 300));
    });
    await act(async () => {
      fireEvent(event("s1@0800"), "pressOut", at(100, 300));
    });
    await resize("resize-end", HOUR / 2);
    await waitFor(() => expect(h.beforeChange).toHaveBeenCalledTimes(1));
    expect(asked(h)[0]).toMatchObject({
      kind: "resize",
      patch: { start: "2026-10-27T08:00:00+01:00", end: "2026-10-27T09:30:00+01:00" },
    });
    expect(StyleSheet.flatten(frame("s1@0800")).height).toBeGreaterThan(HOUR);
    await act(async () => answer(false));
    await waitFor(() => expect(frame("s1@0800").height).toBeLessThanOrEqual(HOUR));
    expect(mutates(s)).toEqual([]);
  });

  it("'handled': nothing sent by jsudc, the window is listed again", async () => {
    const h = host("handled");
    const s = await openSeries(h);
    const before = lists(s).length;
    await anHourDown();
    await waitFor(() => expect(lists(s).length).toBe(before + 1));
    expect(lists(s).at(-1)).toEqual(lists(s)[before - 1]);
    expect(mutates(s)).toEqual([]);
  });

  it("a patch: that patch is sent in place of the calendar's, with the row's id and version", async () => {
    const h = host({
      start: "2026-10-27T09:00:00+01:00",
      end: "2026-10-27T10:00:00+01:00",
      scope: "this",
    });
    const s = await openSeries(h);
    await anHourDown();
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        {
          collection: "appointments",
          op: "update",
          id: "s1@0800",
          row: {
            start: "2026-10-27T09:00:00+01:00",
            end: "2026-10-27T10:00:00+01:00",
            scope: "this",
          },
          expected_version: 1,
        },
      ]),
    );
  });

  it("a rejection is shown as a failed move, nothing sent", async () => {
    const h = host(() => Promise.reject(new Error("the series is locked")));
    const s = await openSeries(h);
    await anHourDown();
    expect(
      await screen.findByText("The change was not saved: the series is locked"),
    ).toBeOnTheScreen();
    expect(mutates(s)).toEqual([]);
  });

  it("Save in the detail is asked as `edit`; false sends nothing and drops the edit", async () => {
    const h = host(false);
    const s = await openSeries(h);
    await press(event("s1@0800"));
    const sheet = await screen.findByTestId("cal-detail");
    await press(within(sheet).getByTestId("editor-room"));
    await press(await screen.findByTestId("editor-room-picker-option-B2"));
    await press(screen.getByTestId("cal-detail-save"));
    await waitFor(() => expect(h.beforeChange).toHaveBeenCalledTimes(1));
    expect(asked(h)).toEqual([{ id: "s1@0800", kind: "edit", patch: { room: "B2" } }]);
    await waitFor(() => expect(screen.getByTestId("editor-room")).toHaveTextContent("A1"));
    expect(mutates(s)).toEqual([]);
  });

  it("Save answered with a patch sends that patch", async () => {
    const h = host({ room: "B2", scope: "following" });
    const s = await openSeries(h);
    await press(event("s1@0800"));
    await press(within(await screen.findByTestId("cal-detail")).getByTestId("editor-room"));
    await press(await screen.findByTestId("editor-room-picker-option-B2"));
    await press(screen.getByTestId("cal-detail-save"));
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        {
          collection: "appointments",
          op: "update",
          id: "s1@0800",
          row: { room: "B2", scope: "following" },
          expected_version: 1,
        },
      ]),
    );
  });

  async function deleteFromDetail() {
    await press(event("s1@0800"));
    await press(await screen.findByTestId("cal-delete"));
    await press(screen.getByTestId("cal-delete-dialog-confirm"));
  }

  it("Delete is asked as `delete` with no patch; an object goes on and deletes", async () => {
    const h = host({});
    const s = await openSeries(h);
    await deleteFromDetail();
    await waitFor(() =>
      expect(mutates(s)).toEqual([
        { collection: "appointments", op: "delete", id: "s1@0800", expected_version: 1 },
      ]),
    );
    expect(asked(h)).toEqual([{ id: "s1@0800", kind: "delete", patch: null }]);
  });

  it("Delete answered false sends nothing; 'handled' closes the sheet and lists again", async () => {
    const cancel = host(false);
    const s = await openSeries(cancel);
    await deleteFromDetail();
    await waitFor(() => expect(cancel.beforeChange).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("cal-detail")).toBeOnTheScreen();
    expect(mutates(s)).toEqual([]);
  });

  it("Delete answered 'handled': no delete from jsudc, the sheet closes, the window is listed again", async () => {
    const h = host("handled");
    const s = await openSeries(h);
    const before = lists(s).length;
    await deleteFromDetail();
    await waitFor(() => expect(lists(s).length).toBe(before + 1));
    await waitFor(() => expect(screen.queryByTestId("cal-detail")).toBeNull());
    expect(mutates(s)).toEqual([]);
  });
});

describe("the time grid's working windows (TCKXF2PC3J)", () => {
  const WEEKDAYS = ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30"];
  /** The shaded minute ranges of `day`'s column, from their test ids. */
  const shaded = (day: string) =>
    screen
      .queryAllByTestId(new RegExp(`^cal-off-hours:${day}:`))
      .map((el) => el.props.testID.split(":")[2].split("-").map(Number));
  const shadeOf = (day: string, from: number, to: number) =>
    StyleSheet.flatten(screen.getByTestId(`cal-off-hours:${day}:${from}-${to}`).props.style);
  async function openWeek(calendar?: CalendarHostOptions) {
    await open(server(), {
      params: { date: "2026-10-27", preset: "week" },
      count: null,
      ...(calendar ? { calendar } : {}),
    });
    await screen.findByTestId("cal-timegrid");
    await lay();
    await screen.findByTestId("cal-day-column:2026-11-01");
  }

  it("weekdays [[540, 1020]] and Saturday []: Saturday shaded whole, weekdays before 09:00 and after 17:00", async () => {
    const workingWindows = jest.fn((day: { y: number; m: number; d: number }) => {
      const wd = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay();
      return wd === 0 || wd === 6 ? [] : [[540, 1020] as const];
    });
    await openWeek({ workingWindows });
    expect(shaded("2026-10-31")).toEqual([[0, 1440]]);
    expect(shaded("2026-11-01")).toEqual([[0, 1440]]);
    for (const d of WEEKDAYS) {
      expect(shaded(d)).toEqual([
        [0, 540],
        [1020, 1440],
      ]);
    }
    expect(shadeOf("2026-10-31", 0, 1440)).toMatchObject({ top: 0, height: 24 * HOUR });
    expect(workingWindows).toHaveBeenCalledWith({ y: 2026, m: 10, d: 31 }, BG);
  });

  it("a lunch break between two windows stays shaded", async () => {
    await openWeek({
      workingWindows: () => [
        [540, 780],
        [840, 1020],
      ],
    });
    expect(shaded("2026-10-28")).toEqual([
      [0, 540],
      [780, 840],
      [1020, 1440],
    ]);
    expect(shadeOf("2026-10-28", 780, 840)).toMatchObject({ top: 13 * HOUR, height: HOUR });
  });

  it("without workingWindows the shading is business_hours (08–20), as before; the grid opens at scroll_to_hour", async () => {
    await openWeek();
    for (const d of [...WEEKDAYS, "2026-10-31", "2026-11-01"]) {
      expect(shaded(d)).toEqual([
        [0, 480],
        [1200, 1440],
      ]);
    }
    expect(screen.getByTestId("cal-scroll").props.contentOffset).toEqual({
      x: 0,
      y: 7.5 * HOUR - 8,
    });
  });
});
