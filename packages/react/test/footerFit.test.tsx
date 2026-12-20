// O2 (0.23.0): `chrome.footerPlacement` (Infinite's last line pinned under the list, where the
// pager stands) and `height="fit"` (as tall as what the view shows, at most what `"fill"` gives).
// jsdom lays nothing out: these check the markup and the classes; the browser spec
// (examples/app/cypress/e2e/footer-fit.cy.ts) measures.
import { type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { Table2 } from "lucide-react";
import type { ReactNode } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CardRenderer, type CardRendererProps } from "../src/cards/CardRenderer";
import { resolveChrome, resolvePagerOptions } from "../src/data-view/chrome";
import { DataViewPagerContext } from "../src/data-view/pagerContext";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { RendererEntry, RendererProps } from "../src/renderers/types";
import { TableRenderer, type TableRendererProps } from "../src/table";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const rowsOf = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) =>
    row(`m${i}`, 1, { subject: `Subject ${i}`, from: "ana", folder: "inbox" }),
  );

function describeWith(view: Record<string, unknown> = {}): DescribeResponse {
  return {
    ...describeMessages,
    view: ViewConfigSchema.parse({
      available_renderers: ["table", "cards"],
      columns: [{ field: "subject" }, { field: "from" }],
      card_options: { title_field: "subject" },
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

function cardProps(rows: Row[], o: Partial<CardRendererProps> = {}): CardRendererProps {
  return {
    collection: "messages",
    describe: describeWith(),
    data: dataOf(rows),
    mode: "infinite",
    page: 1,
    limit: 50,
    onPage: vi.fn(),
    filtered: false,
    onClearFilters: vi.fn(),
    resetKey: "",
    ...o,
  };
}

const scroller = () => screen.getByTestId("table-scroll");
const tableRoot = () => scroller().parentElement as HTMLElement;
const footerBar = () => screen.getByTestId("infinite-footer");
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

describe("resolveChrome: footerPlacement", () => {
  it("is inline in every preset unless the host pins it", () => {
    expect(resolveChrome(undefined).footerPlacement).toBe("inline");
    expect(resolveChrome("embedded").footerPlacement).toBe("inline");
    expect(resolveChrome("bare").footerPlacement).toBe("inline");
    expect(resolveChrome({ footerPlacement: "pinned" }).footerPlacement).toBe("pinned");
    expect(resolveChrome({ preset: "embedded", footerPlacement: "pinned" })).toMatchObject({
      footer: true,
      footerPlacement: "pinned",
    });
    // An unknown word is today's placement.
    expect(resolveChrome({ footerPlacement: "sticky" as never }).footerPlacement).toBe("inline");
  });
});

describe("resolveChrome: footerPlacement after-rows and pager.afterRows (P1)", () => {
  it("keeps after-rows in every preset; only an opt-in sets it", () => {
    expect(resolveChrome({ footerPlacement: "after-rows" }).footerPlacement).toBe("after-rows");
    expect(resolveChrome({ preset: "embedded", footerPlacement: "after-rows" })).toMatchObject({
      footer: true,
      footerPlacement: "after-rows",
    });
    expect(resolveChrome({ preset: "bare", footerPlacement: "after-rows" })).toMatchObject({
      footer: false,
      footerPlacement: "after-rows",
    });
    expect(resolveChrome({ footerPlacement: "afterRows" as never }).footerPlacement).toBe("inline");
  });

  it("pager.afterRows: top unless centre is asked for", () => {
    expect(resolveChrome(undefined).pager.afterRows).toBe("top");
    expect(resolveChrome({ pager: { afterRows: "center" } }).pager.afterRows).toBe("center");
    expect(resolveChrome({ pager: { afterRows: "middle" as never } }).pager.afterRows).toBe("top");
    expect(resolvePagerOptions({ afterRows: "center", ends: false })).toMatchObject({
      afterRows: "center",
      ends: false,
    });
  });
});

describe("the table's Infinite footer, by placement", () => {
  it("inline (default): the last thing inside the scroller, as in 0.22", () => {
    render(<TableRenderer {...tableProps(rowsOf(5))} />, { wrapper: wrapperFor([]) });
    expect(scroller()).toContainElement(footerBar());
    expect(footerBar()).toHaveAttribute("data-placement", "inline");
    expect(footerBar().className).toMatch(/udc:sticky udc:left-0/);
    // O3: 3rem high (h-12) and no padding until `--udc-footer-height` / `-padding` are set.
    expect(footerBar().className).toContain("udc:h-[var(--udc-footer-height,3rem)]");
    expect(footerBar().className).toContain("udc:p-[var(--udc-footer-padding,0)]");
    expect(footerBar().className).not.toMatch(/border-t/);
    expect(footerBar()).toHaveTextContent("All 5 rows loaded");
  });

  it("pinned: a bar under the scroller, where the pager stands, with its line and ground", () => {
    render(<TableRenderer {...tableProps(rowsOf(5), { footerPlacement: "pinned" })} />, {
      wrapper: wrapperFor([]),
    });
    const bar = footerBar();
    expect(scroller()).not.toContainElement(bar);
    expect(bar.parentElement).toBe(tableRoot());
    expect(bar.previousElementSibling).toBe(scroller());
    expect(bar).toHaveAttribute("data-placement", "pinned");
    expect(bar).toHaveAttribute("data-part", "infinite-footer");
    expect(bar.className).toMatch(/udc:shrink-0 udc:border-t udc:border-border/);
    // O3: the pager's 2.75rem (min-h-11) and px-3 until the footer tokens are set.
    expect(bar.className).toContain("udc:min-h-[var(--udc-footer-height,2.75rem)]");
    expect(bar.className).toContain("udc:p-[var(--udc-footer-padding,0_0.75rem)]");
    expect(bar.className).toMatch(/udc:bg-surface/);
    expect(bar).toHaveTextContent("All 5 rows loaded");
    // The sentinel stays in the scroller and observes it.
    expect(scroller()).toContainElement(screen.getByTestId("infinite-sentinel"));
    expect(sentinelObserver()?.options?.root).toBe(scroller());
  });

  it("pinned: empty at its height while a next page is to come, then Loading more…", () => {
    const { rerender } = render(
      <TableRenderer
        {...tableProps(rowsOf(5), {
          footerPlacement: "pinned",
          data: dataOf(rowsOf(5), { hasNextPage: true, total: 90 }),
        })}
      />,
      { wrapper: wrapperFor([]) },
    );
    expect(footerBar()).toBeEmptyDOMElement();
    expect(footerBar().className).toContain("udc:min-h-[var(--udc-footer-height,2.75rem)]");
    rerender(
      <TableRenderer
        {...tableProps(rowsOf(5), {
          footerPlacement: "pinned",
          data: dataOf(rowsOf(5), { hasNextPage: true, isFetchingNextPage: true, total: 90 }),
        })}
      />,
    );
    expect(footerBar()).toHaveTextContent("Loading more…");
  });

  it("footer: false draws no bar; pages mode keeps its pager and no Infinite bar", () => {
    const { rerender } = render(
      <TableRenderer {...tableProps(rowsOf(5), { footerPlacement: "pinned", footer: false })} />,
      { wrapper: wrapperFor([]) },
    );
    expect(screen.queryByTestId("infinite-footer")).toBeNull();
    rerender(
      <TableRenderer {...tableProps(rowsOf(5), { footerPlacement: "pinned", mode: "pages" })} />,
    );
    expect(screen.queryByTestId("infinite-footer")).toBeNull();
    expect(screen.getByTestId("pager").previousElementSibling).toBe(scroller());
  });
});

describe("the cards' Infinite footer, by placement", () => {
  it("inline inside the grid's scroller, pinned under it", () => {
    const { rerender } = render(<CardRenderer {...cardProps(rowsOf(3))} />, {
      wrapper: wrapperFor([]),
    });
    expect(screen.getByTestId("cards-scroll")).toContainElement(footerBar());
    rerender(<CardRenderer {...cardProps(rowsOf(3), { footerPlacement: "pinned" })} />);
    const bar = footerBar();
    expect(screen.getByTestId("cards-scroll")).not.toContainElement(bar);
    expect(bar.previousElementSibling).toBe(screen.getByTestId("cards-scroll"));
    expect(bar.className).toMatch(/udc:border-t/);
    expect(bar).toHaveTextContent("All 3 rows loaded");
  });
});

describe('the table under height="fit"', () => {
  it("takes its content's height as its basis and shrinks to its parent's", () => {
    render(<TableRenderer {...tableProps(rowsOf(10), { height: "fit", maxRows: 3 })} />, {
      wrapper: wrapperFor([]),
    });
    expect(tableRoot()).toHaveAttribute("data-height", "fit");
    expect(tableRoot().className).toMatch(/udc:min-h-0 udc:flex-initial/);
    expect(tableRoot().className).not.toMatch(/flex-1|flex-none/);
    expect(scroller().className).toMatch(/udc:min-h-0 udc:flex-initial/);
    expect(scroller().className).toMatch(/udc:overflow-auto/);
    expect(scroller().className).not.toMatch(/flex-1/);
    // maxRows is `"content"`'s: ignored here.
    expect(scroller()).not.toHaveAttribute("data-max-rows");
    expect(scroller().style.maxHeight).toBe("");
    expect(screen.getByTestId("infinite-sentinel").className).toMatch(/-mt-px/);
  });

  it("keeps the row window and loads Infinite in its own scroller", () => {
    render(
      <TableRenderer
        {...tableProps(rowsOf(500), {
          height: "fit",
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

  it("the cards follow", () => {
    render(<CardRenderer {...cardProps(rowsOf(3), { height: "fit" })} />, {
      wrapper: wrapperFor([]),
    });
    const scroll = screen.getByTestId("cards-scroll");
    expect(scroll.className).toMatch(/udc:min-h-0 udc:flex-initial/);
    expect(scroll.className).not.toMatch(/flex-1/);
    expect(scroll.parentElement).toHaveAttribute("data-height", "fit");
  });
});

describe("UdcDataView: footerPlacement and height", () => {
  it("passes chrome.footerPlacement to the table: the bar under the scroller", async () => {
    render(
      <UdcDataView
        collection="messages"
        pagingMode="infinite"
        chrome={{ footerPlacement: "pinned" }}
      />,
      { wrapper: wrapperFor(rowsOf(3)) },
    );
    await waitFor(() => expect(mounted()).toBe(3));
    await screen.findByText("All 3 rows loaded");
    expect(footerBar()).toHaveAttribute("data-placement", "pinned");
    expect(scroller()).not.toContainElement(footerBar());
  });

  it('height="fit": the view, its frame and the table take their content height, capped', async () => {
    render(<UdcDataView collection="messages" height="fit" maxRows={4} />, {
      wrapper: wrapperFor(rowsOf(2)),
    });
    await waitFor(() => expect(mounted()).toBe(2));
    const view = screen.getByTestId("data-view");
    expect(view).toHaveAttribute("data-height", "fit");
    expect(view.className).toMatch(/udc:max-h-full udc:min-h-0 udc:flex-initial/);
    expect(view.className).not.toMatch(/flex-1/);
    const frame = screen.getByTestId("data-view-frame");
    expect(frame.className).toMatch(/udc:min-h-0 udc:flex-initial/);
    expect(frame.className).not.toMatch(/flex-1/);
    expect(frame).not.toHaveAttribute("data-fill-box");
    expect(tableRoot()).toHaveAttribute("data-height", "fit");
    expect(scroller()).not.toHaveAttribute("data-max-rows");
  });

  it('height="fit" on a tab whose renderer needs a height: "fill", and no height passed', async () => {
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
    render(<UdcDataView collection="messages" renderers={{ board }} height="fit" />, {
      wrapper: wrapperFor([], { available_renderers: ["board"] }),
    });
    await screen.findByTestId("board");
    const view = screen.getByTestId("data-view");
    expect(view).toHaveAttribute("data-height", "fill");
    expect(view.className).toMatch(/udc:min-h-0 udc:flex-1/);
    expect(screen.getByTestId("data-view-frame").className).toMatch(/udc:min-h-0 udc:flex-1/);
    expect(seen.at(-1)?.height).toBeUndefined();
  });

  it("neither option: the view fills and the table's last line is inline, as in 0.22", async () => {
    render(<UdcDataView collection="messages" pagingMode="infinite" />, {
      wrapper: wrapperFor(rowsOf(3)),
    });
    await screen.findByText("All 3 rows loaded");
    expect(screen.getByTestId("data-view")).toHaveAttribute("data-height", "fill");
    expect(tableRoot()).not.toHaveAttribute("data-height");
    expect(scroller()).toContainElement(footerBar());
  });
});

describe('footerPlacement "after-rows" (P1)', () => {
  const room = (edge: "above" | "below") => screen.queryByTestId(`footer-room-${edge}`);

  it('under "fill": the scroller as tall as its rows, the bar under it, the room under the bar', () => {
    render(<TableRenderer {...tableProps(rowsOf(4), { footerPlacement: "after-rows" })} />, {
      wrapper: wrapperFor([]),
    });
    // The root still fills the frame.
    expect(tableRoot().className).toMatch(/udc:min-h-0 udc:flex-1/);
    expect(tableRoot()).not.toHaveAttribute("data-height");
    expect(scroller().className).toMatch(/udc:min-h-0 udc:flex-initial/);
    expect(scroller().className).not.toMatch(/flex-1/);
    expect(screen.getByTestId("infinite-sentinel").className).toMatch(/-mt-px/);
    const bar = footerBar();
    expect(bar).toHaveAttribute("data-placement", "after-rows");
    expect(bar.previousElementSibling).toBe(scroller());
    // Drawn as the pinned bar: its line, its ground, the pager's height.
    expect(bar.className).toMatch(/udc:shrink-0 udc:border-t udc:border-border udc:bg-surface/);
    expect(bar.className).toContain("udc:min-h-[var(--udc-footer-height,2.75rem)]");
    expect(bar).toHaveTextContent("All 4 rows loaded");
    const below = room("below");
    expect(below).not.toBeNull();
    expect(below?.previousElementSibling).toBe(bar);
    expect(below).toHaveAttribute("aria-hidden", "true");
    expect(below?.className).toMatch(/udc:min-h-0 udc:flex-1/);
    expect(below?.className).not.toMatch(/bg-/);
    expect(room("above")).toBeNull();
    expect(sentinelObserver()?.options?.root).toBe(scroller());
  });

  it('under "fit" and "content" it is "pinned": no room', () => {
    const { rerender } = render(
      <TableRenderer
        {...tableProps(rowsOf(4), { footerPlacement: "after-rows", height: "fit" })}
      />,
      { wrapper: wrapperFor([]) },
    );
    expect(footerBar().previousElementSibling).toBe(scroller());
    expect(footerBar().className).toMatch(/udc:border-t/);
    expect(room("below")).toBeNull();
    expect(scroller().className).toMatch(/udc:min-h-0 udc:flex-initial/);
    rerender(
      <TableRenderer
        {...tableProps(rowsOf(4), { footerPlacement: "after-rows", height: "content" })}
      />,
    );
    expect(footerBar().previousElementSibling).toBe(scroller());
    expect(room("below")).toBeNull();
    expect(scroller().className).not.toMatch(/flex-initial|flex-1/);
  });

  it("no footer drawn (no rows, footer: false): the scroller fills as under fill", () => {
    const { rerender } = render(
      <TableRenderer {...tableProps([], { footerPlacement: "after-rows" })} />,
      { wrapper: wrapperFor([]) },
    );
    expect(room("below")).toBeNull();
    expect(scroller().className).toMatch(/udc:min-h-0 udc:flex-1/);
    rerender(
      <TableRenderer
        {...tableProps(rowsOf(4), { footerPlacement: "after-rows", footer: false })}
      />,
    );
    expect(screen.queryByTestId("infinite-footer")).toBeNull();
    expect(room("below")).toBeNull();
    expect(scroller().className).toMatch(/udc:min-h-0 udc:flex-1/);
  });

  it("pages: the pager right under the rows; centred, a room on either side", () => {
    const { rerender } = render(
      <TableRenderer
        {...tableProps(rowsOf(4), { footerPlacement: "after-rows", mode: "pages" })}
      />,
      { wrapper: wrapperFor([]) },
    );
    const pager = () => screen.getByTestId("pager");
    expect(pager().previousElementSibling).toBe(scroller());
    expect(room("below")?.previousElementSibling).toBe(pager());
    expect(room("above")).toBeNull();
    expect(screen.queryByTestId("infinite-footer")).toBeNull();
    rerender(
      <DataViewPagerContext.Provider value={resolvePagerOptions({ afterRows: "center" })}>
        <TableRenderer
          {...tableProps(rowsOf(4), { footerPlacement: "after-rows", mode: "pages" })}
        />
      </DataViewPagerContext.Provider>,
    );
    expect(room("above")?.previousElementSibling).toBe(scroller());
    expect(pager().previousElementSibling).toBe(room("above"));
    expect(room("below")?.previousElementSibling).toBe(pager());
    expect(room("above")?.className).toBe(room("below")?.className);
  });

  it('pager.afterRows "center" does nothing under another placement', () => {
    render(
      <DataViewPagerContext.Provider value={resolvePagerOptions({ afterRows: "center" })}>
        <TableRenderer {...tableProps(rowsOf(4), { footerPlacement: "pinned", mode: "pages" })} />
      </DataViewPagerContext.Provider>,
      { wrapper: wrapperFor([]) },
    );
    expect(screen.getByTestId("pager").previousElementSibling).toBe(scroller());
    expect(screen.getByTestId("pager").nextElementSibling).toBeNull();
    expect(room("above")).toBeNull();
    expect(scroller().className).toMatch(/udc:min-h-0 udc:flex-1/);
  });

  it("the cards follow, Infinite and Pages", () => {
    const { rerender } = render(
      <CardRenderer {...cardProps(rowsOf(3), { footerPlacement: "after-rows" })} />,
      { wrapper: wrapperFor([]) },
    );
    const scroll = () => screen.getByTestId("cards-scroll");
    expect(scroll().className).toMatch(/udc:min-h-0 udc:flex-initial/);
    expect(footerBar().previousElementSibling).toBe(scroll());
    expect(footerBar()).toHaveAttribute("data-placement", "after-rows");
    expect(room("below")?.previousElementSibling).toBe(footerBar());
    rerender(
      <DataViewPagerContext.Provider value={resolvePagerOptions({ afterRows: "center" })}>
        <CardRenderer {...cardProps(rowsOf(3), { footerPlacement: "after-rows", mode: "pages" })} />
      </DataViewPagerContext.Provider>,
    );
    expect(room("above")?.previousElementSibling).toBe(scroll());
    expect(screen.getByTestId("pager").previousElementSibling).toBe(room("above"));
    expect(room("below")?.previousElementSibling).toBe(screen.getByTestId("pager"));
  });

  it("UdcDataView passes chrome.footerPlacement and chrome.pager.afterRows", async () => {
    render(
      <UdcDataView
        collection="messages"
        pagingMode="pages"
        chrome={{ footerPlacement: "after-rows", pager: { afterRows: "center" } }}
      />,
      { wrapper: wrapperFor(rowsOf(3)) },
    );
    await waitFor(() => expect(mounted()).toBe(3));
    const pager = await screen.findByTestId("pager");
    expect(pager.previousElementSibling).toBe(room("above"));
    expect(room("below")?.previousElementSibling).toBe(pager);
  });
});
