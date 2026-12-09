// The phone's calendar across zones (TCKCHJM5X9), as the web's: the day the display zone changes
// its offset is marked in its header and its time grid (the skipped hour hatched, the repeated
// one with both offsets, its events side by side), and an event kept in its own zone
// (`zone_field`) shows its own wall time next to the viewer's, in the block and the detail.
import type { Row } from "@jsudc/core";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { UdcDataView } from "../../src";
import { calendarRenderer } from "../../src/calendar";
import { createRendererRegistry } from "../../src/renderers/types";
import { tableRenderer } from "../../src/table";
import { describeOf, fakeServer, renderServer } from "./backend";
import { memoryStorage } from "./harness";

const RENDERERS = createRendererRegistry(calendarRenderer, tableRenderer);
const BG = "Europe/Belgrade";
const HOUR = 64;

const ev = (id: string, start: string, end: string, zone: string | null = null): Row => ({
  __meta: { id, version: 1 },
  title: `Event ${id}`,
  start,
  end,
  zone,
});

function server(rows: Row[]) {
  return fakeServer({
    events: {
      rows,
      describe: describeOf(
        "events",
        {
          title: { type: "string", required: true },
          zone: { type: "string" },
          start: { type: "datetime", required: true },
          end: { type: "datetime", required: true },
        },
        {
          available_renderers: ["calendar", "table"],
          default_renderer: "calendar",
          columns: [{ field: "start" }, { field: "title" }],
          calendar_options: {
            start_field: "start",
            end_field: "end",
            title_field: "title",
            zone_field: "zone",
            default_preset: "week",
            available_presets: ["day", "week", "month"],
            hour_height_px: HOUR,
            detail: { fields: ["title"] },
          },
        },
        { mutate: true },
      ),
    },
  });
}

async function open(rows: Row[], params: Record<string, string>) {
  const s = server(rows);
  await renderServer(<UdcDataView collection="events" initialParams={params} />, s, {
    renderers: RENDERERS,
    storage: memoryStorage({ "udc-tz": BG }),
  });
  await screen.findByText(`Showing ${rows.length} of ${rows.length}`);
  return s;
}

const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);
const frame = (id: string) => style(`cal-event-frame:${id}`);

describe("clock changes in the time grid", () => {
  it("the week of 22 March 2027: Sunday 28's header is marked UTC+2, its 02:00 row skipped", async () => {
    await open([], { preset: "week", date: "2027-03-22" });
    const marks = screen.queryAllByTestId(/^cal-clock-change:/);
    expect(marks).toHaveLength(1);
    const mark = screen.getByTestId("cal-clock-change:2027-03-28");
    expect(mark).toHaveTextContent("↑ UTC+2");
    expect(mark.props.dataSet).toEqual({ direction: "forward" });
    expect(screen.getByTestId("cal-day-header:2027-03-28").props.accessibilityLabel).toBe(
      "Sunday, March 28, Clocks go forward 2:00 AM → 3:00 AM, now UTC+2",
    );

    const band = screen.getByTestId("cal-clock-skipped:2027-03-28");
    expect(band).toHaveTextContent("2:00 AM–3:00 AM does not exist");
    expect(StyleSheet.flatten(band.props.style)).toMatchObject({ top: 2 * HOUR, height: HOUR });
    expect(within(band).getByTestId("cal-hatch")).toBeOnTheScreen();
    expect(screen.queryAllByTestId(/^cal-clock-skipped:/)).toHaveLength(1);
    expect(screen.queryAllByTestId(/^cal-clock-repeated:/)).toHaveLength(0);
  });

  it("31 October 2027: the 02:00 row carries both offsets; 00:30Z and 01:30Z sit side by side", async () => {
    await open(
      [
        ev("a", "2027-10-31T00:30:00Z", "2027-10-31T01:00:00Z"),
        ev("b", "2027-10-31T01:30:00Z", "2027-10-31T02:00:00Z"),
      ],
      { preset: "day", date: "2027-10-31" },
    );
    expect(screen.getByTestId("cal-clock-change:2027-10-31")).toHaveTextContent("↓ UTC+1");
    const band = screen.getByTestId("cal-clock-repeated:2027-10-31");
    expect(band).toHaveTextContent("2:00 AM UTC+2 / UTC+1");
    expect(band.props.accessibilityLabel).toBe("2:00 AM–3:00 AM happens twice");

    const a = frame("a");
    const b = frame("b");
    expect(a.top).toBe(2.5 * HOUR);
    expect(b.top).toBe(2.5 * HOUR);
    expect(a.width).toBe(b.width);
    expect(a.left).not.toBe(b.left);
  });
});

describe("an event's own zone (zone_field)", () => {
  const at = (id: string, zone: string | null) =>
    ev(id, "2027-03-29T13:00:00Z", "2027-03-29T14:00:00Z", zone);

  it("New York: the block adds 9:00 AM New York, the detail both ends; Belgrade or none adds nothing", async () => {
    await open([at("n", "America/New_York"), at("b", BG), at("e", "")], {
      preset: "day",
      date: "2027-03-29",
    });
    const time = (id: string) =>
      within(screen.getByTestId(`cal-event-frame:${id}`)).getByTestId("cal-event-time");
    expect(time("n")).toHaveTextContent("3:00 PM – 4:00 PM (9:00 AM New York)");
    expect(time("b")).toHaveTextContent("3:00 PM – 4:00 PM", { exact: true });
    expect(time("e")).toHaveTextContent("3:00 PM – 4:00 PM", { exact: true });

    await act(async () => {
      fireEvent.press(screen.getByTestId("cal-event:n"));
    });
    expect(await screen.findByTestId("cal-detail-when")).toHaveTextContent(
      "Mon, Mar 29, 3:00 PM – 4:00 PM (9:00 AM – 10:00 AM New York)",
    );
  });
});
