import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { resetPlannerBoxWarnings } from "../src/planner/boxProps";
import type {
  PlannerBarContext,
  PlannerBoxProps,
  PlannerCardContext,
  PlannerHostOptions,
} from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// barProps / cardProps (TCKY7KQ6DX, L3) in a DOM: a host's class, style and data-* on the box of a
// bar and of a card — the Week's bars, the Day's and the unplaced column's cards, the drop
// preview — under the planner's own: its style and its data-* win. And L5: `label_days: 0`
// packs a bar ending on day N and one starting on N+1 on one line, side by side. The tokens a
// host rule sets through those attributes are the example app's Cypress spec (planner-box.cy.ts).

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
    who: ["ana"],
    status: "planned",
  }),
  row("2", 1, { title: "Roof", from: "2027-03-11", to: null, who: ["zoran"], status: "late" }),
  row("3", 1, { title: "Attic", from: "2027-03-11", to: null, who: ["ana"], status: "planned" }),
  row("4", 1, { title: "Gate", from: "2027-03-15", to: "2027-03-15", who: [], status: "planned" }),
];
const UNDATED: Row[] = [
  row("9", 1, { title: "Pump", from: null, to: null, who: [], status: "planned" }),
];

// Thursday 2027-03-11, noon UTC.
const NOW = Date.UTC(2027, 2, 11, 12);

const isUndatedList = (body: Record<string, unknown>) =>
  JSON.stringify(body.filter).includes("is_null");

function renderPlanner(opts: {
  planner?: PlannerHostOptions;
  block?: Record<string, unknown>;
  rows?: Row[];
  extra?: React.ReactNode;
  onRowActivate?: (row: Row) => void;
}) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const mock = mockUdcFetch({
    list: (body) => ({ ok: listOf(isUndatedList(body) ? UNDATED : (opts.rows ?? ROWS)) }),
    // The written row back, as a server answers: the one whose id was sent.
    mutate: (body) => {
      const base =
        [...ROWS, ...UNDATED].find((r) => r.__meta.id === (body as { id?: unknown }).id) ?? ROWS[0];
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
    ...(opts.onRowActivate ? { onRowActivate: opts.onRowActivate } : {}),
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
                  {opts.extra}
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

const mutations = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "mutate");
const DAY_BLOCK = { default_preset: "day", presets: ["weeks", "day"] };
const COLUMN_BLOCK = {
  unplaced: {
    enabled: true,
    label: "Nedodeljeno",
    undated: true,
    undated_filter: { field: "status", op: "neq", value: "done" },
  },
};

/** Hold a pointer drag from `el` over whatever `over` says is under it, until `release()`. */
function holdDrag(el: Element, over: () => Element | null) {
  const doc = document as Document & { elementFromPoint: (x: number, y: number) => Element | null };
  const before = doc.elementFromPoint;
  doc.elementFromPoint = () => over();
  const ev = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 };
  fireEvent.pointerDown(el, { ...ev, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(document, { ...ev, clientX: 60, clientY: 60 });
  fireEvent.pointerMove(document, { ...ev, clientX: 80, clientY: 80 });
  return () => {
    fireEvent.pointerUp(document, { ...ev, clientX: 80, clientY: 80 });
    doc.elementFromPoint = before;
  };
}

const rowEl = (key: string) =>
  screen.getAllByTestId("planner-row").find((r) => r.dataset.row === key) ?? null;
const barOf = (id: string) => {
  const b = screen.getAllByTestId("planner-bar").find((x) => x.dataset.id === id);
  if (!b) throw new Error(`no bar ${id}`);
  return b;
};
const cardIn = (id: string, scope: HTMLElement = screen.getByTestId("planner-frame")) => {
  const c = within(scope)
    .getAllByTestId("planner-card")
    .find((x) => x.dataset.id === id);
  if (!c) throw new Error(`no card ${id}`);
  return c;
};

let warn: MockInstance<typeof console.warn>;
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  resetPlannerBoxWarnings();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  window.history.replaceState(null, "", "/");
});

/** A host's attributes: its own class, style and data-*, and some it may not set. */
const hostBox = (r: Row, extra: PlannerBoxProps = {}): PlannerBoxProps => ({
  className: "host-box",
  style: { width: "1px", color: "rgb(1, 2, 3)", "--udc-planner-bar-edge": "red" } as never,
  "data-priority": r.title === "Roof" ? "high" : "low",
  "data-tone": "success",
  "data-testid": "host",
  "data-id": "host",
  "data-active": "yes",
  ...extra,
});

describe("barProps: the Week's bars", () => {
  it("its class is added, its style goes under the planner's, its data-* are set", async () => {
    const barProps = vi.fn((r: Row, _ctx: PlannerBarContext) => hostBox(r));
    renderPlanner({ planner: { barProps } });
    await screen.findAllByTestId("planner-bar");
    const roof = barOf("2");
    expect(roof.classList.contains("udc-planner-bar")).toBe(true);
    expect(roof.classList.contains("host-box")).toBe(true);
    expect(roof.dataset.priority).toBe("high");
    expect(barOf("1").dataset.priority).toBe("low");
    // The planner's layout wins; the host's other properties stay.
    expect(roof.style.width).toContain("calc(");
    expect(roof.style.pointerEvents).toBe("auto");
    expect(roof.style.color).toBe("rgb(1, 2, 3)");
    expect(roof.style.getPropertyValue("--udc-planner-bar-edge")).toBe("red");
  });

  it("the data-* the planner owns are not overwritten, with one warning per key", async () => {
    renderPlanner({ planner: { barProps: (r) => hostBox(r) } });
    await screen.findAllByTestId("planner-bar");
    const roof = barOf("2");
    // Roof is late: the column's map gives it "danger"; Boiler (planned) its default.
    expect(roof.dataset.tone).toBe("danger");
    expect(barOf("1").dataset.tone).toBe("muted");
    expect(roof.dataset.testid).toBe("planner-bar");
    expect(roof.dataset.id).toBe("2");
    expect(roof.dataset.active).toBeUndefined();
    const said = warn.mock.calls.map((c) => String(c[0]));
    for (const key of ["data-tone", "data-testid", "data-id", "data-active"]) {
      expect(said.filter((m) => m.includes(`"${key}"`) && m.includes("barProps"))).toHaveLength(1);
    }
    expect(said.some((m) => m.includes("data-priority"))).toBe(false);
  });

  it("is asked with the bar's context; nothing returned draws the bar as without it", async () => {
    const barProps = vi.fn((r: Row, _ctx: PlannerBarContext) =>
      r.title === "Roof" ? { "data-priority": "high" } : undefined,
    );
    renderPlanner({ planner: { barProps } });
    await screen.findAllByTestId("planner-bar");
    const ctx = barProps.mock.calls.find(([r]) => r.__meta.id === "1")?.[1];
    expect(ctx).toMatchObject({
      title: "Boiler",
      first: "2027-03-10",
      last: "2027-03-12",
      dragging: false,
      pending: false,
    });
    expect(ctx?.plannerRow.key).toBe("ana");
    const boiler = barOf("1");
    expect(boiler.className).toBe("udc-planner-bar");
    expect(Object.keys(boiler.dataset).some((k) => k === "priority")).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it("the drop preview gets them too (ctx.dragging)", async () => {
    const barProps = vi.fn((r: Row, ctx: PlannerBarContext) => ({
      className: "host-box",
      "data-priority": r.title === "Roof" ? "high" : "low",
      "data-dragged": ctx.dragging ? "yes" : "no",
    }));
    const mock = renderPlanner({ planner: { barProps, beforeChange: () => false } });
    await screen.findAllByTestId("planner-bar");
    const release = holdDrag(barOf("2"), () => rowEl("ana"));
    try {
      const preview = await screen.findByTestId("planner-bar-preview");
      expect(preview.dataset.id).toBe("2");
      expect(preview.classList.contains("host-box")).toBe(true);
      expect(preview.dataset.priority).toBe("high");
      expect(preview.dataset.dragged).toBe("yes");
    } finally {
      await act(async () => release());
    }
    // beforeChange answered false: nothing was written.
    expect(mutations(mock)).toHaveLength(0);
  });
});

describe("cardProps: the Day's and the unplaced column's cards", () => {
  it("both get them, told apart by ctx.placement; owned data-* stay the planner's", async () => {
    const cardProps = vi.fn((r: Row, ctx: PlannerCardContext) =>
      hostBox(r, { "data-placement": ctx.placement }),
    );
    renderPlanner({ block: { ...COLUMN_BLOCK, ...DAY_BLOCK }, planner: { cardProps } });
    await screen.findAllByTestId("planner-card");
    const column = screen.getByTestId("planner-unplaced");
    await waitFor(() => expect(within(column).getAllByTestId("planner-card")).toHaveLength(1));
    const roof = cardIn("2");
    expect(roof.dataset.placement).toBe("day");
    expect(roof.dataset.priority).toBe("high");
    expect(roof.classList.contains("udc-planner-card")).toBe(true);
    expect(roof.classList.contains("host-box")).toBe(true);
    expect(roof.dataset.tone).toBe("danger");
    expect(roof.dataset.testid).toBe("planner-card");
    expect(roof.style.pointerEvents).toBe("auto");
    expect(roof.style.color).toBe("rgb(1, 2, 3)");
    const pump = cardIn("9", column);
    expect(pump.dataset.placement).toBe("unplaced");
    expect(pump.classList.contains("host-box")).toBe(true);
    expect(pump.dataset.id).toBe("9");
    expect(warn.mock.calls.some((c) => String(c[0]).includes("cardProps"))).toBe(true);
  });

  it("with renderCardActions they go on the card's frame, the card's box", async () => {
    renderPlanner({
      block: DAY_BLOCK,
      planner: {
        cardProps: (r) => ({ className: "host-box", "data-priority": String(r.title) }),
        renderCardActions: () => <button type="button">Assign</button>,
      },
    });
    await screen.findAllByTestId("planner-card");
    const roof = cardIn("2");
    const frame = roof.parentElement as HTMLElement;
    expect(frame.dataset.testid).toBe("planner-card-frame");
    expect(frame.classList.contains("host-box")).toBe(true);
    expect(frame.dataset.priority).toBe("Roof");
    expect(roof.classList.contains("host-box")).toBe(false);
    expect(roof.dataset.priority).toBeUndefined();
  });

  it("the drop preview gets them too (ctx.dragging)", async () => {
    const cardProps = vi.fn((r: Row, ctx: PlannerCardContext) => ({
      className: "host-box",
      "data-priority": String(r.title),
      "data-dragged": ctx.dragging ? "yes" : "no",
    }));
    const mock = renderPlanner({
      block: DAY_BLOCK,
      planner: { cardProps, beforeChange: () => false },
    });
    await screen.findAllByTestId("planner-card");
    const release = holdDrag(
      cardIn("2"),
      () => rowEl("ana")?.querySelector('[data-testid="planner-day-cell"]') ?? null,
    );
    try {
      const preview = await screen.findByTestId("planner-card-preview");
      expect(preview.dataset.id).toBe("2");
      expect(preview.classList.contains("host-box")).toBe(true);
      expect(preview.dataset.priority).toBe("Roof");
      expect(preview.dataset.dragged).toBe("yes");
    } finally {
      await act(async () => release());
    }
    // beforeChange answered false: nothing was written.
    expect(mutations(mock)).toHaveLength(0);
  });
});

describe("label_days: 0 (L5)", () => {
  // Ana: one bar Wednesday–Thursday, the next from Friday.
  const TOUCHING: Row[] = [
    row("1", 1, { title: "Boiler", from: "2027-03-10", to: "2027-03-11", who: ["ana"] }),
    row("2", 1, { title: "Roof", from: "2027-03-12", to: "2027-03-13", who: ["ana"] }),
  ];
  const cellOf = (id: string) => barOf(id).parentElement as HTMLElement;
  const columnsOf = (cell: HTMLElement) => {
    const m = /^(\d+) \/ span (\d+)$/.exec(cell.style.gridColumn);
    if (!m) throw new Error(`grid column ${cell.style.gridColumn}`);
    return { start: Number(m[1]), end: Number(m[1]) + Number(m[2]) };
  };

  it("a bar ending on day N and one starting on N+1 share a line and do not overlap", async () => {
    renderPlanner({ rows: TOUCHING, block: { label_days: 0 } });
    await waitFor(() => expect(screen.getAllByTestId("planner-bar")).toHaveLength(2));
    expect(rowEl("ana")?.dataset.lines).toBe("1");
    expect(screen.getByTestId("planner-frame").dataset.labelDays).toBe("0");
    const a = cellOf("1");
    const b = cellOf("2");
    expect(a.style.gridRow).toBe(b.style.gridRow);
    // The first cell is the bar's two days, no more: it ends where the second begins.
    expect(columnsOf(a).end - columnsOf(a).start).toBe(2);
    expect(columnsOf(a).end).toBe(columnsOf(b).start);
  });

  it("the default (3) keeps the days after a bar free: the next bar goes on another line", async () => {
    renderPlanner({ rows: TOUCHING });
    await waitFor(() => expect(screen.getAllByTestId("planner-bar")).toHaveLength(2));
    expect(rowEl("ana")?.dataset.lines).toBe("2");
    expect(screen.getByTestId("planner-frame").dataset.labelDays).toBe("3");
  });
});
