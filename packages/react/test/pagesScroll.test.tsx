import type { ListResponse, Row } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { RENDERERS } from "../src/all";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { at, describeMessages } from "./embedFixture";
import { mockUdcFetch, row } from "./fetchMock";

/** 60 rows by offset, 20 to a page: three pages. */
const N = 60;
const ALL: Row[] = Array.from({ length: N }, (_, i) =>
  row(`r${i + 1}`, 1, { subject: `S${i + 1}`, from: "x" }),
);

function mount(ui: ReactNode) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: describeMessages }),
    list: (body) => {
      const page = body.page as { limit: number; offset?: number };
      const start = page.offset ?? 0;
      const rows = ALL.slice(start, start + page.limit);
      const res: ListResponse = { rows, total: N, next_cursor: null };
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
  return render(ui, { wrapper });
}

const view = <UdcDataView collection="messages" pagingMode="pages" pageSize={20} selectable />;

afterEach(() => {
  at("/");
  window.localStorage.clear();
});

describe("pages mode: another page opens at its first row", () => {
  it("table: the pager's › scrolls the table back to the top", async () => {
    mount(view);
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–20 of 60"));
    const scroller = screen.getByTestId("table-scroll");
    scroller.scrollTop = 900;
    fireEvent.scroll(scroller);

    fireEvent.click(screen.getByTestId("pager-next"));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("21–40 of 60"));
    expect(screen.getByTestId("table-scroll").scrollTop).toBe(0);

    // A page number does the same.
    screen.getByTestId("table-scroll").scrollTop = 900;
    fireEvent.click(screen.getByTestId("pager-page-3"));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("41–60 of 60"));
    expect(screen.getByTestId("table-scroll").scrollTop).toBe(0);
  });

  it("cards: the pager's › scrolls the cards back to the top", async () => {
    mount(view);
    await waitFor(() => expect(screen.getByTestId("tab-cards")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("tab-cards"));
    await waitFor(() => expect(screen.getAllByTestId("card")).toHaveLength(20));
    const scroller = screen.getByTestId("cards-scroll");
    scroller.scrollTop = 900;

    fireEvent.click(screen.getByTestId("pager-next"));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("21–40 of 60"));
    await waitFor(() => expect(screen.getAllByTestId("card-title")[0]).toHaveTextContent("S21"));
    expect(screen.getByTestId("cards-scroll").scrollTop).toBe(0);
  });

  it("a selection made on page 1 is still there on page 2", async () => {
    mount(view);
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–20 of 60"));
    const boxes = screen.getAllByTestId("select-row");
    fireEvent.click(boxes[0] as HTMLElement);
    fireEvent.click(boxes[1] as HTMLElement);
    await waitFor(() =>
      expect(screen.getByTestId("bulk-count")).toHaveAttribute("data-count", "2"),
    );

    fireEvent.click(screen.getByTestId("pager-next"));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("21–40 of 60"));
    expect(screen.getByTestId("bulk-count")).toHaveAttribute("data-count", "2");

    fireEvent.click(screen.getByTestId("pager-prev"));
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–20 of 60"));
    const back = screen.getAllByTestId("select-row");
    expect(back[0]).toBeChecked();
    expect(back[1]).toBeChecked();
  });
});
