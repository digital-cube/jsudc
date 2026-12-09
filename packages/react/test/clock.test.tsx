// The host's clock (TCKHNYFX2M): `UdcClockProvider now` instead of `Date.now()` for what a user
// sees. Fixed at 2027-03-25T08:40:00Z with the machine's clock elsewhere (2026-10-27) and the zone
// Europe/Belgrade (+01:00 until 28 March 2027): the week view marks Thursday 25 March, the now line
// is at 09:40, a card due the 24th is overdue and a copy fetched at 08:30Z is 10 minutes old.
import {
  type DescribeResponse,
  type KanbanOptions,
  KanbanOptionsSchema,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, renderHook, screen } from "@testing-library/react";
import { type ReactNode, useEffect } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CalendarRenderer } from "../src/calendar/CalendarRenderer";
import { type ChartWindowState, useChartWindow } from "../src/chart/useChartWindow";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { Freshness } from "../src/data-view/Freshness";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { KanbanCardBody } from "../src/kanban/KanbanCard";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider, type UdcNow, useUdcClock, useUdcNow } from "../src/time/clock";
import { TimezoneProvider, TZ_STORAGE_KEY } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch } from "./fetchMock";

const BG = "Europe/Belgrade";
const HOST = Date.parse("2027-03-25T08:40:00Z");
const MACHINE = Date.parse("2026-10-27T10:00:00Z");
const HOUR = 60 * 60_000;
const HH = 48;

beforeEach(() => {
  // Only the machine's Date is faked: the timers stay real for the queries.
  vi.useFakeTimers({ toFake: ["Date"], now: MACHINE });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("useUdcNow and useUdcClock", () => {
  it("without a provider read the machine's clock", () => {
    const { result } = renderHook(() => ({ now: useUdcNow(), clock: useUdcClock() }));
    expect(result.current.now).toBe(MACHINE);
    expect(result.current.clock()).toBe(MACHINE);
  });

  it("read the provider's, and again at once when it moves, without a remount", () => {
    let now: UdcNow = () => HOST;
    let mounts = 0;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <UdcClockProvider now={now}>{children}</UdcClockProvider>
    );
    const { result, rerender } = renderHook(
      () => {
        useEffect(() => {
          mounts += 1;
        }, []);
        return useUdcNow(0);
      },
      { wrapper },
    );
    expect(result.current).toBe(HOST);
    now = () => HOST + HOUR;
    rerender();
    expect(result.current).toBe(HOST + HOUR);
    expect(mounts).toBe(1);
  });

  it("a new function on a clock that has not moved is not a move", () => {
    const clocks: UdcNow[] = [];
    let shift = 5 * HOUR;
    const wrapper = ({ children }: { children: ReactNode }) => (
      // Inline, so new every render; it follows the machine's clock.
      <UdcClockProvider now={() => Date.now() + shift}>{children}</UdcClockProvider>
    );
    const { rerender } = renderHook(() => clocks.push(useUdcClock()), { wrapper });
    vi.setSystemTime(MACHINE + 30_000);
    rerender();
    expect(clocks.at(-1)).toBe(clocks[0]);
    expect(clocks.at(-1)?.()).toBe(MACHINE + 30_000 + 5 * HOUR);
    shift = 6 * HOUR;
    rerender();
    expect(clocks.at(-1)).not.toBe(clocks[0]);
  });

  it("UdcProvider now mounts it", () => {
    const client = new UdcClient({ httpUrl: "http://api", fetch: mockUdcFetch({}).fetch });
    const { result } = renderHook(() => useUdcNow(), {
      wrapper: ({ children }) => (
        <UdcProvider client={client} now={() => HOST}>
          {children}
        </UdcProvider>
      ),
    });
    expect(result.current).toBe(HOST);
  });
});

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    start: { type: "datetime", required: true },
    end: { type: "datetime", required: true },
  },
});
const view = ViewConfigSchema.parse({
  available_renderers: ["calendar"],
  default_renderer: "calendar",
  calendar_options: {
    start_field: "start",
    end_field: "end",
    title_field: "title",
    default_preset: "week",
    available_presets: ["day", "week", "month"],
    week_starts_on: "monday",
    hour_height_px: HH,
  },
});
const describe_: DescribeResponse = {
  collection: "appointments",
  capabilities: {
    mutate: false,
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
  view,
  filterable: { fields: [] },
  source_kind: "postgres_jsonb",
};

function Calendar({ now }: { now: UdcNow }) {
  const props: RendererProps = {
    collection: "appointments",
    describe: describe_,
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
    onCount: () => {},
  };
  return (
    <UdcClockProvider now={now}>
      <CalendarRenderer {...props} />
    </UdcClockProvider>
  );
}

describe("the calendar on the host's clock", () => {
  it("marks Thursday 25 March and draws the now line at 09:40; an hour later moves it", async () => {
    localStorage.setItem(TZ_STORAGE_KEY, BG);
    const mock = mockUdcFetch({ list: () => ({ ok: listOf([]) }) });
    const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
    const queryClient = createUdcQueryClient();
    const tree = (now: UdcNow) => (
      <UdcI18nProvider>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={queryClient}>
              <TooltipProvider>
                <Toaster>
                  {/* No ?date=: the week is the clock's. */}
                  <MemoryRouter initialEntries={["/udc/appointments"]}>
                    <UdcReactRouterUrlState>
                      <Calendar now={now} />
                    </UdcReactRouterUrlState>
                  </MemoryRouter>
                </Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcI18nProvider>
    );
    const { rerender } = render(tree(() => HOST));
    const grid = await screen.findByTestId("cal-timegrid");
    const days = screen.getAllByTestId("cal-day-header");
    expect(days.map((d) => d.getAttribute("data-day"))).toEqual([
      "2027-03-22",
      "2027-03-23",
      "2027-03-24",
      "2027-03-25",
      "2027-03-26",
      "2027-03-27",
      "2027-03-28",
    ]);
    expect(days.filter((d) => d.hasAttribute("data-today")).map((d) => d.dataset.day)).toEqual([
      "2027-03-25",
    ]);
    const line = () => screen.getByTestId("cal-now-line");
    expect(line().style.top).toBe(`${((9 * 60 + 40) / 60) * HH}px`);
    const list = mock.calls.find((c) => c.action === "list");
    // The window of the host's week: what overlaps Monday 00:00 – Sunday 24:00 in Belgrade.
    expect(JSON.stringify(list?.body.filter)).toContain('"value":"2027-03-28T23:59:59.999+02:00"');
    expect(JSON.stringify(list?.body.filter)).toContain('"value":"2027-03-22T00:00:00.000+01:00"');

    rerender(tree(() => HOST + HOUR));
    expect(line().style.top).toBe(`${((10 * 60 + 40) / 60) * HH}px`);
    // The same grid: nothing remounted.
    expect(screen.getByTestId("cal-timegrid")).toBe(grid);
  });
});

describe("overdue and freshness on the host's clock", () => {
  const schema = SchemaDocSchema.parse({
    version: "v1",
    fields: { title: { type: "string" }, due: { type: "date" }, status: { type: "string" } },
  });
  const opts: KanbanOptions = KanbanOptionsSchema.parse({
    bucket_collection: "buckets",
    bucket_filter_field: "board_id",
    ticket_board_field: "board_id",
    ticket_bucket_field: "bucket_id",
    card: { title_field: "title", due_field: "due" },
  });
  const card = (due: string): Row => ({ __meta: { id: due, version: 1 }, title: "T", due });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mockUdcFetch({}).fetch });
  const queryClient = createUdcQueryClient();
  const wrap = (ui: ReactNode, now?: UdcNow) => (
    <UdcI18nProvider>
      <UdcProvider client={client}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            {now ? <UdcClockProvider now={now}>{ui}</UdcClockProvider> : ui}
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );

  it("a card due 2027-03-24 is overdue under the clock, not under the machine's", () => {
    const { rerender } = render(
      wrap(<KanbanCardBody row={card("2027-03-24")} opts={opts} schema={schema} />, () => HOST),
    );
    expect(document.querySelector("[data-overdue]")).not.toBeNull();
    rerender(wrap(<KanbanCardBody row={card("2027-03-24")} opts={opts} schema={schema} />));
    expect(document.querySelector("[data-overdue]")).toBeNull();
  });

  it("the freshness pill counts the age from the clock", () => {
    render(wrap(<Freshness fetchedAt="2027-03-25T08:30:00Z" stale={false} />, () => HOST));
    expect(screen.getByTestId("updated-ago")).toHaveTextContent("updated 10 min. ago");
  });
});

describe("the chart window on the host's clock", () => {
  it("ends at the clock's now, and follows it when it moves", () => {
    const view = ViewConfigSchema.parse({
      available_renderers: ["chart"],
      chart_options: { x_field: "ts", series: [{ field: "cpu" }], window: { field: "ts" } },
    });
    let now: UdcNow = () => HOST;
    const { result, rerender } = renderHook(() => useChartWindow(view) as ChartWindowState, {
      wrapper: ({ children }) => (
        <TimezoneProvider>
          <MemoryRouter initialEntries={["/udc/metrics?tab=chart"]}>
            <UdcReactRouterUrlState>
              <UdcClockProvider now={now}>{children}</UdcClockProvider>
            </UdcReactRouterUrlState>
          </MemoryRouter>
        </TimezoneProvider>
      ),
    });
    expect(result.current.range[1]).toBe(HOST);
    now = () => HOST + HOUR;
    act(() => rerender());
    expect(result.current.range[1]).toBe(HOST + HOUR);
  });
});
