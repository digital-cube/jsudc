// 0.22.0 (N2–N5): `chrome.pager` — the page numbers as kit Buttons (current filled / outline),
// no First / Last, Previous / Next with their word, no "per page" / "Page N of M", `window.all`.
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveChrome, type UdcPagerOptions } from "../src/data-view/chrome";
import { DataViewCountContext } from "../src/data-view/countContext";
import { DataViewPagerContext } from "../src/data-view/pagerContext";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { Pager } from "../src/table/Pager";
import { pagerCompactPx } from "../src/table/pagerCompact";
import { TooltipProvider } from "../src/ui-kit/ui";

const wrap = ({ children }: { children: ReactNode }) => (
  <UdcI18nProvider>
    <TooltipProvider>{children}</TooltipProvider>
  </UdcI18nProvider>
);

/** 78 rows, 10 a page, on page 4: "31–40 of 78", 8 pages. */
function mount(options?: UdcPagerOptions, extra?: { page?: number; total?: number | null }) {
  const onPage = vi.fn();
  const utils = render(
    <Pager
      page={extra?.page ?? 4}
      limit={10}
      total={extra?.total === undefined ? 78 : extra.total}
      shown={10}
      onPage={onPage}
      options={options}
    />,
    { wrapper: wrap },
  );
  return { ...utils, onPage };
}

/** The footer as a person reads it: the range, then each control of the pages part, then the status. */
function reading(): string[] {
  const nav = screen.getByTestId("pager");
  const out: string[] = [];
  for (const part of Array.from(nav.children)) {
    if (part.getAttribute("data-part") === "pager-pages") {
      for (const c of Array.from(part.children)) {
        if (c.getAttribute("data-part") === "pager-gap") out.push("…");
        else if (c.textContent) out.push(c.textContent);
        else out.push(`[${c.getAttribute("aria-label")}]`);
      }
    } else if (part.textContent) out.push(part.textContent);
  }
  return out;
}

const APP: UdcPagerOptions = {
  current: "outline",
  ends: false,
  navLabels: true,
  perPage: false,
  status: false,
  window: { all: 7 },
};

describe("Pager options (chrome.pager)", () => {
  it("no options: the 0.21 pager", () => {
    mount();
    expect(reading()).toEqual([
      "31–40 of 78·10 per page",
      "[First page]",
      "[Previous page]",
      "1",
      "2",
      "3",
      "4",
      "5",
      "…",
      "8",
      "[Next page]",
      "[Last page]",
      "Page 4 of 8",
    ]);
    const cur = screen.getByTestId("pager-page-4");
    expect(cur).toHaveAttribute("aria-current", "page");
    expect(cur.className).toContain("udc:bg-primary");
    expect(cur.className).toContain("udc:h-7");
    expect(screen.getByTestId("pager-page-5").className).toContain("udc:text-foreground");
  });

  it("the current page is a button that takes no click, in either style", () => {
    for (const current of ["filled", "outline"] as const) {
      const { onPage, unmount } = mount({ current });
      const cur = screen.getByTestId("pager-page-4");
      expect(cur.tagName).toBe("BUTTON");
      expect(cur).toHaveAttribute("aria-current", "page");
      expect(cur).toHaveAttribute("aria-disabled", "true");
      expect(cur).not.toBeDisabled();
      fireEvent.click(cur);
      expect(onPage).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId("pager-page-5"));
      expect(onPage).toHaveBeenCalledWith(5);
      unmount();
    }
  });

  it("current: outline — the current page outlined, the others ghost", () => {
    mount({ current: "outline" });
    const cur = screen.getByTestId("pager-page-4");
    expect(cur.className).toContain("udc:border");
    expect(cur.className).not.toContain("udc:bg-primary");
    expect(cur.className).toContain("udc:h-7");
    const other = screen.getByTestId("pager-page-3");
    expect(other.className).toContain("udc:hover:bg-hover");
    expect(other.className).not.toContain("udc:border");
  });

  it("the gap is an icon in a box of the buttons' size", () => {
    mount();
    const gap = screen.getByTestId("pager").querySelector('[data-part="pager-gap"]') as HTMLElement;
    expect(gap.className).toContain("udc:size-7");
    expect(gap.textContent).toBe("");
    expect(gap.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("ends: false — no First / Last", () => {
    mount({ ends: false });
    expect(screen.queryByTestId("pager-first")).toBeNull();
    expect(screen.queryByTestId("pager-last")).toBeNull();
    expect(screen.getByTestId("pager-prev")).toBeInTheDocument();
    expect(screen.getByTestId("pager-next")).toBeInTheDocument();
  });

  it("navLabels: Previous / Next with their word, disabled at the ends", () => {
    const { onPage, unmount } = mount({ navLabels: true });
    const prev = screen.getByTestId("pager-prev");
    const next = screen.getByTestId("pager-next");
    expect(prev).toHaveTextContent("Previous");
    expect(next).toHaveTextContent("Next");
    expect(within(prev).getByText("Previous")).toHaveAttribute("data-part", "pager-nav-label");
    expect(within(next).getByText("Next")).toHaveAttribute("data-part", "pager-nav-label");
    // The chevron before "Previous", after "Next".
    expect(prev.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(next.lastElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(prev).toHaveAccessibleName("Previous page");
    fireEvent.click(next);
    expect(onPage).toHaveBeenCalledWith(5);
    unmount();

    mount({ navLabels: true }, { page: 1 });
    expect(screen.getByTestId("pager-prev")).toBeDisabled();
  });

  it("perPage: false — no '·' and no 'per page', also after the host's renderCount", () => {
    const { unmount } = mount({ perPage: false });
    expect(reading()[0]).toBe("31–40 of 78");
    unmount();

    render(
      <DataViewCountContext.Provider
        value={{
          count: { shown: 10, total: 78, pending: false } as never,
          render: () => "Showing 31–40 of 78",
        }}
      >
        <Pager
          page={4}
          limit={10}
          total={78}
          shown={10}
          onPage={() => {}}
          options={{ perPage: false }}
        />
      </DataViewCountContext.Provider>,
      { wrapper: wrap },
    );
    expect(reading()[0]).toBe("Showing 31–40 of 78");
  });

  it("status: false — no 'Page N of M'", () => {
    mount({ status: false });
    expect(screen.queryByTestId("pager-status")).toBeNull();
    expect(screen.getByTestId("pager").children).toHaveLength(2);
  });

  it("window.all: every page while there are at most that many", () => {
    const { unmount } = mount({ window: { all: 8 } });
    for (let p = 1; p <= 8; p++) expect(screen.getByTestId(`pager-page-${p}`)).toBeInTheDocument();
    unmount();
    mount({ window: { all: 7 } });
    expect(screen.queryByTestId("pager-page-6")).toBeNull();
  });

  it("the app's set together", () => {
    const { onPage } = mount(APP);
    // 8 pages > all: 7, so the window: page 4 of 8 bridges the one-page gap before 3.
    expect(reading()).toEqual([
      "31–40 of 78",
      "Previous",
      "1",
      "2",
      "3",
      "4",
      "5",
      "…",
      "8",
      "Next",
    ]);
    fireEvent.click(screen.getByTestId("pager-page-4"));
    expect(onPage).not.toHaveBeenCalled();
  });

  it("the app's set on 12 pages, page 6: 1 … 5 6 7 … 12", () => {
    mount(APP, { page: 6, total: 120 });
    expect(reading().slice(1)).toEqual(["Previous", "1", "…", "5", "6", "7", "…", "12", "Next"]);
  });

  it("inside a data view it reads chrome.pager from the context; `options` wins", () => {
    const { unmount } = render(
      <DataViewPagerContext.Provider value={resolveChrome({ pager: APP }).pager}>
        <Pager page={4} limit={10} total={78} shown={10} onPage={() => {}} />
      </DataViewPagerContext.Provider>,
      { wrapper: wrap },
    );
    expect(screen.queryByTestId("pager-first")).toBeNull();
    expect(screen.queryByTestId("pager-status")).toBeNull();
    unmount();
    render(
      <DataViewPagerContext.Provider value={resolveChrome({ pager: APP }).pager}>
        <Pager page={4} limit={10} total={78} shown={10} onPage={() => {}} options={{}} />
      </DataViewPagerContext.Provider>,
      { wrapper: wrap },
    );
    expect(screen.getByTestId("pager-first")).toBeInTheDocument();
  });

  it("resolveChrome: pager defaults are the 0.21 pager in either preset", () => {
    const pager = {
      current: "filled",
      ends: true,
      navLabels: false,
      perPage: true,
      status: true,
      window: { all: 0, radius: 1 },
      compactBelow: "40rem",
      afterRows: "top",
    };
    expect(resolveChrome(undefined).pager).toEqual(pager);
    expect(resolveChrome("embedded").pager).toEqual(pager);
    expect(resolveChrome({ pager: { ends: false, window: { all: 7 } } }).pager).toEqual({
      ...pager,
      ends: false,
      window: { all: 7, radius: 1 },
    });
  });
});

// N1 (0.22.0): the pager's compact layout below `compactBelow` of its OWN width.
describe("Pager on a narrow box (compactBelow)", () => {
  /** The pager's own box `width` px wide (jsdom lays nothing out). */
  function pagerWidth(width: number) {
    const real = HTMLElement.prototype.getBoundingClientRect;
    return vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.dataset.testid !== "pager") return real.call(this);
      return {
        width,
        height: 44,
        top: 0,
        left: 0,
        right: width,
        bottom: 44,
        x: 0,
        y: 0,
      } as DOMRect;
    });
  }
  afterEach(() => vi.restoreAllMocks());

  it("390px, the app's set: the range, then ‹ 1 2 3 4 5 … 8 ›, chevrons alone with the word as their name", () => {
    pagerWidth(390);
    const { onPage } = mount(APP);
    const nav = screen.getByTestId("pager");
    expect(nav).toHaveAttribute("data-compact", "true");
    expect(reading()).toEqual([
      "31–40 of 78",
      "[Previous page]",
      "1",
      "2",
      "3",
      "4",
      "5",
      "…",
      "8",
      "[Next page]",
    ]);
    expect(screen.queryByText("Previous")).toBeNull();
    expect(screen.getByTestId("pager-next")).toHaveAccessibleName("Next page");
    // The wrap: the range takes the whole first line, the height follows the content.
    expect(nav.className).toContain("udc:flex-wrap");
    // O3: min-h-11 and py-2 px-3 until `--udc-footer-height` / `-padding` are set.
    expect(nav.className).toContain("udc:min-h-[var(--udc-footer-height,2.75rem)]");
    expect(nav.className).toContain("udc:p-[var(--udc-footer-padding,0.5rem_0.75rem)]");
    expect(nav.className).not.toContain("udc:h-11 ");
    const range = nav.querySelector('[data-part="pager-range"]') as HTMLElement;
    expect(range.className).toContain("udc:basis-full");
    fireEvent.click(screen.getByTestId("pager-page-8"));
    expect(onPage).toHaveBeenCalledWith(8);
  });

  it("window.all gives way: 12 pages, page 6 — 1 … 5 6 7 … 12 whatever all says", () => {
    pagerWidth(390);
    mount({ ...APP, window: { all: 20, radius: 3 } }, { page: 6, total: 120 });
    expect(reading().slice(1)).toEqual([
      "[Previous page]",
      "1",
      "…",
      "5",
      "6",
      "7",
      "…",
      "12",
      "[Next page]",
    ]);
  });

  it("no options (0.21's defaults): no First / Last, no status, the narrow window", () => {
    pagerWidth(390);
    mount();
    expect(reading()).toEqual([
      "31–40 of 78·10 per page",
      "[Previous page]",
      "1",
      "2",
      "3",
      "4",
      "5",
      "…",
      "8",
      "[Next page]",
    ]);
    expect(screen.queryByTestId("pager-first")).toBeNull();
    expect(screen.queryByTestId("pager-last")).toBeNull();
    expect(screen.queryByTestId("pager-status")).toBeNull();
  });

  it("at or above the compact width nothing changes", () => {
    pagerWidth(640);
    mount(APP);
    expect(screen.getByTestId("pager")).not.toHaveAttribute("data-compact");
    expect(reading()[1]).toBe("Previous");
  });

  it("compactBelow: px, rem, a number; false and 0 never compact", () => {
    pagerWidth(500);
    const { unmount } = mount({ ...APP, compactBelow: 480 });
    expect(screen.getByTestId("pager")).not.toHaveAttribute("data-compact");
    unmount();
    const second = mount({ ...APP, compactBelow: "520px" });
    expect(screen.getByTestId("pager")).toHaveAttribute("data-compact", "true");
    second.unmount();
    const third = mount({ ...APP, compactBelow: false });
    expect(screen.getByTestId("pager")).not.toHaveAttribute("data-compact");
    third.unmount();
    mount({ ...APP, compactBelow: "32rem" });
    expect(screen.getByTestId("pager")).toHaveAttribute("data-compact", "true");

    expect(pagerCompactPx("40rem")).toBe(640);
    expect(pagerCompactPx(" 30.5rem ")).toBe(488);
    expect(pagerCompactPx("600px")).toBe(600);
    expect(pagerCompactPx("600")).toBe(600);
    expect(pagerCompactPx(0)).toBe(0);
    expect(pagerCompactPx(false)).toBe(0);
    expect(pagerCompactPx("wide")).toBe(0);
    expect(pagerCompactPx(-5)).toBe(0);
  });

  it("unlaid out (width 0, as in jsdom): the full pager", () => {
    mount(APP);
    expect(screen.getByTestId("pager")).not.toHaveAttribute("data-compact");
  });
});
