// M9 (TCKRQRJJEQ): the selection the host reads and sets. `useRowSelection` controlled by ids
// and listened to; `UdcDataView`'s `selection` / `onSelectionChange` kept through a filter, a
// search and another page; the header checkbox over the loaded rows with foreign ids; no "all
// that match"; `chrome.bulkBar: false`; `selectVisibility`; `selectionLabels`.
import {
  type DescribeResponse,
  evaluateFilter,
  type FilterNode,
  type Row,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { resolveChrome } from "../src/data-view/chrome";
import { UdcDataView, type UdcDataViewProps } from "../src/data-view/UdcDataView";
import { useRowSelection } from "../src/headless";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const ROWS: Row[] = ["a", "b", "c", "d", "e"].map((id) => row(id, 1, { n: id }));

describe("useRowSelection, controlled by ids (M9)", () => {
  type P = Parameters<typeof useRowSelection>[0];
  /** A host that holds the ids and passes them back, as a page would. */
  const setup = (initial: P) => {
    const heard: string[][] = [];
    const hook = renderHook(
      (p: P) => {
        const [ids, setIds] = useState<readonly string[]>(p.selection ?? []);
        return useRowSelection({
          ...p,
          selection: ids,
          onSelectionChange: (next) => {
            heard.push(next);
            setIds(next);
          },
        });
      },
      { initialProps: initial },
    );
    return { ...hook, heard };
  };

  it("shows exactly the host's ids, reports each change, and never clears on a new key", () => {
    const { result, rerender, heard } = setup({
      rows: ROWS,
      total: 5,
      resetKey: "k1",
      selection: ["zz"],
    });
    expect(result.current.ids).toEqual(["zz"]);
    expect(result.current.isEmpty).toBe(false);
    expect(result.current.count).toBe(1);
    act(() => result.current.toggle("b"));
    expect(heard.at(-1)).toEqual(["zz", "b"]);
    expect(result.current.isSelected("b")).toBe(true);
    // A new filter: other rows, other key; the ids stay.
    rerender({ rows: ROWS.slice(3), total: 2, resetKey: "k2" });
    expect(result.current.ids).toEqual(["zz", "b"]);
    expect(result.current.count).toBe(2);
    // The selected row known from before is still named.
    expect(result.current.rows.map((r) => r.__meta.id)).toEqual(["b"]);
    expect(heard).toHaveLength(1);
  });

  it("the page checkbox covers the loaded rows only and keeps the foreign ids", () => {
    const { result } = setup({ rows: ROWS, total: 5, resetKey: "k", selection: ["x", "y"] });
    expect(result.current.pageState).toBe("none");
    act(() => result.current.toggle("a"));
    expect(result.current.pageState).toBe("some");
    act(() => result.current.setPage(true));
    expect(result.current.pageState).toBe("all");
    expect(result.current.ids).toEqual(["x", "y", "a", "b", "c", "d", "e"]);
    act(() => result.current.setPage(false));
    expect(result.current.pageState).toBe("none");
    expect(result.current.ids).toEqual(["x", "y"]);
  });

  it("shift-range works from the anchor; 'all that match' is not available", () => {
    const { result, heard } = setup({ rows: ROWS, total: 40, resetKey: "k" });
    act(() => result.current.toggle("b"));
    act(() => result.current.toggle("d", { range: true }));
    expect(result.current.ids).toEqual(["b", "c", "d"]);
    expect(result.current.canSelectAllMatching).toBe(false);
    const before = heard.length;
    act(() => result.current.selectAllMatching());
    expect(result.current.mode).toBe("ids");
    expect(heard).toHaveLength(before);
  });

  it("follows the host when it sets the ids itself", () => {
    const { result, rerender } = renderHook((p: P) => useRowSelection(p), {
      initialProps: { rows: ROWS, total: 5, resetKey: "k", selection: ["a"] } as P,
    });
    expect(result.current.ids).toEqual(["a"]);
    rerender({ rows: ROWS, total: 5, resetKey: "k", selection: [] });
    expect(result.current.isEmpty).toBe(true);
  });
});

describe("useRowSelection, uncontrolled and listened to (M9)", () => {
  it("reports ids in id mode (the clearing a new key does too), the state in either mode", () => {
    const onIds = vi.fn();
    const onState = vi.fn();
    type P = Parameters<typeof useRowSelection>[0];
    const { result, rerender } = renderHook((p: P) => useRowSelection(p), {
      initialProps: {
        rows: ROWS,
        total: 40,
        resetKey: "k1",
        onSelectionChange: onIds,
        onSelectionStateChange: onState,
      } as P,
    });
    expect(onIds).not.toHaveBeenCalled();
    act(() => result.current.toggle("a"));
    expect(onIds).toHaveBeenLastCalledWith(["a"]);
    act(() => result.current.selectAllMatching());
    // Matching mode: no ids to report; the state carries it.
    expect(onIds).toHaveBeenCalledTimes(1);
    expect(onState).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "matching" }));
    expect(result.current.canSelectAllMatching).toBe(true);
    // A new key clears it, and the host hears the empty list.
    rerender({
      rows: ROWS,
      total: 40,
      resetKey: "k2",
      onSelectionChange: onIds,
      onSelectionStateChange: onState,
    });
    expect(onIds).toHaveBeenLastCalledWith([]);
    // A new key on an empty selection is no change.
    const calls = onIds.mock.calls.length;
    rerender({
      rows: ROWS,
      total: 40,
      resetKey: "k3",
      onSelectionChange: onIds,
      onSelectionStateChange: onState,
    });
    expect(onIds).toHaveBeenCalledTimes(calls);
  });
});

describe("chrome.bulkBar (M9)", () => {
  it("is true in either preset and false only when asked", () => {
    expect(resolveChrome(undefined).bulkBar).toBe(true);
    expect(resolveChrome("embedded").bulkBar).toBe(true);
    expect(resolveChrome({ bulkBar: false }).bulkBar).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// The data view.

const m = (id: string, subject: string, folder: string) =>
  row(id, 1, { subject, from: "ana", folder, read: false });
const SEVEN = [
  m("m1", "Alpha", "inbox"),
  m("m2", "Bravo", "inbox"),
  m("m3", "Charlie", "sent"),
  m("m4", "Delta", "inbox"),
  m("m5", "Echo", "sent"),
  m("m6", "Foxtrot", "inbox"),
  m("m7", "Golf", "sent"),
];

const describeWith = (view: Record<string, unknown> = {}): DescribeResponse => ({
  ...describeMessages,
  capabilities: { ...describeMessages.capabilities, mutate: true },
  view: ViewConfigSchema.parse({
    available_renderers: ["table", "cards"],
    columns: [{ field: "subject" }, { field: "folder" }],
    card_options: { title_field: "subject" },
    search: { fields: ["subject"] },
    pagination: "pages",
    page_size_default: 3,
    bulk_actions: [{ kind: "archive" }],
    ...view,
  }),
});

function wrapperFor(describe: DescribeResponse) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: describe }),
    list: (body) => {
      const page = (body.page ?? {}) as { limit?: number; offset?: number };
      const offset = page.offset ?? 0;
      const limit = page.limit ?? 50;
      const filter = body.filter as FilterNode | undefined;
      const matching = SEVEN.filter((r) => evaluateFilter(filter, r as Record<string, unknown>));
      return {
        ok: { ...listOf(matching.slice(offset, offset + limit)), total: matching.length },
      };
    },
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

/** A page that holds the selected ids and shows their number outside the view. */
function Page(props: Partial<UdcDataViewProps> & { initial?: string[] }) {
  const { initial = [], ...rest } = props;
  const [ids, setIds] = useState<readonly string[]>(initial);
  return (
    <>
      <span data-testid="host-count">{ids.length}</span>
      <span data-testid="host-ids">{ids.join(",")}</span>
      <UdcDataView
        collection="messages"
        urlState="memory"
        selection={ids}
        onSelectionChange={setIds}
        {...rest}
      />
    </>
  );
}

const rowEl = (id: string) =>
  screen.getAllByTestId("row").find((r) => r.getAttribute("data-row-id") === id) as HTMLElement;
const checkbox = (id: string) => within(rowEl(id)).getByTestId("select-row") as HTMLInputElement;
const pageBox = () => screen.getByTestId("select-page") as HTMLInputElement;
const hostCount = () => screen.getByTestId("host-count");
const inbox: FilterNode = { field: "folder", op: "eq", value: "inbox" };
const sent: FilterNode = { field: "folder", op: "eq", value: "sent" };

describe("UdcDataView with a controlled selection (M9)", () => {
  it("keeps the ids through a filter change, a search change and another page", async () => {
    const wrapper = wrapperFor(describeWith());
    const { rerender } = render(<Page filter={inbox} />, { wrapper });
    await screen.findByText("Alpha");
    fireEvent.click(checkbox("m1"));
    fireEvent.click(checkbox("m2"));
    expect(hostCount()).toHaveTextContent("2");
    expect(screen.getByTestId("bulk-count")).toHaveTextContent("2 selected");
    // The host's filter changes: the rows are other rows, the ids stay.
    rerender(<Page filter={sent} />);
    await screen.findByText("Charlie");
    expect(hostCount()).toHaveTextContent("2");
    expect(screen.getByTestId("bulk-count")).toHaveTextContent("2 selected");
    // None of the loaded rows is selected: the header reads empty, every id is foreign.
    expect(pageBox().checked).toBe(false);
    expect(pageBox().indeterminate).toBe(false);
    fireEvent.click(checkbox("m3"));
    expect(hostCount()).toHaveTextContent("3");
    expect(pageBox().indeterminate).toBe(true);
    // A search.
    fireEvent.change(screen.getByTestId("search-input"), { target: { value: "o" } });
    await waitFor(() => expect(screen.getByTestId("search-input")).toHaveValue("o"));
    await new Promise((r) => setTimeout(r, 400));
    expect(hostCount()).toHaveTextContent("3");
    fireEvent.change(screen.getByTestId("search-input"), { target: { value: "" } });
    // Back to the first filter, another page.
    rerender(<Page filter={undefined} />);
    await screen.findByText("Alpha");
    fireEvent.click(screen.getByTestId("pager-page-2"));
    await screen.findByText("Delta");
    expect(hostCount()).toHaveTextContent("3");
    expect(screen.getByTestId("host-ids")).toHaveTextContent("m1,m2,m3");
    fireEvent.click(screen.getByTestId("pager-page-1"));
    await screen.findByText("Alpha");
    expect(checkbox("m1").checked).toBe(true);
    expect(checkbox("m3").checked).toBe(true);
  });

  it("the header checkbox's three states over the loaded rows, foreign ids left alone", async () => {
    const wrapper = wrapperFor(describeWith());
    render(<Page initial={["far-1", "far-2"]} />, { wrapper });
    await screen.findByText("Alpha");
    // Two ids selected, none loaded: the bar counts them, the header reads empty.
    expect(screen.getByTestId("bulk-count")).toHaveTextContent("2 selected");
    expect(pageBox().checked).toBe(false);
    expect(pageBox().indeterminate).toBe(false);
    fireEvent.click(checkbox("m2"));
    expect(pageBox().indeterminate).toBe(true);
    expect(pageBox()).toHaveAttribute("aria-checked", "mixed");
    fireEvent.click(pageBox());
    expect(pageBox().checked).toBe(true);
    expect(pageBox().indeterminate).toBe(false);
    expect(screen.getByTestId("host-ids")).toHaveTextContent("far-1,far-2,m2,m1,m3");
    fireEvent.click(pageBox());
    expect(pageBox().checked).toBe(false);
    expect(screen.getByTestId("host-ids")).toHaveTextContent("far-1,far-2");
  });

  it("offers no 'select all that match', not even its hint", async () => {
    const wrapper = wrapperFor(describeWith());
    render(<Page />, { wrapper });
    await screen.findByText("Alpha");
    fireEvent.click(pageBox());
    expect(screen.getByTestId("bulk-count")).toHaveTextContent("3 selected");
    expect(screen.queryByTestId("select-all-matching")).toBeNull();
    expect(screen.queryByTestId("select-all-matching-off")).toBeNull();
  });

  it("the bulk bar's clear clears the host's ids too", async () => {
    const wrapper = wrapperFor(describeWith());
    render(<Page initial={["far-1"]} />, { wrapper });
    await screen.findByText("Alpha");
    fireEvent.click(screen.getByTestId("bulk-clear"));
    expect(hostCount()).toHaveTextContent("0");
    expect(screen.queryByTestId("bulk-bar")).toBeNull();
  });

  it("uncontrolled, onSelectionChange hears the ids and the clearing a new filter does", async () => {
    const wrapper = wrapperFor(describeWith());
    const heard = vi.fn();
    const ui = (filter: FilterNode) => (
      <UdcDataView
        collection="messages"
        urlState="memory"
        filter={filter}
        onSelectionChange={heard}
      />
    );
    const { rerender } = render(ui(inbox), { wrapper });
    await screen.findByText("Alpha");
    fireEvent.click(checkbox("m1"));
    await waitFor(() => expect(heard).toHaveBeenLastCalledWith(["m1"]));
    rerender(ui(sent));
    await waitFor(() => expect(heard).toHaveBeenLastCalledWith([]));
    expect(screen.queryByTestId("bulk-bar")).toBeNull();
  });
});

describe("chrome.bulkBar: false, selectVisibility, selectionLabels (M9)", () => {
  it("draws no bulk bar whatever is selected; the checkboxes still select", async () => {
    const wrapper = wrapperFor(describeWith());
    render(<Page chrome={{ bulkBar: false }} />, { wrapper });
    await screen.findByText("Alpha");
    fireEvent.click(checkbox("m1"));
    fireEvent.click(pageBox());
    expect(hostCount()).toHaveTextContent("3");
    expect(screen.queryByTestId("bulk-bar")).toBeNull();
  });

  it("data-select-visibility: always by default, hover when asked; data-has-selection follows", async () => {
    const wrapper = wrapperFor(describeWith());
    const { rerender } = render(<Page />, { wrapper });
    await screen.findByText("Alpha");
    const table = screen.getByTestId("udc-table");
    expect(table).toHaveAttribute("data-select-visibility", "always");
    rerender(<Page selectVisibility="hover" />);
    expect(table).toHaveAttribute("data-select-visibility", "hover");
    expect(table).not.toHaveAttribute("data-has-selection");
    // Every checkbox is in the reveal set and stays a tab stop (no display: none).
    const label = checkbox("m1").closest("label") as HTMLElement;
    expect(label).toHaveClass("udc-select-reveal");
    expect(label).not.toHaveAttribute("data-checked");
    expect(checkbox("m1").tabIndex).toBe(0);
    fireEvent.click(checkbox("m1"));
    expect(table).toHaveAttribute("data-has-selection", "true");
    expect(checkbox("m1").closest("label")).toHaveAttribute("data-checked", "true");
    expect(pageBox().closest("label")).toHaveAttribute("data-checked", "true");
  });

  it("a view without selection carries no data-select-visibility", async () => {
    const wrapper = wrapperFor(describeWith({ bulk_actions: [] }));
    render(<UdcDataView collection="messages" urlState="memory" selectVisibility="hover" />, {
      wrapper,
    });
    await screen.findByText("Alpha");
    expect(screen.getByTestId("udc-table")).not.toHaveAttribute("data-select-visibility");
  });

  it("names the header and each row's checkbox; defaults stay", async () => {
    const wrapper = wrapperFor(describeWith());
    const { rerender } = render(<Page />, { wrapper });
    await screen.findByText("Alpha");
    expect(pageBox()).toHaveAccessibleName("Select all rows shown");
    expect(checkbox("m1")).toHaveAccessibleName("Select row");
    rerender(
      <Page
        selectionLabels={{
          all: "Select every device shown",
          row: (r) => `Select ${String(r.subject)}`,
        }}
      />,
    );
    expect(screen.getByRole("checkbox", { name: "Select every device shown" })).toBe(pageBox());
    expect(checkbox("m1")).toHaveAccessibleName("Select Alpha");
  });

  it("the cards take the row label", async () => {
    const wrapper = wrapperFor(describeWith({ default_renderer: "cards" }));
    render(<Page selectionLabels={{ row: (r) => `Pick ${String(r.subject)}` }} />, { wrapper });
    await screen.findByText("Alpha");
    expect(screen.getAllByTestId("select-card")[0]).toHaveAccessibleName("Pick Alpha");
  });
});
