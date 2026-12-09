// TCKYRE3WMJ: the native datetime editor already reads and writes through the display zone
// (`wallDate` / `wallDateIso`); these pin the web editor's three cases on it. The device is put
// in New York before anything reads a clock, so a conversion through the device's zone shows up.
process.env.TZ = "America/New_York";

import { describe, expect, it } from "vitest";
import { wallDate, wallDateIso } from "../../src/record/model";

const BG = "Europe/Belgrade";
const parts = (d: Date | null) =>
  d && [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];

describe("wallDate / wallDateIso (device in New York, display zone Belgrade)", () => {
  it("runs with the device in New York", () => {
    expect(new Date(2027, 0, 15, 12, 0).getTimezoneOffset()).toBe(300);
  });

  it("opens at the instant's wall time in the display zone", () => {
    expect(parts(wallDate("2027-03-28T00:30:00Z", BG))).toEqual([2027, 3, 28, 1, 30]);
  });

  it("a wall time the clocks skip lands past the gap", () => {
    expect(wallDateIso(new Date(2027, 2, 28, 2, 30), BG)).toBe("2027-03-28T01:30:00.000Z");
  });

  it("a wall time the clocks repeat is the first of the two", () => {
    expect(wallDateIso(new Date(2027, 9, 31, 2, 30), BG)).toBe("2027-10-31T00:30:00.000Z");
  });
});
