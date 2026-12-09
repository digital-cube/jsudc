// The calendar across zones (TCKCHJM5X9), its pure half: the day the display zone changes its
// offset (`clockChangeOn`, `clockChangeSpan`), lanes from the on-screen span (`layoutDayLanes`),
// and an event kept in a zone of its own (`zone_field`: `eventZoneOf`, `ownZone`,
// `eventTimeLabel`, `eventWhenText`).
import { CalendarOptionsSchema, type Row } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  clockChangeOn,
  clockChangeSpan,
  dragResult,
  eventTimeLabel,
  eventWhenText,
  eventZoneOf,
  layoutDayLanes,
  layoutLanes,
  ownZone,
  toEvents,
  verticalSpan,
  wallTimeText,
} from "../src/calendar/model";
import { addDays, type CivilDay, isoInZone } from "../src/time/zoned";

const BG = "Europe/Belgrade";
const NY = "America/New_York";
const at = (iso: string) => Date.parse(iso);
const day = (y: number, m: number, d: number): CivilDay => ({ y, m, d });

describe("clockChangeOn", () => {
  it("Belgrade, the week of 22 March 2027: Sunday 28 March goes forward 02:00 → 03:00, no other day", () => {
    const week = Array.from({ length: 7 }, (_, i) => addDays(day(2027, 3, 22), i));
    const changes = week.map((d) => clockChangeOn(d, BG));
    expect(changes.slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(changes[6]).toEqual({
      at: at("2027-03-28T01:00:00Z"),
      before: 60,
      after: 120,
      forward: true,
      from: 120,
      to: 180,
    });
    expect(clockChangeSpan(changes[6] as NonNullable<(typeof changes)[6]>)).toEqual({
      top: 120,
      bottom: 180,
    });
  });

  it("Belgrade, 31 October 2027: back 03:00 → 02:00, the 02:00 hour happens twice", () => {
    const change = clockChangeOn(day(2027, 10, 31), BG);
    expect(change).toEqual({
      at: at("2027-10-31T01:00:00Z"),
      before: 120,
      after: 60,
      forward: false,
      from: 180,
      to: 120,
    });
    expect(change && clockChangeSpan(change)).toEqual({ top: 120, bottom: 180 });
    expect(clockChangeOn(day(2027, 10, 30), BG)).toBeNull();
    expect(clockChangeOn(day(2027, 11, 1), BG)).toBeNull();
  });

  it("New York changes at its own 02:00; Kathmandu and UTC never", () => {
    expect(clockChangeOn(day(2027, 3, 14), NY)).toMatchObject({
      before: -300,
      after: -240,
      from: 120,
      to: 180,
    });
    expect(clockChangeOn(day(2027, 11, 7), NY)).toMatchObject({
      forward: false,
      from: 120,
      to: 60,
    });
    expect(clockChangeOn(day(2027, 3, 28), "Asia/Kathmandu")).toBeNull();
    expect(clockChangeOn(day(2027, 3, 28), "UTC")).toBeNull();
  });

  it("Lord Howe's half hour: 02:00 → 02:30", () => {
    expect(clockChangeOn(day(2027, 10, 3), "Australia/Lord_Howe")).toMatchObject({
      before: 630,
      after: 660,
      from: 120,
      to: 150,
    });
  });

  it("wall times read in the locale", () => {
    expect(wallTimeText(120, "en-GB")).toBe("2:00");
    expect(wallTimeText(120, "en-US")).toBe("2:00 AM");
  });
});

describe("layoutDayLanes", () => {
  const halfHour = (id: string, iso: string) => ({
    id,
    start: at(iso),
    end: at(iso) + 30 * 60_000,
  });

  it("31 October 2027: 00:30Z and 01:30Z share the 02:30 row, so they go side by side", () => {
    const evs = [halfHour("a", "2027-10-31T00:30:00Z"), halfHour("b", "2027-10-31T01:30:00Z")];
    const oct31 = day(2027, 10, 31);
    expect(evs.map((e) => verticalSpan(e, oct31, BG))).toEqual([
      { top: 150, bottom: 180 },
      { top: 150, bottom: 180 },
    ]);
    // By their instants they do not overlap: one lane, one on top of the other.
    expect(layoutLanes(evs).get("b")).toEqual({ lane: 0, lanes: 1 });
    expect(layoutDayLanes(evs, oct31, BG)).toEqual(
      new Map([
        ["a", { lane: 0, lanes: 2 }],
        ["b", { lane: 1, lanes: 2 }],
      ]),
    );
  });

  it("any other day, the same lanes as by instants", () => {
    const evs = [
      halfHour("a", "2027-10-27T08:00:00Z"),
      halfHour("b", "2027-10-27T08:15:00Z"),
      halfHour("c", "2027-10-27T09:00:00Z"),
    ];
    expect(layoutDayLanes(evs, day(2027, 10, 27), BG)).toEqual(layoutLanes(evs));
  });
});

describe("drag on the day the clocks go forward", () => {
  const opts = { snap_minutes: 15, min_event_minutes: 15 };
  const ev = { start: at("2027-03-28T00:00:00Z"), end: at("2027-03-28T00:30:00Z") }; // 01:00 +1

  it("a move into the skipped hour writes what zonedToInstant resolves: past the gap", () => {
    // 01:00 + 90 min = 02:30, which does not exist: 03:30 +2.
    const moved = dragResult(ev, "move", 90, 0, opts, BG);
    expect(isoInZone(moved.start, BG)).toBe("2027-03-28T03:30:00+02:00");
    expect(moved.end - moved.start).toBe(30 * 60_000);
  });

  it("a resize of the end into the gap lands past it too", () => {
    // 01:30 + 60 min = 02:30: 03:30 +2.
    const resized = dragResult(ev, "resize-end", 60, 0, opts, BG);
    expect(isoInZone(resized.end, BG)).toBe("2027-03-28T03:30:00+02:00");
  });
});

describe("an event's own zone (zone_field)", () => {
  const opts = CalendarOptionsSchema.parse({ zone_field: "zone" });
  const rowOf = (zone: unknown): Row =>
    ({
      __meta: { id: "e1", version: 1 },
      title: "Call",
      start: "2027-03-29T13:00:00Z",
      end: "2027-03-29T14:00:00Z",
      zone,
    }) as unknown as Row;
  const evOf = (zone: unknown) => {
    const [ev] = toEvents([rowOf(zone)], opts, undefined, BG);
    if (!ev) throw new Error("no event");
    return ev;
  };

  it("reads a valid zone, under today's name; nothing for an empty or unknown one", () => {
    expect(eventZoneOf(" America/New_York ")).toBe(NY);
    expect(eventZoneOf("Asia/Katmandu")).toBe("Asia/Kathmandu");
    expect(eventZoneOf("")).toBeNull();
    expect(eventZoneOf("Mars/Olympus")).toBeNull();
    expect(eventZoneOf(5)).toBeNull();
    expect(evOf(NY).zone).toBe(NY);
    expect(evOf("")).not.toHaveProperty("zone");
    expect(evOf(null)).not.toHaveProperty("zone");
    const plain = toEvents([rowOf(NY)], CalendarOptionsSchema.parse({}), undefined, BG)[0];
    expect(plain).not.toHaveProperty("zone");
  });

  it("the block: 15:00 – 16:00 (9:00 New York); in Belgrade's zone or none, 15:00 – 16:00", () => {
    expect(eventTimeLabel(evOf(NY), "en-GB", BG)).toBe("15:00 – 16:00 (9:00 New York)");
    expect(eventTimeLabel(evOf(BG), "en-GB", BG)).toBe("15:00 – 16:00");
    expect(eventTimeLabel(evOf(""), "en-GB", BG)).toBe("15:00 – 16:00");
    // A zone keeping Belgrade's time then names nothing.
    expect(ownZone(evOf("Europe/Ljubljana"), BG)).toBeNull();
    expect(ownZone(evOf(NY), BG)).toBe(NY);
    // Viewed from New York, the Belgrade event names Belgrade.
    expect(eventTimeLabel(evOf(BG), "en-GB", NY)).toBe("9:00 – 10:00 (15:00 Belgrade)");
  });

  it("the detail: both ends on the own clock, dated when it is another day there", () => {
    expect(eventWhenText(evOf(NY), "en-GB", BG)).toBe(
      "Mon 29 Mar, 15:00 – 16:00 (9:00 – 10:00 New York)",
    );
    expect(eventWhenText(evOf(BG), "en-GB", BG)).toBe("Mon 29 Mar, 15:00 – 16:00");
    const late = {
      ...evOf("Asia/Kathmandu"),
      start: at("2027-03-29T19:00:00Z"),
      end: at("2027-03-29T20:00:00Z"),
    };
    expect(eventWhenText(late, "en-GB", BG)).toBe(
      "Mon 29 Mar, 21:00 – 22:00 (Tue 30 Mar, 0:45 – 1:45 Kathmandu)",
    );
  });
});
