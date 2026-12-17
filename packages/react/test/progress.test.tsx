// M13: the kit's Progress — a thin bar, `role="progressbar"` with its value range, and an
// indeterminate state without `aria-valuenow`.
import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { Progress } from "../src/components/ui/progress";

const bar = () => screen.getByRole("progressbar");
const width = () => bar().style.getPropertyValue("--udc-progress-value");

describe("Progress", () => {
  it("is a progressbar named by aria-label, with valuenow / min / max", () => {
    render(<Progress value={40} aria-label="Import" />);
    expect(screen.getByRole("progressbar", { name: "Import" })).toBe(bar());
    expect(bar()).toHaveAttribute("aria-valuenow", "40");
    expect(bar()).toHaveAttribute("aria-valuemin", "0");
    expect(bar()).toHaveAttribute("aria-valuemax", "100");
    expect(bar()).toHaveAttribute("data-state", "loading");
    expect(bar()).toHaveAttribute("data-part", "progress");
    expect(width()).toBe("40%");
    expect(bar().querySelector('[data-part="progress-fill"]')).not.toBeNull();
  });

  it("is named by aria-labelledby", () => {
    render(
      <>
        <span id="lbl">Reading parts.xlsx</span>
        <Progress value={3} aria-labelledby="lbl" />
      </>,
    );
    expect(screen.getByRole("progressbar", { name: "Reading parts.xlsx" })).toBe(bar());
  });

  it("0 and 100: loading at the start, complete at the end", () => {
    const { rerender } = render(<Progress value={0} aria-label="Import" />);
    expect(bar()).toHaveAttribute("aria-valuenow", "0");
    expect(bar()).toHaveAttribute("data-state", "loading");
    expect(width()).toBe("0%");
    rerender(<Progress value={100} aria-label="Import" />);
    expect(bar()).toHaveAttribute("aria-valuenow", "100");
    expect(bar()).toHaveAttribute("data-state", "complete");
    expect(width()).toBe("100%");
  });

  it("max: the value is out of it, and the fill its share", () => {
    render(<Progress value={30} max={120} aria-label="Rows" />);
    expect(bar()).toHaveAttribute("aria-valuenow", "30");
    expect(bar()).toHaveAttribute("aria-valuemax", "120");
    expect(width()).toBe("25%");
  });

  it("clamps a value outside 0..max, and a max that is not positive is 100", () => {
    const { rerender } = render(<Progress value={250} aria-label="x" />);
    expect(bar()).toHaveAttribute("aria-valuenow", "100");
    expect(bar()).toHaveAttribute("data-state", "complete");
    rerender(<Progress value={-5} aria-label="x" />);
    expect(bar()).toHaveAttribute("aria-valuenow", "0");
    rerender(<Progress value={50} max={0} aria-label="x" />);
    expect(bar()).toHaveAttribute("aria-valuemax", "100");
    expect(width()).toBe("50%");
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["NaN", Number.NaN],
  ])("indeterminate when the value is %s: no valuenow / min / max", (_, value) => {
    render(<Progress value={value} aria-label="Checking" />);
    expect(bar()).toHaveAttribute("data-state", "indeterminate");
    expect(bar()).not.toHaveAttribute("aria-valuenow");
    expect(bar()).not.toHaveAttribute("aria-valuemin");
    expect(bar()).not.toHaveAttribute("aria-valuemax");
    expect(bar()).not.toHaveAttribute("data-value");
    expect(width()).toBe("");
  });

  it("from a value to indeterminate and back", () => {
    const { rerender } = render(<Progress value={40} aria-label="x" />);
    rerender(<Progress value={null} aria-label="x" />);
    expect(bar()).toHaveAttribute("data-state", "indeterminate");
    expect(width()).toBe("");
    rerender(<Progress value={60} aria-label="x" />);
    expect(bar()).toHaveAttribute("aria-valuenow", "60");
    expect(width()).toBe("60%");
  });

  it("passes className, style, the ref and other props through", () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <Progress
        ref={ref}
        value={10}
        aria-label="x"
        aria-valuetext="1 of 10 files"
        className="my-bar"
        data-testid="bar"
        style={{ ["--udc-progress-height" as string]: "8px" }}
      />,
    );
    expect(ref.current).toBe(bar());
    expect(bar()).toHaveClass("udc-progress", "my-bar");
    expect(bar()).toHaveAttribute("aria-valuetext", "1 of 10 files");
    expect(bar().style.getPropertyValue("--udc-progress-height")).toBe("8px");
    expect(width()).toBe("10%");
  });
});
