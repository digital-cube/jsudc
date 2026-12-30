import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { dockKeyMove, dockLimits } from "../src/planner/dock";
import type { PlannerDockContext, PlannerDockOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// TCKKJ75MTF (R1): `planner.dock`, the host's panel under the grid. jsdom lays nothing out, so
// the boxes' heights are given here; the real pointer and the layout are the example app's
// Cypress spec (planner-dock.cy.ts).

const describeJobs: DescribeResponse = {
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
  schema: SchemaDocSchema.parse({
    version: "v1",
    fields: {
      title: { type: "string", required: true },
      from: { type: "date" },
      who: { type: "string_array" },
    },
  }),
  view: ViewConfigSchema.parse({
    available_renderers: ["planner"],
    default_renderer: "planner",
    planner_options: {
      start_field: "from",
      row_field: "who",
      title_field: "title",
      weeks: 4,
      weeks_before: 1,
    },
  }),
  filterable: { fields: [] },
  source_kind: "postgres_jsonb",
};

const ROWS: Row[] = [
  row("1", 1, { title: "Boiler", from: "2027-03-10", who: ["ana"] }),
  row("2", 1, { title: "Roof", from: "2027-03-11", who: ["zoran"] }),
];
// Thursday 2027-03-11, noon UTC.
const NOW = Date.UTC(2027, 2, 11, 12);

const SIZE_KEY = "udc:planner:dock-size:jobs";
const FOLD_KEY = "udc:planner:dock-folded:jobs";

// --- the layout: a planner `room` px tall for the grid and the dock, `width` wide ------------
let room = 1000;
let width = 1200;
/** The planner's box has a height of its own (the probe's percentage resolves). */
let bounded = true;
/** The strip a folded dock draws. */
const STRIP = 36;

const dockPx = (el: HTMLElement): number => {
  if (el.hasAttribute("data-folded")) return STRIP;
  const m = /^0 1 ([\d.]+)px$/.exec(el.style.flex);
  return m ? Number(m[1]) : 0;
};
beforeEach(() => {
  room = 1000;
  width = 1200;
  bounded = true;
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    let height = 0;
    if (this.classList.contains("udc-planner-dock")) height = dockPx(this);
    else if (this.classList.contains("udc-planner-layout")) {
      const dock = this.parentElement?.querySelector<HTMLElement>(":scope > .udc-planner-dock");
      height = room - (dock ? dockPx(dock) : 0);
    } else if (this.classList.contains("udc-planner-dock-probe")) height = bounded ? 1 : 0;
    const w = this.closest("[data-inner]") ? 500 : width;
    return DOMRect.fromRect({ x: 0, y: 0, width: w, height });
  });
});
afterEach(() => vi.restoreAllMocks());

const strip = (ctx: PlannerDockContext) => (
  <div data-testid="content" data-folded={String(ctx.folded)} data-narrow={String(ctx.narrow)}>
    <button type="button">Tab</button>
  </div>
);

function props(dock: PlannerDockOptions | undefined): RendererProps {
  return {
    collection: "jobs",
    describe: describeJobs,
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
    planner: dock ? { dock } : {},
  };
}

function Providers({ children }: { children: React.ReactNode }) {
  const [parts] = useState(() => {
    const mock = mockUdcFetch({ list: () => ({ ok: listOf(ROWS) }) });
    return {
      client: new UdcClient({ httpUrl: "http://api", fetch: mock.fetch }),
      query: createUdcQueryClient(),
    };
  });
  return (
    <UdcI18nProvider>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={parts.client} renderers={RENDERERS}>
            <QueryClientProvider client={parts.query}>
              <TooltipProvider>
                <Toaster>{children}</Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>
  );
}

function renderDock(dock: Partial<PlannerDockOptions> | undefined) {
  const full = (d: Partial<PlannerDockOptions> | undefined) =>
    d ? { render: strip, ...d } : undefined;
  const ui = (d: Partial<PlannerDockOptions> | undefined) => (
    <Providers>
      <PlannerRenderer {...props(full(d))} />
    </Providers>
  );
  const view = render(ui(dock));
  return { ...view, update: (d: Partial<PlannerDockOptions> | undefined) => view.rerender(ui(d)) };
}

const handle = () => screen.getByTestId("planner-dock-handle");
const box = () => screen.getByTestId("planner-dock");
const now = () => handle().getAttribute("aria-valuenow");
const isFolded = () => screen.getByTestId("content").dataset.folded === "true";
const press = (key: string) => fireEvent.keyDown(handle(), { key });

/** Press at `y` 0 and move the pointer up by each of `ups` px in turn. */
function dragUp(ups: number[], release = true) {
  fireEvent.pointerDown(handle(), { button: 0, pointerId: 1, clientY: 0 });
  for (const up of ups) fireEvent.pointerMove(handle(), { pointerId: 1, clientY: -up });
  if (release) fireEvent.pointerUp(handle(), { pointerId: 1, clientY: -(ups.at(-1) ?? 0) });
}

describe("planner.dock", () => {
  it("draws nothing without the option", () => {
    renderDock(undefined);
    expect(screen.queryByTestId("planner-dock")).toBeNull();
    expect(screen.queryByTestId("planner-dock-handle")).toBeNull();
    expect(screen.getByTestId("planner")).not.toHaveAttribute("data-dock");
  });

  it("draws the handle and the host's content under the grid, outside the scroll frame", () => {
    renderDock({});
    const planner = screen.getByTestId("planner");
    const kids = [...planner.children];
    expect(kids.indexOf(handle())).toBeGreaterThan(-1);
    expect(kids.indexOf(box())).toBe(kids.indexOf(handle()) + 1);
    expect(kids[kids.indexOf(handle()) - 1]).toHaveClass("udc-planner-layout");
    expect(screen.getByTestId("planner-frame")).not.toContainElement(box());
    expect(screen.getByTestId("content").dataset).toMatchObject({
      folded: "false",
      narrow: "false",
    });
    // The library's default: 40% of what the two share.
    expect(box().style.flex).toBe("0 1 400px");
  });

  it("keeps the grid mounted when the dock comes and goes", () => {
    const { update } = renderDock(undefined);
    const frame = screen.getByTestId("planner-frame");
    update({});
    expect(screen.getByTestId("planner-frame")).toBe(frame);
    expect(box()).toBeInTheDocument();
    update(undefined);
    expect(screen.getByTestId("planner-frame")).toBe(frame);
  });

  it("is a named, focusable horizontal separator with the share in percent", () => {
    renderDock({ defaultSize: 0.3 });
    const el = screen.getByRole("separator", { name: "Resize the panel under the planner" });
    expect(el).toBe(handle());
    expect(el).toHaveAttribute("aria-orientation", "horizontal");
    expect(el).toHaveAttribute("tabindex", "0");
    expect(el).toHaveAttribute("aria-valuenow", "30");
    expect(el).toHaveAttribute("aria-valuemin", "0");
    // The grid keeps 224 of the 1000px.
    expect(el).toHaveAttribute("aria-valuemax", "78");
    expect(el).toHaveAttribute("aria-controls", box().id);
  });

  it("moves by 5% with the arrows, to the most room with Home, folds with End", () => {
    const onSizeChange = vi.fn();
    const onFoldedChange = vi.fn();
    renderDock({ defaultSize: 0.4, minGrid: 200, onSizeChange, onFoldedChange });
    press("ArrowUp");
    expect(onSizeChange).toHaveBeenLastCalledWith(0.45);
    expect(now()).toBe("45");
    press("ArrowDown");
    press("ArrowDown");
    expect(now()).toBe("35");
    press("Home");
    expect(onSizeChange).toHaveBeenLastCalledWith(0.8);
    expect(box().style.flex).toBe("0 1 800px");
    // At the most: nothing more to ask for.
    const calls = onSizeChange.mock.calls.length;
    press("ArrowUp");
    press("Home");
    expect(onSizeChange).toHaveBeenCalledTimes(calls);
    press("End");
    expect(onFoldedChange).toHaveBeenLastCalledWith(true);
    expect(now()).toBe("0");
    expect(isFolded()).toBe(true);
    // Opened again: its last open size.
    press("ArrowUp");
    expect(onFoldedChange).toHaveBeenLastCalledWith(false);
    expect(now()).toBe("80");
  });

  it("opens a folded dock at its last size with Home, then gives it the most room", () => {
    renderDock({ defaultSize: 0.4, minGrid: 200 });
    press("End");
    press("Home");
    expect(now()).toBe("40");
    press("Home");
    expect(now()).toBe("80");
  });

  it("leaves other keys and modified ones to the page", () => {
    renderDock({});
    expect(fireEvent.keyDown(handle(), { key: "ArrowLeft" })).toBe(true);
    expect(fireEvent.keyDown(handle(), { key: "ArrowUp", ctrlKey: true })).toBe(true);
    expect(now()).toBe("40");
    // Its own are not the page's (no scroll), even with nothing to change.
    expect(fireEvent.keyDown(handle(), { key: "ArrowUp" })).toBe(false);
  });

  it("follows a drag of the handle and stops at minGrid", () => {
    renderDock({ minGrid: 300 });
    dragUp([100]);
    expect(now()).toBe("50");
    dragUp([-150]);
    expect(now()).toBe("35");
    dragUp([900]);
    expect(box().style.flex).toBe("0 1 700px");
    // A press that hardly moves is not a drag.
    dragUp([2]);
    expect(now()).toBe("70");
  });

  it("folds under minSize, still drawn, and goes back to the size the drag began from", () => {
    const onSizeChange = vi.fn();
    const onFoldedChange = vi.fn();
    renderDock({ minSize: 100, onSizeChange, onFoldedChange });
    dragUp([-100, -290, -310]);
    expect(onFoldedChange.mock.calls).toEqual([[true]]);
    expect(isFolded()).toBe(true);
    expect(box()).toHaveAttribute("data-folded");
    expect(box()).toHaveStyle({ maxHeight: "100px" });
    expect(handle()).toBeInTheDocument();
    expect(onSizeChange).toHaveBeenLastCalledWith(0.4);
    // Dragged up (from its 36px strip) by less than minSize it stays; past it, it opens at 40%.
    dragUp([50]);
    expect(isFolded()).toBe(true);
    dragUp([70, 120]);
    expect(isFolded()).toBe(false);
    expect(now()).toBe("40");
  });

  it("follows the pointer from where it reaches a dock opened by the drag", () => {
    renderDock({ folded: undefined });
    press("End");
    dragUp([100, 500, 200], false);
    // 36px of strip + 500 passed the 400px it opened at; then it follows back down.
    expect(box().style.flex).toBe("0 1 236px");
  });

  it("puts defaultSize back on a double click, opening a folded dock", () => {
    renderDock({ defaultSize: 0.3 });
    press("ArrowUp");
    fireEvent.doubleClick(handle());
    expect(now()).toBe("30");
    press("ArrowUp");
    press("End");
    fireEvent.doubleClick(handle());
    expect(isFolded()).toBe(false);
    expect(now()).toBe("30");
  });

  it("keeps the size and the fold per collection, uncontrolled", () => {
    const first = renderDock({});
    press("ArrowUp");
    press("End");
    expect(localStorage.getItem(SIZE_KEY)).toBe("0.45");
    expect(localStorage.getItem(FOLD_KEY)).toBe("1");
    first.unmount();
    renderDock({ defaultSize: 0.2 });
    expect(isFolded()).toBe(true);
    press("ArrowUp");
    expect(now()).toBe("45");
    expect(localStorage.getItem(FOLD_KEY)).toBe("0");
  });

  it("starts from defaultSize when what is stored is no share", () => {
    localStorage.setItem(SIZE_KEY, "tall");
    renderDock({ defaultSize: 0.25 });
    expect(now()).toBe("25");
  });

  it("controlled, stores nothing and waits for the host", () => {
    localStorage.setItem(SIZE_KEY, "0.7");
    localStorage.setItem(FOLD_KEY, "1");
    const onSizeChange = vi.fn();
    const onFoldedChange = vi.fn();
    const base = { onSizeChange, onFoldedChange };
    const { update } = renderDock({ ...base, size: 0.4, folded: false });
    expect(now()).toBe("40");
    press("ArrowUp");
    expect(onSizeChange).toHaveBeenLastCalledWith(0.45);
    expect(now()).toBe("40");
    press("End");
    expect(onFoldedChange).toHaveBeenLastCalledWith(true);
    expect(isFolded()).toBe(false);
    expect(localStorage.getItem(SIZE_KEY)).toBe("0.7");
    expect(localStorage.getItem(FOLD_KEY)).toBe("1");
    update({ ...base, size: 0.45, folded: true });
    expect(isFolded()).toBe(true);
    update({ ...base, size: 0.45, folded: false });
    expect(now()).toBe("45");
  });

  it("draws a controlled size within the limits without asking for another", () => {
    const onSizeChange = vi.fn();
    const { update } = renderDock({ size: 0.95, onSizeChange });
    expect(box().style.flex).toBe("0 1 776px");
    update({ size: 0.01, onSizeChange });
    expect(box().style.flex).toBe("0 1 88px");
    expect(onSizeChange).not.toHaveBeenCalled();
  });

  it("is folded while the planner is too short for both, and asks for nothing", () => {
    room = 300;
    const onFoldedChange = vi.fn();
    const onSizeChange = vi.fn();
    renderDock({ onFoldedChange, onSizeChange });
    expect(isFolded()).toBe(true);
    expect(handle()).toHaveAttribute("aria-valuemax", "0");
    press("ArrowUp");
    press("Home");
    dragUp([200]);
    fireEvent.doubleClick(handle());
    expect(isFolded()).toBe(true);
    expect(onFoldedChange).not.toHaveBeenCalled();
    expect(onSizeChange).not.toHaveBeenCalled();
  });

  it("narrow: no handle, the dock at its height and open, whatever is folded", () => {
    width = 500;
    localStorage.setItem(FOLD_KEY, "1");
    renderDock({});
    expect(screen.getByTestId("planner")).toHaveAttribute("data-narrow");
    expect(screen.queryByTestId("planner-dock-handle")).toBeNull();
    expect(screen.getByTestId("content").dataset).toMatchObject({
      folded: "false",
      narrow: "true",
    });
    expect(box()).toHaveAttribute("data-mode", "narrow");
    expect(box().style.flex).toBe("");
  });

  it("without a height to share: no handle, the dock at its content's height", () => {
    bounded = false;
    renderDock({});
    expect(screen.queryByTestId("planner-dock-handle")).toBeNull();
    expect(box()).toHaveAttribute("data-mode", "content");
    expect(box().style.flex).toBe("");
    expect(isFolded()).toBe(false);
  });

  it("leaves the grid's tab stop and arrows alone for what happens in the dock", async () => {
    renderDock({});
    await screen.findAllByTestId("planner-bar");
    const frame = screen.getByTestId("planner-frame");
    const stops = () => [...frame.querySelectorAll('[tabindex="0"]')];
    const before = stops();
    expect(before).toHaveLength(1);
    const tab = within(box()).getByRole("button", { name: "Tab" });
    act(() => tab.focus());
    expect(fireEvent.keyDown(tab, { key: "ArrowDown" })).toBe(true);
    expect(tab).toHaveFocus();
    expect(stops()).toEqual(before);
    act(() => handle().focus());
    press("ArrowUp");
    expect(handle()).toHaveFocus();
    expect(stops()).toEqual(before);
  });

  it("a planner in the dock is narrow by its own box", () => {
    renderDock({
      render: () => (
        <div data-inner="">
          <PlannerRenderer {...props(undefined)} />
        </div>
      ),
    });
    const [outer, inner] = screen.getAllByTestId("planner");
    expect(outer).not.toHaveAttribute("data-narrow");
    expect(inner).toHaveAttribute("data-narrow");
  });
});

describe("the dock's limits", () => {
  it("folds on an arrow down that would go under minSize", () => {
    const l = dockLimits({ minSize: 100, minGrid: 200 }, 1000);
    expect(dockKeyMove("ArrowDown", { size: 0.15, folded: false }, l)).toEqual({ size: 0.1 });
    expect(dockKeyMove("ArrowDown", { size: 0.14, folded: false }, l)).toEqual({ folded: true });
    expect(dockKeyMove("ArrowDown", { size: 0.14, folded: true }, l)).toEqual({});
  });
  it("reads a limit that is no length as the default", () => {
    expect(dockLimits({ minSize: Number.NaN, minGrid: -1 }, 1000)).toMatchObject({
      minPx: 88,
      maxPx: 776,
    });
  });
});
