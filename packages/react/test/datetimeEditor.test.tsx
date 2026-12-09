// TCKYRE3WMJ: the web's datetime editor reads and writes in the display zone, not the browser's.
// The runtime is put in New York before anything reads a clock, so a conversion through the
// browser's zone (what the editor did before) shows up as a five-hour shift.
process.env.TZ = "America/New_York";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  CellEditor,
  type EditorRaw,
  fromEditorValue,
  toEditorValue,
} from "../src/table/CellEditor";
import { TimezoneProvider } from "../src/time/timezone";

const BG = "Europe/Belgrade";
const DT = { type: "datetime" } as const;

describe("datetime editor in the display zone (browser in New York, display zone Belgrade)", () => {
  it("runs with the browser in New York", () => {
    // January: EST, five hours behind UTC.
    expect(new Date(2027, 0, 15, 12, 0).getTimezoneOffset()).toBe(300);
  });

  it("opens at the instant's wall time in the display zone", () => {
    expect(toEditorValue("2027-03-28T00:30:00Z", "datetime", BG)).toBe("2027-03-28T01:30");
    // An offset other than Z is the same instant.
    expect(toEditorValue("2027-03-28T02:30:00+02:00", "datetime", BG)).toBe("2027-03-28T01:30");
  });

  it("reads what is typed as a wall time in the display zone", () => {
    // 09:00 in Belgrade in winter is 08:00Z (the host's report: it was 14:00Z).
    expect(fromEditorValue("2027-01-15T09:00", "datetime", DT, BG)).toEqual({
      value: "2027-01-15T08:00:00.000Z",
    });
    expect(fromEditorValue("2027-03-28T01:30", "datetime", DT, BG)).toEqual({
      value: "2027-03-28T00:30:00.000Z",
    });
  });

  it("a wall time the clocks skip lands past the gap", () => {
    // 02:30 does not exist in Belgrade on 28 Mar 2027: it is 03:30 summer time.
    expect(fromEditorValue("2027-03-28T02:30", "datetime", DT, BG)).toEqual({
      value: "2027-03-28T01:30:00.000Z",
    });
  });

  it("a wall time the clocks repeat is the first of the two", () => {
    // 02:30 occurs twice in Belgrade on 31 Oct 2027: 00:30Z (summer time) and 01:30Z.
    expect(fromEditorValue("2027-10-31T02:30", "datetime", DT, BG)).toEqual({
      value: "2027-10-31T00:30:00.000Z",
    });
  });

  it("an opened value saved unchanged is the same instant", () => {
    for (const v of ["2027-03-28T00:30:00.000Z", "2027-07-01T22:15:00.000Z"]) {
      const shown = toEditorValue(v, "datetime", BG);
      expect(fromEditorValue(shown, "datetime", DT, BG)).toEqual({ value: v });
    }
  });

  it("text that is not a date and time is an error, not a thrown RangeError", () => {
    expect(fromEditorValue("soon", "datetime", DT, BG)).toHaveProperty("error");
    expect(fromEditorValue("", "datetime", DT, BG)).toEqual({ value: null });
  });

  it("without a zone it is the browser's, both ways", () => {
    expect(toEditorValue("2027-01-15T14:00:00Z", "datetime")).toBe("2027-01-15T09:00");
    expect(fromEditorValue("2027-01-15T09:00", "datetime", DT)).toEqual({
      value: "2027-01-15T14:00:00.000Z",
    });
  });

  it("the cell editor opens in the provider's zone", () => {
    const onCommit = vi.fn<(raw: EditorRaw) => void>();
    render(
      <TimezoneProvider zone={BG}>
        <CellEditor
          def={DT}
          initial="2027-03-28T00:30:00Z"
          saving={false}
          error={null}
          onCommit={onCommit}
          onCancel={() => {}}
        />
      </TimezoneProvider>,
    );
    const input = screen.getByDisplayValue("2027-03-28T01:30") as HTMLInputElement;
    expect(input.type).toBe("datetime-local");
    fireEvent.change(input, { target: { value: "2027-10-31T02:30" } });
    fireEvent.keyDown(input, { key: "Enter" });
    const raw = onCommit.mock.calls[0]?.[0] as EditorRaw;
    expect(fromEditorValue(raw, "datetime", DT, BG)).toEqual({
      value: "2027-10-31T00:30:00.000Z",
    });
  });

  it("a timeZone prop overrides the provider's", () => {
    render(
      <TimezoneProvider zone={BG}>
        <CellEditor
          def={DT}
          initial="2027-03-28T00:30:00Z"
          saving={false}
          error={null}
          timeZone="Asia/Tokyo"
          onCommit={() => {}}
          onCancel={() => {}}
        />
      </TimezoneProvider>,
    );
    expect(screen.getByDisplayValue("2027-03-28T09:30")).toBeTruthy();
  });
});
