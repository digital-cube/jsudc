// J9 (0.19.0, TCKCQNC9K7): an empty state the host decides. `emptyState` draws the host's own in
// place of the built-in one, `filtered` says the host's `filter` narrows the list, and the table
// draws its empty state (either) as one row under its header, over every column.
import { evaluateFilter, type FilterNode, type Row } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import type { DataViewEmptyStateContext } from "../src/data-view/emptyState";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { EmptyState } from "../src/table/states";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { at, describeMessages } from "./embedFixture";
import { mockUdcFetch, row } from "./fetchMock";

afterEach(() => at("/"));

const ROWS: Row[] = [
  row("m1", 1, { subject: "Hello", folder: "support", read: false }),
  row("m2", 1, { subject: "Invoice", folder: "sales", read: true }),
];
const NOWHERE: FilterNode = { field: "folder", op: "eq", value: "nowhere" };
const SUPPORT: FilterNode = { field: "folder", op: "eq", value: "support" };

function mount(ui: ReactNode) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: describeMessages }),
    list: (body) => {
      const filter = body.filter as FilterNode | undefined;
      const matching = ROWS.filter((r) => evaluateFilter(filter, r));
      return { ok: { rows: matching, total: matching.length, next_cursor: null } };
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

/** The empty row's cell spans every `<col>` of the table. */
function expectFullSpan() {
  const table = screen.getByTestId("udc-table");
  const emptyRow = screen.getByTestId("table-empty-row");
  expect(table.querySelector("tbody")).toContainElement(emptyRow);
  const cells = emptyRow.querySelectorAll("td");
  expect(cells).toHaveLength(1);
  const cols = table.querySelectorAll("colgroup > col").length;
  expect(cols).toBeGreaterThan(1);
  expect(Number(cells[0]?.getAttribute("colspan"))).toBe(cols);
  // The header row is kept above it.
  expect(table.querySelector("thead tr")).not.toBeNull();
  return emptyRow;
}

describe("J9: the table's empty state sits in the table", () => {
  it("built-in, plain: one row under the header, over every column", async () => {
    mount(<UdcDataView collection="messages" filter={NOWHERE} />);
    const emptyRow = await screen.findByTestId("table-empty-row");
    expectFullSpan();
    const empty = within(emptyRow).getByTestId("table-empty");
    expect(empty).toHaveTextContent("This collection has no rows yet.");
    expect(within(empty).queryByRole("button")).toBeNull();
  });

  it("with the checkbox column, the span counts it too", async () => {
    mount(<UdcDataView collection="messages" filter={NOWHERE} selectable />);
    await screen.findByTestId("table-empty-row");
    const table = screen.getByTestId("udc-table");
    const withSelect = table.querySelectorAll("colgroup > col").length;
    expectFullSpan();
    expect(withSelect).toBeGreaterThan(2);
  });

  it("host filtered, built-in: the filtered words, no Clear filters (the filter is the host's)", async () => {
    mount(<UdcDataView collection="messages" filter={NOWHERE} filtered />);
    const empty = await screen.findByTestId("table-empty");
    expect(empty).toHaveTextContent("No rows match the current search and filters.");
    expect(within(empty).queryByRole("button")).toBeNull();
  });
});

describe("J9: emptyState, the host's own", () => {
  it("is drawn in the empty row; ctx.filtered follows the search and the host's flag", async () => {
    const seen: DataViewEmptyStateContext[] = [];
    const emptyState = (ctx: DataViewEmptyStateContext) => {
      seen.push(ctx);
      return (
        <div data-testid="host-empty">
          <h3>Nothing here</h3>
          <button type="button" onClick={ctx.clear}>
            Reset
          </button>
          <span data-testid="host-filtered">{String(ctx.filtered)}</span>
        </div>
      );
    };
    const { rerender } = mount(
      <UdcDataView
        collection="messages"
        filter={SUPPORT}
        emptyState={emptyState}
        searchDebounceMs={0}
      />,
    );
    await screen.findByText("Hello");
    expect(screen.queryByTestId("host-empty")).toBeNull();

    fireEvent.change(screen.getByTestId("search-input"), { target: { value: "zzz" } });
    const host = await screen.findByTestId("host-empty");
    const emptyRow = expectFullSpan();
    expect(emptyRow).toContainElement(host);
    expect(screen.getByTestId("table-empty")).toHaveAttribute("data-part", "empty-state");
    expect(screen.getByTestId("host-filtered")).toHaveTextContent("true");
    // Nothing of the built-in one.
    expect(screen.queryByText("Clear all filters")).toBeNull();

    // ctx.clear(): the search box empties, the rows come back.
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await screen.findByText("Hello");
    expect(screen.getByTestId("search-input")).toHaveValue("");
    expect(new URLSearchParams(window.location.search).get("q")).toBeNull();

    // The host's own filter, flagged: ctx.filtered without any search.
    rerender(
      <UdcDataView collection="messages" filter={NOWHERE} filtered emptyState={emptyState} />,
    );
    await screen.findByTestId("host-empty");
    expect(screen.getByTestId("host-filtered")).toHaveTextContent("true");
    expect(seen.length).toBeGreaterThan(0);
  });

  it("not filtered: ctx.filtered is false", async () => {
    mount(
      <UdcDataView
        collection="messages"
        filter={NOWHERE}
        emptyState={(ctx) => <p data-testid="host-filtered">{String(ctx.filtered)}</p>}
      />,
    );
    expect(await screen.findByTestId("host-filtered")).toHaveTextContent("false");
  });

  it("outside a data view, EmptyState is what it was", () => {
    const onClear = vi.fn();
    render(
      <UdcI18nProvider>
        <EmptyState filtered onClear={onClear} />
      </UdcI18nProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear all filters" }));
    expect(onClear).toHaveBeenCalled();
  });
});

describe("J9: the other renderers draw the host's empty state too", () => {
  it("cards", async () => {
    at("/?tab=cards");
    mount(
      <UdcDataView
        collection="messages"
        filter={NOWHERE}
        filtered
        emptyState={(ctx) => <p data-testid="host-empty">{String(ctx.filtered)}</p>}
      />,
    );
    expect(await screen.findByTestId("host-empty")).toHaveTextContent("true");
    await waitFor(() => expect(screen.queryByTestId("table-empty-row")).toBeNull());
  });
});
