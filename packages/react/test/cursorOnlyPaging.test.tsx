import type { DescribeResponse, ListResponse, Row } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { RENDERERS } from "../src/all";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { pagingStorageKey } from "../src/data-view/useDataViewState";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { at, describeMessages } from "./embedFixture";
import { type Call, mockUdcFetch, row } from "./fetchMock";

/**
 * A source that pages by cursor only (`capabilities.paging: ["cursor"]`, e.g. jsvola's `files`),
 * whose view asks for `pagination: "pages"` (the fixture's). It cannot answer `page.offset`.
 */
const cursorOnly: DescribeResponse = {
  ...describeMessages,
  capabilities: { ...describeMessages.capabilities, paging: ["cursor"] },
};
const ROWS: Row[] = ["a", "b", "c"].map((id) => row(id, 1, { subject: id, from: id }));

function mount(ui: ReactNode) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: cursorOnly }),
    list: (body) => {
      const page = body.page as { limit: number; offset?: number; cursor?: string };
      if (page.offset !== undefined) return { err: { code: "invalid", message: "no offset" } };
      const start = page.cursor ? Number(page.cursor) : 0;
      const rows = ROWS.slice(start, start + page.limit);
      const end = start + rows.length;
      const res: ListResponse = {
        rows,
        total: ROWS.length,
        next_cursor: end < ROWS.length ? String(end) : null,
      };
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
  return { ...render(ui, { wrapper }), calls: mock.calls as Call[] };
}

const listPages = (calls: Call[]) =>
  calls.filter((c) => c.action === "list").map((c) => c.body.page as Record<string, unknown>);

afterEach(() => {
  at("/");
  window.localStorage.clear();
});

describe("a cursor-only source (capabilities.paging without offset)", () => {
  it("ignores pagesPageSize (N6): it has no pages mode", async () => {
    const { calls } = mount(
      <UdcDataView collection="messages" pagingMode="pages" pagesPageSize={1} />,
    );
    await waitFor(() => expect(listPages(calls).length).toBeGreaterThan(0));
    expect(listPages(calls).every((p) => p.limit === 2 && p.offset === undefined)).toBe(true);
  });

  it("stays infinite and gets no Pages toggle, whatever the view's pagination", async () => {
    const { calls } = mount(<UdcDataView collection="messages" />);
    await waitFor(() => expect(listPages(calls).length).toBeGreaterThan(0));
    expect(listPages(calls).filter((p) => p.offset !== undefined)).toEqual([]);
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveTextContent(/Showing 2/));
    expect(screen.queryByTestId("paging-toggle")).toBeNull();
    expect(screen.queryByTestId("pager")).toBeNull();
  });

  it("ignores ?mode=pages, a remembered 'pages' and pagingMode='pages'", async () => {
    at("/?mode=pages");
    window.localStorage.setItem(pagingStorageKey("messages"), "pages");
    const { calls } = mount(<UdcDataView collection="messages" pagingMode="pages" />);
    await waitFor(() => expect(listPages(calls).length).toBeGreaterThan(0));
    expect(listPages(calls).filter((p) => p.offset !== undefined)).toEqual([]);
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveTextContent(/Showing 2/));
    expect(screen.queryByTestId("pager")).toBeNull();
  });
});
