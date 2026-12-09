// All-day events as dates (TCKFCUF6WK): `all_day_field`, `start_date_field`, `end_date_field`.
// A flagged row is a bar over its dates in every display zone, in the all-day row above the time
// grid and at the top of a month cell; the window asks for the dates' overlap next to the timed
// one; moving, resizing and creating in the all-day row write the dates and never a timestamp.
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
const KIRITIMATI = "Pacific/Kiritimati";
const LA = "America/Los_Angeles";

const PLAIN = {
  start_field: "starts_at",
  end_field: "ends_at",
  default_preset: "week",
  available_presets: ["day", "week", "month", "agenda"],
  detail: { fields: ["title"] },
};
const ALL_DAY = {
  ...PLAIN,
  all_day_field: "is_all_day",
  start_date_field: "start_date",
  end_date_field: "end_date",
};
const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    starts_at: { type: "datetime" },
    ends_at: { type: "datetime" },
    is_all_day: { type: "bool" },
    start_date: { type: "date" },
    end_date: { type: "date" },
  },
});

const allDay = (id: string, start_date: string, end_date: string | null): Row =>
  row(id, 4, { title: id, is_all_day: true, start_date, end_date, starts_at: null, ends_at: null });
const timed = (id: string, starts_at: string, ends_at: string): Row =>
  row(id, 4, { title: id, is_all_day: false, starts_at, ends_at });

function renderCalendar(
  rows: Row[],
  {
    calendar = ALL_DAY,
    query = "date=2027-05-01",
    zone = BG,
  }: { calendar?: Record<string, unknown>; query?: string; zone?: string } = {},
) {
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
      <TimezoneProvider zone={zone}>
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
  return { mock };
}

const bar = async (id: string) =>
  await waitFor(() => {
    const el = screen.getAllByTestId("cal-all-day-event").find((e) => e.dataset.eventId === id);
    if (!el) throw new Error(`no bar ${id}`);
    return el;
  });

const mutations = (mock: ReturnType<typeof renderCalendar>["mock"]) =>
  mock.calls.filter((c) => c.action === "mutate").map((c) => c.body);

describe("all-day events as dates in the web calendar", () => {
  // The all-day row's grid: seven columns of 100 px from x = 0.
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ left: 0, top: 0, width: 700, height: 40, right: 700, bottom: 40 }) as DOMRect,
    );
  });
  afterEach(() => vi.restoreAllMocks());

  for (const zone of [KIRITIMATI, LA]) {
    it(`a 1 May all-day event is on 1 May only, in ${zone}`, async () => {
      renderCalendar([allDay("may1", "2027-05-01", "2027-05-01")], { zone });
      const el = await bar("may1");
      // The week of Monday 26 April: Saturday is the sixth column.
      expect(el.style.gridColumn).toBe("6 / 7");
      expect(el).toHaveAttribute("data-first", "2027-05-01");
      expect(el).toHaveAttribute("data-last", "2027-05-01");
      expect(screen.queryByTestId("cal-event")).toBeNull();
    });
  }

  it("an all-day 28 March 2027 is in the all-day row on the 23-hour Sunday in Belgrade", async () => {
    renderCalendar([allDay("dst", "2027-03-28", "2027-03-28")], { query: "date=2027-03-28" });
    const el = await bar("dst");
    expect(el.style.gridColumn).toBe("7 / 8");
    expect(screen.queryByTestId("cal-event")).toBeNull();
  });

  it("with all_day_field a timed 30-hour row is drawn in the time grid over its columns", async () => {
    renderCalendar([timed("long", "2027-05-03T08:00:00+02:00", "2027-05-04T14:00:00+02:00")], {
      query: "date=2027-05-03",
    });
    await waitFor(() => expect(screen.getAllByTestId("cal-event")).toHaveLength(2));
    expect(screen.queryByTestId("cal-all-day-event")).toBeNull();
    const cols = screen
      .getAllByTestId("cal-day-column")
      .filter((c) => within(c).queryByTestId("cal-event"));
    expect(cols.map((c) => c.dataset.day)).toEqual(["2027-05-03", "2027-05-04"]);
  });

  it("a view without the three keys asks, lists and draws as before", async () => {
    const { mock } = renderCalendar(
      [
        row("long", 1, {
          title: "x",
          starts_at: "2027-05-03T08:00:00Z",
          ends_at: "2027-05-04T14:00:00Z",
        }),
      ],
      { calendar: PLAIN, query: "date=2027-05-03" },
    );
    // 30 hours, no all_day_field: the length rule puts it in the all-day row.
    await bar("long");
    const list = mock.calls.find((c) => c.action === "list");
    expect(list?.body.filter).toEqual({
      and: [
        { field: "starts_at", op: "lte", value: "2027-05-09T23:59:59.999+02:00" },
        {
          or: [
            { field: "ends_at", op: "gte", value: "2027-05-03T00:00:00.000+02:00" },
            { field: "starts_at", op: "gte", value: "2027-05-03T00:00:00.000+02:00" },
          ],
        },
      ],
    });
    // No empty all-day row to create in without the keys.
    expect(screen.getAllByTestId("cal-all-day")).toHaveLength(1);
  });

  it("lists by the timed overlap or the dates' overlap", async () => {
    const { mock } = renderCalendar([], { query: "date=2027-05-05" });
    await waitFor(() => expect(mock.calls.some((c) => c.action === "list")).toBe(true));
    const list = mock.calls.find((c) => c.action === "list");
    expect(list?.body.filter).toMatchObject({
      or: [
        { and: [{ field: "starts_at", op: "lte" }, { or: expect.any(Array) }] },
        {
          and: [
            { field: "is_all_day", op: "eq", value: true },
            { field: "start_date", op: "lte", value: "2027-05-09" },
            {
              or: [
                { field: "end_date", op: "gte", value: "2027-05-03" },
                { field: "start_date", op: "gte", value: "2027-05-03" },
              ],
            },
          ],
        },
      ],
    });
    // The empty all-day row is there to create in.
    expect(screen.getByTestId("cal-all-day")).toBeInTheDocument();
  });

  it("a three-day event begun before the window is drawn from the window's first day", async () => {
    renderCalendar([allDay("three", "2027-05-01", "2027-05-03")], { query: "date=2027-05-05" });
    const el = await bar("three");
    expect(el.style.gridColumn).toBe("1 / 2");
    // Its start is cut: no handle to resize it by.
    expect(within(el).queryByTestId("cal-all-day-resize-start")).toBeNull();
    expect(within(el).getByTestId("cal-all-day-resize-end")).toBeInTheDocument();
  });

  it("moving a bar a day later writes start_date and end_date a day later, no timestamp", async () => {
    const { mock } = renderCalendar([allDay("trip", "2027-04-27", "2027-04-28")]);
    const el = await bar("trip");
    expect(el.style.gridColumn).toBe("2 / 4");
    fireEvent.pointerDown(el, { button: 0, clientX: 150, clientY: 10 });
    fireEvent.pointerMove(document, { clientX: 250, clientY: 10 });
    await waitFor(() => expect(el.style.gridColumn).toBe("3 / 5"));
    fireEvent.pointerUp(document, { clientX: 250, clientY: 10 });
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(mutations(mock)[0]).toMatchObject({ op: "update", id: "trip", expected_version: 4 });
    // The two dates and nothing else: no timestamp, no flag.
    expect(mutations(mock)[0]?.row).toEqual({ start_date: "2027-04-28", end_date: "2027-04-29" });
  });

  it("resizing a bar's end writes the end date only later", async () => {
    const { mock } = renderCalendar([allDay("trip", "2027-04-27", "2027-04-28")]);
    const el = await bar("trip");
    const handle = within(el).getByTestId("cal-all-day-resize-end");
    fireEvent.pointerDown(handle, { button: 0, clientX: 350, clientY: 10 });
    fireEvent.pointerMove(document, { clientX: 550, clientY: 10 });
    fireEvent.pointerUp(document, { clientX: 550, clientY: 10 });
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(mutations(mock)[0]?.row).toEqual({ start_date: "2027-04-27", end_date: "2027-04-30" });
  });

  it("a click on a bar opens its detail, which names its dates", async () => {
    renderCalendar([allDay("trip", "2027-04-27", "2027-04-28")]);
    fireEvent.click(await bar("trip"));
    const when = await screen.findByTestId("cal-detail-when");
    expect(when.textContent?.replace(/\s/g, " ")).toMatch(/Tue, Apr 27 – Wed, Apr 28, 2027/);
  });

  it("a click on an empty day of the all-day row inserts an all-day row for that day", async () => {
    const { mock } = renderCalendar([]);
    const grid = await screen.findByTestId("cal-all-day-grid");
    fireEvent.click(grid, { clientX: 450, clientY: 10 });
    const form = await screen.findByTestId("cal-all-day-create");
    const input = within(form).getByTestId("cal-create-title");
    fireEvent.change(input, { target: { value: "Holiday" } });
    fireEvent.submit(form);
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(mutations(mock)[0]).toMatchObject({ op: "insert" });
    expect(mutations(mock)[0]?.row).toEqual({
      title: "Holiday",
      is_all_day: true,
      start_date: "2027-04-30",
      end_date: "2027-04-30",
    });
  });

  it("the month: a bar's chip at the top of each cell it covers; a drop moves it by days", async () => {
    const { mock } = renderCalendar(
      [
        timed("call", "2027-05-04T07:00:00+02:00", "2027-05-04T08:00:00+02:00"),
        allDay("span", "2027-05-03", "2027-05-05"),
      ],
      { query: "preset=month&date=2027-05-01" },
    );
    const cell = (day: string) =>
      screen.getAllByTestId("cal-month-cell").find((c) => c.dataset.day === day) as HTMLElement;
    await waitFor(() =>
      expect(within(cell("2027-05-04")).getAllByTestId("cal-chip")).toHaveLength(2),
    );
    const chips = within(cell("2027-05-04")).getAllByTestId("cal-chip");
    expect(chips.map((c) => c.dataset.eventId)).toEqual(["span", "call"]);
    expect(chips[0]).toHaveAttribute("data-all-day", "true");
    for (const day of ["2027-05-03", "2027-05-05"]) {
      expect(
        within(cell(day))
          .getAllByTestId("cal-chip")
          .map((c) => c.dataset.eventId),
      ).toEqual(["span"]);
    }
    expect(within(cell("2027-05-06")).queryByTestId("cal-chip")).toBeNull();

    // Dragged from Tuesday's cell to Wednesday's: a day later.
    const store = new Map<string, string>();
    const dataTransfer = {
      setData: (k: string, v: string) => store.set(k, v),
      getData: (k: string) => store.get(k) ?? "",
      get types() {
        return [...store.keys()];
      },
      effectAllowed: "",
    };
    fireEvent.dragStart(chips[0] as HTMLElement, { dataTransfer });
    fireEvent.dragOver(cell("2027-05-05"), { dataTransfer });
    fireEvent.drop(cell("2027-05-05"), { dataTransfer });
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(mutations(mock)[0]?.row).toEqual({ start_date: "2027-05-04", end_date: "2027-05-06" });
  });

  it("the agenda lists a several-day event as all day on each of its days", async () => {
    renderCalendar([allDay("span", "2027-05-03", "2027-05-04")], {
      query: "preset=agenda&date=2027-05-01",
    });
    await waitFor(() => expect(screen.getAllByTestId("cal-agenda-event")).toHaveLength(2));
    const days = screen.getAllByTestId("cal-agenda-day").map((d) => d.dataset.day);
    expect(days).toEqual(["2027-05-03", "2027-05-04"]);
    for (const el of screen.getAllByTestId("cal-agenda-event")) {
      expect(el).toHaveAttribute("data-all-day", "true");
    }
  });
});
