import { ViewConfigSchema } from "@jsudc/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CellValue, displayText } from "../src/table/cells";
import { formatDateTime } from "../src/table/format";
import { TimezoneProvider, TZ_STORAGE_KEY } from "../src/time/timezone";
import { offsetSuffix } from "../src/time/zoned";

const BG = "Europe/Belgrade";
const text = (value: string, datetime_offset?: "ambiguous" | "always" | "never") =>
  displayText(value, { field: "at", datetime_offset }, "datetime", "en", "en-GB", BG);

describe("datetime_offset: the offset after an ambiguous wall time", () => {
  it("tells the two 02:30s of Belgrade's fall-back night apart by default", () => {
    expect(text("2027-10-31T00:30:00Z")).toBe("31 Oct 2027, 02:30 UTC+2");
    expect(text("2027-10-31T01:30:00Z")).toBe("31 Oct 2027, 02:30 UTC+1");
  });

  it("writes an ordinary wall time alone under ambiguous, with the offset under always", () => {
    expect(text("2027-10-30T08:00:00Z")).toBe("30 Oct 2027, 10:00");
    expect(text("2027-10-30T08:00:00Z", "ambiguous")).toBe("30 Oct 2027, 10:00");
    expect(text("2027-10-30T08:00:00Z", "always")).toBe("30 Oct 2027, 10:00 UTC+2");
    expect(text("2027-12-01T08:00:00Z", "always")).toBe("1 Dec 2027, 09:00 UTC+1");
  });

  it("never writes it under never, not even on the repeated hour", () => {
    expect(text("2027-10-31T00:30:00Z", "never")).toBe("31 Oct 2027, 02:30");
    expect(text("2027-10-31T01:30:00Z", "never")).toBe("31 Oct 2027, 02:30");
  });

  it("a view without the key behaves as ambiguous", () => {
    const view = ViewConfigSchema.parse({ columns: [{ field: "at" }] });
    const column = view.columns?.[0] ?? { field: "at" };
    expect(column.datetime_offset).toBeUndefined();
    expect(displayText("2027-10-31T00:30:00Z", column, "datetime", "en", "en-GB", BG)).toBe(
      "31 Oct 2027, 02:30 UTC+2",
    );
    expect(displayText("2027-10-30T08:00:00Z", column, "datetime", "en", "en-GB", BG)).toBe(
      "30 Oct 2027, 10:00",
    );
  });

  it("a UTC display zone has no repeated wall time; always writes UTC", () => {
    expect(formatDateTime("2027-10-31T00:30:00Z", "en-GB", "UTC")).toBe("31 Oct 2027, 00:30");
    expect(formatDateTime("2027-10-31T00:30:00Z", "en-GB", "UTC", "always")).toBe(
      "31 Oct 2027, 00:30 UTC",
    );
  });

  it("leaves a value that is not an instant, a date column and a transform as they were", () => {
    expect(formatDateTime("soon", "en-GB", BG, "always")).toBe("soon");
    expect(
      displayText(
        "2027-10-31",
        { field: "d", datetime_offset: "always" },
        "date",
        "en",
        "en-GB",
        BG,
      ),
    ).toBe("31 Oct 2027");
    expect(offsetSuffix(Number.NaN, BG, "always")).toBe("");
  });

  it("the table cell writes the same text in the display zone", () => {
    localStorage.setItem(TZ_STORAGE_KEY, BG);
    render(
      <TimezoneProvider>
        <span data-testid="cells">
          <CellValue
            value="2027-10-31T00:30:00Z"
            column={{ field: "at" }}
            def={{ type: "datetime" }}
            locale="en"
            intlLocale="en-GB"
          />
          |
          <CellValue
            value="2027-10-31T01:30:00Z"
            column={{ field: "at" }}
            def={{ type: "datetime" }}
            locale="en"
            intlLocale="en-GB"
          />
        </span>
      </TimezoneProvider>,
    );
    expect(screen.getByTestId("cells").textContent).toBe(
      "31 Oct 2027, 02:30 UTC+2|31 Oct 2027, 02:30 UTC+1",
    );
  });
});
