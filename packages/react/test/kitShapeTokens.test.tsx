// P4 + P5 (TCKRDTQYYF): the kit's Button corners and outline border, the Checkbox corners and its
// `indeterminate` prop. Unset, each token falls back to 0.23.0's value (the class carries it).
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/ui/button";
import { Checkbox } from "../src/components/ui/checkbox";

const RADIUS = "udc:rounded-[var(--udc-button-radius,calc(var(--radius)*0.75))]";

describe("Button (P4)", () => {
  it("every size's corners read --udc-button-radius, rounded-md unset", () => {
    for (const size of ["sm", "md", "lg", "icon", "icon-sm"] as const) {
      const { unmount } = render(<Button size={size}>x</Button>);
      const cls = screen.getByRole("button").className;
      expect(cls).toContain(RADIUS);
      expect(cls).not.toContain("udc:rounded-md");
      unmount();
    }
  });

  it("the outline border reads --udc-button-border (border-strong at 80%), its hover -hover", () => {
    render(<Button variant="outline">x</Button>);
    const cls = screen.getByRole("button").className;
    expect(cls).toContain(
      "udc:border-[color:var(--udc-button-border,color-mix(in_oklab,var(--color-border-strong)_80%,transparent))]",
    );
    expect(cls).toContain(
      "udc:hover:border-[color:var(--udc-button-border-hover,var(--color-border-strong))]",
    );
  });

  it("a className's rounded-* still wins", () => {
    render(<Button className="udc:rounded-full">x</Button>);
    const cls = screen.getByRole("button").className;
    expect(cls).toContain("udc:rounded-full");
    expect(cls).not.toContain("--udc-button-radius");
  });
});

describe("Checkbox (P5)", () => {
  it("its corners read --udc-checkbox-radius, rounded-sm unset", () => {
    render(<Checkbox aria-label="c" checked={false} />);
    expect(screen.getByRole("checkbox").className).toContain(
      "udc:rounded-[var(--udc-checkbox-radius,calc(var(--radius)*0.5))]",
    );
  });

  it("indeterminate draws the mixed state over checked; checked='indeterminate' as before", () => {
    const { rerender } = render(<Checkbox aria-label="c" checked={false} indeterminate />);
    const box = screen.getByRole("checkbox");
    expect(box).toHaveAttribute("aria-checked", "mixed");
    expect(box.querySelector("svg.lucide-minus")).not.toBeNull();
    rerender(<Checkbox aria-label="c" checked="indeterminate" />);
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-checked", "mixed");
    rerender(<Checkbox aria-label="c" checked />);
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("checkbox").querySelector("svg.lucide-check")).not.toBeNull();
  });
});
