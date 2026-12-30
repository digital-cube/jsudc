import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerHandle, PlannerHostOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// O7 + O8 (TCKJ2WMDM6): the planner's design options — the bar's edge inside its border
// (`barEdge`), the unplaced column's fold button at the end on hover (`unplacedFoldButton`), the
// corner without "Today" (`cornerToday`) and its fold-all on hover (`cornerFold`) — and the
// tokens they come with. jsdom draws no layout: the measures (a 72px row, a 46px bar, a 60px
// head, the Day's column at 390px) are the example app's Cypress spec (`planner-o7.cy.ts`).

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

const COLUMN_BLOCK = { unplaced: { enabled: true, undated: true } };
const GROUPED: PlannerHostOptions = {
  rows: [
    { value: "ana", label: "Ana" },
    { value: "zoran", label: "Zoran" },
  ],
  groups: [{ key: "north", label: "North", rows: ["ana", "zoran"] }],
};
const root = () => screen.getByTestId("planner");
const css = readFileSync(join(import.meta.dirname, "..", "src", "tokens.css"), "utf8");

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("without the options: 0.22.0's planner", () => {
  it("draws the edge as a border, the fold button first, the corner's fold-all and Today", async () => {
    renderPlanner({ block: COLUMN_BLOCK, planner: GROUPED });
    await screen.findAllByTestId("planner-bar");
    expect(root().hasAttribute("data-bar-edge")).toBe(false);
    const toggle = screen.getByTestId("planner-unplaced-toggle");
    expect(toggle.firstElementChild?.classList.contains("udc-planner-unplaced-chevron")).toBe(true);
    expect(toggle.className).not.toContain("udc-planner-reveal");
    expect(screen.getByTestId("planner-unplaced").hasAttribute("data-fold-button")).toBe(false);
    expect(screen.queryByTestId("planner-unplaced-fold")).toBeNull();
    const fold = screen.getByTestId("planner-fold-all");
    expect(fold.classList.contains("udc-planner-reveal")).toBe(false);
    expect(fold.closest(".udc-planner-corner")?.hasAttribute("data-fold")).toBe(false);
    expect(screen.getByTestId("planner-today")).toBeTruthy();
  });

  it("keeps 0.22.0's measures as the tokens' defaults", () => {
    expect(css).toContain("padding: 0.1875rem var(--udc-planner-bar-inset, 0.125rem);");
    expect(css).toContain("align-items: var(--udc-planner-row-head-align, center);");
    expect(css).toContain("padding: var(--udc-planner-row-head-padding, 0 0.75rem);");
    expect(css).toContain("min-height: var(--udc-planner-unplaced-head-height, 2.5rem);");
    expect(css).toContain(
      "border-bottom: var(--udc-planner-unplaced-head-border, 1px solid var(--border));",
    );
    expect(css).toContain("height: var(--udc-planner-head-day-height, auto);");
  });

  it("sizes a bar by the inset and a row by its lines, with no padding unless set", async () => {
    renderPlanner({});
    const bar = (await screen.findAllByTestId("planner-bar"))[0] as HTMLElement;
    // The bar's days less the inset at either end (2px each by default).
    expect(bar.getAttribute("style")).toContain("- 2 * var(--udc-planner-bar-inset, 0.125rem)");
    const body = bar.closest('[data-testid="scroll-frame-row-body"]') as HTMLElement;
    // R13: either side on its own, else the one for both.
    const top = "var(--udc-planner-row-padding-top, var(--udc-planner-row-padding, 0px))";
    const bottom = "var(--udc-planner-row-padding-bottom, var(--udc-planner-row-padding, 0px))";
    expect(body.style.paddingTop).toBe(top);
    expect(body.style.paddingBottom).toContain(bottom);
    expect(body.style.paddingBottom).toContain(top);
    expect(body.style.minHeight).toContain("var(--udc-frame-row-height, 2.5rem)");
    expect(body.style.minHeight).toContain(top);
    expect(body.style.minHeight).toContain(bottom);
  });
});

describe("barEdge", () => {
  it('"inside" marks the root; the resize handles and the bar stay', async () => {
    renderPlanner({ planner: { barEdge: "inside" } });
    const bars = await screen.findAllByTestId("planner-bar");
    expect(root().getAttribute("data-bar-edge")).toBe("inside");
    const bar = bars.find((b) => b.dataset.id === "1") as HTMLElement;
    expect(bar.querySelector('[data-testid="planner-bar-start"]')).toBeTruthy();
    expect(bar.querySelector('[data-testid="planner-bar-end"]')).toBeTruthy();
    expect(css).toMatch(
      /\[data-bar-edge="inside"\]\s+> :where\(\.udc-planner-layout\)\s+\.udc-planner-bar-cell\s+> \.udc-planner-bar::before \{[^}]*width: 3px;/,
    );
  });

  it('"border" is the default', async () => {
    renderPlanner({ planner: { barEdge: "border" } });
    await screen.findAllByTestId("planner-bar");
    expect(root().hasAttribute("data-bar-edge")).toBe(false);
  });
});

describe("unplacedFoldButton: end-on-hover", () => {
  it("puts the arrow after the label and the count, revealed by the head", async () => {
    renderPlanner({ block: COLUMN_BLOCK, planner: { unplacedFoldButton: "end-on-hover" } });
    const toggle = await screen.findByTestId("planner-unplaced-toggle");
    expect(screen.getByTestId("planner-unplaced").getAttribute("data-fold-button")).toBe("end");
    expect(toggle.classList.contains("udc-planner-reveal-host")).toBe(true);
    const parts = [...toggle.children].map((c) => c.className);
    expect(parts[0]).toContain("udc-planner-unplaced-label");
    expect(parts[1]).toContain("udc-planner-unplaced-count");
    const fold = screen.getByTestId("planner-unplaced-fold");
    expect(fold).toBe(toggle.lastElementChild);
    expect(fold.classList.contains("udc-planner-reveal")).toBe(true);
    // Its name and its keyboard stop are the button's, as before.
    expect(toggle.getAttribute("aria-label")).toBeTruthy();
    expect(toggle.tabIndex).toBe(0);
  });

  it("folded: the arrow first and shown, as with start", async () => {
    renderPlanner({ block: COLUMN_BLOCK, planner: { unplacedFoldButton: "end-on-hover" } });
    const toggle = await screen.findByTestId("planner-unplaced-toggle");
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(screen.getByTestId("planner-unplaced").hasAttribute("data-folded")).toBe(true),
    );
    const folded = screen.getByTestId("planner-unplaced-toggle");
    expect(screen.getByTestId("planner-unplaced").hasAttribute("data-fold-button")).toBe(false);
    expect(folded.firstElementChild?.classList.contains("udc-planner-unplaced-chevron")).toBe(true);
    expect(screen.queryByTestId("planner-unplaced-fold")).toBeNull();
    expect(folded.className).not.toContain("udc-planner-reveal");
  });

  it("with the host's head: its content, then the button, revealed by the head", async () => {
    renderPlanner({
      block: COLUMN_BLOCK,
      planner: {
        unplacedFoldButton: "end-on-hover",
        renderUnplacedHead: (ctx) => (
          <span data-testid="host-head">
            Unassigned {ctx.count}
            <small>Drag a job onto a person</small>
          </span>
        ),
      },
    });
    const head = await screen.findByTestId("planner-unplaced-head");
    expect(head.classList.contains("udc-planner-reveal-host")).toBe(true);
    const toggle = screen.getByTestId("planner-unplaced-toggle");
    expect(head.lastElementChild).toBe(toggle);
    expect(head.firstElementChild).toBe(screen.getByTestId("planner-unplaced-head-host"));
    expect(toggle.classList.contains("udc-planner-reveal")).toBe(true);
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(screen.getByTestId("planner-unplaced").hasAttribute("data-folded")).toBe(true),
    );
    // Folded: the button first again.
    expect(screen.getByTestId("planner-unplaced-head").firstElementChild).toBe(
      screen.getByTestId("planner-unplaced-toggle"),
    );
  });

  it("reveals on hover and focus only where the device hovers", () => {
    const media = css.slice(css.indexOf("O7: the planner's controls shown on hover"));
    const block = media.slice(0, media.indexOf("The kanban lanes board"));
    expect(block).toContain("@media (hover: hover)");
    expect(block).toContain(".udc-planner-reveal-host:focus-within .udc-planner-reveal");
    expect(block).toContain(".udc-scroll-frame-corner:focus-within .udc-planner-reveal");
  });
});

describe("the corner", () => {
  it("cornerToday: false draws no Today; the handle's today() still works", async () => {
    const handle = createRef<PlannerHandle>();
    renderPlanner({ planner: { ...GROUPED, cornerToday: false, handle } });
    await screen.findAllByTestId("planner-bar");
    expect(screen.queryByTestId("planner-today")).toBeNull();
    expect(screen.getByTestId("planner-fold-all")).toBeTruthy();
    expect(() => act(() => handle.current?.today())).not.toThrow();
  });

  it('cornerFold: "on-hover" reveals the fold-all, which keeps its name and works', async () => {
    renderPlanner({ planner: { ...GROUPED, cornerFold: "on-hover", cornerToday: false } });
    await screen.findAllByTestId("planner-bar");
    const fold = screen.getByTestId("planner-fold-all");
    expect(fold.classList.contains("udc-planner-reveal")).toBe(true);
    expect(fold.closest(".udc-planner-corner")?.getAttribute("data-fold")).toBe("on-hover");
    expect(fold.getAttribute("aria-label")).toBeTruthy();
    fireEvent.click(fold);
    await waitFor(() =>
      expect(
        screen
          .getAllByTestId("planner-panel")
          .find((p) => p.dataset.group === "north")
          ?.hasAttribute("data-folded"),
      ).toBe(true),
    );
  });
});

describe("the Day's column (O8)", () => {
  it("is at least --udc-planner-day-column-min (16rem unset)", async () => {
    renderPlanner({ block: { default_preset: "day", presets: ["weeks", "day"] } });
    const frame = await screen.findByTestId("planner-frame");
    const width = frame.style.getPropertyValue("--udc-frame-col-width");
    expect(width).toContain("max(var(--udc-planner-day-column-min, 16rem), calc(");
  });
});

// P7 + P13 (TCKUYC2MJ5): the unplaced head's fold button out of the flow
// (`unplacedFoldButton: "end-overlay"`, `--udc-planner-unplaced-fold-top`), the card's ⋯ on its
// title's line (`cardMenuRoom: "title-line"`) and the card / Day cell / group head tokens. The
// measures (a 60px head's full-width content, a 246px line, 8px cells, a 16px chevron) are
// `planner-p7.cy.ts`'s.
describe('unplacedFoldButton: "end-overlay"', () => {
  it("marks the column; the host's content, then the button, as end-on-hover", async () => {
    renderPlanner({
      block: COLUMN_BLOCK,
      planner: {
        unplacedFoldButton: "end-overlay",
        renderUnplacedHead: (ctx) => <span data-testid="host-head">Unassigned {ctx.count}</span>,
      },
    });
    const head = await screen.findByTestId("planner-unplaced-head");
    const column = screen.getByTestId("planner-unplaced");
    expect(column.getAttribute("data-fold-button")).toBe("end");
    expect(column.hasAttribute("data-fold-overlay")).toBe(true);
    const toggle = screen.getByTestId("planner-unplaced-toggle");
    expect(head.lastElementChild).toBe(toggle);
    expect(toggle.classList.contains("udc-planner-reveal")).toBe(true);
    expect(toggle.getAttribute("aria-label")).toBeTruthy();
    fireEvent.click(toggle);
    await waitFor(() => expect(column.hasAttribute("data-folded")).toBe(true));
    // Folded: as end-on-hover (and start), the button first and in the flow.
    expect(column.hasAttribute("data-fold-overlay")).toBe(false);
    expect(column.hasAttribute("data-fold-button")).toBe(false);
    expect(screen.getByTestId("planner-unplaced-head").firstElementChild).toBe(
      screen.getByTestId("planner-unplaced-toggle"),
    );
  });

  it("without the host's head: the label, the count, the arrow", async () => {
    renderPlanner({ block: COLUMN_BLOCK, planner: { unplacedFoldButton: "end-overlay" } });
    const toggle = await screen.findByTestId("planner-unplaced-toggle");
    expect(screen.getByTestId("planner-unplaced").hasAttribute("data-fold-overlay")).toBe(true);
    expect(toggle.lastElementChild).toBe(screen.getByTestId("planner-unplaced-fold"));
  });

  it("end-on-hover stays in the flow (0.23.0)", async () => {
    renderPlanner({ block: COLUMN_BLOCK, planner: { unplacedFoldButton: "end-on-hover" } });
    await screen.findByTestId("planner-unplaced-toggle");
    expect(screen.getByTestId("planner-unplaced").hasAttribute("data-fold-overlay")).toBe(false);
  });

  it("is absolute at the head's end, its top the token (centred unset)", () => {
    expect(css).toMatch(
      /\[data-fold-overlay\]\s+\.udc-planner-unplaced-head\s+> \.udc-planner-unplaced-toggle \{[^}]*position: absolute;[^}]*top: var\(--udc-planner-unplaced-fold-top, calc\(50% - 0\.75rem\)\);/,
    );
  });
});

describe("cardMenuRoom and the P13 tokens", () => {
  it("unset: no attribute, 0.23.0's measures as the tokens' defaults", async () => {
    renderPlanner({ block: COLUMN_BLOCK });
    await screen.findAllByTestId("planner-card");
    expect(root().hasAttribute("data-card-menu")).toBe(false);
    expect(css).toContain(
      "padding: var(--udc-planner-card-padding, 0.25rem 1.75rem 0.25rem 0.5rem);",
    );
    expect(css).toContain("gap: var(--udc-planner-day-cell-gap, 0.375rem);");
    expect(css).toContain("padding: var(--udc-planner-day-cell-padding, 0.375rem 0.5rem);");
    expect(css).toContain("border-bottom: var(--udc-planner-group-head-border, none);");
    expect(css).toContain("width: var(--udc-planner-group-toggle-icon-size, 0.875rem);");
    expect(css).toContain("height: var(--udc-planner-group-toggle-icon-size, 0.875rem);");
  });

  it('"title-line" marks the root; the ⋯ at the top, room on the title only', async () => {
    renderPlanner({ block: COLUMN_BLOCK, planner: { cardMenuRoom: "title-line" } });
    const cards = await screen.findAllByTestId("planner-card");
    expect(root().getAttribute("data-card-menu")).toBe("title-line");
    expect(cards[0]?.querySelector(".udc-planner-card-title")).toBeTruthy();
    expect(css).toContain("padding: var(--udc-planner-card-padding, 0.25rem 0.5rem);");
    expect(css).toContain("top: var(--udc-planner-card-menu-top, 0.25rem);");
    expect(css).toContain("padding-inline-end: var(--udc-planner-card-menu-room, 1.5rem);");
  });
});
