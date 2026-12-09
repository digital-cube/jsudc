// The calendar's `agenda` preset (TCKFW2NY2Q): the days of a window of `agenda_days` from the
// anchor as a list, each day's events all-day first then by start, days without events left out,
// "nothing in this period" for an empty window, a row opening the detail, the step moving by
// `agenda_days`, and the preset kept in the URL.
import {
  CalendarOptionsSchema,
  type DescribeResponse,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CalendarRenderer } from "../src/calendar/CalendarRenderer";
import {
  agendaDays,
  computeWindow,
  presetDays,
  stepAnchor,
  toEvents,
  windowLabel,
} from "../src/calendar/model";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import { TimezoneProvider } from "../src/time/timezone";
import { dayKey } from "../src/time/zoned";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const BG = "Europe/Belgrade";
const AGENDA = {
  start_field: "start",
  end_field: "end",
  default_preset: "agenda",
  available_presets: ["week", "agenda"],
  agenda_days: 7,
  detail: { fields: ["title"] },
};
const opts = CalendarOptionsSchema.parse(AGENDA);
const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    start: { type: "datetime", required: true },
    end: { type: "datetime", required: true },
  },
});
const day = { y: 2026, m: 10, d: 27 };

/** An event in Belgrade (+01:00 after 25 Oct 2026). */
const ev = (id: string, title: string, start: string, end: string): Row =>
  row(id, 1, { title, start: `${start}:00+01:00`, end: `${end}:00+01:00` });

// Tuesday 27th: an all-day event and two timed ones, listed out of order. Thursday 29th: one.
// A three-day event from Friday 30th. Wednesday 28th: nothing.
const ROWS = [
  ev("late", "Late meeting", "2026-10-27T15:00", "2026-10-27T16:00"),
  ev("allday", "Conference", "2026-10-27T00:00", "2026-10-28T00:00"),
  ev("early", "Standup", "2026-10-27T09:00", "2026-10-27T09:15"),
  ev("thu", "Review", "2026-10-29T11:00", "2026-10-29T12:00"),
  ev("trip", "Trip", "2026-10-30T08:00", "2026-11-02T08:00"),
];

function LocationProbe() {
  const loc = useLocation();
  return <output data-testid="location">{loc.search}</output>;
}

function renderCalendar(
  rows: Row[],
  {
    calendar = AGENDA,
    query = "date=2026-10-27",
  }: { calendar?: Record<string, unknown>; query?: string } = {},
) {
  localStorage.setItem("udc-tz", BG);
  const mock = mockUdcFetch({
    list: () => ({ ok: listOf(rows) }),
    mutate: (body) => ({ ok: { row: { ...rows[0], ...(body.row as object) } } }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const describe: DescribeResponse = {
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
      calendar_options: calendar,
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
  const props: RendererProps = {
    collection: "events",
    describe,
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
    <UdcI18nProvider>
      <TimezoneProvider>
        <UdcProvider client={client} renderers={RENDERERS}>
          <QueryClientProvider client={createUdcQueryClient()}>
            <TooltipProvider>
              <Toaster>
                <MemoryRouter initialEntries={[`/udc/events?${query}`]}>
                  <UdcReactRouterUrlState>
                    <CalendarRenderer {...props} />
                    <LocationProbe />
                  </UdcReactRouterUrlState>
                </MemoryRouter>
              </Toaster>
            </TooltipProvider>
          </QueryClientProvider>
        </UdcProvider>
      </TimezoneProvider>
    </UdcI18nProvider>,
  );
  return { mock };
}

const listed = () =>
  screen.getAllByTestId("cal-agenda-day").map((d) => [
    d.dataset.day,
    within(d)
      .getAllByTestId("cal-agenda-event")
      .map((e) => e.dataset.eventId),
  ]);

describe("the agenda's model", () => {
  it("the window is agenda_days from the anchor, 14 by default", () => {
    expect(presetDays("agenda", day, opts).map(dayKey)).toEqual([
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
    ]);
    expect(presetDays("agenda", day, CalendarOptionsSchema.parse({}))).toHaveLength(14);
    // A caller whose options predate the key gets the default too.
    expect(presetDays("agenda", day, { week_starts_on: "monday", workweek_days: 5 })).toHaveLength(
      14,
    );
  });

  it("the step moves by agenda_days", () => {
    expect(dayKey(stepAnchor("agenda", day, 1, opts))).toBe("2026-11-03");
    expect(dayKey(stepAnchor("agenda", day, -1, opts))).toBe("2026-10-20");
    expect(dayKey(stepAnchor("agenda", day, 1))).toBe("2026-11-10");
    // The other presets do not read it.
    expect(dayKey(stepAnchor("week", day, 1, opts))).toBe("2026-11-03");
    expect(dayKey(stepAnchor("day", day, 1, opts))).toBe("2026-10-28");
  });

  it("the label names the first and the last day; one day is named as a day", () => {
    // ICU puts thin spaces around the dash.
    expect(windowLabel(computeWindow("agenda", day, opts, BG), "en-US")).toMatch(
      /^Oct 27\s–\sNov 2, 2026$/,
    );
    const one = CalendarOptionsSchema.parse({ ...AGENDA, agenda_days: 1 });
    expect(windowLabel(computeWindow("agenda", day, one, BG), "en-US")).toBe("Tue, Oct 27, 2026");
  });

  it("all-day first, then by start; an empty day is left out; a long event is on each day", () => {
    const win = computeWindow("agenda", day, opts, BG);
    const days = agendaDays(toEvents(ROWS, opts), win.days, BG);
    expect(days.map((d) => [dayKey(d.day), d.events.map((e) => e.id)])).toEqual([
      ["2026-10-27", ["allday", "early", "late"]],
      ["2026-10-29", ["thu"]],
      ["2026-10-30", ["trip"]],
      ["2026-10-31", ["trip"]],
      ["2026-11-01", ["trip"]],
      ["2026-11-02", ["trip"]],
    ]);
    expect(agendaDays([], win.days, BG)).toEqual([]);
  });

  it("an event across midnight is listed on both days; ending at 00:00 it is not on the next", () => {
    const rows = [
      ev("night", "Night shift", "2026-10-27T22:00", "2026-10-28T01:30"),
      ev("eve", "Evening", "2026-10-28T20:00", "2026-10-29T00:00"),
    ];
    const days = agendaDays(
      toEvents(rows, opts),
      presetDays("agenda", day, { ...opts, agenda_days: 3 }),
      BG,
    );
    expect(days.map((d) => [dayKey(d.day), d.events.map((e) => e.id)])).toEqual([
      ["2026-10-27", ["night"]],
      ["2026-10-28", ["night", "eve"]],
    ]);
  });
});

describe("CalendarRenderer: the agenda", () => {
  it("default_preset agenda opens on it: the days with events, all-day first, then by start", async () => {
    const { mock } = renderCalendar(ROWS);
    await waitFor(() => expect(screen.getAllByTestId("cal-agenda-day").length).toBeGreaterThan(0));
    expect(screen.getByTestId("calendar")).toHaveAttribute("data-preset", "agenda");
    expect(screen.getByTestId("calendar")).toHaveAttribute(
      "data-from",
      "2026-10-27T00:00:00.000+01:00",
    );
    expect(screen.getByTestId("calendar")).toHaveAttribute(
      "data-to",
      "2026-11-02T23:59:59.999+01:00",
    );
    expect(screen.getByTestId("cal-label")).toHaveTextContent(/Oct 27\s–\sNov 2, 2026/);
    expect(listed()).toEqual([
      ["2026-10-27", ["allday", "early", "late"]],
      ["2026-10-29", ["thu"]],
      ["2026-10-30", ["trip"]],
      ["2026-10-31", ["trip"]],
      ["2026-11-01", ["trip"]],
      ["2026-11-02", ["trip"]],
    ]);
    const tuesday = screen.getAllByTestId("cal-agenda-day")[0] as HTMLElement;
    const times = within(tuesday)
      .getAllByTestId("cal-agenda-time")
      .map((t) => t.textContent);
    expect(times).toEqual(["All day", "9:00 AM – 9:15 AM", "3:00 PM – 4:00 PM"]);
    // The server is asked for the whole window.
    const list = mock.calls.find((c) => c.action === "list");
    expect(JSON.stringify(list?.body)).toContain("2026-11-02T23:59:59.999+01:00");
    // Nothing is dragged, nothing is created: no time grid, no handles.
    expect(screen.queryByTestId("cal-event")).toBeNull();
    expect(screen.queryByTestId("cal-resize-end")).toBeNull();
    for (const el of screen.getAllByTestId("cal-agenda-event")) {
      expect(el).not.toHaveAttribute("draggable", "true");
    }
  });

  it("a row opens the event's detail", async () => {
    renderCalendar(ROWS);
    const row = await waitFor(() => {
      const el = screen.getAllByTestId("cal-agenda-event").find((e) => e.dataset.eventId === "thu");
      if (!el) throw new Error("no row");
      return el;
    });
    fireEvent.click(row);
    const detail = await screen.findByTestId("cal-detail");
    expect(detail).toHaveTextContent("Review");
    expect(detail).toHaveTextContent("Thu, Oct 29, 11:00 AM – 12:00 PM");
  });

  it("an empty window says so, translated", async () => {
    renderCalendar([]);
    expect(await screen.findByTestId("cal-agenda-empty")).toHaveTextContent(
      "Nothing in this period",
    );
    expect(screen.queryByTestId("cal-agenda-day")).toBeNull();
  });

  it("next and previous move the window by agenda_days", async () => {
    renderCalendar(ROWS);
    const root = await screen.findByTestId("calendar");
    fireEvent.click(screen.getByTestId("cal-next"));
    await waitFor(() => expect(root).toHaveAttribute("data-date", "2026-11-03"));
    expect(screen.getByTestId("location")).toHaveTextContent("date=2026-11-03");
    fireEvent.click(screen.getByTestId("cal-prev"));
    fireEvent.click(screen.getByTestId("cal-prev"));
    await waitFor(() => expect(root).toHaveAttribute("data-date", "2026-10-20"));
  });

  it("the preset is kept in the URL and read back from it", async () => {
    renderCalendar(ROWS, {
      calendar: { ...AGENDA, default_preset: "week" },
      query: "date=2026-10-27",
    });
    const root = await screen.findByTestId("calendar");
    expect(root).toHaveAttribute("data-preset", "week");
    fireEvent.click(screen.getByTestId("cal-preset-agenda"));
    await waitFor(() => expect(root).toHaveAttribute("data-preset", "agenda"));
    expect(screen.getByTestId("location")).toHaveTextContent("preset=agenda");
    expect(screen.getByTestId("cal-preset-agenda")).toHaveTextContent("Agenda");
  });

  it("a reload with ?preset=agenda opens the agenda", async () => {
    renderCalendar(ROWS, {
      calendar: { ...AGENDA, default_preset: "week" },
      query: "preset=agenda&date=2026-10-29",
    });
    const root = await screen.findByTestId("calendar");
    expect(root).toHaveAttribute("data-preset", "agenda");
    await waitFor(() => expect(listed()[0]).toEqual(["2026-10-29", ["thu"]]));
  });

  it("a view that names no agenda ignores ?preset=agenda", async () => {
    renderCalendar(ROWS, {
      calendar: { ...AGENDA, default_preset: "week", available_presets: ["day", "week"] },
      query: "preset=agenda&date=2026-10-27",
    });
    const root = await screen.findByTestId("calendar");
    expect(root).toHaveAttribute("data-preset", "week");
    expect(screen.queryByTestId("cal-preset-agenda")).toBeNull();
    expect(screen.queryByTestId("cal-agenda")).toBeNull();
  });
});
