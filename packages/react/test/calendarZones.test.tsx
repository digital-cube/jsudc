// The web calendar across zones (TCKCHJM5X9): the day the display zone changes its offset is
// marked in the day header and in the time grid (the skipped hour hatched, the repeated one with
// both offsets, its events side by side), and an event kept in its own zone (`zone_field`) shows
// its own wall time next to the viewer's, in the block and in the detail.
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CalendarRenderer } from "../src/calendar/CalendarRenderer";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const BG = "Europe/Belgrade";
const OPTS = {
  start_field: "start",
  end_field: "end",
  zone_field: "zone",
  default_preset: "week",
  available_presets: ["day", "week", "month"],
  hour_height_px: 48,
  detail: { fields: [{ field: "title" }] },
};
const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    zone: { type: "string" },
    start: { type: "datetime", required: true },
    end: { type: "datetime", required: true },
  },
});

function describeOf(): DescribeResponse {
  return {
    collection: "events",
    capabilities: {
      mutate: true,
      subscribe: false,
      total_count: true,
      schema_edit: false,
      config_edit: false,
      reindex: false,
      tree_reparent: false,
      source_yaml: false,
      supported_filter_ops: [],
    },
    schema,
    view: ViewConfigSchema.parse({
      available_renderers: ["calendar", "table"],
      default_renderer: "calendar",
      calendar_options: OPTS,
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

const ev = (id: string, start: string, end: string, zone: string | null = null): Row =>
  row(id, 1, { title: `Event ${id}`, start, end, zone });

function renderCalendar(rows: Row[], query: string) {
  localStorage.setItem("udc-tz", BG);
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(rows) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const props: RendererProps = {
    collection: "events",
    describe: describeOf(),
    data: {} as UdcCollectionResult,
    filter: undefined,
    baseFilter: undefined,
    search: "",
    sort: [],
    onSort: () => {},
    mode: "infinite",
    page: 1,
    limit: 50,
    onPage: () => {},
    filtered: false,
    onClearFilters: () => {},
    resetKey: "",
    onCount: vi.fn(),
  };
  render(
    <UdcI18nProvider intlLocales={{ en: "en-GB" }}>
      <TimezoneProvider>
        <UdcProvider client={client} renderers={RENDERERS}>
          <QueryClientProvider client={createUdcQueryClient()}>
            <TooltipProvider>
              <Toaster>
                <MemoryRouter initialEntries={[`/udc/events?${query}`]}>
                  <UdcReactRouterUrlState>
                    <CalendarRenderer {...props} />
                  </UdcReactRouterUrlState>
                </MemoryRouter>
              </Toaster>
            </TooltipProvider>
          </QueryClientProvider>
        </UdcProvider>
      </TimezoneProvider>
    </UdcI18nProvider>,
  );
  return mock;
}

const column = (key: string) =>
  screen.getAllByTestId("cal-day-column").find((c) => c.dataset.day === key) as HTMLElement;
const header = (key: string) =>
  screen.getAllByTestId("cal-day-header").find((c) => c.dataset.day === key) as HTMLElement;
const block = async (id: string) =>
  await waitFor(() => {
    const el = screen.getAllByTestId("cal-event").find((e) => e.dataset.eventId === id);
    if (!el) throw new Error(`no event ${id}`);
    return el;
  });

describe("clock changes in the time grid", () => {
  it("the week of 22 March 2027: Sunday 28's header is marked UTC+2, its 02:00 row skipped", async () => {
    renderCalendar([], "preset=week&date=2027-03-22");
    await waitFor(() => expect(screen.getAllByTestId("cal-day-header")).toHaveLength(7));
    const marks = screen.getAllByTestId("cal-clock-change");
    expect(marks).toHaveLength(1);
    const mark = within(header("2027-03-28")).getByTestId("cal-clock-change");
    expect(mark).toHaveAttribute("data-direction", "forward");
    expect(mark).toHaveTextContent("UTC+2");
    expect(mark).toHaveAttribute("title", "Clocks go forward 2:00 → 3:00, now UTC+2");
    // The header's accessible name says it too.
    expect(header("2027-03-28")).toHaveTextContent("Clocks go forward 2:00 → 3:00, now UTC+2");

    const skipped = within(column("2027-03-28")).getByTestId("cal-clock-skipped");
    expect(skipped).toHaveTextContent("2:00–3:00 does not exist");
    expect(skipped.style.top).toBe(`${2 * 48}px`);
    expect(skipped.style.height).toBe("48px");
    // No other day has a mark or a band.
    expect(screen.getAllByTestId("cal-clock-skipped")).toHaveLength(1);
    expect(screen.queryByTestId("cal-clock-repeated")).toBeNull();
  });

  it("31 October 2027: the 02:00 row carries both offsets; 00:30Z and 01:30Z sit side by side", async () => {
    renderCalendar(
      [
        ev("a", "2027-10-31T00:30:00Z", "2027-10-31T01:00:00Z"),
        ev("b", "2027-10-31T01:30:00Z", "2027-10-31T02:00:00Z"),
      ],
      "preset=day&date=2027-10-31",
    );
    const mark = await screen.findByTestId("cal-clock-change");
    expect(mark).toHaveAttribute("data-direction", "back");
    expect(mark).toHaveAttribute("title", "Clocks go back 3:00 → 2:00, now UTC+1");
    const repeated = screen.getByTestId("cal-clock-repeated");
    expect(repeated).toHaveTextContent("2:00 UTC+2 / UTC+1");
    expect(repeated).toHaveAttribute("title", "2:00–3:00 happens twice");

    const a = await block("a");
    const b = await block("b");
    // Both on the 02:30 row, half an hour long.
    for (const el of [a, b]) {
      expect(el.style.top).toBe(`${2.5 * 48}px`);
      expect(el.style.height).toBe("24px");
    }
    expect(a.style.width).toBe("calc(50% - 4px)");
    expect(b.style.width).toBe("calc(50% - 4px)");
    expect(a.style.left).not.toBe(b.style.left);
  });

  it("a week without a change has no mark", async () => {
    renderCalendar([], "preset=week&date=2027-04-05");
    await waitFor(() => expect(screen.getAllByTestId("cal-day-header")).toHaveLength(7));
    expect(screen.queryByTestId("cal-clock-change")).toBeNull();
    expect(screen.queryByTestId("cal-clock-skipped")).toBeNull();
  });
});

describe("an event's own zone (zone_field)", () => {
  const at = (zone: string | null) => ev("n", "2027-03-29T13:00:00Z", "2027-03-29T14:00:00Z", zone);

  it("New York: the block reads 15:00 – 16:00 (9:00 New York), the detail both ends", async () => {
    renderCalendar([at("America/New_York")], "preset=day&date=2027-03-29");
    const el = await block("n");
    expect(within(el).getByTestId("cal-event-time")).toHaveTextContent(
      "15:00 – 16:00 (9:00 New York)",
    );
    expect(el).toHaveAttribute("aria-label", "Event n, 15:00 – 16:00 (9:00 New York)");
    fireEvent.click(el);
    expect(await screen.findByTestId("cal-detail-when")).toHaveTextContent(
      "Mon 29 Mar, 15:00 – 16:00 (9:00 – 10:00 New York)",
    );
  });

  it("Belgrade's own zone, or none: 15:00 – 16:00 only", async () => {
    renderCalendar(
      [at(BG), { ...at(""), __meta: { ...at("").__meta, id: "m" } }],
      "preset=day&date=2027-03-29",
    );
    for (const id of ["n", "m"]) {
      expect(within(await block(id)).getByTestId("cal-event-time").textContent).toBe(
        "15:00 – 16:00",
      );
    }
  });
});
