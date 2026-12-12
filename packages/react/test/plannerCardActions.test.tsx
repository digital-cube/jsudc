import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerCardContext, PlannerHostOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// renderCardActions (TCKKPHRCTE) in a DOM: the host's controls inside the card's frame but
// outside its button, for the Day's and the unplaced column's cards; a press there drags nothing
// and a click opens nothing; the roving focus keeps one tab stop, the card's controls after it.
// The real pointer and the real Tab keys are the example app's Cypress spec.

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

/** A host control that adds another one once clicked. */
function Later() {
  const [more, setMore] = useState(false);
  return (
    <>
      <button type="button" data-testid="host-more" onClick={() => setMore(true)}>
        More
      </button>
      {more ? (
        <a href="#x" data-testid="host-link">
          Open the job
        </a>
      ) : null}
    </>
  );
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  window.history.replaceState(null, "", "/");
});

/** The card of item `id` in `scope` (the grid by default). */
const cardOf = (id: string, scope: HTMLElement = screen.getByTestId("planner-frame")) => {
  const c = within(scope)
    .getAllByTestId("planner-card")
    .find((x) => x.dataset.id === id);
  if (!c) throw new Error(`no card ${id}`);
  return c;
};
/** The host controls drawn for item `id` (its card's frame's). */
const actionsOf = (id: string, scope?: HTMLElement) =>
  cardOf(id, scope).parentElement?.querySelector<HTMLElement>(
    '[data-testid="planner-card-actions"]',
  ) ?? null;
const assignOf = (id: string, scope?: HTMLElement) =>
  actionsOf(id, scope)?.querySelector<HTMLElement>("button") ?? null;

/** The host's "Assign" button, counting its clicks. */
function hostActions(onAssign = vi.fn()) {
  const renderCardActions = vi.fn((r: Row, ctx: PlannerCardContext) => (
    <button type="button" data-testid="host-assign" onClick={() => onAssign(r.__meta.id, ctx)}>
      Assign
    </button>
  ));
  return { renderCardActions, onAssign };
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("renderCardActions: where the controls are drawn", () => {
  it("inside the card's frame, outside its button, a group named by the card's title", async () => {
    const { renderCardActions } = hostActions();
    renderPlanner({ block: DAY_BLOCK, planner: { renderCardActions } });
    await screen.findAllByTestId("planner-card");
    const boiler = cardOf("1");
    const actions = actionsOf("1") as HTMLElement;
    expect(actions).not.toBeNull();
    expect(boiler.contains(actions)).toBe(false);
    expect(boiler.querySelector("button")).toBeNull();
    // The frame holds both and carries the card's look.
    const frame = boiler.parentElement as HTMLElement;
    expect(frame.dataset.testid).toBe("planner-card-frame");
    expect(frame.contains(actions)).toBe(true);
    expect(frame.className).toContain("udc-planner-bar");
    expect(frame.dataset.tone).toBe(boiler.dataset.tone);
    expect(frame.parentElement?.dataset.cardActions).toBe("true");
    // Below the card's content.
    expect(boiler.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(actions.getAttribute("role")).toBe("group");
    expect(actions.getAttribute("aria-label")).toBe("Boiler");
    expect(within(actions).getByRole("button", { name: "Assign" })).toBeTruthy();
  });

  it("Day cards and the unplaced column's, told apart by ctx.placement and ctx.day", async () => {
    const { renderCardActions } = hostActions();
    renderPlanner({ block: { ...COLUMN_BLOCK, ...DAY_BLOCK }, planner: { renderCardActions } });
    await screen.findAllByTestId("planner-card");
    const column = screen.getByTestId("planner-unplaced");
    await waitFor(() => expect(assignOf("9", column)).not.toBeNull());
    const ctxOf = (id: string) =>
      renderCardActions.mock.calls.filter(([r]) => r.__meta.id === id).at(-1)?.[1];
    expect(ctxOf("1")).toMatchObject({
      placement: "day",
      title: "Boiler",
      day: { day: "2027-03-11", index: 2, of: 3 },
      dragging: false,
      pending: false,
    });
    expect(ctxOf("1")?.plannerRow?.key).toBe("ana");
    expect(ctxOf("9")).toMatchObject({ placement: "unplaced", day: null, plannerRow: null });
    expect(actionsOf("9", column)?.getAttribute("aria-label")).toBe("Pump");
  });

  it("not for the Week's bars", async () => {
    const { renderCardActions } = hostActions();
    renderPlanner({ planner: { renderCardActions } });
    await screen.findAllByTestId("planner-bar");
    expect(renderCardActions).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId("planner-card-actions")).toHaveLength(0);
  });

  it("nothing returned, or no option: the card is drawn as without it (0.16.0's DOM)", async () => {
    const snap = async (planner?: PlannerHostOptions) => {
      renderPlanner({ block: { ...COLUMN_BLOCK, ...DAY_BLOCK }, ...(planner ? { planner } : {}) });
      await screen.findAllByTestId("planner-card");
      await waitFor(() =>
        expect(
          within(screen.getByTestId("planner-unplaced")).queryAllByTestId("planner-card"),
        ).toHaveLength(1),
      );
      const html = screen
        .getAllByTestId("planner-card")
        // React's generated ids (the menu's trigger) differ between two mounts.
        .map((c) => (c.parentElement as HTMLElement).outerHTML.replace(/_r_\w+_/g, "_r_"));
      cleanup();
      return html;
    };
    const plain = await snap();
    const answers = [null, undefined, false] as const;
    let i = 0;
    const none = await snap({
      renderCardActions: () => answers[i++ % answers.length],
    });
    expect(i).toBeGreaterThanOrEqual(4);
    expect(none).toEqual(plain);
    expect(plain.join("")).not.toContain("planner-card-actions");
    expect(plain.join("")).not.toContain("planner-card-frame");
  });

  it("only the cards it answers for get a container", async () => {
    renderPlanner({
      block: DAY_BLOCK,
      planner: {
        renderCardActions: (r) =>
          r.__meta.id === "2" ? <button type="button">Plan</button> : null,
      },
    });
    await screen.findAllByTestId("planner-card");
    expect(screen.getAllByTestId("planner-card-actions")).toHaveLength(1);
    expect(actionsOf("2")).not.toBeNull();
    expect(actionsOf("1")).toBeNull();
    expect(cardOf("1").parentElement?.dataset.testid).not.toBe("planner-card-frame");
  });
});

describe("renderCardActions: the pointer", () => {
  it("a click there runs the host's handler and does not activate the item", async () => {
    const onRowActivate = vi.fn();
    const { renderCardActions, onAssign } = hostActions();
    renderPlanner({ block: DAY_BLOCK, planner: { renderCardActions }, onRowActivate });
    await screen.findAllByTestId("planner-card");
    fireEvent.click(assignOf("2") as HTMLElement);
    expect(onAssign).toHaveBeenCalledWith("2", expect.objectContaining({ placement: "day" }));
    expect(onRowActivate).not.toHaveBeenCalled();
    // The card itself still opens it.
    fireEvent.click(cardOf("2"));
    expect(onRowActivate).toHaveBeenCalledTimes(1);
  });

  it("a press there never starts the planner's drag; the card's does", async () => {
    const beforeChange = vi.fn((c: { patch: Record<string, unknown> }) => c.patch);
    const { renderCardActions } = hostActions();
    const hostDown = vi.fn();
    const mock = renderPlanner({
      block: DAY_BLOCK,
      planner: {
        beforeChange,
        renderCardActions: (r, ctx) => (
          <span onPointerDown={hostDown}>{renderCardActions(r, ctx)}</span>
        ),
      },
    });
    await screen.findAllByTestId("planner-card");
    const ana = () =>
      screen
        .getAllByTestId("planner-row")
        .find((r) => r.dataset.row === "ana")
        ?.querySelector('[data-testid="planner-day-cell"]') ?? null;
    dragTo(assignOf("2") as HTMLElement, ana);
    expect(hostDown).toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 50));
    expect(beforeChange).not.toHaveBeenCalled();
    expect(mutations(mock)).toHaveLength(0);
    expect(screen.getByTestId("planner").dataset.dragging).toBeUndefined();
    // The same gesture from the card moves it.
    dragTo(cardOf("2"), ana);
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(beforeChange).toHaveBeenCalledWith(expect.objectContaining({ toRow: "ana" }));
  });

  it("a pending card still draws its controls (ctx.pending): disabling is the host's", async () => {
    let settle: (v: false) => void = () => {};
    const beforeChange = vi.fn(() => new Promise<false>((r) => (settle = r)));
    const renderCardActions = vi.fn((_r: Row, ctx: PlannerCardContext) => (
      <button type="button" disabled={ctx.pending}>
        Assign
      </button>
    ));
    renderPlanner({ block: DAY_BLOCK, planner: { beforeChange, renderCardActions } });
    await screen.findAllByTestId("planner-card");
    dragTo(
      cardOf("2"),
      () =>
        screen
          .getAllByTestId("planner-row")
          .find((r) => r.dataset.row === "ana")
          ?.querySelector('[data-testid="planner-day-cell"]') ?? null,
    );
    await waitFor(() => expect(beforeChange).toHaveBeenCalled());
    expect(
      renderCardActions.mock.calls.some(([r, ctx]) => r.__meta.id === "2" && ctx.dragging),
    ).toBe(true);
    await waitFor(() => expect(cardOf("2").dataset.pending).toBe("true"));
    expect(assignOf("2")?.hasAttribute("disabled")).toBe(true);
    // The drop preview draws none.
    expect(
      screen
        .queryAllByTestId("planner-card-preview")
        .every((p) => !p.parentElement?.querySelector('[data-testid="planner-card-actions"]')),
    ).toBe(true);
    await act(async () => settle(false));
  });
});

describe("renderCardActions: the keyboard", () => {
  it("one tab stop: only the roving card's controls are in the tab order, and they follow it", async () => {
    const { renderCardActions } = hostActions();
    renderPlanner({
      block: DAY_BLOCK,
      planner: {
        renderCardActions,
        rows: [
          { value: "ana", label: "Ana" },
          { value: "zoran", label: "Zoran" },
        ],
      },
    });
    await screen.findAllByTestId("planner-card");
    const grid = screen.getByRole("grid");
    const stop = () =>
      [...grid.querySelectorAll<HTMLElement>('[tabindex="0"]')].filter((e) =>
        e.hasAttribute("data-nav-line"),
      );
    await waitFor(() => expect(stop()).toHaveLength(1));
    const first = stop()[0] as HTMLElement;
    expect(first.dataset.testid).toBe("planner-card");
    const tabbable = () =>
      screen
        .getAllByTestId("host-assign")
        .filter((b) => b.getAttribute("tabindex") !== "-1")
        .map((b) => b.closest<HTMLElement>('[data-testid="planner-card-actions"]')?.dataset.id);
    expect(tabbable()).toEqual([first.dataset.id]);
    // Arrows move the card's focus; its controls come along.
    act(() => first.focus());
    fireEvent.keyDown(first, { key: "ArrowDown" });
    await waitFor(() => expect(document.activeElement).not.toBe(first));
    const next = document.activeElement as HTMLElement;
    expect(next.dataset.testid).toBe("planner-card");
    await waitFor(() => expect(tabbable()).toEqual([next.dataset.id]));
    expect(first.getAttribute("tabindex")).toBe("-1");
  });

  it("Tab from the card reaches its controls, then leaves the grid; Shift+Tab comes back", async () => {
    const user = userEvent.setup();
    const { renderCardActions } = hostActions();
    renderPlanner({
      block: DAY_BLOCK,
      planner: { renderCardActions },
      extra: (
        <button type="button" data-testid="after">
          after
        </button>
      ),
    });
    await screen.findAllByTestId("planner-card");
    const grid = screen.getByRole("grid");
    const card = [...grid.querySelectorAll<HTMLElement>('[data-testid="planner-card"]')].find(
      (c) => c.getAttribute("tabindex") === "0",
    ) as HTMLElement;
    act(() => card.focus());
    await user.tab();
    expect(document.activeElement).toBe(assignOf(card.dataset.id as string));
    // The cursor stays on the card.
    expect(card.getAttribute("tabindex")).toBe("0");
    await user.tab();
    expect(grid.contains(document.activeElement)).toBe(false);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(assignOf(card.dataset.id as string));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(card);
  });

  it("arrows, Enter, Space and M there are the host's: the grid's focus and the card stay put", async () => {
    const onRowActivate = vi.fn();
    const { renderCardActions } = hostActions();
    renderPlanner({ block: DAY_BLOCK, planner: { renderCardActions }, onRowActivate });
    await screen.findAllByTestId("planner-card");
    const card = cardOf("1");
    act(() => card.focus());
    const assign = assignOf("1") as HTMLElement;
    act(() => assign.focus());
    for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "Home", "End", "m", "M", "F10"]) {
      fireEvent.keyDown(assign, { key, shiftKey: key === "F10" });
    }
    fireEvent.keyDown(assign, { key: "Enter" });
    fireEvent.keyDown(assign, { key: " " });
    await new Promise((r) => setTimeout(r, 30));
    expect(document.activeElement).toBe(assign);
    expect(card.getAttribute("tabindex")).toBe("0");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByTestId("planner-move-to")).toBeNull();
    expect(onRowActivate).not.toHaveBeenCalled();
    // On the card, M opens "Move to…".
    act(() => card.focus());
    fireEvent.keyDown(card, { key: "m" });
    await screen.findByRole("dialog");
  });

  it("a click on another card's control makes that card the tab stop", async () => {
    const { renderCardActions } = hostActions();
    renderPlanner({ block: DAY_BLOCK, planner: { renderCardActions } });
    await screen.findAllByTestId("planner-card");
    const grid = screen.getByRole("grid");
    const other = screen
      .getAllByTestId("planner-card")
      .find((c) => c.getAttribute("tabindex") === "-1") as HTMLElement;
    const id = other.dataset.id as string;
    expect(assignOf(id)?.getAttribute("tabindex")).toBe("-1");
    act(() => (assignOf(id) as HTMLElement).focus());
    await waitFor(() => expect(cardOf(id).getAttribute("tabindex")).toBe("0"));
    expect(assignOf(id)?.hasAttribute("tabindex")).toBe(false);
    const stops = [...grid.querySelectorAll('[tabindex="0"]')].filter((e) =>
      e.hasAttribute("data-nav-line"),
    );
    expect(stops).toEqual([cardOf(id)]);
  });

  it("controls the host adds later, or its own tabIndex, follow the same rule", async () => {
    renderPlanner({ block: DAY_BLOCK, planner: { renderCardActions: () => <Later /> } });
    await screen.findAllByTestId("planner-card");
    const other = screen
      .getAllByTestId("planner-card")
      .find((c) => c.getAttribute("tabindex") === "-1") as HTMLElement;
    const actions = actionsOf(other.dataset.id as string) as HTMLElement;
    fireEvent.click(within(actions).getByTestId("host-more"));
    const link = await within(actions).findByTestId("host-link");
    await waitFor(() => expect(link.getAttribute("tabindex")).toBe("-1"));
  });
});

describe("renderCardActions: the grid's roles", () => {
  it("the controls are a named group inside the card's gridcell; the grid's structure holds", async () => {
    const { renderCardActions } = hostActions();
    renderPlanner({
      block: DAY_BLOCK,
      planner: {
        renderCardActions,
        rows: [
          { value: "ana", label: "Ana" },
          { value: "zoran", label: "Zoran" },
        ],
      },
    });
    await screen.findAllByTestId("planner-card");
    const grid = screen.getByRole("grid");
    const group = within(grid).getByRole("group", { name: "Roof" });
    expect(group.closest('[role="gridcell"]')).not.toBeNull();
    expect(group.closest('[role="row"]')?.getAttribute("data-row")).toBe("zoran");
    // Every cell is still in a row, every row in the grid; nothing interactive between them.
    for (const cell of within(grid).getAllByRole("gridcell")) {
      expect(cell.parentElement?.closest('[role="row"]')).not.toBeNull();
    }
    expect(within(grid).getAllByRole("row").length).toBeGreaterThanOrEqual(3);
    expect(within(grid).getAllByRole("rowheader").length).toBeGreaterThanOrEqual(2);
    expect(within(group).getByRole("button", { name: "Assign" })).toBeTruthy();
  });
});
