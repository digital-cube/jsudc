// N12 (0.22.0): `chrome="bare"`, a collection's table flowing in the page (a record page's
// "Devices at the location"): no toolbar, footer, frame or inner scroll; one load of the page
// size; the view's columns, the host's cells, `onRowActivate` unchanged. And `chrome.footer`.
import { type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { createCellRegistry } from "../src/cells/registry";
import { resolveChrome, UdcDataView } from "../src/data-view/UdcDataView";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { type Call, listOf, mockUdcFetch, row } from "./fetchMock";

const ROWS: Row[] = [
  row("d1", 1, { subject: "Router", from: "ana", folder: "inbox" }),
  row("d2", 1, { subject: "Switch", from: "bob", folder: "inbox" }),
  row("d3", 1, { subject: "Camera", from: "cid", folder: "inbox" }),
];

/** A view that pages, selects (bulk actions) and draws `from` with a host cell. */
const DESCRIBE: DescribeResponse = {
  ...describeMessages,
  view: ViewConfigSchema.parse({
    available_renderers: ["table", "cards"],
    columns: [{ field: "subject" }, { field: "from", render: "sender" }],
    card_options: { title_field: "subject" },
    search: { fields: ["subject"] },
    filters: [{ field: "read", kind: "bool" }],
    pagination: "pages",
    page_size_default: 3,
    multiselect: true,
  }),
};

const cells = createCellRegistry({
  name: "sender",
  component: ({ value }: { value: unknown }) => (
    <b data-testid="sender-cell">{`@${String(value)}`}</b>
  ),
});

/** The data view under the providers; every `list` answers 3 of 8 rows and a next cursor. */
function mount(chrome: Parameters<typeof resolveChrome>[0], extra = {}) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: DESCRIBE }),
    list: () => ({ ok: listOf(ROWS, 8, "next") }),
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
  const utils = render(
    <UdcDataView collection="messages" cells={cells} chrome={chrome} {...extra} />,
    { wrapper },
  );
  return { ...utils, calls: mock.calls };
}

const lists = (calls: Call[]) => calls.filter((c) => c.action === "list");
const bodyRows = () => screen.queryAllByTestId("row");

// The sentinel's observers report "in view" at once: a list that would load more, does.
const savedIO = globalThis.IntersectionObserver;
beforeAll(() => {
  globalThis.IntersectionObserver = class {
    constructor(private cb: IntersectionObserverCallback) {}
    observe(el: Element) {
      this.cb(
        [{ isIntersecting: true, target: el } as unknown as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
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

describe("resolveChrome: bare and footer", () => {
  it("bare resolves every part off, the footer and the bulk bar too", () => {
    expect(resolveChrome("bare")).toMatchObject({
      preset: "bare",
      header: false,
      tabs: false,
      pagingToggle: false,
      docTab: false,
      sourceTab: false,
      frame: false,
      toolbar: false,
      search: false,
      chips: false,
      filterBuilder: false,
      freshness: false,
      count: false,
      columnsMenu: false,
      bulkBar: false,
      footer: false,
    });
    expect(resolveChrome({ preset: "bare" })).toEqual(resolveChrome("bare"));
  });

  it("a flag of bare's own comes back when the host asks", () => {
    expect(resolveChrome({ preset: "bare", footer: true })).toMatchObject({
      preset: "bare",
      footer: true,
      toolbar: false,
    });
    expect(resolveChrome({ preset: "bare", toolbar: true }).search).toBe(true);
    expect(resolveChrome({ preset: "bare", bulkBar: true }).bulkBar).toBe(true);
  });

  it("full and embedded keep the footer; it is a flag of its own there", () => {
    expect(resolveChrome(undefined)).toMatchObject({ preset: "full", footer: true });
    expect(resolveChrome("embedded")).toMatchObject({ preset: "embedded", footer: true });
    expect(resolveChrome({ footer: false })).toMatchObject({ preset: "full", footer: false });
    // An unknown preset is `full`, as before.
    expect(resolveChrome({ preset: "minimal" as never }).preset).toBe("full");
  });
});

describe('UdcDataView chrome="bare"', () => {
  it("draws the view's columns and the rows, and nothing around them", async () => {
    const { calls } = mount("bare");
    await waitFor(() => expect(bodyRows()).toHaveLength(3));

    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent ?? "");
    expect(headers.some((h) => /subject/i.test(h))).toBe(true);
    expect(headers.some((h) => /from/i.test(h))).toBe(true);
    expect(screen.queryByTestId("toolbar")).toBeNull();
    expect(screen.queryByTestId("data-view-title")).toBeNull();
    expect(screen.queryByTestId("tab-switch")).toBeNull();
    expect(screen.queryByTestId("paging-toggle")).toBeNull();
    expect(screen.queryByTestId("pager")).toBeNull();
    expect(screen.queryByTestId("infinite-footer")).toBeNull();
    expect(screen.getByTestId("data-view-frame")).toHaveAttribute("data-framed", "false");
    // As tall as its rows, whatever `height` says.
    expect(screen.getByTestId("data-view")).toHaveAttribute("data-height", "content");
    expect(screen.getByTestId("table-scroll")).toHaveAttribute("data-flow", "page");

    // No vertical scroller anywhere in the view: sideways only, inside the table's own box.
    for (const el of screen.getByTestId("data-view").querySelectorAll<HTMLElement>("*")) {
      expect(el.getAttribute("class") ?? "").not.toMatch(/overflow-(y-)?(auto|scroll)\b/);
    }
    expect(screen.getByTestId("table-scroll").className).toMatch(/overflow-x-auto/);
    // The header row is a plain first row: no scroller to stick to.
    const thead = screen.getByTestId("table-scroll").querySelector("thead");
    expect(thead?.className ?? "").not.toMatch(/sticky/);

    // One request of the page size, never a second, though the source has a next page and the
    // sentinel is "in view".
    await new Promise((r) => setTimeout(r, 30));
    expect(lists(calls)).toHaveLength(1);
    expect(lists(calls)[0]?.body.page).toEqual({ limit: 3 });
  });

  it("loads `pageSize` rows, whatever the view's pages size; onCount hears total and loaded", async () => {
    const onCount = vi.fn();
    const { calls } = mount("bare", { pageSize: 2, pagesPageSize: 9, onCount });
    await waitFor(() => expect(onCount).toHaveBeenCalled());
    expect(lists(calls)[0]?.body.page).toEqual({ limit: 2 });
    expect(onCount).toHaveBeenLastCalledWith(
      expect.objectContaining({ total: 8, loaded: 3, filtered: false }),
    );
  });

  it("ignores `height` and `maxRows`: every loaded row in the page's flow", async () => {
    mount("bare", { height: "fill", maxRows: 1 });
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(screen.getByTestId("data-view")).toHaveAttribute("data-height", "content");
    expect(screen.getByTestId("table-scroll")).not.toHaveAttribute("data-max-rows");
  });

  it("a row click calls onRowActivate with the row", async () => {
    const onRowActivate = vi.fn();
    mount("bare", { onRowActivate });
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    const second = bodyRows()[1];
    if (!second) throw new Error("no second row");
    fireEvent.click(second);
    expect(onRowActivate).toHaveBeenCalledWith(
      expect.objectContaining({ __meta: expect.objectContaining({ id: "d2" }) }),
    );
  });

  it("draws the same host cell as the full list", async () => {
    const full = mount(undefined);
    await waitFor(() => expect(screen.getAllByTestId("sender-cell")).toHaveLength(3));
    const inFull = screen.getAllByTestId("sender-cell").map((c) => c.outerHTML);
    full.unmount();
    mount("bare");
    await waitFor(() => expect(screen.getAllByTestId("sender-cell")).toHaveLength(3));
    expect(screen.getAllByTestId("sender-cell").map((c) => c.outerHTML)).toEqual(inFull);
  });

  it("offers no selection by default; bulkBar: true brings the view's back", async () => {
    const bare = mount("bare");
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(screen.queryAllByTestId("select-row")).toHaveLength(0);
    bare.unmount();

    mount({ preset: "bare", bulkBar: true });
    await waitFor(() => expect(screen.getAllByTestId("select-row")).toHaveLength(3));
    fireEvent.click(screen.getAllByTestId("select-row")[0] as HTMLElement);
    await waitFor(() => expect(screen.getByTestId("bulk-bar")).toBeInTheDocument());
  });

  it("selectable: true draws the checkboxes and still no bulk bar", async () => {
    mount("bare", { selectable: true });
    await waitFor(() => expect(screen.getAllByTestId("select-row")).toHaveLength(3));
    fireEvent.click(screen.getAllByTestId("select-row")[0] as HTMLElement);
    expect(screen.queryByTestId("bulk-bar")).toBeNull();
  });

  it("{ preset: 'bare', footer: true } brings the last line back, still one load", async () => {
    const { calls } = mount({ preset: "bare", footer: true });
    await waitFor(() => expect(screen.getByTestId("infinite-footer")).toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 30));
    expect(lists(calls)).toHaveLength(1);
  });

  it("draws the cards without the frame parts or a footer", async () => {
    window.history.replaceState(null, "", "/?tab=cards");
    mount("bare");
    await waitFor(() => expect(screen.queryAllByTestId("card").length).toBeGreaterThan(0));
    expect(screen.queryByTestId("toolbar")).toBeNull();
    expect(screen.queryByTestId("infinite-footer")).toBeNull();
    expect(screen.queryByTestId("pager")).toBeNull();
    window.history.replaceState(null, "", "/");
  });
});

describe("chrome.footer: false in the other presets", () => {
  it("full: the toolbar stays, the pager goes", async () => {
    mount({ footer: false });
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(screen.getByTestId("toolbar")).toBeInTheDocument();
    expect(screen.queryByTestId("pager")).toBeNull();
  });

  it("embedded in infinite mode: no last line, the sentinel still loads", async () => {
    const { calls } = mount({ preset: "embedded", footer: false }, { pagingMode: "infinite" });
    await waitFor(() => expect(lists(calls).length).toBeGreaterThan(1));
    expect(screen.queryByTestId("infinite-footer")).toBeNull();
  });
});
