// R12 (TCKY77Q2DW): the planner's strip panned by a mouse press on the empty grid (on by default),
// not from a bar, not by touch, and `planner.pan: false`.
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlannerHostOptions } from "../src/planner/host";
import { barOf, bodyOf, frame, layOut, renderPlanner } from "./plannerFixture";

let restore = () => {};
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  restore = layOut(() => 752);
});
afterEach(() => restore());

/** Press on `el` at x 500, move `by` px, look (`during`), let go. */
function drag(el: Element, by: number, pointerType: "mouse" | "touch", during = () => {}) {
  const ev = { pointerId: 1, pointerType, button: 0, buttons: 1, isPrimary: true, clientY: 100 };
  fireEvent.pointerDown(el, { ...ev, clientX: 500 });
  fireEvent.pointerMove(el, { ...ev, clientX: 500 + by / 2 });
  fireEvent.pointerMove(el, { ...ev, clientX: 500 + by });
  during();
  fireEvent.pointerUp(el, { ...ev, buttons: 0, clientX: 500 + by });
}
const open = async (planner: PlannerHostOptions = {}) => {
  renderPlanner({ planner });
  await screen.findAllByTestId("planner-bar");
  return frame().scrollLeft;
};
const dragging = () => screen.getByTestId("planner").dataset.dragging;

describe("panning the Week", () => {
  it("a mouse press on the empty grid pans the strip, and no click on it follows", async () => {
    const from = await open();
    const onClick = vi.fn();
    bodyOf("ana").addEventListener("click", onClick);
    drag(bodyOf("ana"), -150, "mouse", () => {
      expect(frame().hasAttribute("data-panning")).toBe(true);
      expect(dragging()).toBeUndefined();
    });
    fireEvent.click(bodyOf("ana"));
    expect(frame().scrollLeft).toBe(from + 150);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("a mouse press on a bar starts the bar's drag, and pans nothing", async () => {
    const from = await open();
    const doc = document as Document & { elementFromPoint: () => Element | null };
    doc.elementFromPoint = () => bodyOf("zoran");
    drag(barOf("1"), -150, "mouse", () => {
      expect(dragging()).toBe("");
      expect(frame().hasAttribute("data-panning")).toBe(false);
    });
    expect(frame().scrollLeft).toBe(from);
  });

  it("touch on the empty grid is the browser's own scroll: nothing pans, nothing is prevented", async () => {
    const from = await open();
    drag(bodyOf("ana"), -150, "touch", () =>
      expect(frame().hasAttribute("data-panning")).toBe(false),
    );
    expect(frame().scrollLeft).toBe(from);
    expect(fireEvent.touchMove(bodyOf("ana"), { cancelable: true })).toBe(true);
    expect(frame().style.touchAction).toBe("");
  });

  it("pan: false: a press on the empty grid moves nothing; a bar is still dragged", async () => {
    const from = await open({ pan: false });
    drag(bodyOf("ana"), -150, "mouse", () =>
      expect(frame().hasAttribute("data-panning")).toBe(false),
    );
    expect(frame().scrollLeft).toBe(from);
    const doc = document as Document & { elementFromPoint: () => Element | null };
    doc.elementFromPoint = () => bodyOf("zoran");
    drag(barOf("1"), -150, "mouse", () => expect(dragging()).toBe(""));
  });
});
