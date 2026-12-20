// The table header (J3): its tokens with today's look as the fallback, the sort icon at rest
// (`sort_indicator` / `sortIndicator`) and the column dividers (`column_dividers` /
// `columnDividers`), with and without the resize handle.
import { type ColumnConfig, type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { setUdcStorage, type UdcStorage } from "../src/lib/storage";
import { cn } from "../src/lib/utils";
import { TableRenderer, type TableRendererProps } from "../src/table";
import { loadColumnWidths } from "../src/table/columnResize";
import {
  CELL_PX,
  DEFAULT_TABLE_HEADER,
  HEADER_CELL,
  HEADER_TEXT,
  resolveTableHeader,
  SORT_COLOR,
  sortedClass,
  sortMarked,
  sortRestClass,
} from "../src/table/tableHeader";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const ROWS: Row[] = [row("m1", 1, { subject: "Hello", from: "ana", folder: "inbox" })];
const COLUMNS = [
  { field: "subject", width: 200 },
  { field: "from", width: 120, resizable: false },
  { field: "folder", width: 140 },
] as unknown as ColumnConfig[];

function describeWith(extra: Record<string, unknown> = {}, columns = COLUMNS): DescribeResponse {
  const view = ViewConfigSchema.parse({ available_renderers: ["table"], pagination: "pages" });
  return {
    ...describeMessages,
    view: { ...view, columns, ...extra } as DescribeResponse["view"],
  };
}

function data(): UdcCollectionResult {
  return {
    rows: ROWS,
    total: 1,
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

function mount(describe: DescribeResponse, extra: Partial<TableRendererProps> = {}) {
  const props: TableRendererProps = {
    collection: "messages",
    describe,
    data: data(),
    mode: "pages",
    page: 1,
    limit: 50,
    onPage: vi.fn(),
    sort: [],
    onSort: vi.fn(),
    filtered: false,
    onClearFilters: vi.fn(),
    resetKey: "",
    ...extra,
  };
  const mock = mockUdcFetch({
    describe: () => ({ ok: props.describe }),
    list: () => ({ ok: listOf(ROWS) }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  return render(
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={createUdcQueryClient()}>
          <TooltipProvider>
            <Toaster>
              <TableRenderer {...props} />
            </Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>,
  );
}

beforeEach(() => {
  const store = new Map<string, string>();
  const memory: UdcStorage = {
    get: (k) => store.get(k) ?? null,
    set: (k, v) => {
      store.set(k, v);
    },
  };
  setUdcStorage(memory);
  return () => setUdcStorage(null);
});

const th = (field: string) => screen.getByTestId(`th-${field}`);
const icon = (field: string) => screen.getByTestId(`sort-icon-${field}`);
const classes = (s: string) => s.split(/\s+/).filter(Boolean);
const hasAll = (el: Element, s: string) =>
  classes(s).every((c) => el.classList.contains(c)) || classes(s);

describe("resolveTableHeader", () => {
  it("is today's look for a view without the keys", () => {
    expect(resolveTableHeader({})).toEqual({
      sortIndicator: "sorted",
      columnDividers: false,
      requiredMarkers: true,
    });
    expect(resolveTableHeader({})).toEqual(DEFAULT_TABLE_HEADER);
  });

  it("reads the view loosely and lays the host's props over it", () => {
    const view = { sort_indicator: "always", column_dividers: true };
    expect(resolveTableHeader(view)).toEqual({
      sortIndicator: "always",
      columnDividers: true,
      requiredMarkers: true,
    });
    expect(resolveTableHeader(view, { sortIndicator: "sorted", columnDividers: false })).toEqual(
      DEFAULT_TABLE_HEADER,
    );
    expect(resolveTableHeader({}, { columnDividers: true }).columnDividers).toBe(true);
    // Ill-formed values from an odd server are ignored.
    expect(resolveTableHeader({ sort_indicator: "hover", column_dividers: "yes" })).toEqual(
      DEFAULT_TABLE_HEADER,
    );
  });
});

// P10 (TCKDFPFFP5): `user`, the third mode.
describe("resolveTableHeader: sort_indicator user", () => {
  it("takes user from the view and from the host's prop; the prop wins", () => {
    expect(resolveTableHeader({ sort_indicator: "user" }).sortIndicator).toBe("user");
    expect(resolveTableHeader({}, { sortIndicator: "user" }).sortIndicator).toBe("user");
    expect(resolveTableHeader({ sort_indicator: "user" }, { sortIndicator: "always" })).toEqual({
      ...DEFAULT_TABLE_HEADER,
      sortIndicator: "always",
    });
    expect(
      resolveTableHeader({ sort_indicator: "always" }, { sortIndicator: "user" }).sortIndicator,
    ).toBe("user");
    // "none" is not a mode (it would read as "never").
    expect(resolveTableHeader({ sort_indicator: "none" })).toEqual(DEFAULT_TABLE_HEADER);
  });

  it("sortMarked: only user on the default sort leaves the sorted column unmarked", () => {
    const def = [{ field: "subject", dir: "desc" as const }];
    for (const mode of ["always", "sorted"] as const) {
      expect(sortMarked(mode, def, def)).toBe(true);
    }
    expect(sortMarked("user", def, def)).toBe(false);
    expect(sortMarked("user", [{ field: "subject", dir: "asc" }], def)).toBe(true);
    expect(sortMarked("user", [{ field: "from", dir: "desc" }], def)).toBe(true);
    expect(sortMarked("user", [...def, { field: "from" }], def)).toBe(true);
    // A missing dir is asc on either side.
    expect(sortMarked("user", [{ field: "a" }], [{ field: "a", dir: "asc" }])).toBe(false);
    // No default: any sort is the user's.
    expect(sortMarked("user", def, [])).toBe(true);
    expect(sortRestClass("user")).toBe(sortRestClass("sorted"));
    expect(sortedClass(true)).toBe("udc:opacity-100");
    expect(sortedClass(false)).toBe("udc:opacity-0 udc:group-hover/th:opacity-100");
  });
});

describe("the header's tokens", () => {
  it("every header cell reads them, each with today's value as fallback", () => {
    mount(describeWith(), {
      selection: {
        isSelected: () => false,
        toggle: vi.fn(),
        setPage: vi.fn(),
        pageState: "none",
      } as unknown as TableRendererProps["selection"],
    });
    expect(HEADER_CELL).toContain("udc:h-[var(--udc-table-header-height,2.25rem)]");
    expect(HEADER_CELL).toContain("udc:bg-[color:var(--udc-table-header-bg,var(--muted))]");
    expect(HEADER_CELL).toContain(
      "udc:[border-bottom:var(--udc-table-header-line,1px_solid_var(--border))]",
    );
    expect(HEADER_TEXT).toContain("udc:font-[number:var(--udc-table-header-weight,500)]");
    expect(HEADER_TEXT).toContain(
      "udc:text-[color:var(--udc-table-header-color,var(--muted-foreground))]",
    );
    for (const el of [th("subject"), th("from"), screen.getByTestId("th-select")]) {
      expect(hasAll(el, HEADER_CELL)).toBe(true);
      // No `--muted` patch left: the ground is the token's only.
      expect(el.classList.contains("udc:bg-muted")).toBe(false);
      expect(el.classList.contains("udc:h-9")).toBe(false);
    }
    expect(hasAll(th("subject"), HEADER_TEXT)).toBe(true);
  });

  it("the header label and the body cell share the padding token", () => {
    mount(describeWith());
    expect(CELL_PX).toBe("udc:px-[var(--udc-table-cell-px,0.75rem)]");
    expect(screen.getByTestId("sort-subject")).toHaveClass(CELL_PX);
    expect(screen.getAllByTestId("cell-subject")[0]).toHaveClass(CELL_PX);
    expect(screen.getByTestId("sort-subject")).not.toHaveClass("udc:px-3");
  });
});

describe("the sort icon at rest", () => {
  it("sorted (the default): hidden until hover, aria-hidden, aria-sort unchanged", () => {
    mount(describeWith());
    expect(hasAll(icon("subject"), "udc:opacity-0 udc:group-hover/th:opacity-60")).toBe(true);
    expect(icon("subject")).toHaveAttribute("aria-hidden", "true");
    expect(th("subject")).not.toHaveAttribute("aria-sort");
  });

  it("always (from the view): dimmed at rest by the rest-opacity token", () => {
    mount(describeWith({ sort_indicator: "always" }));
    expect(sortRestClass("always")).toContain(
      "udc:opacity-[var(--udc-table-sort-rest-opacity,0.4)]",
    );
    expect(hasAll(icon("subject"), sortRestClass("always"))).toBe(true);
    expect(icon("subject")).not.toHaveClass("udc:opacity-0");
    expect(icon("subject")).toHaveAttribute("aria-hidden", "true");
  });

  it("the host's sortIndicator wins over the view", () => {
    mount(describeWith({ sort_indicator: "always" }), { sortIndicator: "sorted" });
    expect(icon("subject")).toHaveClass("udc:opacity-0");
  });

  it("the sorted column's arrow wears the sort colour, whatever the option", () => {
    const onSort = vi.fn();
    mount(describeWith({ sort_indicator: "always" }), {
      sort: [{ field: "subject", dir: "desc" }],
      onSort,
    });
    expect(hasAll(icon("subject"), SORT_COLOR)).toBe(true);
    expect(icon("subject")).toHaveClass("udc:opacity-100");
    expect(th("subject")).toHaveAttribute("aria-sort", "descending");
    expect(icon("from")).not.toHaveClass("udc:opacity-0");
    // The button still sorts.
    fireEvent.click(screen.getByTestId("sort-from"));
    expect(onSort).toHaveBeenCalledWith("from", false);
  });
});

describe("sortIndicator: user (P10)", () => {
  const DEFAULT = [{ field: "subject", dir: "desc" as const }];

  it("the view's default sort marks no column at rest; the arrow shows on hover; aria-sort stays", () => {
    mount(describeWith({ sort_indicator: "user", default_sort: DEFAULT }), { sort: DEFAULT });
    expect(hasAll(icon("subject"), cn(SORT_COLOR, sortedClass(false)))).toBe(true);
    expect(icon("subject")).not.toHaveClass("udc:opacity-100");
    expect(screen.getByTestId("sort-subject")).not.toHaveClass("udc:text-foreground");
    expect(th("subject")).toHaveAttribute("aria-sort", "descending");
    // The other columns: as under `sorted`.
    expect(hasAll(icon("from"), sortRestClass("sorted"))).toBe(true);
  });

  it("a sort other than the default is marked, the reversed default too", () => {
    const view = describeWith({ sort_indicator: "user", default_sort: DEFAULT });
    const { unmount } = mount(view, { sort: [{ field: "from", dir: "asc" }] });
    expect(icon("from")).toHaveClass("udc:opacity-100");
    expect(screen.getByTestId("sort-from")).toHaveClass("udc:text-foreground");
    expect(th("from")).toHaveAttribute("aria-sort", "ascending");
    expect(th("subject")).not.toHaveAttribute("aria-sort");
    unmount();
    mount(view, { sort: [{ field: "subject", dir: "asc" }] });
    expect(icon("subject")).toHaveClass("udc:opacity-100");
    expect(th("subject")).toHaveAttribute("aria-sort", "ascending");
  });

  it("the host's defaultSort stands in for the view's; the prop's user wins over the view", () => {
    const own = [{ field: "from", dir: "asc" as const }];
    const view = describeWith({ sort_indicator: "sorted", default_sort: DEFAULT });
    const { unmount } = mount(view, { sortIndicator: "user", sort: own, defaultSort: own });
    expect(icon("from")).not.toHaveClass("udc:opacity-100");
    expect(th("from")).toHaveAttribute("aria-sort", "ascending");
    unmount();
    // The view's default is then just another sort: marked.
    mount(view, { sortIndicator: "user", sort: DEFAULT, defaultSort: own });
    expect(icon("subject")).toHaveClass("udc:opacity-100");
  });

  it("without a default sort every sort is the user's", () => {
    mount(describeWith({ sort_indicator: "user" }), { sort: DEFAULT });
    expect(icon("subject")).toHaveClass("udc:opacity-100");
  });

  it("sorted and always still mark the default sort at rest", () => {
    for (const mode of ["sorted", "always"] as const) {
      const { unmount } = mount(describeWith({ sort_indicator: mode, default_sort: DEFAULT }), {
        sort: DEFAULT,
      });
      expect(icon("subject")).toHaveClass("udc:opacity-100");
      unmount();
    }
  });
});

describe("the column dividers", () => {
  const dividers = () =>
    ["subject", "from", "folder"].filter((f) => th(f).hasAttribute("data-divider"));

  it("are off by default: no divider attribute, the handle hidden at rest", () => {
    mount(describeWith());
    expect(dividers()).toEqual([]);
    expect(screen.queryByTestId("col-divider-from")).toBeNull();
    expect(screen.getByTestId("col-resize-subject")).not.toHaveAttribute("data-divider");
    expect(screen.getByTestId("col-resize-subject")).toHaveClass("udc:after:opacity-0");
  });

  it("on: every column but the last; the handle's line on a resizable one, a plain line else", () => {
    mount(describeWith({ column_dividers: true }));
    expect(dividers()).toEqual(["subject", "from"]);
    const h = screen.getByTestId("col-resize-subject");
    expect(h).toHaveAttribute("data-divider", "true");
    expect(h).toHaveClass(
      "udc:after:h-4",
      "udc:after:w-px",
      "udc:after:bg-[color:var(--udc-table-divider-color,var(--input))]",
      "udc:hover:after:h-full",
      "udc:hover:after:bg-primary",
      "udc:data-[dragging]:after:h-full",
    );
    expect(h).not.toHaveClass("udc:after:opacity-0");
    // `from` is resizable: false: the same line without a handle.
    expect(screen.queryByTestId("col-resize-from")).toBeNull();
    const d = screen.getByTestId("col-divider-from");
    expect(d).toHaveAttribute("aria-hidden", "true");
    expect(d).toHaveClass("udc:h-4", "udc:w-px");
    // The last column keeps its handle, without a resting line.
    expect(screen.getByTestId("col-resize-folder")).not.toHaveAttribute("data-divider");
    expect(screen.queryByTestId("col-divider-folder")).toBeNull();
  });

  it("on a table that does not resize, every column but the last gets the plain line", () => {
    mount(describeWith({ column_dividers: true, column_resize: false }));
    expect(screen.queryByTestId("col-resize-subject")).toBeNull();
    expect(screen.getByTestId("col-divider-subject")).toBeInTheDocument();
    expect(screen.getByTestId("col-divider-from")).toBeInTheDocument();
    expect(screen.queryByTestId("col-divider-folder")).toBeNull();
  });

  it("the host's columnDividers wins over the view; the select column gets none", () => {
    const { unmount } = mount(describeWith({ column_dividers: true }), { columnDividers: false });
    expect(dividers()).toEqual([]);
    unmount();
    mount(describeWith(), {
      columnDividers: true,
      selection: {
        isSelected: () => false,
        toggle: vi.fn(),
        setPage: vi.fn(),
        pageState: "none",
      } as unknown as TableRendererProps["selection"],
    });
    expect(dividers()).toEqual(["subject", "from"]);
    expect(screen.getByTestId("th-select")).not.toHaveAttribute("data-divider");
  });

  it("the handle still resizes by keyboard with dividers on", () => {
    mount(describeWith({ column_dividers: true, column_resize: { keyboard_step: 10 } }));
    fireEvent.keyDown(screen.getByTestId("col-resize-subject"), { key: "ArrowRight" });
    expect(th("subject").style.width).toBe("210px");
    expect(loadColumnWidths("messages")).toEqual({ subject: 210 });
  });
});

describe("the required marker (M6)", () => {
  /** The describe with `subject` a required field. */
  const required = (extra: Record<string, unknown> = {}) => {
    const d = describeWith(extra);
    const fields = d.schema.fields;
    return {
      ...d,
      schema: {
        ...d.schema,
        fields: { ...fields, subject: { ...fields.subject, required: true } },
      },
    } as DescribeResponse;
  };
  const markers = () =>
    Array.from(document.querySelectorAll('thead [data-testid="required-marker"]')).map((m) =>
      m.closest("th")?.getAttribute("data-testid"),
    );

  it("is drawn after a required field's label by default, as in 0.20.0", () => {
    mount(required());
    expect(markers()).toEqual(["th-subject"]);
    // The star is CSS content: the header's text stays the bare label.
    expect(th("subject").querySelector('[data-testid="required-marker"]')).toHaveTextContent("");
  });

  it("required_markers: false on the view draws none; true is the default", () => {
    const { unmount } = mount(required({ required_markers: false }));
    expect(markers()).toEqual([]);
    unmount();
    mount(required({ required_markers: true }));
    expect(markers()).toEqual(["th-subject"]);
  });

  it("the host's requiredMarkers wins over the view, both ways", () => {
    const { unmount } = mount(required(), { requiredMarkers: false });
    expect(markers()).toEqual([]);
    unmount();
    mount(required({ required_markers: false }), { requiredMarkers: true });
    expect(markers()).toEqual(["th-subject"]);
  });

  it("resolveTableHeader reads required_markers loosely, under the host's prop", () => {
    expect(resolveTableHeader({ required_markers: false }).requiredMarkers).toBe(false);
    expect(resolveTableHeader({ required_markers: "no" }).requiredMarkers).toBe(true);
    expect(
      resolveTableHeader({ required_markers: false }, { requiredMarkers: true }).requiredMarkers,
    ).toBe(true);
  });
});
