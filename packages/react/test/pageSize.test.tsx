import { type DescribeResponse, type ListResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { at, describeMessages } from "./embedFixture";
import { type Call, mockUdcFetch, row } from "./fetchMock";

/** 450 rows, served by `offset` or by `cursor` (the next offset as a string). The view's `page_size_default` is 2. */
const N = 450;
const ALL: Row[] = Array.from({ length: N }, (_, i) =>
  row(`r${i + 1}`, 1, { subject: `S${i + 1}`, from: "x" }),
);

function mount(ui: ReactNode, describe: DescribeResponse = describeMessages) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: describe }),
    list: (body) => {
      const page = body.page as { limit: number; offset?: number; cursor?: string };
      const start = page.offset ?? (page.cursor ? Number(page.cursor) : 0);
      const rows = ALL.slice(start, start + page.limit);
      const end = start + rows.length;
      const res: ListResponse = { rows, total: N, next_cursor: end < N ? String(end) : null };
      return { ok: res };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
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
  return { ...render(ui, { wrapper }), calls: mock.calls as Call[], qc };
}

const listPages = (calls: Call[]) =>
  calls.filter((c) => c.action === "list").map((c) => c.body.page as Record<string, unknown>);
const lastPage = (calls: Call[]) => listPages(calls).at(-1);
const rowEl = (id: string) =>
  screen.getAllByTestId("row").find((r) => r.getAttribute("data-row-id") === id) as HTMLElement;

afterEach(() => {
  at("/");
  window.localStorage.clear();
});

describe("UdcDataView pageSize", () => {
  it("without it, the view's page_size_default pages", async () => {
    const { calls } = mount(<UdcDataView collection="messages" pagingMode="pages" />);
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 2, offset: 0 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–2 of 450"));
  });

  it("pages mode: limit and offset, the count and the pager all follow it", async () => {
    const { calls } = mount(
      <UdcDataView collection="messages" pagingMode="pages" pageSize={200} />,
    );
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 200, offset: 0 }));
    expect(listPages(calls).every((p) => p.limit === 200)).toBe(true);
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–200 of 450"));
    expect(screen.getByTestId("pager-status")).toHaveTextContent("Page 1 of 3");
    expect(screen.getByTestId("pager")).toHaveTextContent("200 per page");

    fireEvent.click(screen.getByTestId("pager-next"));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 200, offset: 200 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("201–400 of 450"));
    expect(window.location.search).toContain("p=2");

    fireEvent.click(screen.getByTestId("pager-page-3"));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 200, offset: 400 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("401–450 of 450"));
  });

  it("pages mode: a deep link to ?p=2 opens page 2 of that size", async () => {
    at("/?p=2");
    const { calls } = mount(
      <UdcDataView collection="messages" pagingMode="pages" pageSize={100} />,
    );
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 100, offset: 100 }));
    expect(listPages(calls).filter((p) => p.offset === 0)).toEqual([]);
  });

  it("infinite mode: every load asks for pageSize rows", async () => {
    const onActive = vi.fn();
    const { calls } = mount(
      <UdcDataView
        collection="messages"
        pagingMode="infinite"
        pageSize={200}
        onActiveRowChange={onActive}
      />,
    );
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 200 }));
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveTextContent("200 of 450"));
    // Past the last loaded row, the keys load the next page.
    fireEvent.click(rowEl("r200"));
    fireEvent.keyDown(rowEl("r200"), { key: "ArrowDown" });
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 200, cursor: "200" }));
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveTextContent("400 of 450"));
  });

  it("a new pageSize on a mounted view goes back to page 1, without a stray request", async () => {
    at("/?p=2");
    const onActive = vi.fn();
    const ui = (size: number, active: string) => (
      <UdcDataView
        collection="messages"
        pagingMode="pages"
        pageSize={size}
        activeRowId={active}
        onActiveRowChange={onActive}
      />
    );
    const { calls, rerender } = mount(ui(100, "r150"));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 100, offset: 100 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("101–200 of 450"));
    expect(rowEl("r150")).toHaveAttribute("data-active", "true");

    const before = listPages(calls).length;
    rerender(ui(200, "r150"));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 200, offset: 0 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–200 of 450"));
    // Page 2 of the new size (offset 200) is never asked for, and ?p= is gone.
    expect(listPages(calls).slice(before)).toEqual([{ limit: 200, offset: 0 }]);
    expect(window.location.search).not.toContain("p=");
    expect(screen.getByTestId("pager-status")).toHaveTextContent("Page 1 of 3");
    // The active row is on the new first page, and stays active.
    expect(rowEl("r150")).toHaveAttribute("data-active", "true");
    expect(onActive).not.toHaveBeenCalled();
  });

  it("two sizes do not share a cache entry", async () => {
    const ui = (size: number) => (
      <UdcDataView collection="messages" pagingMode="pages" pageSize={size} />
    );
    const { calls, qc, rerender } = mount(ui(50));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–50 of 450"));
    rerender(ui(200));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–200 of 450"));
    expect(listPages(calls).map((p) => p.limit)).toEqual([50, 200]);

    const limits = qc
      .getQueryCache()
      .findAll({ queryKey: ["udc", "list", "messages"] })
      .filter((q) => q.state.data !== undefined)
      .map((q) => (q.queryKey[3] as { limit: number; mode: string }).limit)
      .sort((a, b) => a - b);
    expect(limits).toEqual([50, 200]);

    // Back to 50: the rows come from its own entry, not from the 200 one.
    rerender(ui(50));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–50 of 450"));
    expect(screen.getAllByTestId("row")).toHaveLength(50);
  });
});

/** The fixture's view (`page_size_default: 2`) with `page_size_pages: 5`. */
const withPagesSize: DescribeResponse = {
  ...describeMessages,
  view: ViewConfigSchema.parse({ ...describeMessages.view, page_size_pages: 5 }),
};

describe("UdcDataView pagesPageSize (N6)", () => {
  it("pages mode: pagesPageSize rows a page, counted and paged by it", async () => {
    const { calls } = mount(
      <UdcDataView collection="messages" pagingMode="pages" pagesPageSize={10} />,
    );
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 10, offset: 0 }));
    expect(listPages(calls).every((p) => p.limit === 10)).toBe(true);
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–10 of 450"));
    expect(screen.getAllByTestId("row")).toHaveLength(10);
    expect(screen.getByTestId("pager-status")).toHaveTextContent("Page 1 of 45");
    fireEvent.click(screen.getByTestId("pager-next"));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 10, offset: 10 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("11–20 of 450"));
  });

  it("infinite mode: pagesPageSize is not read, every load asks for page_size_default", async () => {
    const { calls } = mount(
      <UdcDataView collection="messages" pagingMode="infinite" pagesPageSize={10} />,
    );
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 2 }));
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveTextContent("2 of 450"));
    expect(listPages(calls).every((p) => p.limit === 2)).toBe(true);
  });

  it("infinite mode: with pageSize too, every load asks for pageSize", async () => {
    const { calls } = mount(
      <UdcDataView collection="messages" pagingMode="infinite" pageSize={50} pagesPageSize={10} />,
    );
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 50 }));
    expect(listPages(calls).every((p) => p.limit === 50)).toBe(true);
  });

  it("the view's page_size_pages does the same without the prop", async () => {
    const pages = mount(<UdcDataView collection="messages" pagingMode="pages" />, withPagesSize);
    await waitFor(() => expect(lastPage(pages.calls)).toEqual({ limit: 5, offset: 0 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–5 of 450"));
    pages.unmount();

    const infinite = mount(
      <UdcDataView collection="messages" pagingMode="infinite" />,
      withPagesSize,
    );
    await waitFor(() => expect(lastPage(infinite.calls)).toEqual({ limit: 2 }));
    expect(listPages(infinite.calls).every((p) => p.limit === 2)).toBe(true);
  });

  it("the prop beats the view's page_size_pages, and page_size_pages beats pageSize", async () => {
    const prop = mount(
      <UdcDataView collection="messages" pagingMode="pages" pagesPageSize={10} pageSize={20} />,
      withPagesSize,
    );
    await waitFor(() => expect(lastPage(prop.calls)).toEqual({ limit: 10, offset: 0 }));
    expect(listPages(prop.calls).every((p) => p.limit === 10)).toBe(true);
    prop.unmount();

    const view = mount(
      <UdcDataView collection="messages" pagingMode="pages" pageSize={20} />,
      withPagesSize,
    );
    await waitFor(() => expect(lastPage(view.calls)).toEqual({ limit: 5, offset: 0 }));
    expect(listPages(view.calls).every((p) => p.limit === 5)).toBe(true);
  });

  it("an invalid pagesPageSize falls through to the next rule", async () => {
    const { calls } = mount(
      <UdcDataView collection="messages" pagingMode="pages" pagesPageSize={0} pageSize={20} />,
    );
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 20, offset: 0 }));
  });

  it("a switch of mode lands on page 1 and loads at the new mode's size, each way", async () => {
    at("/?p=3");
    const onCount = vi.fn();
    const { calls } = mount(
      <UdcDataView
        collection="messages"
        pagingMode="pages"
        pagesPageSize={10}
        pageSize={50}
        onCount={onCount}
      />,
    );
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 10, offset: 20 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("21–30 of 450"));
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith(
        expect.objectContaining({ total: 450, loaded: 10, mode: "pages" }),
      ),
    );

    fireEvent.click(screen.getByTestId("paging-infinite"));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 50 }));
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveTextContent("50 of 450"));
    expect(screen.getAllByTestId("row")).toHaveLength(50);
    expect(window.location.search).not.toContain("p=");
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith(
        expect.objectContaining({ total: 450, loaded: 50, mode: "infinite" }),
      ),
    );

    fireEvent.click(screen.getByTestId("paging-pages"));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 10, offset: 0 }));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–10 of 450"));
    expect(screen.getAllByTestId("row")).toHaveLength(10);
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith(
        expect.objectContaining({ total: 450, loaded: 10, mode: "pages" }),
      ),
    );
    // No page of one mode's size was ever asked for in the other mode.
    for (const p of listPages(calls)) {
      expect(p.limit).toBe(p.offset === undefined ? 50 : 10);
    }
  });

  it("pageSize alone keeps its 0.21 meaning in both modes", async () => {
    const { calls } = mount(<UdcDataView collection="messages" pagingMode="pages" pageSize={20} />);
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 20, offset: 0 }));
    fireEvent.click(screen.getByTestId("paging-infinite"));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 20 }));
    expect(listPages(calls).every((p) => p.limit === 20)).toBe(true);
  });

  it("a new pagesPageSize on a mounted view goes back to page 1", async () => {
    at("/?p=2");
    const ui = (size: number) => (
      <UdcDataView collection="messages" pagingMode="pages" pagesPageSize={size} />
    );
    const { calls, rerender } = mount(ui(10));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 10, offset: 10 }));
    const before = listPages(calls).length;
    rerender(ui(25));
    await waitFor(() => expect(lastPage(calls)).toEqual({ limit: 25, offset: 0 }));
    expect(listPages(calls).slice(before)).toEqual([{ limit: 25, offset: 0 }]);
    expect(window.location.search).not.toContain("p=");
  });
});
