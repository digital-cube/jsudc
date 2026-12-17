// M5: the default kit's `Segmented` (the "Pages · Infinite" toggle, the tab switch, the
// planner's presets) carries stable hooks and reads `--udc-segmented-*` tokens whose
// fallbacks are the values its utilities had in 0.20.0. jsdom computes no Tailwind: the
// computed look is the Cypress spec's (segmented-tokens.cy.ts); here the hooks and the classes.
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Segmented } from "../src/components/ui/segmented";
import { TooltipProvider } from "../src/components/ui/tooltip";

const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

function Toggle() {
  const [v, setV] = useState<"pages" | "infinite">("pages");
  return (
    <TooltipProvider>
      <Segmented
        aria-label="Paging"
        data-testid="seg"
        value={v}
        onChange={setV}
        options={[
          { value: "pages", label: "Pages", testId: "seg-pages" },
          { value: "infinite", label: "Infinite", testId: "seg-infinite", tooltip: "Scroll" },
        ]}
      />
    </TooltipProvider>
  );
}

describe("Segmented: hooks", () => {
  it("the group is data-part=segmented, each option data-part=segmented-item with its state", () => {
    render(<Toggle />);
    expect(screen.getByTestId("seg")).toHaveAttribute("data-part", "segmented");
    const pages = screen.getByTestId("seg-pages");
    const infinite = screen.getByTestId("seg-infinite");
    // The tooltip's wrapper is not the item: the hook stays on the button.
    for (const item of [pages, infinite]) {
      expect(item.tagName).toBe("BUTTON");
      expect(item).toHaveAttribute("data-part", "segmented-item");
    }
    expect(pages).toHaveAttribute("data-state", "on");
    expect(infinite).toHaveAttribute("data-state", "off");
    fireEvent.click(infinite);
    expect(pages).toHaveAttribute("data-state", "off");
    expect(infinite).toHaveAttribute("data-state", "on");
    expect(screen.getByTestId("seg").querySelectorAll('[data-part="segmented-item"]')).toHaveLength(
      2,
    );
  });
});

describe("Segmented: tokens, today's values as fallbacks", () => {
  it("the group: bg, border width and colour, radius; 32 px high with no border", () => {
    render(<Toggle />);
    const root = screen.getByTestId("seg");
    expect(root).toHaveClass(
      // h-8 = 1.75rem (h-7 item) + 0.25rem (p-0.5 twice) + no border.
      "udc:h-[calc(var(--udc-segmented-item-height,1.75rem)+0.25rem+2*var(--udc-segmented-border-width,0px))]",
      "udc:bg-[color:var(--udc-segmented-bg,var(--muted))]",
      "udc:border-solid",
      "udc:border-[length:var(--udc-segmented-border-width,0px)]",
      "udc:border-[color:var(--udc-segmented-border,var(--border))]",
      // rounded-md
      "udc:rounded-[var(--udc-segmented-radius,calc(var(--radius)*0.75))]",
      "udc:p-0.5",
    );
    for (const gone of ["udc:h-8", "udc:bg-muted", "udc:rounded-md"]) {
      expect(classes(root)).not.toContain(gone);
    }
  });

  it("an item, and the picked one: height, padding, colour, weight, ground and shadow", () => {
    render(<Toggle />);
    const item = screen.getByTestId("seg-pages");
    expect(item).toHaveClass(
      "udc:h-[var(--udc-segmented-item-height,1.75rem)]", // h-7
      "udc:px-[var(--udc-segmented-item-px,0.625rem)]", // px-2.5
      "udc:rounded-[var(--udc-segmented-item-radius,calc(var(--radius)*0.625))]",
      "udc:font-[number:var(--udc-segmented-weight,500)]", // font-medium
      "udc:text-[color:var(--udc-segmented-fg,var(--muted-foreground))]",
      "udc:data-[state=on]:bg-[color:var(--udc-segmented-on-bg,var(--surface))]",
      "udc:data-[state=on]:text-[color:var(--udc-segmented-on-fg,var(--foreground))]",
      "udc:data-[state=on]:font-[number:var(--udc-segmented-on-weight,500)]",
      // shadow-sm's value in Tailwind v4.
      "udc:data-[state=on]:shadow-[var(--udc-segmented-on-shadow,0_1px_3px_0_#0000001a,0_1px_2px_-1px_#0000001a)]",
    );
    for (const gone of [
      "udc:h-7",
      "udc:px-2.5",
      "udc:font-medium",
      "udc:text-muted-foreground",
      "udc:data-[state=on]:bg-surface",
      "udc:data-[state=on]:shadow-sm",
    ]) {
      expect(classes(item)).not.toContain(gone);
    }
  });
});
