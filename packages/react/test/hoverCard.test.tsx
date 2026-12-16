// J14: the kit's HoverCard — opens after a rest of the pointer, at once on keyboard focus, stays
// while the pointer is on the trigger or the card, closes 300 ms after it left both, on blur and
// on Escape; a focusable non-button trigger.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HOVER_CARD_CLOSE_DELAY,
  HOVER_CARD_OPEN_DELAY,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/components/ui/hover-card";

function Card(props: Parameters<typeof HoverCard>[0]) {
  return (
    <HoverCard {...props}>
      <HoverCardTrigger asChild>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the trigger under test */}
        <span tabIndex={0} data-testid="trigger">
          Ada Lovelace
        </span>
      </HoverCardTrigger>
      <HoverCardContent data-testid="card">Analyst, 1815–1852</HoverCardContent>
    </HoverCard>
  );
}

const card = () => screen.queryByTestId("card");
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const enter = (el: Element) => fireEvent.pointerEnter(el, { pointerType: "mouse" });
const leave = (el: Element) => fireEvent.pointerLeave(el, { pointerType: "mouse" });

// jsdom's `:focus-visible` is `:focus` and goes stale between tests; the keyboard modality is
// set by hand here: `true` for a focus from the keyboard, `false` for one from a click.
let keyboardFocus = true;
const nativeMatches = Element.prototype.matches;

describe("HoverCard", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    keyboardFocus = true;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      if (selector === ":focus-visible") return keyboardFocus && this === document.activeElement;
      return nativeMatches.call(this, selector);
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("defaults: open after 200 ms, close after 300 ms", () => {
    expect(HOVER_CARD_OPEN_DELAY).toBeGreaterThanOrEqual(150);
    expect(HOVER_CARD_OPEN_DELAY).toBeLessThanOrEqual(300);
    expect(HOVER_CARD_CLOSE_DELAY).toBe(300);
  });

  it("opens after the rest on the trigger, not before", () => {
    render(<Card />);
    enter(screen.getByTestId("trigger"));
    wait(HOVER_CARD_OPEN_DELAY - 10);
    expect(card()).toBeNull();
    wait(10);
    expect(card()).toHaveTextContent("Analyst");
  });

  it("a pointer that leaves before the delay opens nothing", () => {
    render(<Card />);
    const trigger = screen.getByTestId("trigger");
    enter(trigger);
    wait(100);
    leave(trigger);
    wait(1000);
    expect(card()).toBeNull();
  });

  it("stays while the pointer moves onto the card, closes 300 ms after it left both", () => {
    render(<Card />);
    const trigger = screen.getByTestId("trigger");
    enter(trigger);
    wait(HOVER_CARD_OPEN_DELAY);
    leave(trigger);
    wait(100);
    enter(card() as HTMLElement);
    wait(1000);
    expect(card()).not.toBeNull();
    leave(card() as HTMLElement);
    wait(HOVER_CARD_CLOSE_DELAY - 10);
    expect(card()).not.toBeNull();
    wait(10);
    expect(card()).toBeNull();
  });

  it("honours openDelay and closeDelay", () => {
    render(<Card openDelay={500} closeDelay={50} />);
    const trigger = screen.getByTestId("trigger");
    enter(trigger);
    wait(400);
    expect(card()).toBeNull();
    wait(100);
    expect(card()).not.toBeNull();
    leave(trigger);
    wait(50);
    expect(card()).toBeNull();
  });

  it("opens at once on keyboard focus, and the trigger is described by the card", () => {
    render(<Card />);
    const trigger = screen.getByTestId("trigger");
    act(() => trigger.focus());
    expect(card()).not.toBeNull();
    expect(trigger).toHaveAttribute("aria-describedby", card()?.id);
  });

  it("a focus that is not visible (a click) waits for the delay like the pointer", () => {
    keyboardFocus = false;
    render(<Card />);
    act(() => screen.getByTestId("trigger").focus());
    expect(card()).toBeNull();
    wait(HOVER_CARD_OPEN_DELAY);
    expect(card()).not.toBeNull();
  });

  it("closes on blur after the close delay", () => {
    render(<Card />);
    const trigger = screen.getByTestId("trigger");
    act(() => trigger.focus());
    act(() => trigger.blur());
    wait(HOVER_CARD_CLOSE_DELAY);
    expect(card()).toBeNull();
    expect(trigger).not.toHaveAttribute("aria-describedby");
  });

  it("closes on Escape", () => {
    const onOpenChange = vi.fn();
    render(<Card onOpenChange={onOpenChange} />);
    act(() => screen.getByTestId("trigger").focus());
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(card()).toBeNull();
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it("without asChild the trigger is a focusable span", () => {
    render(
      <HoverCard>
        <HoverCardTrigger data-testid="t">Grace</HoverCardTrigger>
        <HoverCardContent>Rear admiral</HoverCardContent>
      </HoverCard>,
    );
    const t = screen.getByTestId("t");
    expect(t.tagName).toBe("SPAN");
    expect(t).toHaveAttribute("tabindex", "0");
    act(() => t.focus());
    expect(screen.getByText("Rear admiral")).toBeInTheDocument();
  });

  it("is controlled by open", () => {
    const { rerender } = render(<Card open={false} />);
    enter(screen.getByTestId("trigger"));
    wait(1000);
    expect(card()).toBeNull();
    rerender(<Card open />);
    expect(card()).not.toBeNull();
  });

  it("the card carries the scope class (the scoped stylesheet)", () => {
    render(<Card defaultOpen />);
    expect(card()).toHaveClass("udc-scope");
  });
});
