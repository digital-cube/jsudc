// N11 (0.22.0): `UdcDataView height="content"` and `maxRows`: a list as tall as its rows, for a
// record page that scrolls as a whole. jsdom lays nothing out: the scroller's cap is computed
// from the row height in force (40 px) and a header of 0 px here; the browser spec measures.
import { type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { Table2 } from "lucide-react";
import type { ReactNode } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { contentMaxHeight, contentSkeletonRows, resolveMaxRows } from "../src/data-view/height";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { RendererEntry, RendererProps } from "../src/renderers/types";
import { TableRenderer, type TableRendererProps } from "../src/table";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const ROW_HEIGHT = 40;

const rowsOf = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) =>
    row(`m${i}`, 1, { subject: `Subject ${i}`, from: "ana", folder: "inbox" }),
  );

function describeWith(view: Record<string, unknown> = {}): DescribeResponse {
  return {
    ...describeMessages,
    view: ViewConfigSchema.parse({
      available_renderers: ["table"],
      columns: [{ field: "subject" }, { field: "from" }],
      pagination: "infinite",
      page_size_default: 50,
      ...view,
    }),
  };
}

function wrapperFor(rows: Row[], view: Record<string, unknown> = {}) {
  const describe = describeWith(view);
  const mock = mockUdcFetch({
    describe: () => ({ ok: describe }),
    list: () => ({ ok: listOf(rows) }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  return ({ children }: { children: ReactNode }) => (
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <Toaster>{children}</Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
}

function dataOf(rows: Row[], extra: Partial<UdcCollectionResult> = {}): UdcCollectionResult {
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
    ...extra,
  };
}

function tableProps(rows: Row[], o: Partial<TableRendererProps> = {}): TableRendererProps {
  return {
    collection: "messages",
    describe: describeWith(),
    data: dataOf(rows),
    mode: "infinite",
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

const scroller = () => screen.getByTestId("table-scroll");
const tableRoot = () => scroller().parentElement as HTMLElement;
const mounted = () => screen.queryAllByTestId("row").length;

// The sentinel's observers, with the options each was made with.
const io: { options: IntersectionObserverInit | undefined; target: Element | null }[] = [];
const savedIO = globalThis.IntersectionObserver;
beforeAll(() => {
  globalThis.IntersectionObserver = class {
    constructor(_cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      io.push({ options, target: null });
    }
    observe(el: Element) {
      const last = io[io.length - 1];
      if (last) last.target = el;
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
});
afterAll(() => {
  globalThis.IntersectionObserver = savedIO;
});
const sentinelObserver = () => {
  const sentinel = screen.getByTestId("infinite-sentinel");
  return [...io].reverse().find((o) => o.target === sentinel);
};

describe("maxRows, resolved", () => {
  it("is a whole number of at least 1, or none", () => {
    expect(resolveMaxRows(undefined)).toBeUndefined();
    expect(resolveMaxRows(Number.NaN)).toBeUndefined();
    expect(resolveMaxRows(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(resolveMaxRows(0)).toBe(1);
    expect(resolveMaxRows(-4)).toBe(1);
    expect(resolveMaxRows(2.7)).toBe(2);
    expect(resolveMaxRows(10)).toBe(10);
  });

  it("caps the scroller at the header row, maxRows rows and a scrollbar that takes room", () => {
    expect(contentMaxHeight(undefined, { header: 41, row: 40, scrollbar: 0 })).toBeUndefined();
    expect(contentMaxHeight(10, { header: 41, row: 40, scrollbar: 0 })).toBe(441);
    expect(contentMaxHeight(10, { header: 41, row: 40.5, scrollbar: 8 })).toBe(454);
    expect(contentMaxHeight(0, { header: 0, row: 40, scrollbar: Number.NaN })).toBe(40);
  });

  it("draws no more skeleton rows than the page or maxRows will show", () => {
    expect(contentSkeletonRows(undefined, 3, 50, 12)).toBe(12);
    expect(contentSkeletonRows("fill", 3, 50, 12)).toBe(12);
    expect(contentSkeletonRows("content", undefined, 50, 12)).toBe(12);
    expect(contentSkeletonRows("content", undefined, 5, 12)).toBe(5);
    expect(contentSkeletonRows("content", 3, 50, 12)).toBe(3);
    expect(contentSkeletonRows("content", 0, 50, 12)).toBe(1);
  });
});

describe('the table under height="content"', () => {
  it("takes no height from its parent and caps the scroller at maxRows rows", () => {
    render(<TableRenderer {...tableProps(rowsOf(25), { height: "content", maxRows: 10 })} />, {
      wrapper: wrapperFor([]),
    });
    expect(tableRoot()).toHaveAttribute("data-height", "content");
    expect(tableRoot().className).not.toMatch(/flex-1/);
    expect(scroller().className).not.toMatch(/flex-1/);
    expect(scroller()).toHaveAttribute("data-max-rows", "10");
    expect(scroller().style.maxHeight).toBe(`${10 * ROW_HEIGHT}px`);
    expect(mounted()).toBe(25);
  });

  it("clamps maxRows to a whole number of at least 1", () => {
    const { rerender } = render(
      <TableRenderer {...tableProps(rowsOf(5), { height: "content", maxRows: 0 })} />,
      { wrapper: wrapperFor([]) },
    );
    expect(scroller()).toHaveAttribute("data-max-rows", "1");
    expect(scroller().style.maxHeight).toBe(`${ROW_HEIGHT}px`);
    rerender(<TableRenderer {...tableProps(rowsOf(5), { height: "content", maxRows: 2.9 })} />);
    expect(scroller()).toHaveAttribute("data-max-rows", "2");
    expect(scroller().style.maxHeight).toBe(`${2 * ROW_HEIGHT}px`);
  });

  it("follows the row height in force (a view's row_height)", () => {
    render(
      <TableRenderer
        {...tableProps(rowsOf(5), {
          describe: describeWith({ row_height: 56 }),
          height: "content",
          maxRows: 3,
        })}
      />,
      { wrapper: wrapperFor([]) },
    );
    expect(scroller().style.maxHeight).toBe(`${3 * 56}px`);
  });

  it('ignores maxRows under height="fill" and draws exactly as before without height', () => {
    const { rerender } = render(<TableRenderer {...tableProps(rowsOf(5), { maxRows: 3 })} />, {
      wrapper: wrapperFor([]),
    });
    expect(tableRoot()).not.toHaveAttribute("data-height");
    expect(tableRoot().className).toMatch(/flex-1/);
    expect(scroller().className).toMatch(/flex-1/);
    expect(scroller()).not.toHaveAttribute("data-max-rows");
    expect(scroller().style.maxHeight).toBe("");
    expect(screen.getByTestId("infinite-sentinel").className).not.toMatch(/-mt-px/);
    rerender(<TableRenderer {...tableProps(rowsOf(5), { height: "fill", maxRows: 3 })} />);
    expect(scroller().style.maxHeight).toBe("");
  });

  it("with maxRows keeps the row window and loads Infinite in its own box", () => {
    render(
      <TableRenderer
        {...tableProps(rowsOf(500), {
          height: "content",
          maxRows: 10,
          virtualize: true,
          data: dataOf(rowsOf(500), { hasNextPage: true, total: 900 }),
        })}
      />,
      { wrapper: wrapperFor([]) },
    );
    expect(mounted()).toBeLessThan(500);
    expect(screen.queryAllByTestId("row-spacer").length).toBeGreaterThan(0);
    expect(sentinelObserver()?.options?.root).toBe(scroller());
  });

  it("without maxRows puts every row in the page's flow: no window, the viewport loads more", () => {
    render(
      <TableRenderer
        {...tableProps(rowsOf(500), {
          height: "content",
          virtualize: true,
          data: dataOf(rowsOf(500), { hasNextPage: true, total: 900 }),
        })}
      />,
      { wrapper: wrapperFor([]) },
    );
    expect(mounted()).toBe(500);
    expect(screen.queryAllByTestId("row-spacer")).toHaveLength(0);
    expect(scroller().style.maxHeight).toBe("");
    expect(sentinelObserver()?.options?.root ?? null).toBeNull();
  });

  it("draws min(maxRows, page size) skeleton rows while the first page loads", () => {
    render(
      <TableRenderer
        {...tableProps([], {
          height: "content",
          maxRows: 4,
          data: dataOf([], { isLoading: true, total: null }),
        })}
      />,
      { wrapper: wrapperFor([]) },
    );
    expect(screen.getAllByTestId("skeleton-row")).toHaveLength(4);
  });
});

describe("UdcDataView height", () => {
  it("hands height and maxRows to the table and drops the fill from the view and its frame", async () => {
    render(<UdcDataView collection="messages" height="content" maxRows={10} />, {
      wrapper: wrapperFor(rowsOf(2)),
    });
    await waitFor(() => expect(mounted()).toBe(2));
    const view = screen.getByTestId("data-view");
    expect(view).toHaveAttribute("data-height", "content");
    expect(view.className).not.toMatch(/flex-1/);
    const frame = screen.getByTestId("data-view-frame");
    expect(frame.className).not.toMatch(/flex-1/);
    expect(frame).not.toHaveAttribute("data-fill-box");
    expect(tableRoot()).toHaveAttribute("data-height", "content");
    expect(scroller()).toHaveAttribute("data-max-rows", "10");
  });

  it("left out, the view fills its parent as before", async () => {
    render(<UdcDataView collection="messages" maxRows={10} />, {
      wrapper: wrapperFor(rowsOf(2)),
    });
    await waitFor(() => expect(mounted()).toBe(2));
    const view = screen.getByTestId("data-view");
    expect(view).toHaveAttribute("data-height", "fill");
    expect(view.className).toMatch(/udc:min-h-0 udc:flex-1/);
    expect(screen.getByTestId("data-view-frame").className).toMatch(/udc:min-h-0 udc:flex-1/);
    expect(tableRoot()).not.toHaveAttribute("data-height");
    expect(scroller()).not.toHaveAttribute("data-max-rows");
  });

  it("gives a renderer that needs a height a box of its own, and passes it no height", async () => {
    const seen: RendererProps[] = [];
    const board: RendererEntry = {
      component: (p: RendererProps) => {
        seen.push(p);
        return <div data-testid="board" />;
      },
      icon: Table2,
      labelKey: "TAB_KANBAN",
      paging: false,
      editMode: false,
    };
    render(
      <UdcDataView collection="messages" renderers={{ board }} height="content" maxRows={10} />,
      { wrapper: wrapperFor([], { available_renderers: ["board"] }) },
    );
    await screen.findByTestId("board");
    const frame = screen.getByTestId("data-view-frame");
    expect(frame).toHaveAttribute("data-fill-box", "true");
    expect(frame.className).toMatch(/--udc-data-view-fill-height/);
    expect(seen.at(-1)?.height).toBeUndefined();
    expect(seen.at(-1)?.maxRows).toBeUndefined();
  });

  it("passes height and the resolved maxRows to a renderer that draws at its own height", async () => {
    const seen: RendererProps[] = [];
    const list: RendererEntry = {
      component: (p: RendererProps) => {
        seen.push(p);
        return <div data-testid="list" />;
      },
      icon: Table2,
      labelKey: "TAB_TABLE",
      paging: true,
      editMode: false,
      contentHeight: true,
    };
    render(
      <UdcDataView collection="messages" renderers={{ list }} height="content" maxRows={7.5} />,
      { wrapper: wrapperFor(rowsOf(2), { available_renderers: ["list"] }) },
    );
    await screen.findByTestId("list");
    expect(screen.getByTestId("data-view-frame")).not.toHaveAttribute("data-fill-box");
    expect(seen.at(-1)?.height).toBe("content");
    expect(seen.at(-1)?.maxRows).toBe(7);
  });
});
