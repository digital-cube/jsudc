import { whenText } from "../../src/calendar/sheets";

const BG = "Europe/Belgrade";
const at = (iso: string) => Date.parse(iso);

describe("the detail sheet's time (datetime_offset)", () => {
  it("adds the offset to the repeated 02:30 of Belgrade's fall-back night, by default", () => {
    const ev = { start: at("2027-10-31T00:30:00Z"), end: at("2027-10-31T01:30:00Z") };
    expect(whenText(ev, "en-GB", BG)).toBe("Sun 31 Oct, 2:30 UTC+2 – 2:30 UTC+1");
    expect(whenText(ev, "en-GB", BG, { start: "never", end: "never" })).toBe(
      "Sun 31 Oct, 2:30 – 2:30",
    );
  });

  it("writes an ordinary time alone, with the offset under always", () => {
    const ev = { start: at("2027-10-30T08:00:00Z"), end: at("2027-10-30T08:30:00Z") };
    expect(whenText(ev, "en-GB", BG)).toBe("Sat 30 Oct, 10:00 – 10:30");
    expect(whenText(ev, "en-GB", BG, { start: "always" })).toBe("Sat 30 Oct, 10:00 UTC+2 – 10:30");
  });
});
