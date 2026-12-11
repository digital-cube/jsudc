// J7: the date picker's month model — weeks, week start, month ends, leap day, min / max,
// keyboard moves and the range a click makes.
import { describe, expect, it } from "vitest";
import {
  addMonthsTo,
  canShowMonth,
  clampDay,
  daysInMonth,
  formatPickerDate,
  formatPickerRange,
  isOutOfBounds,
  isoDay,
  localeWeekStart,
  monthWeeks,
  moveDay,
  parseIsoDay,
  pickRange,
  rangeMark,
  weekdayNames,
  weekdayOrder,
} from "../src/headless";

const keys = (weeks: { y: number; m: number; d: number }[][]) => weeks.map((w) => w.map(isoDay));
const day = (iso: string) => {
  const d = parseIsoDay(iso);
  if (!d) throw new Error(iso);
  return d;
};

describe("month weeks", () => {
  it("December 2026, Monday first: five weeks from Mon 30 Nov to Sun 3 Jan", () => {
    const weeks = keys(monthWeeks({ y: 2026, m: 12 }, 1));
    expect(weeks).toHaveLength(5);
    expect(weeks[0]?.[0]).toBe("2026-11-30");
    expect(weeks[4]?.[6]).toBe("2027-01-03");
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it("Sunday first moves the columns", () => {
    const weeks = keys(monthWeeks({ y: 2026, m: 12 }, 0));
    expect(weeks[0]?.[0]).toBe("2026-11-29");
    expect(weeks.at(-1)?.[6]).toBe("2027-01-02");
  });

  it("a month that starts on the week's first day has no leading days", () => {
    // 1 Feb 2027 is a Monday; February 2027 has 28 days: exactly four weeks.
    const weeks = keys(monthWeeks({ y: 2027, m: 2 }, 1));
    expect(weeks).toHaveLength(4);
    expect(weeks[0]?.[0]).toBe("2027-02-01");
    expect(weeks[3]?.[6]).toBe("2027-02-28");
  });

  it("six weeks when the month needs them, and always six with fixed", () => {
    // August 2026 starts on a Saturday and has 31 days.
    expect(monthWeeks({ y: 2026, m: 8 }, 1)).toHaveLength(6);
    expect(monthWeeks({ y: 2027, m: 2 }, 1, true)).toHaveLength(6);
  });

  it("the leap day", () => {
    expect(daysInMonth({ y: 2028, m: 2 })).toBe(29);
    expect(daysInMonth({ y: 2027, m: 2 })).toBe(28);
    expect(daysInMonth({ y: 2100, m: 2 })).toBe(28);
    expect(daysInMonth({ y: 2000, m: 2 })).toBe(29);
    expect(keys(monthWeeks({ y: 2028, m: 2 }, 1)).flat()).toContain("2028-02-29");
    expect(parseIsoDay("2027-02-29")).toBeNull();
  });

  it("month ends: 30 and 31 days, and the year's turn", () => {
    expect(daysInMonth({ y: 2026, m: 4 })).toBe(30);
    expect(daysInMonth({ y: 2026, m: 12 })).toBe(31);
    expect(addMonthsTo({ y: 2026, m: 12 }, 1)).toEqual({ y: 2027, m: 1 });
    expect(addMonthsTo({ y: 2026, m: 1 }, -1)).toEqual({ y: 2025, m: 12 });
  });

  it("weekday order and names from Intl", () => {
    expect(weekdayOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(weekdayOrder(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const names = weekdayNames(1, "en-US");
    expect(names[0]).toMatchObject({ weekday: 1, long: "Monday" });
    expect(names[6]).toMatchObject({ weekday: 0, long: "Sunday" });
    expect(weekdayNames(1, "de-DE")[0]?.long).toBe("Montag");
  });

  it("the week start from the locale, Monday when it cannot tell", () => {
    expect(localeWeekStart("de-DE")).toBe(1);
    expect(localeWeekStart("sr-Latn-RS")).toBe(1);
    expect(localeWeekStart("en-US")).toBe(0);
    expect(localeWeekStart(undefined)).toBe(1);
    expect(localeWeekStart("not a tag!")).toBe(1);
  });
});

describe("min / max", () => {
  it("days outside the bounds", () => {
    expect(isOutOfBounds(day("2026-12-10"), "2026-12-11")).toBe(true);
    expect(isOutOfBounds(day("2026-12-11"), "2026-12-11", "2026-12-11")).toBe(false);
    expect(isOutOfBounds(day("2026-12-12"), null, "2026-12-11")).toBe(true);
    expect(isOutOfBounds(day("2026-12-12"))).toBe(false);
  });

  it("clamps a day into the bounds", () => {
    expect(isoDay(clampDay(day("2026-01-01"), "2026-02-01"))).toBe("2026-02-01");
    expect(isoDay(clampDay(day("2026-03-01"), null, "2026-02-01"))).toBe("2026-02-01");
  });

  it("a month with no day inside the bounds cannot be shown", () => {
    expect(canShowMonth({ y: 2026, m: 11 }, "2026-12-11")).toBe(false);
    expect(canShowMonth({ y: 2026, m: 12 }, "2026-12-11", "2026-12-11")).toBe(true);
    expect(canShowMonth({ y: 2027, m: 1 }, null, "2026-12-31")).toBe(false);
  });
});

describe("keyboard moves", () => {
  const from = day("2026-12-11"); // a Friday
  const move = (key: string, shiftKey = false, min?: string, max?: string) => {
    const d = moveDay(from, { key, shiftKey }, 1, min, max);
    return d && isoDay(d);
  };

  it("arrows by a day and a week", () => {
    expect(move("ArrowLeft")).toBe("2026-12-10");
    expect(move("ArrowRight")).toBe("2026-12-12");
    expect(move("ArrowUp")).toBe("2026-12-04");
    expect(move("ArrowDown")).toBe("2026-12-18");
  });

  it("PageUp / PageDown by a month, with Shift by a year; a month end is kept in range", () => {
    expect(move("PageUp")).toBe("2026-11-11");
    expect(move("PageDown")).toBe("2027-01-11");
    expect(move("PageUp", true)).toBe("2025-12-11");
    expect(move("PageDown", true)).toBe("2027-12-11");
    expect(isoDay(moveDay(day("2027-01-31"), { key: "PageDown" }, 1) ?? from)).toBe("2027-02-28");
    expect(isoDay(moveDay(day("2028-02-29"), { key: "PageDown", shiftKey: true }, 1) ?? from)).toBe(
      "2029-02-28",
    );
  });

  it("Home / End to the week's ends, by the week start", () => {
    expect(move("Home")).toBe("2026-12-07");
    expect(move("End")).toBe("2026-12-13");
    expect(isoDay(moveDay(from, { key: "Home" }, 0) ?? from)).toBe("2026-12-06");
    expect(isoDay(moveDay(from, { key: "End" }, 0) ?? from)).toBe("2026-12-12");
  });

  it("stops at min / max; other keys do not move", () => {
    expect(move("ArrowDown", false, undefined, "2026-12-15")).toBe("2026-12-15");
    expect(move("PageUp", false, "2026-12-01")).toBe("2026-12-01");
    expect(move("a")).toBeNull();
    expect(move("Enter")).toBeNull();
  });
});

describe("range", () => {
  it("the first click starts a range, the second completes it", () => {
    const a = pickRange(null, "2026-12-08");
    expect(a).toEqual({ range: { from: "2026-12-08", to: null }, done: false });
    const b = pickRange(a.range, "2026-12-11");
    expect(b).toEqual({ range: { from: "2026-12-08", to: "2026-12-11" }, done: true });
  });

  it("a second click before the start moves the start; the same day is a one-day range", () => {
    expect(pickRange({ from: "2026-12-08", to: null }, "2026-12-01")).toEqual({
      range: { from: "2026-12-01", to: null },
      done: false,
    });
    expect(pickRange({ from: "2026-12-08", to: null }, "2026-12-08").done).toBe(true);
  });

  it("a click on a complete range starts a new one", () => {
    expect(pickRange({ from: "2026-12-01", to: "2026-12-05" }, "2026-12-20")).toEqual({
      range: { from: "2026-12-20", to: null },
      done: false,
    });
  });

  it("marks the span, and previews it from the hovered day", () => {
    const r = { from: "2026-12-08", to: "2026-12-11" };
    expect(rangeMark("2026-12-08", r)).toEqual({ start: true, end: false, middle: false });
    expect(rangeMark("2026-12-09", r)).toEqual({ start: false, end: false, middle: true });
    expect(rangeMark("2026-12-11", r)).toEqual({ start: false, end: true, middle: false });
    expect(rangeMark("2026-12-12", r).middle).toBe(false);
    const half = { from: "2026-12-08", to: null };
    expect(rangeMark("2026-12-10", half, "2026-12-12").middle).toBe(true);
    expect(rangeMark("2026-12-12", half, "2026-12-12").end).toBe(true);
    expect(rangeMark("2026-12-10", half, "2026-12-01").middle).toBe(false);
    expect(rangeMark("2026-12-10", null).middle).toBe(false);
  });
});

describe("the text a picker shows", () => {
  it("follows the pattern, not the browser's locale", () => {
    expect(formatPickerDate("2026-12-11", "en-US", "DD/MM/YYYY")).toBe("11/12/2026");
    expect(formatPickerDate("2026-12-11", "en-US", "DD. MMM YYYY")).toBe("11. Dec 2026");
  });

  it("without a pattern, the locale's medium date", () => {
    expect(formatPickerDate("2026-12-11", "en-US")).toBe("Dec 11, 2026");
    expect(formatPickerDate("2026-12-11", "de-DE")).toBe("11.12.2026");
  });

  it("a range", () => {
    const r = { from: "2026-12-08", to: "2026-12-11" };
    expect(formatPickerRange(r, "en-US", "DD/MM/YYYY")).toBe("08/12/2026 – 11/12/2026");
    expect(formatPickerRange({ from: "2026-12-08", to: "2026-12-08" }, "en-US", "DD/MM/YYYY")).toBe(
      "08/12/2026",
    );
    expect(formatPickerRange(null, "en-US")).toBe("");
  });
});

describe("a column's date pattern for its editor", () => {
  it("the last date_format step, its date part", async () => {
    const { datePatternOf } = await import("../src/table/transforms");
    expect(datePatternOf("date_format:DD.MM.YYYY")).toBe("DD.MM.YYYY");
    expect(datePatternOf(["titlecase", "date_format:DD.MM.YYYY HH:mm"])).toBe("DD.MM.YYYY");
    expect(datePatternOf("date_format:HH:mm")).toBeUndefined();
    expect(datePatternOf("truncate:3")).toBeUndefined();
    expect(datePatternOf(undefined)).toBeUndefined();
  });
});
