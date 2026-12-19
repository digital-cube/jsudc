// N10: a column's `cell_color`: one cell tinted edge to edge by a rule on its row's data (the
// shape of `row_color`), on the `<td>` itself with the classes of a column's `bg` / `color`.
// Most specific wins: `cell_color` over the column's `color` / `bg`, over `row_color`.
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import type { RowSelection } from "../src/headless";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { TableRenderer, type TableRendererProps } from "../src/table";
import { resolveCellTone, resolveRowColor, resolveTone } from "../src/table/style";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const SCHEMA = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    device: { type: "string" },
    normal: { type: "integer" },
    normal_own: { type: "bool" },
    score: { type: "integer" },
    status: { type: "string" },
  },
});

/** An SLA contract's deadlines per device type: `normal_own` marks the contract's own. */
const ROWS: Row[] = [
  row("r1", 1, { device: "Router", normal: 4, normal_own: false, score: 95, status: "ok" }),
  row("r2", 1, { device: "Switch", normal: 8, normal_own: true, score: 50, status: "late" }),
  row("r3", 1, { device: "Camera", normal: 24, normal_own: false, score: 5, status: "ok" }),
];

const OWN = { field: "normal_own", rules: [{ value: true, bg: "info", color: "info" }] };

function describeWith(columns: unknown[], view: Record<string, unknown> = {}): DescribeResponse {
  return {
    ...describeMessages,
    schema: SCHEMA,
    view: ViewConfigSchema.parse({
      available_renderers: ["table"],
      pagination: "pages",
      columns,
      ...view,
    }),
  };
}

function dataOf(rows: Row[]): UdcCollectionResult {
  return {
    rows,
    total: rows.length,
    isLoading: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    fetchedAt: null,
    stale: false,
  };
}

function props(
  describe: DescribeResponse,
  rows: Row[],
  o: Partial<TableRendererProps> = {},
): TableRendererProps {
  return {
    collection: "devices",
    describe,
    data: dataOf(rows),
    mode: "pages",
    page: 1,
    limit: 50,
    onPage: vi.fn(),
    sort: [],
    onSort: vi.fn(),
    filtered: false,
    onClearFilters: vi.fn(),
    resetKey: "",
    ...o,
  };
}

function wrapper({ children }: { children: ReactNode }) {
  const mock = mockUdcFetch({ list: () => ({ ok: listOf([]) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  return (
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={createUdcQueryClient()}>
          <TooltipProvider>
            <Toaster>{children}</Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
}

function mount(
  columns: unknown[],
  view: Record<string, unknown> = {},
  rows: Row[] = ROWS,
  o: Partial<TableRendererProps> = {},
) {
  const d = describeWith(columns, view);
  const utils = render(<TableRenderer {...props(d, rows, o)} />, { wrapper });
  return {
    ...utils,
    rerenderRows: (next: Row[]) => utils.rerender(<TableRenderer {...props(d, next, o)} />),
  };
}

const td = (rowId: string, field: string) => {
  const el = document.querySelector<HTMLElement>(
    `tr[data-row-id="${rowId}"] td[data-testid="cell-${field}"]`,
  );
  if (!el) throw new Error(`no cell ${rowId}/${field}`);
  return el;
};
const cls = (el: Element) => [...el.classList];
/** The look of a plain cell: the surface, the row's hover. */
const PLAIN = ["udc:bg-surface", "udc:group-hover/row:bg-hover"];
const INFO = ["udc:bg-sem-info-bg", "udc:text-sem-info", "udc:font-medium"];

describe("resolveTone / resolveCellTone", () => {
  it("resolveTone is resolveRowColor's matching, for any config of the shape", () => {
    const cfg = {
      field: "score",
      rules: [
        { min: 90, bg: "success" as const },
        { max: 10, color: "danger" as const },
      ],
    };
    expect(resolveTone({ score: 95 }, cfg)).toEqual({ bg: "success" });
    expect(resolveTone({ score: 5 }, cfg)).toEqual({ color: "danger" });
    expect(resolveTone({ score: 50 }, cfg)).toBeNull();
    expect(resolveTone({ score: 95 }, cfg)).toEqual(resolveRowColor({ score: 95 }, cfg));
    expect(resolveTone({ score: 95 }, { ...cfg, apply: false })).toBeNull();
    expect(resolveTone({ score: 95 }, undefined)).toBeNull();
  });

  it("resolveCellTone: cell_color over the column's color / bg over the row's, each on its own", () => {
    const column = {
      bg: "warning" as const,
      cell_color: { field: "own", rules: [{ value: true, color: "info" as const }] },
    };
    const rowTone = { bg: "danger" as const, color: "muted" as const };
    expect(resolveCellTone({ own: true }, column, rowTone)).toEqual({
      color: "info",
      bg: "warning",
      cell: { color: "info" },
    });
    expect(resolveCellTone({ own: false }, column, rowTone)).toEqual({
      color: "muted",
      bg: "warning",
      cell: null,
    });
    expect(resolveCellTone({}, {}, null)).toEqual({ color: undefined, bg: undefined, cell: null });
  });
});

describe("cell_color on the table", () => {
  it("tints only the matching row's cell of that column, on the td", () => {
    mount([{ field: "device" }, { field: "normal", cell_color: OWN }, { field: "score" }]);
    const own = td("r2", "normal");
    expect(own).toHaveAttribute("data-cell-tone", "info");
    expect(cls(own)).toEqual(expect.arrayContaining(INFO));
    expect(cls(own)).not.toContain("udc:bg-surface");
    // The other cells of the row, and the other rows' cells of the column: unchanged.
    for (const [id, field] of [
      ["r2", "device"],
      ["r2", "score"],
      ["r1", "normal"],
      ["r3", "normal"],
    ] as const) {
      const el = td(id, field);
      expect(el).not.toHaveAttribute("data-cell-tone");
      expect(cls(el)).toEqual(expect.arrayContaining(PLAIN));
      expect(cls(el)).not.toContain("udc:font-medium");
    }
    expect(document.querySelectorAll("[data-cell-tone]")).toHaveLength(1);
  });

  it("matches on the column's own field, by min / max and else", () => {
    mount([
      { field: "device" },
      {
        field: "score",
        cell_color: {
          field: "score",
          rules: [
            { min: 90, bg: "success" },
            { max: 10, bg: "danger" },
            { else: true, bg: "muted" },
          ],
        },
      },
    ]);
    expect(td("r1", "score")).toHaveAttribute("data-cell-tone", "success");
    expect(cls(td("r1", "score"))).toContain("udc:bg-sem-success-bg");
    expect(td("r3", "score")).toHaveAttribute("data-cell-tone", "danger");
    expect(cls(td("r3", "score"))).toContain("udc:bg-sem-danger-bg");
    expect(td("r2", "score")).toHaveAttribute("data-cell-tone", "muted");
    expect(cls(td("r2", "score"))).toContain("udc:bg-sem-muted-bg");
  });

  it("wins over the column's bg / color, and the column's look stays on its other cells", () => {
    mount([
      { field: "device" },
      { field: "normal", bg: "warning", color: "warning", cell_color: OWN },
    ]);
    expect(cls(td("r2", "normal"))).toEqual(expect.arrayContaining(INFO));
    expect(cls(td("r2", "normal"))).not.toContain("udc:bg-sem-warning-bg");
    expect(cls(td("r2", "normal"))).not.toContain("udc:text-sem-warning");
    for (const id of ["r1", "r3"]) {
      expect(cls(td(id, "normal"))).toEqual(
        expect.arrayContaining(["udc:bg-sem-warning-bg", "udc:text-sem-warning"]),
      );
      expect(td(id, "normal")).not.toHaveAttribute("data-cell-tone");
    }
  });

  it("wins over row_color on its cell; the row's other cells keep the row's tone", () => {
    mount([{ field: "device" }, { field: "normal", cell_color: OWN }], {
      row_color: { field: "status", rules: [{ value: "late", bg: "danger" }] },
    });
    expect(cls(td("r2", "normal"))).toEqual(expect.arrayContaining(INFO));
    expect(cls(td("r2", "normal"))).not.toContain("udc:bg-sem-danger-bg");
    expect(cls(td("r2", "device"))).toContain("udc:bg-sem-danger-bg");
  });

  it("a rule giving only a colour keeps the bg from below and marks the cell by its colour", () => {
    mount([
      { field: "device" },
      {
        field: "normal",
        bg: "warning",
        cell_color: { field: "normal_own", rules: [{ value: true, color: "accent" }] },
      },
    ]);
    const own = td("r2", "normal");
    expect(cls(own)).toEqual(
      expect.arrayContaining(["udc:bg-sem-warning-bg", "udc:text-sem-accent", "udc:font-medium"]),
    );
    expect(own).toHaveAttribute("data-cell-tone", "accent");
  });

  it("a selected row reads as selected, the tinted cell too (as a column's bg)", () => {
    const selection = {
      mode: "ids",
      isSelected: (id: string) => id === "r2",
      toggle: vi.fn(),
      setPage: vi.fn(),
      pageState: "some",
    } as unknown as RowSelection;
    mount([{ field: "device" }, { field: "normal", cell_color: OWN }], {}, ROWS, { selection });
    const own = td("r2", "normal");
    expect(cls(own)).toContain("udc:bg-selected");
    expect(cls(own)).not.toContain("udc:bg-sem-info-bg");
    // The tone's text colour stays, and the mark for a host's CSS.
    expect(cls(own)).toContain("udc:text-sem-info");
    expect(own).toHaveAttribute("data-cell-tone", "info");
  });

  it("follows the row's data on a re-render: no stale tint", () => {
    const { rerenderRows } = mount([{ field: "device" }, { field: "normal", cell_color: OWN }]);
    expect(td("r2", "normal")).toHaveAttribute("data-cell-tone", "info");
    const flipped = ROWS.map((r) => ({
      ...r,
      normal_own: r.__meta.id === "r1",
      __meta: { ...r.__meta, version: 2 },
    }));
    rerenderRows(flipped);
    expect(td("r1", "normal")).toHaveAttribute("data-cell-tone", "info");
    expect(td("r2", "normal")).not.toHaveAttribute("data-cell-tone");
    expect(cls(td("r2", "normal"))).toEqual(expect.arrayContaining(PLAIN));
  });

  it("pinned: the tint is on the sticky td", () => {
    mount([{ field: "device" }, { field: "normal", pin: "left", cell_color: OWN }]);
    const own = td("r2", "normal");
    expect(own).toHaveAttribute("data-cell-tone", "info");
    expect(cls(own)).toEqual(expect.arrayContaining(["udc:sticky", ...INFO]));
  });

  it("without cell_color, or with one that matches nothing, the table is as before", () => {
    const plain = mount([{ field: "device" }, { field: "normal" }]);
    const before = plain.container.innerHTML;
    plain.unmount();
    const none = mount([
      { field: "device" },
      {
        field: "normal",
        cell_color: { field: "normal_own", rules: [{ value: "never", bg: "info" }] },
      },
    ]);
    expect(none.container.innerHTML).toBe(before);
    expect(document.querySelectorAll("[data-cell-tone]")).toHaveLength(0);
  });
});

describe("cell_color in a windowed table", () => {
  const VIEWPORT = 400;
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset.testid === "table-scroll" ? VIEWPORT : 0;
      },
    });
  });
  afterAll(() => {
    if (original) Object.defineProperty(HTMLElement.prototype, "clientHeight", original);
  });

  it("every mounted cell's tint is its own row's, as the window moves", () => {
    const rows = Array.from({ length: 600 }, (_, i) =>
      row(`d${i}`, 1, { device: `D${i}`, normal: i, normal_own: i % 3 === 0, score: 0 }),
    );
    mount(
      [{ field: "device" }, { field: "normal", cell_color: OWN }],
      { pagination: "infinite" },
      rows,
      {
        mode: "infinite",
        virtualize: true,
      },
    );
    const check = () => {
      const mounted = screen.getAllByTestId("row");
      expect(mounted.length).toBeLessThan(rows.length);
      for (const tr of mounted) {
        const i = Number(tr.getAttribute("data-row-id")?.slice(1));
        const cell = tr.querySelector('td[data-testid="cell-normal"]');
        if (i % 3 === 0) expect(cell).toHaveAttribute("data-cell-tone", "info");
        else expect(cell).not.toHaveAttribute("data-cell-tone");
      }
    };
    check();
    const scroller = screen.getByTestId("table-scroll");
    for (const top of [4001, 12_000, 40]) {
      scroller.scrollTop = top;
      fireEvent.scroll(scroller);
      check();
    }
  });
});
