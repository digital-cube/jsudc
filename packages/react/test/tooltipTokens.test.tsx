// N7: the default kit's `Tip` reads the `--udc-tooltip-*` tokens with 0.21.0's inverted chip as
// the fallback, and its distance from the trigger is `Tip`'s `sideOffset`, else the
// `TooltipProvider`'s, else 6. jsdom computes no Tailwind: here the classes and the offset
// floating-ui applies; the computed look is measured in the example app.
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { Tip, TooltipProvider } from "../src/components/ui/tooltip";
import { UDC_SCOPE_CLASS } from "../src/lib/scope";

/** `udc:bg-[color:var(--udc-x,var(--y))]` → `{ "bg --udc-x": "var(--y)" }`, for every token class. */
function tokensOf(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of (el.getAttribute("class") ?? "").split(/\s+/)) {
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

/** Mounts `tree`, focuses the trigger and returns the open tooltip's content. */
async function open(tree: ReactNode): Promise<HTMLElement> {
  render(tree);
  await act(async () => {
    fireEvent.focus(screen.getByRole("button", { name: "trigger" }));
  });
  return (await screen.findAllByText("label")).find((el) =>
    el.hasAttribute("data-side"),
  ) as HTMLElement;
}

/** The px between trigger and tooltip floating-ui applied (all rects are 0 × 0 in jsdom). */
const offsetOf = (content: HTMLElement) => {
  const wrapper = content.closest("[data-radix-popper-content-wrapper]") as HTMLElement;
  const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(wrapper.style.transform);
  return m ? Number(m[2]) : Number.NaN;
};

const trigger = <button type="button">trigger</button>;

describe("Tip's tokens", () => {
  it("each look reads its token, with 0.21.0's value as the fallback", async () => {
    const content = await open(
      <TooltipProvider>
        <Tip label="label">{trigger}</Tip>
      </TooltipProvider>,
    );
    expect(content).toHaveClass(UDC_SCOPE_CLASS);
    expect(content).toHaveAttribute("data-part", "tooltip");
    expect(tokensOf(content)).toEqual({
      "bg --udc-tooltip-bg": "var(--foreground)",
      "text --udc-tooltip-fg": "var(--background)",
      // a 1px outline drawn inside the box: no line, and no growth, while unset
      "outline --udc-tooltip-border": "transparent",
      "box-shadow --udc-tooltip-shadow": "0_4px_6px_-1px_#0000001a,0_2px_4px_-2px_#0000001a",
      "padding --udc-tooltip-padding": "0.25rem_0.5rem",
      "text --udc-tooltip-font-size": "0.75rem",
      "leading --udc-tooltip-line-height": "calc(1/0.75)",
      "font-weight --udc-tooltip-font-weight": "500",
      "rounded --udc-tooltip-radius": "calc(var(--radius)*0.75)",
    });
    expect(content).toHaveClass("udc:-outline-offset-1", "udc:z-50");
    // The utilities they replace are gone.
    for (const gone of [
      "udc:bg-foreground",
      "udc:text-background",
      "udc:px-2",
      "udc:py-1",
      "udc:text-xs",
      "udc:font-medium",
      "udc:shadow-md",
      "udc:rounded-md",
    ]) {
      expect(content).not.toHaveClass(gone);
    }
  });
});

describe("Tip's offset", () => {
  it("is 6 px by default", async () => {
    const content = await open(
      <TooltipProvider>
        <Tip label="label">{trigger}</Tip>
      </TooltipProvider>,
    );
    expect(offsetOf(content)).toBe(6);
  });

  it("is the provider's sideOffset for every Tip under it", async () => {
    const content = await open(
      <TooltipProvider sideOffset={4}>
        <Tip label="label">{trigger}</Tip>
      </TooltipProvider>,
    );
    expect(offsetOf(content)).toBe(4);
  });

  it("is a Tip's own sideOffset, over the provider's", async () => {
    const content = await open(
      <TooltipProvider sideOffset={4}>
        <Tip label="label" sideOffset={10}>
          {trigger}
        </Tip>
      </TooltipProvider>,
    );
    expect(offsetOf(content)).toBe(10);
  });
});
