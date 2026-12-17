import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type {
  PlannerDayHeadContext,
  PlannerEmptyCellContext,
  PlannerGroupHeadContext,
  PlannerHostOptions,
  PlannerWeekHead,
  PlannerWeekHeadContext,
} from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// M10 (2/2, TCK6Q65QUP): a host's day heads (`renderDayHead`) in the Week, the Day and a Day
// range, its week heads (`renderWeekHead`), an empty day cell's text (`empty_cell_label`,
// `renderEmptyCell`), a host's group head (`renderGroupHead`), and the bar's / the Week's shade
// tokens. The library keeps each cell (its role, tab stop, name, data-*); without the options the
// markup is M10 1/2's (asserted here, and diffed against it in the ticket's report).

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    from: { type: "date" },
    to: { type: "date" },
    who: { type: "string_array" },
    status: { type: "enum", values: ["planned", "late", "done"] },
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
        weeks: 4,
        weeks_before: 1,
        ...planner,
      },
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

const ROWS: Row[] = [
  row("1", 1, { title: "Boiler", from: "2027-03-10", to: "2027-03-12", who: ["ana"] }),
  row("2", 1, { title: "Roof", from: "2027-03-11", to: null, who: ["zoran"] }),
  row("3", 1, { title: "Attic", from: "2027-03-11", to: null, who: ["ana"] }),
  // Nobody: the column's dated list, else the no-value row.
  row("4", 1, { title: "Gate", from: "2027-03-15", to: "2027-03-15", who: [] }),
];
const UNDATED: Row[] = [row("9", 1, { title: "Pump", from: null, to: null, who: [] })];

// Thursday 2027-03-11, noon UTC.
const NOW = Date.UTC(2027, 2, 11, 12);

const isUndatedList = (body: Record<string, unknown>) =>
  JSON.stringify(body.filter).includes("is_null");

function renderPlanner(opts: {
  planner?: PlannerHostOptions;
  block?: Record<string, unknown>;
  rows?: Row[];
  undated?: Row[];
}) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const all = [...(opts.rows ?? ROWS), ...(opts.undated ?? UNDATED)];
  const mock = mockUdcFetch({
    list: (body) => ({
      ok: listOf(isUndatedList(body) ? (opts.undated ?? UNDATED) : (opts.rows ?? ROWS)),
    }),
    mutate: (body) => {
      const base = all.find((r) => r.__meta.id === (body as { id?: unknown }).id) ?? all[0];
      return { ok: { row: { ...base, ...(body.row as object) } } };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const onCount = vi.fn();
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
    onCount,
    ...(opts.planner ? { planner: opts.planner } : {}),
  };
  render(
    <UdcI18nProvider>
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
  return { mock, onCount };
}

const DAY_BLOCK = { presets: ["weeks", "day"] };
const PEOPLE = [
  { value: "ana", label: "Ana" },
  { value: "zoran", label: "Zoran" },
  { value: "mira", label: "Mira" },
];
const GROUPS = [
  { key: "north", label: "North", rows: ["ana", "mira"] },
  { key: "south", label: "South", rows: ["zoran"] },
];
const dayHead = (key: string) =>
  screen.getAllByTestId("planner-day").find((d) => d.dataset.day === key) as HTMLElement;
const dayCell = (row: string, day?: string) =>
  screen
    .getAllByTestId("planner-day-cell")
    .find(
      (c) =>
        c.closest("[data-planner-row]")?.getAttribute("data-planner-row") === row &&
        (day === undefined || c.dataset.day === day),
    ) as HTMLElement;

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("B: renderDayHead / renderWeekHead", () => {
  it("the Week: the host draws each day head's content; the cell stays the library's", async () => {
    const seen = new Map<string, PlannerDayHeadContext>();
    renderPlanner({
      block: DAY_BLOCK,
      planner: {
        nonWorkingDay: (d) => d === "2027-03-16",
        focusRange: { from: "2027-03-12", to: "2027-03-12" },
        renderDayHead: (day, ctx) => {
          seen.set(day, ctx);
          return (
            <span data-testid="host-day">
              {ctx.today ? <b data-testid="host-today-pill">{day.slice(8)}</b> : day.slice(8)}
            </span>
          );
        },
      },
    });
    await screen.findAllByTestId("planner-bar");
    // Boiler (10–12, Ana), Roof and Attic (11), Gate (15, the no-value row).
    expect(seen.get("2027-03-10")).toEqual({
      preset: "weeks",
      today: false,
      weekend: false,
      off: false,
      count: 1,
      focused: false,
    });
    expect(seen.get("2027-03-11")).toMatchObject({ today: true, count: 3 });
    expect(seen.get("2027-03-12")).toMatchObject({ count: 1, focused: true });
    expect(seen.get("2027-03-13")).toMatchObject({ weekend: true, count: 0 });
    expect(seen.get("2027-03-15")).toMatchObject({ count: 1 });
    expect(seen.get("2027-03-16")).toMatchObject({ off: true, count: 0 });
    const today = dayHead("2027-03-11");
    // The library's cell: its marks, its name, the day-open button around the host's content.
    expect(today.dataset.today).toBe("true");
    expect(today.getAttribute("aria-current")).toBe("date");
    expect(today.getAttribute("aria-label")).toBe("Thursday, March 11, 2027");
    const open = within(today).getByTestId("planner-day-open");
    expect(open.getAttribute("aria-label")).toBe("Thursday, March 11, 2027");
    expect(within(open).getByTestId("host-today-pill").textContent).toBe("11");
    expect(today.querySelector(".udc-planner-weekday")).toBeNull();
    expect(dayHead("2027-03-13").dataset.weekend).toBe("true");
    expect(dayHead("2027-03-16").dataset.off).toBe("true");
    expect(dayHead("2027-03-12").dataset.focus).toBe("true");
    expect(dayHead("2027-03-12").getAttribute("aria-label")).toContain("selected range");
  });

  it("with the host's onDayOpen the content is still inside the button; without one, the cell is the tab stop", async () => {
    const onDayOpen = vi.fn();
    renderPlanner({
      planner: { onDayOpen, renderDayHead: (d) => <span data-testid="host-day">{d}</span> },
    });
    await screen.findAllByTestId("planner-bar");
    const head = dayHead("2027-03-15");
    fireEvent.click(within(head).getByTestId("host-day"));
    expect(onDayOpen).toHaveBeenCalledWith("2027-03-15");
  });

  it("renderWeekHead: the week's content; the cell's name and key stay", async () => {
    const seen = new Map<number, [PlannerWeekHead, PlannerWeekHeadContext]>();
    renderPlanner({
      planner: {
        renderWeekHead: (w, ctx) => {
          seen.set(w.week, [w, ctx]);
          return <span data-testid="host-week">Week {w.week}</span>;
        },
      },
    });
    await screen.findAllByTestId("planner-bar");
    const current = [...seen.values()].filter(([, ctx]) => ctx.current);
    expect(current).toHaveLength(1);
    expect(current[0]?.[0]).toEqual({
      week: 10,
      year: 2027,
      first: "2027-03-08",
      last: "2027-03-14",
    });
    expect(current[0]?.[1].label).toBe("W10");
    expect(seen.get(11)?.[1]).toEqual({ label: "W11", current: false });
    const cell = screen
      .getAllByTestId("planner-week")
      .find((w) => w.dataset.week === "2027-W10") as HTMLElement;
    expect(cell.getAttribute("aria-label")).toBe("Week 10");
    expect(within(cell).getByTestId("host-week").textContent).toBe("Week 10");
  });

  it("the Day: the host's head over the full date, which stays its name", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11");
    const seen: [string, PlannerDayHeadContext][] = [];
    renderPlanner({
      block: DAY_BLOCK,
      planner: {
        renderDayHead: (day, ctx) => {
          seen.push([day, ctx]);
          return <span data-testid="host-day">Thursday 11/03 · {ctx.count} work orders</span>;
        },
      },
    });
    await screen.findAllByTestId("planner-card");
    await waitFor(() =>
      expect(seen.at(-1)).toEqual([
        "2027-03-11",
        { preset: "day", today: true, weekend: false, off: false, count: 3, focused: false },
      ]),
    );
    const head = dayHead("2027-03-11");
    expect(head.getAttribute("aria-label")).toBe("Thursday, March 11, 2027");
    expect(head.getAttribute("tabindex")).not.toBeNull();
    expect(head.dataset.today).toBe("true");
    expect(within(head).getByTestId("host-day").textContent).toBe("Thursday 11/03 · 3 work orders");
  });

  it("a Day range: a head per day, each with its own count", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11&to=2027-03-13");
    const seen = new Map<string, PlannerDayHeadContext>();
    renderPlanner({
      block: DAY_BLOCK,
      planner: {
        renderDayHead: (day, ctx) => {
          seen.set(day, ctx);
          return <span data-testid="host-day">{ctx.count}</span>;
        },
      },
    });
    await screen.findAllByTestId("planner-card");
    await waitFor(() => expect(seen.get("2027-03-11")?.count).toBe(3));
    expect(seen.get("2027-03-12")).toMatchObject({ preset: "day", count: 1 });
    expect(seen.get("2027-03-13")).toMatchObject({ weekend: true, count: 0 });
    const head = dayHead("2027-03-13");
    expect(head.dataset.weekend).toBe("true");
    expect(head.getAttribute("aria-label")).toBe("Saturday, March 13, 2027");
    expect(head.querySelector(".udc-planner-weekday")).toBeNull();
  });
});

describe("C: an empty day cell's text", () => {
  it("empty_cell_label: in the Day's empty cells only, hidden from assistive technology", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11");
    renderPlanner({
      block: { ...DAY_BLOCK, empty_cell_label: "Free" },
      planner: { rows: PEOPLE },
    });
    await screen.findAllByTestId("planner-card");
    await waitFor(() => expect(within(dayCell("mira")).getByText("Free")).toBeTruthy());
    const text = within(dayCell("mira")).getByTestId("planner-empty-cell");
    expect(text.getAttribute("aria-hidden")).toBe("true");
    // The cell keeps its own name; the text is not part of it.
    expect(dayCell("mira").getAttribute("aria-label")).toBe("Mira, Thursday, March 11, 2027");
    expect(within(dayCell("ana")).queryByTestId("planner-empty-cell")).toBeNull();
    // Mira and the no-value row (Gate is on the 15th) are free on the 11th.
    expect(screen.getAllByTestId("planner-empty-cell")).toHaveLength(2);
  });

  it("renderEmptyCell wins over the label and hears the day, the row and the context", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11&to=2027-03-13");
    const seen: [string, string, PlannerEmptyCellContext][] = [];
    renderPlanner({
      block: { ...DAY_BLOCK, empty_cell_label: "Free" },
      planner: {
        rows: PEOPLE,
        renderEmptyCell: (day, row, ctx) => {
          seen.push([day, row.key, ctx]);
          return ctx.weekend ? null : <i data-testid="host-empty">{`${ctx.label} ${row.label}`}</i>;
        },
      },
    });
    await screen.findAllByTestId("planner-card");
    await waitFor(() => expect(screen.getAllByTestId("host-empty").length).toBeGreaterThan(0));
    // Ana: a card on the 11th and the 12th (Boiler); the 13th is a Saturday (the host's null).
    expect(within(dayCell("ana", "2027-03-11")).queryByTestId("planner-empty-cell")).toBeNull();
    expect(within(dayCell("ana", "2027-03-13")).queryByTestId("planner-empty-cell")).toBeNull();
    expect(within(dayCell("zoran", "2027-03-12")).getByTestId("host-empty").textContent).toBe(
      "Free Zoran",
    );
    expect(seen.find(([d, r]) => d === "2027-03-13" && r === "mira")?.[2]).toEqual({
      preset: "day",
      today: false,
      weekend: true,
      off: false,
      label: "Free",
    });
    // Mira and the no-value row: the three days; Ana: the 13th; Zoran: the 12th and the 13th.
    const asked = new Set(seen.map(([d, r]) => `${r}:${d}`));
    expect([...asked].sort()).toEqual([
      ":2027-03-11",
      ":2027-03-12",
      ":2027-03-13",
      "ana:2027-03-13",
      "mira:2027-03-11",
      "mira:2027-03-12",
      "mira:2027-03-13",
      "zoran:2027-03-12",
      "zoran:2027-03-13",
    ]);
  });

  it("not in the Week, and not while the window loads", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11");
    localStorage.setItem("udc-tz", "Europe/Belgrade");
    const mock = mockUdcFetch({
      list: async () => {
        await gate;
        return { ok: listOf(ROWS) };
      },
    });
    const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
    const props = {
      collection: "jobs",
      describe: describeOf({ ...DAY_BLOCK, empty_cell_label: "Free" }),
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
      planner: { rows: PEOPLE },
    } satisfies RendererProps;
    render(
      <UdcI18nProvider>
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
    await waitFor(() => expect(screen.getAllByTestId("planner-day-cell")).toHaveLength(3));
    expect(screen.queryByTestId("planner-empty-cell")).toBeNull();
    release();
    await screen.findAllByTestId("planner-card");
    await waitFor(() => expect(screen.getAllByTestId("planner-empty-cell")).toHaveLength(2));
    fireEvent.click(screen.getByTestId("planner-preset-weeks"));
    await screen.findAllByTestId("planner-bar");
    expect(screen.queryByTestId("planner-empty-cell")).toBeNull();
  });
});

describe("F: renderGroupHead", () => {
  it("the host's content beside the library's fold button, with the group's counts", async () => {
    const seen = new Map<string, PlannerGroupHeadContext>();
    renderPlanner({
      planner: {
        rows: PEOPLE,
        groups: GROUPS,
        renderGroupHead: (g, ctx) => {
          seen.set(g.key, ctx);
          return (
            <>
              <strong>{g.label}</strong>
              <span data-testid="host-chip">{ctx.itemCount} jobs</span>
              <button type="button" data-testid="host-group-action">
                Add
              </button>
            </>
          );
        },
      },
    });
    await screen.findAllByTestId("planner-bar");
    expect(seen.get("north")).toEqual({
      folded: false,
      rowCount: 2,
      itemCount: 2,
      rowsLabel: "2 rows",
    });
    expect(seen.get("south")).toMatchObject({ rowCount: 1, itemCount: 1, rowsLabel: "1 row" });
    const toggle = screen
      .getAllByTestId("planner-group-toggle")
      .find((b) => b.dataset.group === "north") as HTMLElement;
    // The button holds the chevron alone; its name, state and keyboard marks are the library's.
    expect(toggle.textContent).toBe("");
    expect(toggle.getAttribute("aria-label")).toBe("Collapse North");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.dataset.navLine).toBe("group:north");
    const host = toggle.parentElement?.querySelector(
      '[data-testid="planner-group-head-host"]',
    ) as HTMLElement;
    expect(host.contains(toggle)).toBe(false);
    expect(within(host).getByTestId("host-chip").textContent).toBe("2 jobs");
    // A control of the host's does not fold; the button does.
    fireEvent.click(within(host).getByTestId("host-group-action"));
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    await waitFor(() => expect(seen.get("north")?.folded).toBe(true));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("without the new options: M10 1/2's markup", () => {
  it("the Week's heads, a group head, no empty-cell text", async () => {
    renderPlanner({ block: DAY_BLOCK, planner: { rows: PEOPLE, groups: GROUPS } });
    await screen.findAllByTestId("planner-bar");
    const open = within(dayHead("2027-03-11")).getByTestId("planner-day-open");
    expect(open.innerHTML).toBe(
      '<span class="udc-planner-weekday">Thu</span><span class="udc-planner-daynum">11</span>',
    );
    const week = screen
      .getAllByTestId("planner-week")
      .find((w) => w.dataset.week === "2027-W10") as HTMLElement;
    expect(week.textContent).toBe("W10");
    const toggle = screen.getAllByTestId("planner-group-toggle")[0] as HTMLElement;
    expect(toggle.className).toBe("udc-planner-group-head");
    expect(within(toggle).getByText("North")).toBeTruthy();
    expect(within(toggle).getByTestId("planner-group-count").textContent).toBe("2 rows");
    expect(screen.queryByTestId("planner-group-head-host")).toBeNull();
  });

  it("the Day: its head is the full date and has no aria-label; an empty cell stays empty", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11");
    renderPlanner({ block: DAY_BLOCK, planner: { rows: PEOPLE } });
    await screen.findAllByTestId("planner-card");
    const head = dayHead("2027-03-11");
    expect(head.textContent).toBe("Thursday, March 11, 2027");
    expect(head.hasAttribute("aria-label")).toBe(false);
    expect(dayCell("mira").innerHTML).toBe("");
    expect(screen.queryByTestId("planner-empty-cell")).toBeNull();
  });
});

describe("G: the tokens", () => {
  const css = readFileSync(resolve(__dirname, "../src/tokens.css"), "utf8");
  it("the bar's border, radius and height, documented and used; the edge kept over the border", () => {
    for (const token of [
      "--udc-planner-bar-border",
      "--udc-planner-bar-radius",
      "--udc-planner-bar-height",
    ]) {
      expect(css).toContain(` *   ${token}`);
    }
    const bar = css.slice(
      css.indexOf("  .udc-planner-bar {"),
      css.indexOf("  .udc-planner-bar[data-draggable]"),
    );
    expect(bar).toContain("height: var(--udc-planner-bar-height, 100%)");
    expect(bar).toContain(
      "border-radius: var(--udc-planner-bar-radius, calc(var(--radius) * 0.75))",
    );
    expect(bar.indexOf("border: var(--udc-planner-bar-border, none)")).toBeLessThan(
      bar.indexOf("border-left: 3px solid var(--udc-planner-bar-edge-color)"),
    );
  });
  it("the Week's shade over the shared one; the group head's ground", () => {
    expect(css).toMatch(
      /\.udc-planner-frame\[data-preset="weeks"\] \{\s*--udc-planner-shade-color: var\(\s*--udc-planner-week-shade,\s*var\(--udc-planner-shade,/,
    );
    expect(css).toContain("background: var(--udc-planner-group-head-bg, transparent)");
  });
});
