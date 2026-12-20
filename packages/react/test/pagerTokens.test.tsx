// O3 + O5 (TCKEN53K5Q): the pager's and the footer bar's tokens (`--udc-pager-*`,
// `--udc-footer-*`), the blank cell's dash (`--udc-cell-empty-color`) and the Segmented's two
// gaps (`--udc-segmented-gap`, `--udc-segmented-item-gap`). Each is read with 0.22.0's value as
// its fallback. jsdom computes no Tailwind: here the classes, and that each fallback is the value
// of the utility it replaced; the computed look with the design's values set, and without them,
// is the Cypress spec's (pager-tokens.cy.ts).
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Segmented } from "../src/components/ui/segmented";
import type { UdcPagerOptions } from "../src/data-view/chrome";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { CellValue } from "../src/table/cells";
import { InfiniteFooter } from "../src/table/InfiniteFooter";
import { Pager } from "../src/table/Pager";
import { HeadingGlyph, Sparkline } from "../src/table/sparkline";
import { UdcUiProvider } from "../src/ui-kit";
import { TooltipProvider } from "../src/ui-kit/ui";
import { stubKit } from "./stubKit";

const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

/**
 * `udc:h-[var(--udc-x,2rem)]` → `{ "h --udc-x": "2rem" }`, for every token class; a variant
 * (`[&_svg]:`) stays in the key.
 */
function tokensOf(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of classes(el)) {
    const m = /^udc:(.*?)-\[(?:(?:color|length|shadow):)?var\((--udc-[\w-]+),(.*)\)\]$/.exec(c);
    // The kit button's own font-size token (O4) is not this ticket's.
    if (!m || m[2] === "--udc-button-font-size") continue;
    out[`${m[1]} ${m[2]}`] = m[3] as string;
  }
  return out;
}

const wrap = ({ children }: { children: ReactNode }) => (
  <UdcI18nProvider>
    <TooltipProvider>{children}</TooltipProvider>
  </UdcI18nProvider>
);

/** Vivex CRM's pager (the example app's set): outline current page, worded Previous / Next. */
const APP: UdcPagerOptions = {
  current: "outline",
  ends: false,
  navLabels: true,
  perPage: false,
  status: false,
  window: { all: 7 },
};

function mountPager(options?: UdcPagerOptions, wrapper = wrap) {
  render(<Pager page={2} limit={10} total={23} shown={10} onPage={vi.fn()} options={options} />, {
    wrapper,
  });
  return {
    nav: screen.getByTestId("pager"),
    pages: screen.getByTestId("pager").querySelector('[data-part="pager-pages"]') as HTMLElement,
    prev: screen.getByTestId("pager-prev"),
    next: screen.getByTestId("pager-next"),
    page: (n: number) => screen.getByTestId(`pager-page-${n}`),
  };
}

/** The kit's `rounded-md`. */
const RADIUS = "calc(var(--radius)*0.75)";
/** `border-border-strong/80`, as Tailwind writes it. */
const OUTLINE_BORDER = "color-mix(in_oklab,var(--border-strong)_80%,transparent)";
/** `shadow-xs`. */
const SHADOW_XS = "0_1px_2px_0_#0000000d";

describe("Pager tokens", () => {
  it("the bar: min height, padding and text colour, 0.22.0's min-h-11 px-3 py-1 muted", () => {
    const { nav } = mountPager(APP);
    expect(tokensOf(nav)).toEqual({
      "min-h --udc-footer-height": "2.75rem",
      "p --udc-footer-padding": "0.25rem_0.75rem",
      "text --udc-pager-fg": "var(--muted-foreground)",
    });
    // The utilities they replace are gone (tailwind-merge would keep only the last anyway).
    for (const old of ["udc:min-h-11", "udc:px-3", "udc:py-1", "udc:text-muted-foreground"]) {
      expect(classes(nav)).not.toContain(old);
    }
    // The text size and the rest of the box stay.
    expect(classes(nav)).toEqual(
      expect.arrayContaining(["udc:text-xs", "udc:border-t", "udc:bg-surface", "udc:gap-y-1"]),
    );
  });

  it("the page buttons 2 px apart (gap-0.5)", () => {
    const { pages } = mountPager(APP);
    expect(tokensOf(pages)).toEqual({ "gap --udc-pager-gap": "0.125rem" });
  });

  it("worded Previous / Next: colour, chevron size, chevron ↔ word gap, corners", () => {
    const { prev, next } = mountPager(APP);
    // P8: `--udc-pager-nav-px` on both sides; unset, 0.23.0's 6 px chevron side, 10 px word side.
    const px = { prev: ["0.375rem", "0.625rem"], next: ["0.625rem", "0.375rem"] };
    for (const [b, [pl, pr]] of [
      [prev, px.prev],
      [next, px.next],
    ] as const) {
      expect(tokensOf(b)).toEqual({
        "rounded --udc-pager-radius": RADIUS,
        "text --udc-pager-nav-fg": "var(--muted-foreground)",
        "[&_svg]:size --udc-pager-icon-size": "1rem",
        "gap --udc-pager-nav-gap": "0.25rem",
        "pl --udc-pager-nav-px": pl,
        "pr --udc-pager-nav-px": pr,
      });
      for (const old of ["udc:pl-1.5", "udc:pr-1.5", "udc:pl-2.5", "udc:pr-2.5"]) {
        expect(classes(b)).not.toContain(old);
      }
      // The ghost button's hover still turns the word --foreground.
      expect(classes(b)).toContain("udc:hover:text-foreground");
      for (const old of ["udc:gap-1", "udc:gap-1.5", "udc:[&_svg]:size-4", "udc:rounded-md"]) {
        expect(classes(b)).not.toContain(old);
      }
      expect(b.querySelector("svg")).not.toBeNull();
    }
  });

  it("chevron-only Previous / Next / First / Last read the same tokens, no gap", () => {
    mountPager({ ends: true });
    for (const id of ["first", "prev", "next", "last"]) {
      expect(tokensOf(screen.getByTestId(`pager-${id}`))).toEqual({
        "rounded --udc-pager-radius": RADIUS,
        "text --udc-pager-nav-fg": "var(--muted-foreground)",
        "[&_svg]:size --udc-pager-icon-size": "1rem",
      });
    }
  });

  it("current: outline — the outline button's line and shadow as the tokens' fallbacks", () => {
    const { page } = mountPager(APP);
    expect(tokensOf(page(2))).toEqual({
      "rounded --udc-pager-radius": RADIUS,
      "border --udc-pager-current-border": OUTLINE_BORDER,
      "shadow --udc-pager-current-shadow": SHADOW_XS,
      // P4: the outline Button's hover line, `border-strong` while unset as before.
      "hover:border --udc-button-border-hover": "var(--color-border-strong)",
    });
    expect(classes(page(2))).not.toContain("udc:border-border-strong/80");
    expect(classes(page(2))).not.toContain("udc:shadow-xs");
    // The outline's 1px line itself stays the kit's.
    expect(classes(page(2))).toContain("udc:border");
    // Another page: a ghost button with the pager's corners and no border token.
    expect(tokensOf(page(1))).toEqual({ "rounded --udc-pager-radius": RADIUS });
  });

  it("current: filled (0.21) — the primary button, its corners only", () => {
    const { page } = mountPager();
    expect(tokensOf(page(2))).toEqual({ "rounded --udc-pager-radius": RADIUS });
    expect(classes(page(2))).toContain("udc:shadow-sm");
  });

  it("compact (N1): py-2's padding as the fallback, its own 0.5rem row gap kept", () => {
    // jsdom lays nothing out: the pager's own box 390 px wide.
    const real = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.dataset.testid !== "pager") return real.call(this);
      return { width: 390, height: 44, top: 0, left: 0, right: 390, bottom: 44 } as DOMRect;
    });
    const { nav } = mountPager(APP);
    expect(nav).toHaveAttribute("data-compact", "true");
    expect(tokensOf(nav)).toEqual({
      "min-h --udc-footer-height": "2.75rem",
      "p --udc-footer-padding": "0.5rem_0.75rem",
      "text --udc-pager-fg": "var(--muted-foreground)",
    });
    expect(classes(nav)).toContain("udc:gap-y-2");
    vi.restoreAllMocks();
  });

  it("a host's kit gets the token classes as className", () => {
    const withKit = ({ children }: { children: ReactNode }) =>
      wrap({ children: <UdcUiProvider kit={stubKit}>{children}</UdcUiProvider> });
    const { prev, page } = mountPager(APP, withKit);
    expect(prev).toHaveAttribute("data-kit", "stub");
    expect(tokensOf(prev)).toMatchObject({
      "text --udc-pager-nav-fg": "var(--muted-foreground)",
      "gap --udc-pager-nav-gap": "0.25rem",
    });
    expect(tokensOf(page(2))).toMatchObject({
      "border --udc-pager-current-border": OUTLINE_BORDER,
      "rounded --udc-pager-radius": RADIUS,
    });
  });
});

describe("Footer tokens on Infinite's line", () => {
  const footer = (placement: "inline" | "pinned") => {
    render(<InfiniteFooter placement={placement} loading={false} more={false} total={23} />, {
      wrapper: wrap,
    });
    return screen.getByTestId("infinite-footer");
  };

  it("inline: h-12, no padding, muted — as 0.22.0", () => {
    const el = footer("inline");
    expect(tokensOf(el)).toEqual({
      "h --udc-footer-height": "3rem",
      "p --udc-footer-padding": "0",
      "text --udc-footer-fg": "var(--muted-foreground)",
    });
    expect(classes(el)).not.toContain("udc:h-12");
    expect(el).toHaveTextContent("All 23 rows loaded");
  });

  it("pinned (O2): the pager's min-h-11 and px-3, muted", () => {
    const el = footer("pinned");
    expect(tokensOf(el)).toEqual({
      "min-h --udc-footer-height": "2.75rem",
      "p --udc-footer-padding": "0_0.75rem",
      "text --udc-footer-fg": "var(--muted-foreground)",
    });
    expect(classes(el)).toEqual(expect.arrayContaining(["udc:border-t", "udc:bg-surface"]));
  });
});

describe("--udc-cell-empty-color", () => {
  const DASH = {
    "text --udc-cell-empty-color": "color-mix(in_oklab,var(--muted-foreground)_50%,transparent)",
  };

  it("the blank cell's dash, whatever the column's kind", () => {
    for (const [value, type] of [
      [null, "string"],
      ["", "string"],
      [[], "string"],
      [null, "integer"],
      [null, "datetime"],
    ] as const) {
      const { container, unmount } = render(
        <CellValue
          value={value}
          column={{ field: "x" }}
          def={{ type } as never}
          locale="en"
          intlLocale="en"
        />,
        { wrapper: wrap },
      );
      const dash = container.querySelector("span") as HTMLElement;
      expect(dash).toHaveTextContent("—");
      expect(tokensOf(dash)).toEqual(DASH);
      expect(classes(dash)).not.toContain("udc:text-muted-foreground/50");
      unmount();
    }
  });

  it("a sparkline and a heading with no value draw the same dash", () => {
    for (const node of [
      <Sparkline key="s" value={null} />,
      <HeadingGlyph key="h" value={null} />,
    ]) {
      const { container, unmount } = render(node);
      const dash = container.querySelector("span") as HTMLElement;
      expect(dash).toHaveTextContent("—");
      expect(tokensOf(dash)).toEqual(DASH);
      unmount();
    }
  });
});

describe("Segmented gaps", () => {
  it("between options (gap-0.5) and icon ↔ label inside one (gap-1.5)", () => {
    render(
      <Segmented
        value="a"
        onChange={() => {}}
        aria-label="Mode"
        options={[
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ]}
      />,
    );
    const root = document.querySelector('[data-part="segmented"]') as HTMLElement;
    expect(tokensOf(root)).toMatchObject({ "gap --udc-segmented-gap": "0.125rem" });
    expect(classes(root)).not.toContain("udc:gap-0.5");
    for (const item of Array.from(document.querySelectorAll('[data-part="segmented-item"]'))) {
      expect(tokensOf(item)).toMatchObject({ "gap --udc-segmented-item-gap": "0.375rem" });
      expect(classes(item)).not.toContain("udc:gap-1.5");
    }
  });
});
