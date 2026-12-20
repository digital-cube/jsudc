// J2: the toolbar's density tokens. The search box, the chips, the Filter button, the paging
// toggle (when it stands in the toolbar), the count and the toolbar's gaps read CSS variables
// whose fallbacks are the values they had before; a host sets the variables to restyle the
// toolbar, with the default kit or its own. jsdom computes no Tailwind, so the computed values
// are the Cypress spec's (toolbar-tokens.cy.ts); here: the classes, and that each fallback is
// the value of the utility it replaced.
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { at, mountWith } from "./embedFixture";
import { stubKit } from "./stubKit";

afterEach(() => at("/"));

const IN_TOOLBAR = { pagingTogglePlacement: "toolbar" } as const;

/** The classes of the element with `testId` (the chip's shell for a chip trigger). */
const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);
const byId = (id: string) => screen.getByTestId(id);
const chipShell = () => byId("chip-read").parentElement as HTMLElement;

/** `udc:h-[var(--udc-x,2rem)]` → `{ name: "--udc-x", fallback: "2rem" }`, for every token class. */
function tokensOf(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of classes(el)) {
    // `var(--a,calc(var(--radius)*0.75))`: the fallback runs to the bracket closing `var(`.
    const m = /var\((--udc-[\w-]+),(.*)\)\]$/.exec(c);
    if (!m) continue;
    const prop = c
      .replace(/^udc:/, "")
      .replace(/-\[.*$/, "")
      .replace(/^\[([\w-]+):.*$/, "$1");
    out[`${prop} ${m[1]}`] = (m[2] as string).replace(/^(color|length):/, "");
  }
  return out;
}

async function mountToolbar(kit?: typeof stubKit) {
  mountWith(<UdcDataView collection="messages" chrome={IN_TOOLBAR} />, kit ? { kit } : {});
  await waitFor(() => expect(byId("row-count")).toHaveAttribute("data-total", "5"));
}

describe("the toolbar's tokens, default kit", () => {
  it("each control reads its tokens, with today's value as the fallback", async () => {
    await mountToolbar();
    const input = byId("search-input");
    const wrapper = input.parentElement as HTMLElement;
    expect(wrapper).toHaveClass("udc-search");

    // The search input: 32 px, 13 px, the inherited line height, `--surface`, `--input`,
    // `rounded-md`, the 32 px inset after the icon — and its shadow on the wrapper.
    expect(tokensOf(input)).toEqual({
      "h --udc-toolbar-control-height": "2rem",
      "text --udc-toolbar-font-size": "13px",
      "leading --udc-toolbar-line-height": "inherit",
      "bg --udc-search-bg": "var(--surface)",
      "border --udc-search-border": "var(--input)",
      "rounded --udc-search-radius": "calc(var(--radius)*0.75)",
      "pl --udc-search-inset": "2rem",
      // P11: the end, 0.23.0's `pr-8`.
      "pr --udc-search-inset-end": "2rem",
    });
    expect(tokensOf(wrapper)).toEqual({
      "w --udc-search-width": "18rem",
      "box-shadow --udc-search-shadow": "0_1px_2px_0_#0000000d",
      "rounded --udc-search-radius": "calc(var(--radius)*0.75)",
    });
    // The utilities they replace are gone (the kit's `cn` merged them away), the rest stays.
    for (const gone of [
      "udc:h-8",
      "udc:text-[13px]",
      "udc:bg-surface",
      "udc:border-input",
      "udc:shadow-xs",
      "udc:rounded-md",
      "udc:pl-8",
      "udc:pr-8",
    ]) {
      expect(classes(input)).not.toContain(gone);
    }
    // O4: the kit's padding is `--udc-field-padding` now; the search replaces it with `p-0`.
    expect(input).toHaveClass("udc:border", "udc:shadow-none", "udc:p-0");
    expect(classes(wrapper)).not.toContain("udc:w-72");

    // N9: the magnifier, 16 px at 10 px from the left edge; the clear button keeps its place.
    const icon = wrapper.querySelector('[data-part="toolbar-search-icon"]') as Element;
    expect(tokensOf(icon)).toEqual({
      "size --udc-search-icon-size": "1rem",
      "left --udc-search-icon-inset": "0.625rem",
    });
    for (const gone of ["udc:size-4", "udc:left-2.5"]) expect(classes(icon)).not.toContain(gone);

    // The chip and the Filter button: 28 px, 12 px / 16 px, as `h-7 text-xs` drew them.
    // P4: the Filter button is the kit's outline Button: its border tokens come with it.
    const outline = {
      "border --udc-button-border":
        "color-mix(in_oklab,var(--color-border-strong)_80%,transparent)",
      "hover:border --udc-button-border-hover": "var(--color-border-strong)",
    };
    for (const [el, own] of [
      [chipShell(), {}],
      [byId("fb-open"), outline],
    ] as const) {
      expect(tokensOf(el)).toEqual({
        "h --udc-toolbar-control-height": "1.75rem",
        "text --udc-toolbar-font-size": "0.75rem",
        "leading --udc-toolbar-line-height": "1rem",
        ...own,
      });
      expect(classes(el)).not.toContain("udc:h-7");
      expect(classes(el)).not.toContain("udc:text-xs");
    }
    expect(byId("fb-open")).toHaveClass("udc:rounded-full");

    // The count: 12 px in `--muted-foreground`.
    expect(tokensOf(byId("row-count"))).toEqual({
      "text --udc-count-font-size": "0.75rem",
      "text --udc-count-color": "var(--muted-foreground)",
    });
    expect(byId("row-count")).toHaveClass("udc:leading-4");

    // The gap between the toolbar's groups: 8 px.
    expect(tokensOf(byId("toolbar"))).toEqual({ "gap --udc-toolbar-gap": "0.5rem" });
  });

  it("the paging toggle follows the tokens in the toolbar, and only there", async () => {
    await mountToolbar();
    const toggle = byId("paging-toggle");
    expect(toggle).toHaveClass(
      "udc:h-[var(--udc-toolbar-control-height,2rem)]",
      "udc:[&_button]:h-[calc(var(--udc-toolbar-control-height,2rem)-0.25rem-2*var(--udc-segmented-border-width,0px))]",
      "udc:[&_button]:text-[length:var(--udc-toolbar-font-size,0.75rem)]",
      "udc:[&_button]:leading-[var(--udc-toolbar-line-height,1rem)]",
    );
    // The toolbar's height replaced the group's own (tailwind-merge), not added to it.
    expect(classes(toggle).filter((c) => c.startsWith("udc:h-"))).toEqual([
      "udc:h-[var(--udc-toolbar-control-height,2rem)]",
    ]);
  });

  it("above the view (the default placement) the toggle keeps its own classes", async () => {
    mountWith(<UdcDataView collection="messages" />);
    await waitFor(() => expect(byId("row-count")).toHaveAttribute("data-total", "5"));
    const toggle = byId("paging-toggle");
    expect(toggle).toHaveClass(
      "udc:h-[calc(var(--udc-segmented-item-height,1.75rem)+0.25rem+2*var(--udc-segmented-border-width,0px))]",
    );
    expect(toggle.getAttribute("class")).not.toContain("--udc-toolbar");
  });
});

describe("the toolbar's tokens, a host's kit", () => {
  it("the host's Input, Button and Segmented get the token classes as className", async () => {
    await mountToolbar(stubKit);
    const input = byId("search-input");
    expect(input).toHaveAttribute("data-kit", "stub");
    expect(input).toHaveClass(
      "udc:h-[var(--udc-toolbar-control-height,2rem)]",
      "udc:text-[length:var(--udc-toolbar-font-size,13px)]",
      "udc:bg-[color:var(--udc-search-bg,var(--surface))]",
      "udc:pl-[var(--udc-search-inset,2rem)]",
    );
    expect(input.parentElement).toHaveClass("udc:w-[var(--udc-search-width,18rem)]");
    const fb = byId("fb-open");
    expect(fb).toHaveAttribute("data-kit", "stub");
    expect(fb).toHaveClass(
      "udc:h-[var(--udc-toolbar-control-height,1.75rem)]",
      "udc:text-[length:var(--udc-toolbar-font-size,0.75rem)]",
    );
    const toggle = byId("paging-toggle");
    expect(toggle).toHaveAttribute("data-kit", "stub");
    expect(toggle).toHaveClass("udc:h-[var(--udc-toolbar-control-height,2rem)]");
    // The chip shell and the count are the library's own markup, on any kit.
    expect(chipShell()).toHaveClass("udc:h-[var(--udc-toolbar-control-height,1.75rem)]");
    expect(byId("row-count")).toHaveClass(
      "udc:text-[color:var(--udc-count-color,var(--muted-foreground))]",
    );
  });
});

// P11 (TCKDFPFFP5): `--udc-search-inset-end`, and the clear button's room while it shows.
describe("the search box's end inset", () => {
  it("is the token at rest; at least the clear button's 2rem while the box has text", async () => {
    await mountToolbar();
    const input = byId("search-input") as HTMLInputElement;
    expect(input).toHaveClass("udc:pr-[var(--udc-search-inset-end,2rem)]");
    fireEvent.change(input, { target: { value: "a long query" } });
    await waitFor(() => expect(screen.getByLabelText("Clear search")).toBeInTheDocument());
    expect(input).toHaveClass("udc:pr-[max(2rem,var(--udc-search-inset-end,2rem))]");
    expect(input).not.toHaveClass("udc:pr-[var(--udc-search-inset-end,2rem)]");
    fireEvent.click(screen.getByLabelText("Clear search"));
    await waitFor(() => expect(input).toHaveClass("udc:pr-[var(--udc-search-inset-end,2rem)]"));
  });

  it("a host's kit gets it as className", async () => {
    await mountToolbar(stubKit);
    expect(byId("search-input")).toHaveClass("udc:pr-[var(--udc-search-inset-end,2rem)]");
  });
});
