// The planner renderer (J8b) in a DOM: the window asked for, the head's three lines, rows from
// the field or the host, groups that fold (kept through UdcStorage), counts of items, a bar's
// name, `onDayOpen`, `canDrag`. The real-pointer drag and the scroll contract are in the
// example app's Cypress spec (jsdom lays nothing out).
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerHostOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    from: { type: "date", required: true },
    to: { type: "date" },
    who: { type: "string_array" },
    status: { type: "enum", values: ["planned", "late"] },
  },
});

function describeOf(planner: Record<string, unknown> = {}, mutate = true): DescribeResponse {
  return {
    collection: "jobs",
    capabilities: {
      mutate,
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
      columns: [{ field: "status", render: "badge", render_options: { map: { late: "danger" } } }],
      planner_options: {
        start_field: "from",
        end_field: "to",
        row_field: "who",
        title_field: "title",
        color_field: "status",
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
  row("1", 1, {
    title: "Boiler",
    from: "2027-03-10",
    to: "2027-03-12",
    who: ["ana", "mila"],
    status: "planned",
  }),
  row("2", 1, { title: "Roof", from: "2027-03-11", to: null, who: ["zoran"], status: "late" }),
  row("3", 1, { title: "Gate", from: "2027-03-15", to: "2027-03-15", who: [], status: "planned" }),
];

// Thursday 2027-03-11, noon UTC.
const NOW = Date.UTC(2027, 2, 11, 12);

function renderPlanner(opts: {
  planner?: PlannerHostOptions;
  block?: Record<string, unknown>;
  rows?: Row[];
  mutate?: boolean;
  onCount?: RendererProps["onCount"];
  onRowActivate?: (row: Row) => void;
}) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(opts.rows ?? ROWS) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const props: RendererProps = {
    collection: "jobs",
    describe: describeOf(opts.block, opts.mutate),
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
    onCount: opts.onCount ?? vi.fn(),
    ...(opts.onRowActivate ? { onRowActivate: opts.onRowActivate } : {}),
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
  return mock;
}

const rowKeys = () => screen.getAllByTestId("planner-row").map((r) => r.getAttribute("data-row"));

describe("the planner renderer", () => {
  it("asks for the window: weeks from weeks_before before today's week, overlap on days", async () => {
    const mock = renderPlanner({});
    await screen.findAllByTestId("planner-bar");
    const list = mock.calls.find((c) => c.action === "list");
    expect(list?.body.filter).toEqual({
      and: [
        { field: "from", op: "lte", value: "2027-03-28" },
        {
          or: [
            { field: "to", op: "gte", value: "2027-03-01" },
            { field: "from", op: "gte", value: "2027-03-01" },
          ],
        },
      ],
    });
    const planner = screen.getByTestId("planner");
    expect(planner.dataset.from).toBe("2027-03-01");
    expect(planner.dataset.days).toBe("28");
  });

  it("draws the head's months, ISO weeks and days, today marked, weekends shaded", async () => {
    renderPlanner({});
    await screen.findAllByTestId("planner-bar");
    expect(screen.getAllByTestId("planner-month").map((m) => m.dataset.month)).toEqual(["2027-03"]);
    expect(screen.getAllByTestId("planner-week").map((w) => w.textContent)).toEqual([
      "W9",
      "W10",
      "W11",
      "W12",
    ]);
    const days = screen.getAllByTestId("planner-day");
    expect(days).toHaveLength(28);
    const today = days.find((d) => d.dataset.today !== undefined);
    expect(today?.dataset.day).toBe("2027-03-11");
    expect(today?.getAttribute("aria-current")).toBe("date");
    expect(days.filter((d) => d.dataset.weekend !== undefined)).toHaveLength(8);
    expect(screen.getAllByTestId("planner-today-line").length).toBeGreaterThan(0);
  });

  it("rows from the field: a row per value, by label; an item with two values in both", async () => {
    renderPlanner({});
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).toEqual(["ana", "mila", "zoran", ""]);
    const bars = screen.getAllByTestId("planner-bar");
    expect(bars.filter((b) => b.dataset.id === "1").map((b) => b.dataset.row)).toEqual([
      "ana",
      "mila",
    ]);
    const empty = screen.getAllByTestId("planner-row").at(-1) as HTMLElement;
    expect(within(empty).getByText("Unassigned")).toBeTruthy();
  });

  it("reports items to the toolbar, not drawn copies", async () => {
    const onCount = vi.fn();
    renderPlanner({ onCount });
    await waitFor(() => expect(onCount).toHaveBeenLastCalledWith({ shown: 3, total: 3 }));
  });

  it("rows from the host: exactly those, in order, the empty ones too", async () => {
    renderPlanner({
      planner: {
        rows: [
          { value: "zoran", label: "Zoran Z." },
          { value: "pera", label: "Pera P." },
          { value: "ana", label: "Ana A." },
        ],
      },
    });
    await screen.findAllByTestId("planner-bar");
    // mila has no row of the host's; item 1 is still drawn with ana. Item 3 has nobody.
    expect(rowKeys()).toEqual(["zoran", "pera", "ana", ""]);
    expect(screen.getByText("Pera P.")).toBeTruthy();
  });

  it("keeps the host's rows drawn when the list finds nothing", async () => {
    renderPlanner({
      rows: [],
      planner: {
        rows: [
          { value: "ana", label: "Ana" },
          { value: "pera", label: "Pera" },
        ],
      },
    });
    await waitFor(() => expect(rowKeys()).toEqual(["ana", "pera"]));
    expect(screen.queryAllByTestId("planner-bar")).toHaveLength(0);
  });

  it("groups are panels that fold, kept through UdcStorage; the corner folds them all", async () => {
    localStorage.removeItem("udc:planner:folds:jobs");
    renderPlanner({
      planner: {
        rows: [
          { value: "ana", label: "Ana" },
          { value: "mila", label: "Mila" },
          { value: "zoran", label: "Zoran" },
        ],
        groups: [
          { key: "north", label: "North", rows: ["ana", "mila"] },
          { key: "south", label: "South", rows: ["zoran"] },
        ],
      },
    });
    await screen.findAllByTestId("planner-bar");
    const toggles = screen.getAllByTestId("planner-group-toggle");
    expect(toggles.map((t) => t.dataset.group)).toEqual(["north", "south"]);
    expect(screen.getAllByTestId("planner-group-count")[0]?.textContent).toBe("2 rows");
    fireEvent.click(toggles[0] as HTMLElement);
    await waitFor(() => expect(rowKeys()).toEqual(["zoran", ""]));
    expect(localStorage.getItem("udc:planner:folds:jobs")).toBe('["north"]');
    fireEvent.click(screen.getByTestId("planner-fold-all"));
    await waitFor(() => expect(rowKeys()).toEqual([""]));
    fireEvent.click(screen.getByTestId("planner-fold-all"));
    await waitFor(() => expect(rowKeys()).toEqual(["ana", "mila", "zoran", ""]));
  });

  it("controlled folds: the host's keys, nothing stored, every change told", async () => {
    localStorage.removeItem("udc:planner:folds:jobs");
    const onFoldedChange = vi.fn();
    renderPlanner({
      planner: {
        groups: [{ key: "north", label: "North", rows: ["ana"] }],
        folded: ["north"],
        onFoldedChange,
      },
    });
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).not.toContain("ana");
    fireEvent.click(screen.getByTestId("planner-group-toggle"));
    expect(onFoldedChange).toHaveBeenCalledWith([]);
    expect(localStorage.getItem("udc:planner:folds:jobs")).toBeNull();
  });

  it("names a bar by its title, days and status, toned by the badge map", async () => {
    renderPlanner({});
    const bars = await screen.findAllByTestId("planner-bar");
    const roof = bars.find((b) => b.dataset.id === "2") as HTMLElement;
    expect(roof.getAttribute("aria-label")).toBe("Roof, on Mar 11, 2027, late");
    expect(roof.dataset.tone).toBe("danger");
    const boiler = bars.find((b) => b.dataset.id === "1") as HTMLElement;
    expect(boiler.getAttribute("aria-label")).toBe(
      "Boiler, from Mar 10, 2027 to Mar 12, 2027, planned",
    );
    expect(boiler.dataset.tone).toBe("muted");
    expect(boiler.tagName).toBe("BUTTON");
  });

  it("a click on a bar is the data view's activation; a click on a day is onDayOpen", async () => {
    const onRowActivate = vi.fn();
    const onDayOpen = vi.fn();
    renderPlanner({ onRowActivate, planner: { onDayOpen } });
    const bars = await screen.findAllByTestId("planner-bar");
    fireEvent.click(bars[0] as HTMLElement);
    expect(onRowActivate).toHaveBeenCalledWith(expect.objectContaining({ title: "Boiler" }));
    const day = screen
      .getAllByTestId("planner-day")
      .find((d) => d.dataset.day === "2027-03-16") as HTMLElement;
    fireEvent.click(within(day).getByTestId("planner-day-open"));
    expect(onDayOpen).toHaveBeenCalledWith("2027-03-16");
  });

  it("nonWorkingDay shades more days; canDrag and a read-only collection keep bars still", async () => {
    renderPlanner({
      planner: { nonWorkingDay: (d) => d === "2027-03-17", canDrag: (r) => r.title !== "Roof" },
    });
    const bars = await screen.findAllByTestId("planner-bar");
    const off = screen.getAllByTestId("planner-day").find((d) => d.dataset.day === "2027-03-17");
    expect(off?.dataset.off).toBeDefined();
    expect(bars.find((b) => b.dataset.id === "2")?.dataset.draggable).toBeUndefined();
    expect(bars.find((b) => b.dataset.id === "1")?.dataset.draggable).toBeDefined();
  });

  it("a read-only collection draws no bar draggable", async () => {
    renderPlanner({ mutate: false });
    const bars = await screen.findAllByTestId("planner-bar");
    expect(bars.every((b) => b.dataset.draggable === undefined)).toBe(true);
  });

  it("says so when the view has no planner_options", () => {
    const d = describeOf();
    const view = { ...d.view, planner_options: undefined };
    render(
      <UdcI18nProvider>
        <PlannerRenderer
          {...({ describe: { ...d, view }, onCount: vi.fn() } as unknown as RendererProps)}
        />
      </UdcI18nProvider>,
    );
    expect(screen.getByTestId("planner-missing")).toBeTruthy();
  });
});
