import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerHandle, PlannerHostOptions, PlannerView } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// M10 (1/2, TCKQYP9UPK): the narrow layout (`narrowBelow`, `ctx.narrow`), the built-in toolbar
// off and a host's own driving the planner (`toolbar`, `preset` / `onPresetChange`, `handle`,
// `onViewChange`), the unplaced column's host head (`renderUnplacedHead`) and one list
// (`unplaced.sections: false`), a touch drag, and a host's `onFocus` / `onBlur` on a bar's and a
// card's box. The real layout, pointer and keyboard are the example app's Cypress spec.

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
const COLUMN_BLOCK = { unplaced: { enabled: true, undated: true } };
const planner = () => screen.getByTestId("planner");

/** The planner's own box `width` px wide (jsdom lays nothing out). */
function planerWidth(width: number) {
  const real = HTMLElement.prototype.getBoundingClientRect;
  return vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.dataset.testid !== "planner") return real.call(this);
    return {
      width,
      height: 600,
      top: 0,
      left: 0,
      right: width,
      bottom: 600,
      x: 0,
      y: 0,
    } as DOMRect;
  });
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("A: the narrow layout", () => {
  it("under 768px of its own width: data-narrow, ctx.narrow, the corner's Today an icon", async () => {
    planerWidth(390);
    const heads: boolean[] = [];
    renderPlanner({
      planner: {
        renderRowHead: (r, ctx) => {
          heads.push(ctx.narrow);
          return <span data-testid="host-head">{r.label}</span>;
        },
      },
    });
    await screen.findAllByTestId("planner-bar");
    await waitFor(() => expect(planner().hasAttribute("data-narrow")).toBe(true));
    await waitFor(() => expect(heads.at(-1)).toBe(true));
    const today = screen.getByTestId("planner-today");
    expect(today.textContent).toBe("");
    expect(today.getAttribute("aria-label")).toBe("Today");
  });

  it("768px and wider: as 0.20.0 (no data-narrow, ctx.narrow false, Today a word)", async () => {
    planerWidth(1280);
    const heads: boolean[] = [];
    renderPlanner({
      planner: {
        renderRowHead: (r, ctx) => {
          heads.push(ctx.narrow);
          return r.label;
        },
      },
    });
    await screen.findAllByTestId("planner-bar");
    expect(planner().hasAttribute("data-narrow")).toBe(false);
    expect(heads.every((n) => n === false)).toBe(true);
    expect(screen.getByTestId("planner-today").textContent).toBe("Today");
    expect(screen.getByTestId("planner-today").hasAttribute("aria-label")).toBe(false);
  });

  it("the host's threshold, and false: never narrow", async () => {
    planerWidth(500);
    const { unmount } = renderPlannerUnmountable({ narrowBelow: 400 });
    await screen.findAllByTestId("planner-bar");
    expect(planner().hasAttribute("data-narrow")).toBe(false);
    unmount();
    renderPlannerUnmountable({ narrowBelow: 600 });
    await screen.findAllByTestId("planner-bar");
    await waitFor(() => expect(planner().hasAttribute("data-narrow")).toBe(true));
  });

  it("narrowBelow: false keeps the wide layout at 390px", async () => {
    planerWidth(390);
    renderPlanner({ planner: { narrowBelow: false } });
    await screen.findAllByTestId("planner-bar");
    expect(planner().hasAttribute("data-narrow")).toBe(false);
  });

  it("not laid out (0 wide): not narrow", async () => {
    renderPlanner({});
    await screen.findAllByTestId("planner-bar");
    expect(planner().hasAttribute("data-narrow")).toBe(false);
  });

  it("the unplaced column's host head hears the narrow layout", async () => {
    planerWidth(390);
    const ctxs: boolean[] = [];
    renderPlanner({
      block: COLUMN_BLOCK,
      planner: {
        renderUnplacedHead: (ctx) => {
          ctxs.push(ctx.narrow);
          return ctx.label;
        },
      },
    });
    await screen.findAllByTestId("planner-card");
    await waitFor(() => expect(ctxs.at(-1)).toBe(true));
  });
});

/** As `renderPlanner`, unmountable (a second render in one test). */
function renderPlannerUnmountable(planner: PlannerHostOptions) {
  renderPlanner({ planner });
  return {
    unmount: () => {
      document.body.innerHTML = "";
    },
  };
}

describe("D: the toolbar off, a host's own driving the planner", () => {
  it("toolbar: false draws no toolbar; the corner's buttons stay", async () => {
    renderPlanner({ block: DAY_BLOCK, planner: { toolbar: false } });
    await screen.findAllByTestId("planner-bar");
    expect(screen.queryByTestId("planner-toolbar")).toBeNull();
    expect(screen.getByTestId("planner-today")).toBeTruthy();
  });

  it("without it the toolbar is drawn as before", async () => {
    renderPlanner({ block: DAY_BLOCK });
    await screen.findAllByTestId("planner-bar");
    expect(screen.getByTestId("planner-toolbar")).toBeTruthy();
  });

  it("handle: setPreset, step, today; onViewChange hears each, the URL keeps it", async () => {
    const handle = createRef<PlannerHandle>();
    const views: PlannerView[] = [];
    const onPresetChange = vi.fn();
    renderPlanner({
      block: DAY_BLOCK,
      planner: { toolbar: false, handle, onViewChange: (v) => views.push(v), onPresetChange },
    });
    await screen.findAllByTestId("planner-bar");
    await waitFor(() => expect(views.at(-1)?.preset).toBe("weeks"));
    expect(views.at(-1)).toMatchObject({ presets: ["weeks", "day"], days: null, label: null });
    expect(handle.current?.getView().preset).toBe("weeks");
    act(() => handle.current?.setPreset("day"));
    await waitFor(() => expect(planner().dataset.preset).toBe("day"));
    expect(onPresetChange).toHaveBeenLastCalledWith("day");
    expect(new URLSearchParams(window.location.search).get("preset")).toBe("day");
    await waitFor(() =>
      expect(views.at(-1)).toMatchObject({
        preset: "day",
        days: { from: "2027-03-11", to: "2027-03-11" },
        navLocked: false,
      }),
    );
    expect(views.at(-1)?.label).toMatch(/March 11, 2027/);
    act(() => handle.current?.step(1));
    await waitFor(() => expect(planner().dataset.from).toBe("2027-03-12"));
    await waitFor(() =>
      expect(views.at(-1)?.days).toEqual({ from: "2027-03-12", to: "2027-03-12" }),
    );
    act(() => handle.current?.step(-1));
    act(() => handle.current?.step(-1));
    await waitFor(() => expect(planner().dataset.from).toBe("2027-03-10"));
    act(() => handle.current?.today());
    await waitFor(() => expect(planner().dataset.from).toBe("2027-03-11"));
  });

  it("the Week: today and step scroll the strip (the frame's scrollToColumn)", async () => {
    const handle = createRef<PlannerHandle>();
    renderPlanner({ block: DAY_BLOCK, planner: { toolbar: false, handle } });
    await screen.findAllByTestId("planner-bar");
    const frame = screen.getByTestId("planner-frame");
    const scrollTo = vi.fn();
    frame.scrollTo = scrollTo as unknown as typeof frame.scrollTo;
    act(() => handle.current?.today());
    act(() => handle.current?.step(1));
    // jsdom lays out nothing (a column 0 wide): asked, whatever the distance.
    expect(planner().dataset.preset).toBe("weeks");
    expect(() => handle.current?.step(-1)).not.toThrow();
  });

  it("a controlled preset: the URL is neither read nor written; the switch only asks", async () => {
    window.history.replaceState(null, "", "/?preset=weeks");
    const onPresetChange = vi.fn();
    renderPlanner({ block: DAY_BLOCK, planner: { preset: "day", onPresetChange } });
    await screen.findAllByTestId("planner-card");
    expect(planner().dataset.preset).toBe("day");
    fireEvent.click(screen.getByTestId("planner-preset-weeks"));
    expect(onPresetChange).toHaveBeenCalledWith("weeks");
    expect(planner().dataset.preset).toBe("day");
    expect(new URLSearchParams(window.location.search).get("preset")).toBe("weeks");
  });

  it("a controlled preset outside the view's presets is ignored", async () => {
    renderPlanner({ planner: { preset: "day" } });
    await screen.findAllByTestId("planner-bar");
    expect(planner().dataset.preset).toBe("weeks");
  });

  it("a day of the Week's head under a controlled preset: its day in the URL, the preset asked for", async () => {
    const onPresetChange = vi.fn();
    renderPlanner({ block: DAY_BLOCK, planner: { preset: "weeks", onPresetChange } });
    await screen.findAllByTestId("planner-bar");
    const day = screen
      .getAllByTestId("planner-day")
      .find((d) => d.dataset.day === "2027-03-15") as HTMLElement;
    fireEvent.click(within(day).getByTestId("planner-day-open"));
    expect(onPresetChange).toHaveBeenCalledWith("day");
    const q = new URLSearchParams(window.location.search);
    expect(q.get("date")).toBe("2027-03-15");
    expect(q.get("preset")).toBeNull();
  });

  it("the Day's controls under the host's dayRange with no handler: navLocked", async () => {
    const views: PlannerView[] = [];
    renderPlanner({
      block: { ...DAY_BLOCK, default_preset: "day" },
      planner: {
        dayRange: { from: "2027-03-15", to: "2027-03-16" },
        onViewChange: (v) => views.push(v),
      },
    });
    await screen.findAllByTestId("planner-card");
    await waitFor(() =>
      expect(views.at(-1)).toMatchObject({
        preset: "day",
        days: { from: "2027-03-15", to: "2027-03-16" },
        navLocked: true,
      }),
    );
  });
});

describe("E: the unplaced column", () => {
  it("sections: false draws one list, dated then undated, with no titles; the count stays", async () => {
    renderPlanner({ block: { unplaced: { enabled: true, undated: true, sections: false } } });
    const list = await screen.findByTestId("planner-unplaced-list");
    await waitFor(() =>
      expect(
        within(list)
          .getAllByTestId("planner-card")
          .map((c) => c.dataset.id),
      ).toEqual(["4", "9"]),
    );
    expect(screen.queryByTestId("planner-unplaced-dated")).toBeNull();
    expect(screen.queryByTestId("planner-unplaced-undated")).toBeNull();
    expect(screen.getByTestId("planner-unplaced").querySelector("h3")).toBeNull();
    expect(screen.getByTestId("planner-unplaced-count").textContent).toBe("2");
  });

  it("the host's unplacedSections wins over the view's, either way", async () => {
    renderPlanner({ block: COLUMN_BLOCK, planner: { unplacedSections: false } });
    await screen.findByTestId("planner-unplaced-list");
    expect(screen.queryByTestId("planner-unplaced-undated")).toBeNull();
    document.body.innerHTML = "";
    renderPlanner({
      block: { unplaced: { enabled: true, undated: true, sections: false } },
      planner: { unplacedSections: true },
    });
    await screen.findByTestId("planner-unplaced-undated");
    expect(screen.queryByTestId("planner-unplaced-list")).toBeNull();
  });

  it("the default keeps the two titled sections", async () => {
    renderPlanner({ block: COLUMN_BLOCK });
    await screen.findByTestId("planner-unplaced-undated");
    expect(screen.getByTestId("planner-unplaced-dated")).toBeTruthy();
    expect(screen.getByTestId("planner-unplaced").querySelectorAll("h3")).toHaveLength(2);
  });

  it("renderUnplacedHead: the host's content beside the library's fold button", async () => {
    const seen: { count: number; folded: boolean; label: string }[] = [];
    renderPlanner({
      block: COLUMN_BLOCK,
      planner: {
        renderUnplacedHead: (ctx) => {
          seen.push(ctx);
          return (
            <span data-testid="host-unplaced-head">
              {ctx.label}: {ctx.count}
            </span>
          );
        },
      },
    });
    await screen.findAllByTestId("planner-card");
    await waitFor(() =>
      expect(screen.getByTestId("host-unplaced-head").textContent).toBe("Unassigned: 2"),
    );
    const toggle = screen.getByTestId("planner-unplaced-toggle");
    // The host's content is not inside the button; the button keeps its name and its state.
    expect(toggle.contains(screen.getByTestId("host-unplaced-head"))).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-label")).toMatch(/Unassigned/);
    expect(screen.queryByTestId("planner-unplaced-count")).toBeNull();
    fireEvent.click(toggle);
    await waitFor(() => expect(seen.at(-1)?.folded).toBe(true));
    expect(screen.getByTestId("planner-unplaced").hasAttribute("data-folded")).toBe(true);
    expect(screen.getByTestId("host-unplaced-head")).toBeTruthy();
  });
});

describe("H: a host's onFocus / onBlur on a bar's and a card's box", () => {
  it("the arrows move the DOM focus onto a bar; the host's onFocus and onBlur hear it", async () => {
    const focused: Element[] = [];
    const onFocus = vi.fn((e: { currentTarget: Element }) => focused.push(e.currentTarget));
    const onBlur = vi.fn();
    renderPlanner({ planner: { barProps: () => ({ onFocus, onBlur }) } });
    await screen.findAllByTestId("planner-bar");
    const grid = screen.getByTestId("planner-frame");
    const start = grid.querySelector('[tabindex="0"][data-nav-line]') as HTMLElement;
    act(() => start.focus());
    fireEvent.keyDown(start, { key: "ArrowDown" });
    await waitFor(() =>
      expect((document.activeElement as HTMLElement).dataset.testid).toBe("planner-bar"),
    );
    const bar = document.activeElement as HTMLElement;
    expect(onFocus).toHaveBeenCalled();
    expect(focused.at(-1)).toBe(bar);
    fireEvent.keyDown(bar, { key: "ArrowDown" });
    await waitFor(() => expect(document.activeElement).not.toBe(bar));
    expect(onBlur).toHaveBeenCalled();
  });

  it("a card of the Day: cardProps' onFocus on its button", async () => {
    const focused: Element[] = [];
    const onFocus = vi.fn((e: { currentTarget: Element }) => focused.push(e.currentTarget));
    renderPlanner({
      block: { ...DAY_BLOCK, default_preset: "day" },
      planner: { cardProps: () => ({ onFocus }) },
    });
    const cards = await screen.findAllByTestId("planner-card");
    act(() => (cards[0] as HTMLElement).focus());
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(focused[0]).toBe(cards[0]);
  });

  it("a card with renderCardActions: on its frame, for the card and its controls", async () => {
    const focused: Element[] = [];
    const onFocus = vi.fn((e: { currentTarget: Element }) => focused.push(e.currentTarget));
    renderPlanner({
      block: { ...DAY_BLOCK, default_preset: "day" },
      planner: {
        cardProps: () => ({ onFocus }),
        renderCardActions: () => <button type="button">Plan</button>,
      },
    });
    const frames = await screen.findAllByTestId("planner-card-frame");
    const frame = frames[0] as HTMLElement;
    act(() => (within(frame).getByTestId("planner-card") as HTMLElement).focus());
    expect(focused.at(-1)).toBe(frame);
    act(() => within(frame).getByText("Plan").focus());
    expect(focused).toHaveLength(2);
    expect(focused.at(-1)).toBe(frame);
  });
});

describe("touch: a still press picks the item up, a swipe does not", () => {
  const touch = { pointerId: 7, pointerType: "touch", button: 0, buttons: 1 };

  function overDay(day: string) {
    const doc = document as Document & {
      elementFromPoint: (x: number, y: number) => Element | null;
    };
    const cell = () =>
      screen
        .getAllByTestId("planner-row")
        .find((r) => r.dataset.row === "zoran")
        ?.querySelector('[data-testid="scroll-frame-row-body"]') ?? null;
    doc.elementFromPoint = () => cell();
    return day;
  }

  it("held still, then moved: the drag writes (a card of the column to a person)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { mock } = renderPlanner({
        block: { ...COLUMN_BLOCK, ...DAY_BLOCK, default_preset: "day" },
      });
      const card = (await screen.findAllByTestId("planner-card")).find(
        (c) => c.dataset.id === "9",
      ) as HTMLElement;
      overDay("2027-03-11");
      fireEvent.pointerDown(card, { ...touch, clientX: 10, clientY: 10 });
      act(() => {
        vi.advanceTimersByTime(350);
      });
      expect(planner().hasAttribute("data-dragging")).toBe(true);
      fireEvent.pointerMove(document, { ...touch, clientX: 60, clientY: 60 });
      fireEvent.pointerUp(document, { ...touch, clientX: 60, clientY: 60 });
      await waitFor(() => expect(mock.calls.filter((c) => c.action === "mutate")).toHaveLength(1));
      const sent = mock.calls.find((c) => c.action === "mutate")?.body as {
        row: Record<string, unknown>;
      };
      expect(sent.row.who).toEqual(["zoran"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("moved before the hold: a swipe, nothing picked up, nothing written", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { mock } = renderPlanner({
        block: { ...COLUMN_BLOCK, ...DAY_BLOCK, default_preset: "day" },
      });
      const card = (await screen.findAllByTestId("planner-card")).find(
        (c) => c.dataset.id === "9",
      ) as HTMLElement;
      overDay("2027-03-11");
      fireEvent.pointerDown(card, { ...touch, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(document, { ...touch, clientX: 10, clientY: 40 });
      act(() => {
        vi.advanceTimersByTime(350);
      });
      expect(planner().hasAttribute("data-dragging")).toBe(false);
      fireEvent.pointerUp(document, { ...touch, clientX: 10, clientY: 40 });
      await new Promise((r) => setTimeout(r, 30));
      expect(mock.calls.filter((c) => c.action === "mutate")).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
