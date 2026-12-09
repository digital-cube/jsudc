import {
  CalendarOptionsSchema,
  type DescribeResponse,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EventDetail } from "../src/calendar/EventDetail";
import { type CalendarEvent, eventOffsets, eventWhenText } from "../src/calendar/model";
import { UdcI18nProvider } from "../src/i18n/i18n";

const BG = "Europe/Belgrade";
const at = (iso: string) => Date.parse(iso);
const opts = CalendarOptionsSchema.parse({ start_field: "start", end_field: "end" });
// Belgrade's fall-back night, 31 Oct 2027: 02:30 CEST (00:30Z), an hour, 02:30 CET (01:30Z).
const repeated = { start: at("2027-10-31T00:30:00Z"), end: at("2027-10-31T01:30:00Z") };
const ordinary = { start: at("2027-10-30T08:00:00Z"), end: at("2027-10-30T08:30:00Z") };

describe("the event's time in its detail (datetime_offset)", () => {
  it("adds the offset to an end whose wall time repeats, by default", () => {
    expect(eventWhenText(repeated, "en-GB", BG)).toBe("Sun 31 Oct, 2:30 UTC+2 – 2:30 UTC+1");
    expect(eventWhenText(ordinary, "en-GB", BG)).toBe("Sat 30 Oct, 10:00 – 10:30");
    // Only the end is on the repeated hour.
    expect(
      eventWhenText(
        { start: at("2027-10-30T23:00:00Z"), end: at("2027-10-31T00:30:00Z") },
        "en-GB",
        BG,
      ),
    ).toBe("Sun 31 Oct, 1:00 – 2:30 UTC+2");
  });

  it("follows the start and end columns' datetime_offset", () => {
    expect(eventWhenText(ordinary, "en-GB", BG, { start: "always", end: "always" })).toBe(
      "Sat 30 Oct, 10:00 UTC+2 – 10:30 UTC+2",
    );
    expect(eventWhenText(repeated, "en-GB", BG, { start: "never", end: "never" })).toBe(
      "Sun 31 Oct, 2:30 – 2:30",
    );
  });

  it("reads the modes from the view's columns for start_field and end_field", () => {
    const columns = [
      { field: "title" },
      { field: "start", datetime_offset: "always" as const },
      { field: "end", datetime_offset: "never" as const },
    ];
    expect(eventOffsets(opts, columns)).toEqual({ start: "always", end: "never" });
    expect(eventOffsets(opts, [])).toEqual({ start: undefined, end: undefined });
  });

  it("the popover a clicked event opens writes it", () => {
    const anchor = document.createElement("div");
    document.body.append(anchor);
    const ev: CalendarEvent = {
      id: "e1",
      title: "Night shift",
      color: null,
      look: "solid",
      editable: true,
      ...repeated,
      row: { __meta: { id: "e1", version: 1 }, title: "Night shift" },
    };
    const describe = {
      collection: "shifts",
      schema: SchemaDocSchema.parse({
        version: "v1",
        fields: {
          title: { type: "string" },
          start: { type: "datetime" },
          end: { type: "datetime" },
        },
      }),
      view: ViewConfigSchema.parse({ columns: [{ field: "title" }] }),
    } as unknown as DescribeResponse;
    render(
      <UdcI18nProvider>
        <EventDetail
          ev={ev}
          anchor={anchor}
          collection="shifts"
          describe={describe}
          opts={opts}
          timeZone={BG}
          readOnly
          onClose={() => {}}
          onSave={async () => {}}
          onDelete={async () => {}}
        />
      </UdcI18nProvider>,
    );
    expect(screen.getByTestId("cal-detail-when").textContent).toBe(
      eventWhenText(repeated, "en-US", BG),
    );
    expect(screen.getByTestId("cal-detail-when").textContent).toContain("UTC+2 – ");
  });
});
