import {
  CalendarOptionsSchema,
  evaluateFilter,
  type FilterNode,
  type Row,
  SchemaDocSchema,
} from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  agendaDays,
  allDayBars,
  allDayPatch,
  canCreate,
  canCreateAllDay,
  computeWindow,
  dragDays,
  eventsOnDay,
  eventWhenText,
  isAllDay,
  monthCellEvents,
  newEventRow,
  toEvents,
  windowFilter,
} from "../src/calendar/model";
import { dayKey } from "../src/time/zoned";
import { row } from "./fetchMock";

const BG = "Europe/Belgrade";
const KIRITIMATI = "Pacific/Kiritimati";
const LA = "America/Los_Angeles";

const plain = CalendarOptionsSchema.parse({
  start_field: "starts_at",
  end_field: "ends_at",
  available_presets: ["day", "week", "month", "agenda"],
});
const opts = CalendarOptionsSchema.parse({
  ...plain,
  all_day_field: "is_all_day",
  start_date_field: "start_date",
  end_date_field: "end_date",
});
const allDay = (id: string, start_date: string, end_date: string | null, title = id): Row =>
  row(id, 1, {
    title,
    is_all_day: true,
    start_date,
    end_date,
    starts_at: null,
    ends_at: null,
  });
const timed = (id: string, starts_at: string, ends_at: string): Row =>
  row(id, 1, { title: id, is_all_day: false, starts_at, ends_at });
const d = (s: string) => {
  const [y, m, dd] = s.split("-").map(Number);
  return { y: y as number, m: m as number, d: dd as number };
};
const keysOf = (evs: { id: string }[]) => evs.map((e) => e.id);

describe("all-day events as dates: the model", () => {
  it("a 1 May all-day event is on 1 May only, at +14 and in Los Angeles", () => {
    for (const zone of [KIRITIMATI, LA, BG, "UTC"]) {
      const events = toEvents([allDay("may1", "2027-05-01", "2027-05-01")], opts, undefined, zone);
      const ev = events[0];
      expect(ev?.allDay).toBe(true);
      expect(ev?.days).toEqual({ first: d("2027-05-01"), last: d("2027-05-01") });
      expect(keysOf(eventsOnDay(events, d("2027-05-01"), zone))).toEqual(["may1"]);
      expect(eventsOnDay(events, d("2027-04-30"), zone)).toEqual([]);
      expect(eventsOnDay(events, d("2027-05-02"), zone)).toEqual([]);
      // The week of 26 April: one bar, the Saturday's column only.
      const win = computeWindow("week", d("2027-05-01"), plain, zone);
      const bars = allDayBars(events, win, zone);
      expect(bars.map(({ a, b }) => [a, b])).toEqual([[5, 5]]);
      expect(dayKey(win.days[5] ?? d("2000-01-01"))).toBe("2027-05-01");
      // The month: in 1 May's cell, no other.
      const month = computeWindow("month", d("2027-05-01"), plain, zone);
      const cells = month.days.filter((day) => monthCellEvents(events, day, zone).length > 0);
      expect(cells.map(dayKey)).toEqual(["2027-05-01"]);
      expect(eventWhenText(events[0] as never, "en-US", zone)).toBe("Sat, May 1, 2027");
    }
  });

  it("an all-day 28 March 2027 is all-day on the 23-hour Sunday in Belgrade", () => {
    const events = toEvents([allDay("dst", "2027-03-28", null)], opts, undefined, BG);
    const ev = events[0];
    if (!ev) throw new Error("no event");
    expect(ev.end - ev.start).toBe(23 * 3_600_000);
    expect(isAllDay(ev, BG)).toBe(true);
    const win = computeWindow("week", d("2027-03-28"), plain, BG);
    expect(allDayBars(events, win, BG).map(({ a, b }) => [a, b])).toEqual([[6, 6]]);
    // A view without the keys: the same whole day as two instants is 23 hours, timed.
    const asInstants = toEvents(
      [
        row("x", 1, {
          title: "x",
          starts_at: "2027-03-28T00:00:00+01:00",
          ends_at: "2027-03-29T00:00:00+02:00",
        }),
      ],
      plain,
    );
    expect(isAllDay(asInstants[0] as never, BG)).toBe(false);
  });

  it("with all_day_field a timed 30-hour row stays in the time grid, over both columns", () => {
    const events = toEvents(
      [timed("long", "2027-05-03T08:00:00+02:00", "2027-05-04T14:00:00+02:00")],
      opts,
      undefined,
      BG,
    );
    const ev = events[0];
    if (!ev) throw new Error("no event");
    expect(ev.allDay).toBe(false);
    expect(isAllDay(ev, BG)).toBe(false);
    expect(keysOf(eventsOnDay(events, d("2027-05-03"), BG))).toEqual(["long"]);
    expect(keysOf(eventsOnDay(events, d("2027-05-04"), BG))).toEqual(["long"]);
    // Without the key the same row is all-day by its length, as before this ticket.
    const before = toEvents(
      [row("long", 1, { title: "x", starts_at: ev.row.starts_at, ends_at: ev.row.ends_at })],
      plain,
    );
    expect(before[0]?.allDay).toBeUndefined();
    expect(isAllDay(before[0] as never, BG)).toBe(true);
  });

  it("a flagged row reads only its dates; one without a start date is left out", () => {
    const events = toEvents(
      [
        row("a", 1, {
          title: "a",
          is_all_day: true,
          start_date: "2027-05-01",
          end_date: "2027-04-28",
          starts_at: "2027-06-01T08:00:00Z",
          ends_at: "2027-06-01T09:00:00Z",
        }),
        row("b", 1, { title: "b", is_all_day: true, start_date: null, end_date: "2027-05-02" }),
        row("c", 1, { title: "c", is_all_day: true, start_date: "2027-05-05T00:00:00.000Z" }),
      ],
      opts,
      undefined,
      BG,
    );
    expect(keysOf(events)).toEqual(["a", "c"]);
    // An end before the start is the first day; no end is the first day; an ISO date is its day.
    expect(events[0]?.days).toEqual({ first: d("2027-05-01"), last: d("2027-05-01") });
    expect(events[1]?.days).toEqual({ first: d("2027-05-05"), last: d("2027-05-05") });
  });

  it("asks the window for the timed overlap or the dates' overlap, one `or`", () => {
    const win = computeWindow("week", d("2027-05-05"), plain, BG);
    const filter = windowFilter(undefined, opts, win, BG);
    expect(filter).toEqual({
      or: [
        {
          and: [
            { field: "starts_at", op: "lte", value: "2027-05-09T23:59:59.999+02:00" },
            {
              or: [
                { field: "ends_at", op: "gte", value: "2027-05-03T00:00:00.000+02:00" },
                { field: "starts_at", op: "gte", value: "2027-05-03T00:00:00.000+02:00" },
              ],
            },
          ],
        },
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
    const base: FilterNode = { field: "title", op: "neq", value: "x" };
    expect(windowFilter(base, opts, win, BG)).toEqual({ and: [base, filter] });
    // Without the keys: exactly the timed overlap, as before.
    expect(windowFilter(undefined, plain, win, BG)).toEqual((filter as { or: FilterNode[] }).or[0]);

    const listed = (r: Row) => evaluateFilter(filter, r);
    // Began before the window, ends in it.
    expect(listed(allDay("before", "2027-05-01", "2027-05-03"))).toBe(true);
    expect(listed(allDay("in", "2027-05-09", null))).toBe(true);
    expect(listed(allDay("after", "2027-05-10", "2027-05-12"))).toBe(false);
    expect(listed(allDay("gone", "2027-04-28", "2027-05-02"))).toBe(false);
    expect(listed(timed("t", "2027-05-04T08:00:00+02:00", "2027-05-04T09:00:00+02:00"))).toBe(true);
  });

  it("a three-day event begun before the window is drawn from the window's first day", () => {
    const events = toEvents([allDay("three", "2027-05-01", "2027-05-03")], opts, undefined, BG);
    const win = computeWindow("week", d("2027-05-05"), plain, BG);
    expect(dayKey(win.days[0] ?? d("2000-01-01"))).toBe("2027-05-03");
    const [bar] = allDayBars(events, win, BG);
    expect(bar).toMatchObject({ a: 0, b: 0, before: true, after: false });
    const agenda = agendaDays(events, win.days, BG);
    expect(agenda.map((x) => dayKey(x.day))).toEqual(["2027-05-03"]);
    const month = computeWindow("month", d("2027-05-05"), plain, BG);
    expect(
      month.days.filter((day) => monthCellEvents(events, day, BG).length > 0).map(dayKey),
    ).toEqual(["2027-05-01", "2027-05-02", "2027-05-03"]);
  });

  it("puts all-day events at the top of a month cell and first in an agenda day", () => {
    const events = toEvents(
      [
        timed("early", "2027-05-04T07:00:00+02:00", "2027-05-04T08:00:00+02:00"),
        allDay("span", "2027-05-03", "2027-05-05"),
      ],
      opts,
      undefined,
      BG,
    );
    expect(keysOf(monthCellEvents(events, d("2027-05-04"), BG))).toEqual(["span", "early"]);
    const [day4] = agendaDays(events, [d("2027-05-04")], BG);
    expect(keysOf(day4?.events ?? [])).toEqual(["span", "early"]);
  });

  it("a move or resize of a bar writes the two dates and no timestamp", () => {
    const days = { first: d("2027-05-01"), last: d("2027-05-03") };
    const later = dragDays(days, "move", 1);
    expect(later).toEqual({ first: d("2027-05-02"), last: d("2027-05-04") });
    expect(allDayPatch(opts, later)).toEqual({ start_date: "2027-05-02", end_date: "2027-05-04" });
    expect(dragDays(days, "resize-end", 2)).toEqual({ first: days.first, last: d("2027-05-05") });
    expect(dragDays(days, "resize-end", -5)).toEqual({ first: days.first, last: days.first });
    expect(dragDays(days, "resize-start", -1)).toEqual({ first: d("2027-04-30"), last: days.last });
    expect(dragDays(days, "resize-start", 9)).toEqual({ first: days.last, last: days.last });
    // Across a month's end.
    expect(dragDays({ first: d("2027-05-31"), last: d("2027-05-31") }, "move", 1)).toEqual({
      first: d("2027-06-01"),
      last: d("2027-06-01"),
    });
    expect(allDayPatch(plain, days)).toEqual({});
  });

  it("creates an all-day row for a day: the flag and both dates, no timestamp", () => {
    const schema = SchemaDocSchema.parse({
      version: "v1",
      fields: {
        title: { type: "string", required: true },
        starts_at: { type: "datetime" },
        ends_at: { type: "datetime" },
        is_all_day: { type: "bool", required: true },
        start_date: { type: "date" },
        end_date: { type: "date" },
      },
    });
    const day = d("2027-05-01");
    expect(
      newEventRow({ opts, schema, title: "Holiday", start: 0, timeZone: BG, allDay: day }),
    ).toEqual({
      title: "Holiday",
      is_all_day: true,
      start_date: "2027-05-01",
      end_date: "2027-05-01",
    });
    // A timed row of the same view says it is not all-day.
    expect(
      newEventRow({
        opts,
        schema,
        title: "Call",
        start: Date.parse("2027-05-01T08:00:00+02:00"),
        timeZone: BG,
      }),
    ).toEqual({
      title: "Call",
      is_all_day: false,
      starts_at: "2027-05-01T08:00:00+02:00",
      ends_at: "2027-05-01T09:00:00+02:00",
    });
    expect(canCreateAllDay(opts, schema)).toBe(true);
    expect(canCreate(opts, schema)).toBe(true);
    // Without the keys there is no all-day row to create.
    expect(canCreateAllDay(plain, schema)).toBe(false);
    expect(
      newEventRow({ opts: plain, schema, title: "x", start: 0, timeZone: BG, allDay: day }),
    ).toBeNull();
    // A required timestamp the all-day row leaves empty: it cannot be created.
    const strict = SchemaDocSchema.parse({
      version: "v1",
      fields: { ...schema.fields, starts_at: { type: "datetime", required: true } },
    });
    expect(canCreateAllDay(opts, strict)).toBe(false);
  });

  it("names the dates of a several-day event in its detail", () => {
    const [ev] = toEvents([allDay("three", "2027-05-01", "2027-05-03")], opts, undefined, LA);
    // Intl puts thin spaces around the dash.
    expect(eventWhenText(ev as never, "en-US", LA).replace(/\s/g, " ")).toBe(
      "Sat, May 1 – Mon, May 3, 2027",
    );
  });
});
