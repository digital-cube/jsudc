// J1: where the toolbar and the paging toggle stand — `chrome.toolbarPlacement` (inside the
// frame, or a row of its own before it) and `chrome.pagingTogglePlacement` (the row above, or
// in the toolbar after the count). Left out, both keep the markup every earlier release drew.
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { resolveChrome, UdcDataView, type UdcDataViewChrome } from "../src/data-view/UdcDataView";
import { encodeFilterParam } from "../src/data-view/urlState";
import { at, mountWith } from "./embedFixture";

afterEach(() => at("/"));

const SUBJECT = { field: "subject", op: "contains", value: "inv" } as const;

const view = () => screen.getByTestId("data-view");
const frame = () => screen.getByTestId("data-view-frame");
const toolbar = () => screen.getByTestId("toolbar");
/** The data view's own children, by test id or tag: the page's order of rows. */
const topLevel = () =>
  Array.from(view().children).map(
    (el) => el.getAttribute("data-testid") ?? el.tagName.toLowerCase(),
  );
/** `a` comes before `b` in the document. */
const precedes = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("resolveChrome: the placements", () => {
  it("default to today's: the toolbar inside, the toggle above, in either preset", () => {
    for (const c of [undefined, "full", "embedded", {}] as const) {
      expect(resolveChrome(c)).toMatchObject({
        toolbarPlacement: "inside",
        pagingTogglePlacement: "above",
      });
    }
  });

  it("take either value, independently of each other and of the preset", () => {
    expect(resolveChrome({ toolbarPlacement: "outside" })).toMatchObject({
      toolbarPlacement: "outside",
      pagingTogglePlacement: "above",
    });
    expect(resolveChrome({ toolbarPlacement: "inside" }).toolbarPlacement).toBe("inside");
    expect(resolveChrome({ pagingTogglePlacement: "toolbar" })).toMatchObject({
      toolbarPlacement: "inside",
      pagingTogglePlacement: "toolbar",
    });
    expect(resolveChrome({ pagingTogglePlacement: "above" }).pagingTogglePlacement).toBe("above");
    expect(
      resolveChrome({
        preset: "embedded",
        toolbarPlacement: "outside",
        pagingTogglePlacement: "toolbar",
      }),
    ).toMatchObject({
      frame: false,
      toolbarPlacement: "outside",
      pagingTogglePlacement: "toolbar",
    });
  });

  it("an unknown value (a host on plain JS) falls back to the default", () => {
    const odd = {
      toolbarPlacement: "left",
      pagingTogglePlacement: "footer",
    } as unknown as UdcDataViewChrome;
    expect(resolveChrome(odd)).toMatchObject({
      toolbarPlacement: "inside",
      pagingTogglePlacement: "above",
    });
  });
});

describe("the four combinations: DOM order", () => {
  it("inside + above (default): header, then the frame holding the toolbar first", async () => {
    mountWith(<UdcDataView collection="messages" />);
    await screen.findByTestId("udc-table");
    expect(topLevel()).toEqual(["header", "data-view-frame"]);
    expect(frame().firstElementChild).toBe(toolbar());
    const header = view().querySelector("header") as HTMLElement;
    expect(within(header).getByTestId("paging-toggle")).toBeInTheDocument();
    expect(within(toolbar()).queryByTestId("paging-toggle")).toBeNull();
    // Today's classes, to the letter; the gap is `--udc-toolbar-gap` since J2 (8 px unset).
    expect(toolbar().className).toBe(
      "udc-toolbar udc:flex udc:flex-wrap udc:items-center udc:border-b udc:border-border udc:px-3 udc:py-2.5 udc:gap-[var(--udc-toolbar-gap,0.5rem)]",
    );
  });

  it("outside + above: the toolbar is a sibling before the frame; the toggle stays above", async () => {
    mountWith(<UdcDataView collection="messages" chrome={{ toolbarPlacement: "outside" }} />);
    await screen.findByTestId("udc-table");
    expect(topLevel()).toEqual(["header", "toolbar", "data-view-frame"]);
    expect(within(frame()).queryByTestId("toolbar")).toBeNull();
    expect(within(frame()).getByTestId("udc-table")).toBeInTheDocument();
    const header = view().querySelector("header") as HTMLElement;
    expect(within(header).getByTestId("paging-toggle")).toBeInTheDocument();
    // No border, background or bottom line of its own; the frame's side inset; the gap below.
    const cls = toolbar().className;
    expect(cls).not.toMatch(/udc:border|udc:bg-|udc:rounded/);
    expect(cls).toContain("udc:mx-6");
    expect(cls).toContain("udc:mb-[var(--udc-data-view-toolbar-gap,0.5rem)]");
  });

  it("inside + toolbar: the toggle sits in the toolbar after the count, before toolbarEnd", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{ pagingTogglePlacement: "toolbar" }}
        toolbarEnd={<button type="button">Refresh</button>}
      />,
    );
    await screen.findByTestId("udc-table");
    expect(frame().firstElementChild).toBe(toolbar());
    const toggle = within(toolbar()).getByTestId("paging-toggle");
    expect(precedes(within(toolbar()).getByTestId("row-count"), toggle)).toBe(true);
    expect(precedes(toggle, screen.getByTestId("toolbar-end"))).toBe(true);
    // The header still has the title and the tabs; the toggle and its divider are gone from it.
    const header = view().querySelector("header") as HTMLElement;
    expect(within(header).queryByTestId("paging-toggle")).toBeNull();
    expect(within(header).getByTestId("tab-table")).toBeInTheDocument();
    expect(header.querySelector("span[aria-hidden].udc\\:w-px")).toBeNull();
  });

  it("outside + toolbar: the toolbar before the frame, holding the toggle", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{ toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" }}
        toolbarEnd={<button type="button">Refresh</button>}
      />,
    );
    await screen.findByTestId("udc-table");
    expect(topLevel()).toEqual(["header", "toolbar", "data-view-frame"]);
    const toggle = within(toolbar()).getByTestId("paging-toggle");
    expect(precedes(within(toolbar()).getByTestId("row-count"), toggle)).toBe(true);
    expect(precedes(toggle, screen.getByTestId("toolbar-end"))).toBe(true);
    expect(screen.getAllByTestId("paging-toggle")).toHaveLength(1);
  });
});

describe("the row above the toolbar", () => {
  it("is not rendered when the toggle moves into the toolbar and there is no header and no tabs", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{
          header: false,
          tabs: false,
          docTab: false,
          sourceTab: false,
          toolbarPlacement: "outside",
          pagingTogglePlacement: "toolbar",
        }}
      />,
    );
    await screen.findByTestId("udc-table");
    expect(view().querySelector("header")).toBeNull();
    expect(topLevel()).toEqual(["toolbar", "data-view-frame"]);
    expect(within(toolbar()).getByTestId("paging-toggle")).toBeInTheDocument();
  });

  it("with the toggle above, the same flags still draw the row for the toggle alone (as before)", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{ header: false, tabs: false, docTab: false, sourceTab: false }}
      />,
    );
    await screen.findByTestId("udc-table");
    const header = view().querySelector("header") as HTMLElement;
    expect(within(header).getByTestId("paging-toggle")).toBeInTheDocument();
  });
});

describe("the toggle in the toolbar", () => {
  it("switches pages / infinite", async () => {
    mountWith(<UdcDataView collection="messages" chrome={{ pagingTogglePlacement: "toolbar" }} />);
    await screen.findByTestId("udc-table");
    expect(await screen.findByTestId("pager")).toBeInTheDocument();
    fireEvent.click(within(toolbar()).getByTestId("paging-infinite"));
    await waitFor(() => expect(screen.queryByTestId("pager")).toBeNull());
    expect(screen.getByTestId("paging-infinite")).toHaveAttribute("data-state", "on");
    fireEvent.click(within(toolbar()).getByTestId("paging-pages"));
    expect(await screen.findByTestId("pager")).toBeInTheDocument();
  });

  it("pagingToggle: false still removes it", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{ pagingToggle: false, pagingTogglePlacement: "toolbar" }}
      />,
    );
    await screen.findByTestId("udc-table");
    expect(screen.queryByTestId("paging-toggle")).toBeNull();
  });

  it("toolbar: false draws no toggle at all (it is not moved back above)", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{ toolbar: false, pagingTogglePlacement: "toolbar" }}
      />,
    );
    await screen.findByTestId("udc-table");
    expect(screen.queryByTestId("toolbar")).toBeNull();
    expect(screen.queryByTestId("paging-toggle")).toBeNull();
  });
});

describe("the rows of their own, with the toolbar outside", () => {
  it("the filter pills stand between the toolbar and the frame", async () => {
    at(`/?f=${encodeFilterParam(SUBJECT)}`);
    mountWith(<UdcDataView collection="messages" chrome={{ toolbarPlacement: "outside" }} />);
    await screen.findByTestId("udc-table");
    await screen.findByTestId("filter-pills");
    expect(topLevel()).toEqual(["header", "toolbar", "filter-pills", "data-view-frame"]);
    expect(within(frame()).queryByTestId("filter-pills")).toBeNull();
  });

  it("the bulk bar stands between the toolbar and the frame", async () => {
    mountWith(
      <UdcDataView collection="messages" selectable chrome={{ toolbarPlacement: "outside" }} />,
    );
    await screen.findByTestId("udc-table");
    fireEvent.click((await screen.findAllByTestId("select-row"))[0] as HTMLElement);
    await screen.findByTestId("bulk-bar");
    expect(topLevel()).toEqual(["header", "toolbar", "bulk-bar", "data-view-frame"]);
  });

  it("inside (default) they stay in the frame, after the toolbar", async () => {
    at(`/?f=${encodeFilterParam(SUBJECT)}`);
    mountWith(<UdcDataView collection="messages" selectable />);
    await screen.findByTestId("udc-table");
    await screen.findByTestId("filter-pills");
    fireEvent.click((await screen.findAllByTestId("select-row"))[0] as HTMLElement);
    await screen.findByTestId("bulk-bar");
    const ids = Array.from(frame().children).map((el) => el.getAttribute("data-testid"));
    expect(ids.slice(0, 3)).toEqual(["toolbar", "filter-pills", "bulk-bar"]);
    expect(topLevel()).toEqual(["header", "data-view-frame"]);
  });

  it("without a frame the outside toolbar has no side inset", async () => {
    mountWith(
      <UdcDataView collection="messages" chrome={{ frame: false, toolbarPlacement: "outside" }} />,
    );
    await screen.findByTestId("udc-table");
    expect(toolbar().className).not.toContain("udc:mx-6");
    expect(topLevel()).toEqual(["header", "toolbar", "data-view-frame"]);
  });
});

describe("the page view (Doc / Source) with the toolbar outside", () => {
  it("still shows the README; the toolbar is hidden there as before, and back on the renderer", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{ toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" }}
      />,
    );
    await screen.findByTestId("udc-table");
    fireEvent.click(screen.getByTestId("tab-doc"));
    expect(await screen.findByText("Every message of the mailbox.")).toBeInTheDocument();
    expect(toolbar().className).toContain("udc:hidden");
    expect(within(frame()).getByText("Every message of the mailbox.")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("tab-table"));
    await screen.findByTestId("udc-table");
    expect(toolbar().className).not.toContain("udc:hidden");
    expect(topLevel()).toEqual(["header", "toolbar", "data-view-frame"]);
  });
});

// P9 (TCKDFPFFP5): the toggle's icons as options of `chrome`.
describe("chrome.pagingToggleIcons", () => {
  it("resolves to the keys a host set, null kept; {} when unset or not an object", () => {
    expect(resolveChrome(undefined).pagingToggleIcons).toEqual({});
    expect(resolveChrome({ pagingToggleIcons: {} }).pagingToggleIcons).toEqual({});
    const pages = <i data-testid="my-pages" />;
    expect(resolveChrome({ pagingToggleIcons: { pages } }).pagingToggleIcons).toEqual({ pages });
    expect(
      resolveChrome({ pagingToggleIcons: { pages: undefined, infinite: null } }).pagingToggleIcons,
    ).toEqual({ infinite: null });
    const odd = { pagingToggleIcons: "table" } as unknown as UdcDataViewChrome;
    expect(resolveChrome(odd).pagingToggleIcons).toEqual({});
  });

  const option = (id: string) => screen.getByTestId(id);

  it("unset: today's Rows3 and Infinity beside the labels", async () => {
    mountWith(<UdcDataView collection="messages" />);
    await screen.findByTestId("udc-table");
    expect(option("paging-pages").querySelector("svg.lucide-rows-3")).not.toBeNull();
    expect(option("paging-infinite").querySelector("svg.lucide-infinity")).not.toBeNull();
  });

  it("draws the passed icons in place of today's", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{
          pagingToggleIcons: {
            pages: <svg data-testid="icon-table" />,
            infinite: <svg data-testid="icon-inf" />,
          },
        }}
      />,
    );
    await screen.findByTestId("udc-table");
    expect(within(option("paging-pages")).getByTestId("icon-table")).toBeInTheDocument();
    expect(option("paging-pages").querySelectorAll("svg")).toHaveLength(1);
    expect(option("paging-pages")).toHaveTextContent("Pages");
    expect(within(option("paging-infinite")).getByTestId("icon-inf")).toBeInTheDocument();
    expect(option("paging-infinite").querySelectorAll("svg")).toHaveLength(1);
  });

  it("null draws the label alone; the other key keeps today's icon", async () => {
    mountWith(
      <UdcDataView collection="messages" chrome={{ pagingToggleIcons: { pages: null } }} />,
    );
    await screen.findByTestId("udc-table");
    expect(option("paging-pages").querySelector("svg")).toBeNull();
    expect(option("paging-pages")).toHaveTextContent("Pages");
    expect(option("paging-infinite").querySelector("svg.lucide-infinity")).not.toBeNull();
  });
});
