import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerCardContext, PlannerHostOptions } from "../src/planner/host";
import {
  dayCardPlace,
  formatPlannerDayRange,
  PLANNER_DAY_RANGE_MAX,
  type PlannerNavLayout,
  type PlannerNavLine,
  plannerDayRangeDays,
  plannerDayWindow,
  plannerNavMove,
  windowCards,
} from "../src/planner/model";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import { parseDayKey } from "../src/time/zoned";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// The Day preset over a range of days (Vivex, ticket 1/5): `?preset=day&date=&to=` or the
// host's `dayRange`, one column per day, an item a card in each column it covers.

const day = (k: string) => parseDayKey(k) as NonNullable<ReturnType<typeof parseDayKey>>;

describe("the range's model", () => {
  it("plannerDayWindow keeps its two-argument result and covers a range, cut to 31 days", () => {
    expect(plannerDayWindow(day("2027-03-11"), day("2027-03-11"))).toEqual({
      first: day("2027-03-11"),
      days: 1,
      todayIndex: 0,
    });
    expect(plannerDayWindow(day("2027-03-08"), day("2027-03-11"), 5)).toEqual({
      first: day("2027-03-08"),
      days: 5,
      todayIndex: 3,
    });
    expect(plannerDayWindow(day("2027-03-08"), day("2027-03-11"), 90).days).toBe(31);
    expect(plannerDayWindow(day("2027-03-08"), day("2027-03-11"), 0).days).toBe(1);
    expect(PLANNER_DAY_RANGE_MAX).toBe(31);
  });

  it("plannerDayRangeDays: no end, an end before the start: one day; more than 31: 31", () => {
    expect(plannerDayRangeDays(day("2026-12-08"), null)).toBe(1);
    expect(plannerDayRangeDays(day("2026-12-08"), day("2026-12-07"))).toBe(1);
    expect(plannerDayRangeDays(day("2026-12-08"), day("2026-12-08"))).toBe(1);
    expect(plannerDayRangeDays(day("2026-12-08"), day("2026-12-12"))).toBe(5);
    expect(plannerDayRangeDays(day("2026-12-01"), day("2027-02-01"))).toBe(31);
  });

  it("dayCardPlace counts the item's days, not only those in view", () => {
    const item = { first: day("2026-12-09"), last: day("2026-12-10") };
    expect(dayCardPlace(item, day("2026-12-09"))).toEqual({ index: 1, of: 2 });
    expect(dayCardPlace(item, day("2026-12-10"))).toEqual({ index: 2, of: 2 });
    const long = { first: day("2026-12-01"), last: day("2026-12-20") };
    expect(dayCardPlace(long, day("2026-12-08"))).toEqual({ index: 8, of: 20 });
  });

  it("windowCards: the items covering any day of the range, each once, in dayCards' order", () => {
    const items = [
      { id: "b", first: day("2026-12-10"), last: day("2026-12-10") },
      { id: "a", first: day("2026-12-01"), last: day("2026-12-09") },
      { id: "c", first: day("2026-12-13"), last: day("2026-12-14") },
      { id: "d", first: day("2026-12-05"), last: day("2026-12-07") },
    ];
    const win = { first: day("2026-12-08"), days: 5 };
    expect(windowCards(items, win).map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("the title: the app's dateFormat with the year once, else the locale's own range", () => {
    const a = day("2026-12-08");
    const b = day("2026-12-12");
    expect(formatPlannerDayRange(a, b, "sr-Latn-RS", "DD.MM.YYYY.")).toBe("08.12. – 12.12.2026.");
    expect(formatPlannerDayRange(a, b, "en", "DD/MM/YYYY")).toBe("08/12 – 12/12/2026");
    expect(formatPlannerDayRange(a, b, "en", "YYYY-MM-DD")).toBe("12-08 – 2026-12-12");
    expect(formatPlannerDayRange(day("2026-12-29"), day("2027-01-02"), "en", "DD.MM.YYYY.")).toBe(
      "29.12.2026. – 02.01.2027.",
    );
    expect(formatPlannerDayRange(a, b, "en")).toMatch(/^Dec 8\s*–\s*12, 2026$/);
  });

  it("the keyboard goes from a card to the same item's card in the next day", () => {
    const line: PlannerNavLine = { kind: "row", key: "row:ana", row: "ana" };
    const layout: PlannerNavLayout = {
      lines: [{ kind: "head", key: "head" }, line],
      columnsOf: () => 5,
      barsOf: (l) =>
        l.kind === "row"
          ? [
              { id: "x", column: 1, span: 1, line: 0 },
              { id: "y", column: 1, span: 1, line: 1 },
              { id: "x", column: 2, span: 1, line: 0 },
            ]
          : [],
    };
    const at = { line: "row:ana", column: 1, bar: "x" };
    expect(plannerNavMove(layout, at, "ArrowRight")).toEqual({
      cursor: { line: "row:ana", column: 2, bar: "x" },
    });
    expect(plannerNavMove(layout, { ...at, column: 2 }, "ArrowLeft")).toEqual({
      cursor: { line: "row:ana", column: 1, bar: "x" },
    });
    expect(plannerNavMove(layout, at, "ArrowDown")).toEqual({
      cursor: { line: "row:ana", column: 1, bar: "y" },
    });
    expect(plannerNavMove(layout, at, "PageDown", { day: true })).toEqual({ stepDay: 1 });
  });
});

// --- in a DOM -----------------------------------------------------------------------------

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    from: { type: "date" },
    to: { type: "date" },
    who: { type: "string_array" },
  },
});

function describeOf(planner: Record<string, unknown> = {}): DescribeResponse {
  return {
    collection: "jobs",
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
      available_renderers: ["planner", "table"],
      default_renderer: "planner",
      planner_options: {
        start_field: "from",
        end_field: "to",
        row_field: "who",
        title_field: "title",
        presets: ["weeks", "day"],
        ...planner,
      },
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

const ROWS: Row[] = [
  row("1", 1, { title: "Pipe", from: "2026-12-09", to: "2026-12-10", who: ["ana"] }),
  row("2", 1, { title: "Roof", from: "2026-12-08", to: null, who: ["zoran"] }),
  row("3", 1, { title: "Attic", from: "2026-12-10", to: null, who: ["ana"] }),
  row("4", 1, { title: "Gate", from: "2026-12-11", to: "2026-12-11", who: [] }),
];

// Saturday 2026-12-12, noon UTC.
const NOW = Date.UTC(2026, 11, 12, 12);

function renderPlanner(
  opts: { planner?: PlannerHostOptions; block?: Record<string, unknown>; dateFormat?: string } = {},
) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const mock = mockUdcFetch({
    list: () => ({ ok: listOf(ROWS) }),
    mutate: (body) => {
      const base = ROWS.find((r) => r.__meta.id === (body as { id?: unknown }).id) ?? ROWS[0];
      return { ok: { row: { ...base, ...(body.row as object) } } };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const props: RendererProps = {
    collection: "jobs",
    describe: describeOf(opts.block),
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
    ...(opts.planner ? { planner: opts.planner } : {}),
  };
  const view = render(
    <UdcI18nProvider {...(opts.dateFormat ? { dateFormat: opts.dateFormat } : {})}>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={createUdcQueryClient()}>
              <TooltipProvider>
                <Toaster>
                  <PlannerRenderer {...props} />
                </Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>,
  );
  return { mock, props, view };
}

const lists = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "list");
const mutations = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "mutate");
const planner = () => screen.getByTestId("planner");
const param = (k: string) => new URLSearchParams(window.location.search).get(k);
const rowEl = (who: string) =>
  screen.getAllByTestId("planner-row").find((r) => r.dataset.row === who) as HTMLElement;
/** A row's cards per day column: `{ "2026-12-09": ["1"], … }`. */
const columnsOf = (who: string) =>
  Object.fromEntries(
    within(rowEl(who))
      .getAllByTestId("planner-day-cell")
      .map((c) => [
        c.dataset.day,
        within(c)
          .queryAllByTestId("planner-card")
          .map((x) => x.dataset.id),
      ]),
  );
const cellOf = (who: string, key: string) =>
  within(rowEl(who))
    .getAllByTestId("planner-day-cell")
    .find((c) => c.dataset.day === key) as HTMLElement;

/** A pointer drag from `el` to wherever `over` says `elementFromPoint` is. */
function dragTo(el: Element, over: () => Element | null) {
  const doc = document as Document & { elementFromPoint: (x: number, y: number) => Element | null };
  const before = doc.elementFromPoint;
  doc.elementFromPoint = () => over();
  const ev = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 };
  fireEvent.pointerDown(el, { ...ev, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(document, { ...ev, clientX: 60, clientY: 60 });
  fireEvent.pointerMove(document, { ...ev, clientX: 80, clientY: 80 });
  fireEvent.pointerUp(document, { ...ev, clientX: 80, clientY: 80 });
  doc.elementFromPoint = before;
}

const RANGE_URL = "/?preset=day&date=2026-12-08&to=2026-12-12";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("the Day over a range of days", () => {
  it("?date=&to= draws a column per day; an item over two days is a card in each, with ctx.day", async () => {
    window.history.replaceState(null, "", RANGE_URL);
    const seen: { id: string; day: PlannerCardContext["day"] }[] = [];
    const { mock } = renderPlanner({
      planner: {
        renderCard: (r, ctx) => {
          seen.push({ id: r.__meta.id, day: ctx.day });
          return ctx.title;
        },
      },
    });
    await screen.findAllByTestId("planner-card");
    expect(planner().dataset.days).toBe("5");
    expect(planner().dataset.from).toBe("2026-12-08");
    expect(screen.getByTestId("planner-frame").dataset.columns).toBe("5");
    // A head cell per day: the 12th is today (a Saturday, a weekend).
    const head = screen.getAllByTestId("planner-day");
    expect(head.map((d) => d.dataset.day)).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(head[4]?.dataset.today).toBe("true");
    expect(head[4]?.dataset.weekend).toBe("true");
    expect(head[0]?.getAttribute("aria-label")).toBe("Tuesday, December 8, 2026");
    expect(columnsOf("ana")).toEqual({
      "2026-12-08": [],
      "2026-12-09": ["1"],
      "2026-12-10": ["1", "3"],
      "2026-12-11": [],
      "2026-12-12": [],
    });
    expect(columnsOf("zoran")["2026-12-08"]).toEqual(["2"]);
    const pipe = seen.filter((s) => s.id === "1").map((s) => s.day);
    expect(pipe).toContainEqual({ day: "2026-12-09", index: 1, of: 2 });
    expect(pipe).toContainEqual({ day: "2026-12-10", index: 2, of: 2 });
    // One list for the whole range, with the Day's own overlap filter.
    await waitFor(() => expect(lists(mock).length).toBeGreaterThan(0));
    const filters = lists(mock).map((c) => JSON.stringify(c.body.filter));
    expect(new Set(filters).size).toBe(1);
    expect(lists(mock)[0]?.body.filter).toEqual({
      and: [
        { field: "from", op: "lte", value: "2026-12-12" },
        {
          or: [
            { field: "to", op: "gte", value: "2026-12-08" },
            { field: "from", op: "gte", value: "2026-12-08" },
          ],
        },
      ],
    });
    // The row counts each item once.
    expect(within(rowEl("ana")).getByTestId("planner-row-count").textContent).toBe("2");
    expect(screen.getByTestId("planner-day-label").textContent).toMatch(/^Dec 8\s*–\s*12, 2026$/);
  });

  it("the title follows the provider's dateFormat", async () => {
    window.history.replaceState(null, "", RANGE_URL);
    renderPlanner({ dateFormat: "DD.MM.YYYY." });
    await screen.findAllByTestId("planner-card");
    expect(screen.getByTestId("planner-day-label").textContent).toBe("08.12. – 12.12.2026.");
  });

  it("‹ › move by the range's length; Today goes back to one day, today", async () => {
    window.history.replaceState(null, "", RANGE_URL);
    const onDayRangeChange = vi.fn();
    renderPlanner({ planner: { onDayRangeChange } });
    await screen.findAllByTestId("planner-card");
    expect(screen.getByTestId("planner-day-next").getAttribute("aria-label")).toBe("Next 5 days");
    fireEvent.click(screen.getByTestId("planner-day-next"));
    await waitFor(() => expect(planner().dataset.from).toBe("2026-12-13"));
    expect(param("date")).toBe("2026-12-13");
    expect(param("to")).toBe("2026-12-17");
    expect(onDayRangeChange).toHaveBeenLastCalledWith({ from: "2026-12-13", to: "2026-12-17" });
    fireEvent.click(screen.getByTestId("planner-day-prev"));
    fireEvent.click(screen.getByTestId("planner-day-prev"));
    await waitFor(() => expect(planner().dataset.from).toBe("2026-12-03"));
    expect(param("to")).toBe("2026-12-07");
    expect(planner().dataset.days).toBe("5");
    fireEvent.click(screen.getByTestId("planner-day-today"));
    await waitFor(() => expect(planner().dataset.days).toBe("1"));
    expect(planner().dataset.from).toBe("2026-12-12");
    expect(param("to")).toBeNull();
    expect(onDayRangeChange).toHaveBeenLastCalledWith({ from: "2026-12-12", to: "2026-12-12" });
    // One day draws the Day of 0.16.0: one cell per row, one head cell.
    expect(screen.getAllByTestId("planner-day")).toHaveLength(1);
    expect(screen.getByTestId("planner-day").className).toContain("udc-planner-day-whole");
  });

  it("more than 31 days is cut to 31; a `to` before `date` or unparsable is one day", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2026-12-01&to=2027-03-01");
    const { mock, view } = renderPlanner();
    await waitFor(() => expect(planner().dataset.days).toBe("31"));
    expect(screen.getAllByTestId("planner-day")).toHaveLength(31);
    await waitFor(() =>
      expect(JSON.stringify(lists(mock).at(-1)?.body.filter)).toContain('"2026-12-31"'),
    );
    view.unmount();
    for (const to of ["2026-11-30", "nope"]) {
      window.history.replaceState(null, "", `/?preset=day&date=2026-12-10&to=${to}`);
      const again = renderPlanner();
      await screen.findAllByTestId("planner-card");
      expect(planner().dataset.days).toBe("1");
      again.view.unmount();
    }
  });

  it("the host's dayRange wins over the URL, which it does not write; onDayRangeChange hears ‹ › and Today", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2026-12-01");
    const onDayRangeChange = vi.fn();
    renderPlanner({
      planner: { dayRange: { from: "2026-12-08", to: "2026-12-12" }, onDayRangeChange },
    });
    await screen.findAllByTestId("planner-card");
    expect(planner().dataset.from).toBe("2026-12-08");
    expect(planner().dataset.days).toBe("5");
    fireEvent.click(screen.getByTestId("planner-day-next"));
    expect(onDayRangeChange).toHaveBeenLastCalledWith({ from: "2026-12-13", to: "2026-12-17" });
    fireEvent.click(screen.getByTestId("planner-day-prev"));
    expect(onDayRangeChange).toHaveBeenLastCalledWith({ from: "2026-12-03", to: "2026-12-07" });
    fireEvent.click(screen.getByTestId("planner-day-today"));
    expect(onDayRangeChange).toHaveBeenLastCalledWith({ from: "2026-12-12", to: "2026-12-12" });
    // The host did not apply them: still its range, and the URL as it was.
    expect(planner().dataset.from).toBe("2026-12-08");
    expect(param("date")).toBe("2026-12-01");
    expect(param("to")).toBeNull();
  });

  it("dayRange without onDayRangeChange: ‹ ›, Today and the Week's head days are off", async () => {
    window.history.replaceState(null, "", "/?preset=day");
    renderPlanner({ planner: { dayRange: { from: "2026-12-08", to: "2026-12-12" } } });
    await screen.findAllByTestId("planner-card");
    for (const id of ["planner-day-prev", "planner-day-next", "planner-day-today"]) {
      expect((screen.getByTestId(id) as HTMLButtonElement).disabled).toBe(true);
    }
    fireEvent.click(screen.getByTestId("planner-preset-weeks"));
    await screen.findAllByTestId("planner-bar");
    expect(screen.queryAllByTestId("planner-day-open")).toHaveLength(0);
  });

  it("a day of the Week's head opens the Day on that single day, and the host hears it", async () => {
    window.history.replaceState(null, "", "/?preset=weeks&date=2026-12-08&to=2026-12-12");
    const onDayRangeChange = vi.fn();
    renderPlanner({ planner: { onDayRangeChange } });
    await screen.findAllByTestId("planner-bar");
    const d = screen
      .getAllByTestId("planner-day")
      .find((x) => x.dataset.day === "2026-12-10") as HTMLElement;
    fireEvent.click(within(d).getByTestId("planner-day-open"));
    await waitFor(() => expect(planner().dataset.preset).toBe("day"));
    expect(planner().dataset.days).toBe("1");
    expect(param("to")).toBeNull();
    expect(onDayRangeChange).toHaveBeenLastCalledWith({ from: "2026-12-10", to: "2026-12-10" });
  });

  it("a card dropped on another row's day moves the item by the columns' distance, keeping its length", async () => {
    window.history.replaceState(null, "", RANGE_URL);
    const canDrop = vi.fn(() => true);
    const beforeChange = vi.fn((c: { patch: Record<string, unknown> }) => c.patch);
    const { mock } = renderPlanner({ planner: { canDrop, beforeChange } });
    await screen.findAllByTestId("planner-card");
    // Pipe (9th–10th) taken by its card of the 10th, dropped on Zoran's 12th: 11th–12th.
    const card = within(cellOf("ana", "2026-12-10"))
      .getAllByTestId("planner-card")
      .find((c) => c.dataset.id === "1") as HTMLElement;
    dragTo(card, () => cellOf("zoran", "2026-12-12"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(canDrop).toHaveBeenCalledWith(expect.anything(), {
      rowValue: "zoran",
      day: "2026-12-12",
    });
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({
        fromRow: "ana",
        toRow: "zoran",
        day: "2026-12-11",
        lastDay: "2026-12-12",
        kind: "move",
        via: "drag",
      }),
    );
    expect(mutations(mock)[0]?.body.row).toEqual({
      who: ["zoran"],
      from: "2026-12-11",
      to: "2026-12-12",
    });
  });

  it("within a one-day range a drop changes only the row, as on 0.16.0", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2026-12-10");
    const beforeChange = vi.fn((c: { patch: Record<string, unknown> }) => c.patch);
    renderPlanner({ planner: { beforeChange } });
    await screen.findAllByTestId("planner-card");
    const card = screen.getAllByTestId("planner-card").find((c) => c.dataset.id === "1");
    dragTo(card as HTMLElement, () => rowEl("zoran"));
    await waitFor(() => expect(beforeChange).toHaveBeenCalled());
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({ patch: { who: ["zoran"] }, day: "2026-12-09" }),
    );
  });

  it("the keyboard moves between a row's day cells and cards; PageDown moves by the range", async () => {
    window.history.replaceState(null, "", RANGE_URL);
    renderPlanner();
    await screen.findAllByTestId("planner-card");
    const grid = screen.getByRole("grid");
    const stops = () =>
      [...grid.querySelectorAll('[tabindex="0"]')].filter((e) => e.hasAttribute("data-nav-line"));
    expect(stops()).toHaveLength(1);
    // It opens on today's column (the 12th) of the first row: Ana has nothing there.
    const start = stops()[0] as HTMLElement;
    expect(start.dataset.navLine).toBe("row:ana");
    expect(start.dataset.navCol).toBe("4");
    expect(start.getAttribute("aria-label")).toBe("ana, Saturday, December 12, 2026");
    act(() => start.focus());
    const active = () => document.activeElement as HTMLElement;
    fireEvent.keyDown(start, { key: "Home" });
    await waitFor(() => expect(active().dataset.navCol).toBe("0"));
    fireEvent.keyDown(active(), { key: "ArrowRight" });
    // The 9th: Pipe's first card.
    await waitFor(() => expect(active().dataset.id).toBe("1"));
    expect(active().dataset.navCol).toBe("1");
    fireEvent.keyDown(active(), { key: "ArrowRight" });
    // The 10th: Pipe's second card, the same item in the next column.
    await waitFor(() => expect(active().dataset.navCol).toBe("2"));
    expect(active().dataset.id).toBe("1");
    fireEvent.keyDown(active(), { key: "ArrowDown" });
    await waitFor(() => expect(active().dataset.id).toBe("3"));
    fireEvent.keyDown(active(), { key: "ArrowDown" });
    await waitFor(() => expect(active().dataset.navLine).toBe("row:zoran"));
    expect(active().dataset.navCol).toBe("2");
    fireEvent.keyDown(active(), { key: "PageDown" });
    await waitFor(() => expect(planner().dataset.from).toBe("2026-12-13"));
    expect(param("to")).toBe("2026-12-17");
    expect(stops()).toHaveLength(1);
  });

  it("Move to… offers the range's days", async () => {
    window.history.replaceState(null, "", RANGE_URL);
    renderPlanner();
    await screen.findAllByTestId("planner-card");
    const card = within(cellOf("zoran", "2026-12-08")).getByTestId("planner-card");
    act(() => card.focus());
    fireEvent.keyDown(card, { key: "m" });
    const dialog = await screen.findByTestId("planner-move-to-dialog");
    const first = within(dialog).getByTestId("planner-move-to-first") as HTMLSelectElement;
    expect(first.tagName).toBe("SELECT");
    expect([...first.options].map((o) => o.value)).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(first.value).toBe("2026-12-08");
  });

  it("the unplaced column stays one column for the whole range, each item once", async () => {
    window.history.replaceState(null, "", RANGE_URL);
    renderPlanner({ block: { unplaced: { enabled: true } } });
    const column = await screen.findByTestId("planner-unplaced");
    await waitFor(() =>
      expect(
        within(column)
          .getAllByTestId("planner-card")
          .map((c) => c.dataset.id),
      ).toEqual(["4"]),
    );
  });
});
