// The scroll frame (J8a): the scroll contract, point by point, in jsdom. jsdom lays nothing
// out, so the geometry a browser would give is mocked below (a container 800 × 400 px, its
// content as wide as the row heads and the columns, `scrollLeft` clamped and announced by a
// `scroll` event, as a browser does). The real pointer, wheel and paint are in the example
// app's Cypress spec (examples/app/frontend/cypress/e2e/scroll-frame.cy.ts).
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { createRef, type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createEdgeAutoScroll,
  ScrollFrame,
  ScrollFrameCell,
  type ScrollFrameHandle,
  ScrollFrameHeadCell,
  ScrollFrameHeadLine,
  ScrollFramePanel,
  ScrollFrameRow,
  useScrollFrame,
} from "../src/planner/index";

const COL = 56;
const ROW_HEAD = 192;
const VIEW_W = 800;
const VIEW_H = 400;

// ---------------------------------------------------------------------------------------------
// Geometry: what a browser would lay out.

/** The content's width of a container: a frame's from its columns, a bare one's from this. */
let bareWidth = VIEW_W;
const contentWidth = (el: Element) => {
  const cols = el.getAttribute("data-columns");
  return cols !== null ? ROW_HEAD + Number(cols) * COL : bareWidth;
};
const offsets = new WeakMap<Element, { left: number; top: number }>();
const saved: [object, string, PropertyDescriptor | undefined][] = [];
function define(proto: object, key: string, desc: PropertyDescriptor) {
  saved.push([proto, key, Object.getOwnPropertyDescriptor(proto, key)]);
  Object.defineProperty(proto, key, { configurable: true, ...desc });
}
function scrollAxis(axis: "left" | "top") {
  return {
    get(this: Element) {
      return offsets.get(this)?.[axis] ?? 0;
    },
    set(this: Element, v: number) {
      const max =
        axis === "left"
          ? Math.max(0, this.scrollWidth - this.clientWidth)
          : Math.max(0, this.scrollHeight - this.clientHeight);
      const next = Math.max(0, Math.min(max, v));
      const cur = offsets.get(this) ?? { left: 0, top: 0 };
      if (cur[axis] === next) return;
      offsets.set(this, { ...cur, [axis]: next });
      this.dispatchEvent(new Event("scroll"));
    },
  };
}

beforeEach(() => {
  bareWidth = VIEW_W;
  define(Element.prototype, "scrollLeft", scrollAxis("left"));
  define(Element.prototype, "scrollTop", scrollAxis("top"));
  define(Element.prototype, "scrollWidth", {
    get(this: Element) {
      return contentWidth(this);
    },
  });
  define(Element.prototype, "scrollHeight", { get: () => 2000 });
  define(Element.prototype, "clientWidth", { get: () => VIEW_W });
  define(Element.prototype, "clientHeight", { get: () => VIEW_H });
  define(Element.prototype, "getBoundingClientRect", {
    value: () => DOMRect.fromRect({ x: 0, y: 0, width: VIEW_W, height: VIEW_H }),
  });
});
afterEach(() => {
  for (const [proto, key, desc] of saved.splice(0).reverse()) {
    if (desc) Object.defineProperty(proto, key, desc);
    else delete (proto as Record<string, unknown>)[key];
  }
});

/** The nearest ancestor that scrolls sideways (overflow-x auto or scroll), the page if none. */
function scrollerOf(el: Element): Element | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowX;
    if (o === "auto" || o === "scroll") return p;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// A planner-shaped frame: a head of three lines, panels of rows.

const PEOPLE = (team: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `${team}-${i}`, name: `${team} person ${i}` }));

function Head() {
  return (
    <>
      <ScrollFrameHeadLine>
        <ScrollFrameHeadCell column={0} span={31}>
          January
        </ScrollFrameHeadCell>
        <ScrollFrameHeadCell column={31} span={28}>
          February
        </ScrollFrameHeadCell>
      </ScrollFrameHeadLine>
      <ScrollFrameHeadLine>
        <ScrollFrameHeadCell column={0} span={7}>
          Week 1
        </ScrollFrameHeadCell>
      </ScrollFrameHeadLine>
      <ScrollFrameHeadLine>
        {Array.from({ length: 10 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static columns
          <ScrollFrameHeadCell key={i} column={i}>
            {i + 1}
          </ScrollFrameHeadCell>
        ))}
      </ScrollFrameHeadLine>
    </>
  );
}

function Panels({ teams, folded = [] }: { teams: string[]; folded?: string[] }) {
  return (
    <>
      {teams.map((t) => (
        <ScrollFramePanel key={t} head={<span>{t}</span>} folded={folded.includes(t)}>
          {PEOPLE(t, 3).map((p) => (
            <ScrollFrameRow key={p.id} head={p.name}>
              <ScrollFrameCell column={2} span={3}>
                <button type="button">{`${p.id} bar`}</button>
              </ScrollFrameCell>
            </ScrollFrameRow>
          ))}
        </ScrollFramePanel>
      ))}
    </>
  );
}

function Frame(props: {
  teams?: string[] | null;
  error?: boolean;
  folded?: string[];
  columns?: number;
  initialColumn?: number;
  resetKey?: unknown;
  frameRef?: React.Ref<ScrollFrameHandle>;
  children?: ReactNode;
}) {
  return (
    <ScrollFrame
      aria-label="Plan"
      columns={props.columns ?? 112}
      columnWidth={COL}
      rowHeadWidth={ROW_HEAD}
      initialColumn={props.initialColumn}
      resetKey={props.resetKey}
      head={<Head />}
      corner="People"
      ref={props.frameRef}
      height={VIEW_H}
    >
      {props.error ? (
        <p role="alert">Could not load</p>
      ) : props.teams ? (
        <Panels teams={props.teams} folded={props.folded} />
      ) : null}
      {props.children}
    </ScrollFrame>
  );
}

/** A host's own container with the headless hook: rows that come later. */
function Bare({ rows }: { rows: number }) {
  const { ref } = useScrollFrame({ columns: 112, columnWidth: COL, initialColumn: 20 });
  return (
    <div ref={ref} data-testid="bare" style={{ overflow: "auto" }}>
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static rows
        <div key={i}>row</div>
      ))}
    </div>
  );
}

/** A frame that unmounts and mounts again. */
function Toggle() {
  const [on, setOn] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOn((v) => !v)}>
        toggle
      </button>
      {on ? <Frame teams={["A"]} initialColumn={12} /> : null}
    </>
  );
}

const frame = () => screen.getByRole("grid", { name: "Plan" });
const panels = () => screen.queryAllByTestId("scroll-frame-panel");
const head = () => screen.getByTestId("scroll-frame-head");

/** Every part that must share one sideways position: the head and each panel. */
function expectOnePosition() {
  const parts = [head(), ...panels()];
  const scrollers = new Set(parts.map(scrollerOf));
  expect(scrollers.size, "the head and the panels share one scroll container").toBe(1);
  expect([...scrollers][0]).toBe(frame());
  // Nothing inside the frame scrolls on its own: no second position can exist.
  const inner = [...frame().querySelectorAll("*")].filter((el) =>
    ["auto", "scroll"].includes(getComputedStyle(el).overflowX),
  );
  expect(inner).toEqual([]);
}

// ---------------------------------------------------------------------------------------------

describe("the scroll frame: one sideways position (1, 2, 3)", () => {
  it("the head and every panel are in the frame's one scroll container", () => {
    render(<Frame teams={["A", "B", "C"]} />);
    expect(panels()).toHaveLength(3);
    expectOnePosition();
    expect(getComputedStyle(frame()).overflowX).toBe("auto");
  });

  it("content that arrives AFTER the first render joins the same scroll", () => {
    const { rerender } = render(<Frame teams={null} />);
    expect(panels()).toHaveLength(0);
    act(() => {
      frame().scrollLeft = 300;
    });
    rerender(<Frame teams={["A", "B", "C"]} />);
    expect(panels()).toHaveLength(3);
    expectOnePosition();
    // A scroll that starts over any panel (or the head) moves the one container they share.
    for (const part of [panels()[1], head(), panels()[2]] as HTMLElement[]) {
      const s = scrollerOf(part) as HTMLElement;
      act(() => {
        s.scrollLeft += 56;
      });
    }
    expect(frame().scrollLeft).toBe(300 + 3 * 56);
    for (const p of [head(), ...panels()])
      expect((scrollerOf(p) as HTMLElement).scrollLeft).toBe(468);
  });

  it("after an error and a good render (new elements) the panels are on the same position", () => {
    const { rerender } = render(<Frame teams={["A", "B"]} />);
    const container = frame();
    act(() => {
      container.scrollLeft = 280;
    });
    rerender(<Frame error />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(panels()).toHaveLength(0);
    rerender(<Frame teams={["X", "Y", "Z"]} />);
    expect(panels()).toHaveLength(3);
    expect(frame()).toBe(container);
    expect(frame().scrollLeft).toBe(280);
    expectOnePosition();
  });

  it("a panel that appears or unfolds later scrolls with the rest", () => {
    const { rerender } = render(<Frame teams={["A"]} folded={["A"]} />);
    act(() => {
      frame().scrollLeft = 112;
    });
    rerender(<Frame teams={["A", "B"]} folded={[]} />);
    expect(screen.getAllByTestId("scroll-frame-row")).toHaveLength(6);
    expectOnePosition();
    expect(frame().scrollLeft).toBe(112);
  });

  it("a change in the number of columns keeps one container and the position", () => {
    const { rerender } = render(<Frame teams={["A", "B"]} columns={60} />);
    act(() => {
      frame().scrollLeft = 560;
    });
    rerender(<Frame teams={["A", "B"]} columns={112} />);
    expectOnePosition();
    expect(frame().scrollLeft).toBe(560);
    expect(frame()).toHaveAttribute("aria-colcount", "113");
  });
});

describe("the scroll frame: what stays in place (4)", () => {
  it("row heads and panel heads stay at the left, the head on top, a span's label in view", () => {
    render(<Frame teams={["A"]} />);
    for (const rh of screen.getAllByTestId("scroll-frame-row-head")) {
      expect(rh.style.position).toBe("sticky");
      expect(rh.style.left).toBe("0px");
    }
    const label = screen.getByTestId("scroll-frame-panel-head").firstElementChild as HTMLElement;
    expect(label.style.position).toBe("sticky");
    expect(label.style.left).toBe("0px");
    expect(head().style.position).toBe("sticky");
    expect(head().style.top).toBe("0px");
    const corner = screen.getByTestId("scroll-frame-corner").parentElement as HTMLElement;
    expect(corner.style.position).toBe("sticky");
    expect(corner.style.left).toBe("0px");
    // "January" spans 31 columns: its label sticks just right of the row heads.
    const jan = screen.getByText("January");
    expect(jan).toHaveAttribute("data-testid", "scroll-frame-sticky-label");
    expect(jan.style.position).toBe("sticky");
    expect(jan.style.left).toBe("var(--udc-frame-row-head-width, 12rem)");
    // A one-column cell has no sticky label.
    expect(screen.getByText("3").getAttribute("data-testid")).toBe("scroll-frame-head-cell");
  });

  it("the page does not scroll sideways: the frame is no wider than its parent", () => {
    render(<Frame teams={["A"]} />);
    expect(frame().style.maxWidth).toBe("100%");
    expect(frame().style.overscrollBehaviorX).toBe("contain");
    // The content is as wide as the columns, inside the frame (which clips and scrolls it).
    const content = frame().firstElementChild as HTMLElement;
    expect(content.style.width).toBe(
      "calc(var(--udc-frame-row-head-width, 12rem) + 112 * var(--udc-frame-col-width, 3.5rem))",
    );
  });
});

describe("the scroll frame: a kept position, where it opens (5, 6)", () => {
  it("initialColumn puts that column at the left edge, once per mount", () => {
    const { rerender } = render(<Frame teams={["A"]} initialColumn={10} />);
    expect(frame().scrollLeft).toBe(10 * COL);
    // The user scrolls; re-renders, new content and a fold leave it where they put it.
    fireEvent.wheel(frame(), { deltaX: 100 });
    act(() => {
      frame().scrollLeft = 1000;
    });
    rerender(<Frame teams={["A", "B"]} initialColumn={10} />);
    rerender(<Frame teams={["A", "B"]} folded={["A"]} initialColumn={10} />);
    rerender(<Frame teams={["A", "B", "C"]} initialColumn={10} />);
    expect(frame().scrollLeft).toBe(1000);
  });

  it("a negative initialColumn opens at the start", () => {
    render(<Frame teams={["A"]} initialColumn={-3} />);
    expect(frame().scrollLeft).toBe(0);
  });

  it("initialColumn waits for the columns when the frame mounts before them", () => {
    const { rerender } = render(<Frame teams={null} columns={0} initialColumn={40} />);
    expect(frame().scrollLeft).toBe(0);
    rerender(<Frame teams={["A", "B"]} columns={112} initialColumn={40} />);
    expect(frame().scrollLeft).toBe(40 * COL);
  });

  it("initialColumn is applied when the content grows later (a headless container)", async () => {
    bareWidth = 600; // nothing to scroll yet
    const { rerender } = render(<Bare rows={0} />);
    const el = screen.getByTestId("bare");
    expect(el.scrollLeft).toBe(0);
    bareWidth = ROW_HEAD + 112 * COL; // the rows arrive and the content is wide
    rerender(<Bare rows={5} />);
    expect(el.scrollLeft).toBe(20 * COL);
  });

  it("the user's own scroll before the content arrives cancels the opening position", () => {
    bareWidth = 600;
    const { rerender } = render(<Bare rows={0} />);
    fireEvent.wheel(screen.getByTestId("bare"), { deltaX: 10 });
    bareWidth = ROW_HEAD + 112 * COL;
    rerender(<Bare rows={5} />);
    expect(screen.getByTestId("bare").scrollLeft).toBe(0);
  });

  it("a change of resetKey moves the strip back to initialColumn; nothing else does", () => {
    const { rerender } = render(<Frame teams={["A"]} initialColumn={5} resetKey="2026-01" />);
    expect(frame().scrollLeft).toBe(5 * COL);
    act(() => {
      frame().scrollLeft = 900;
    });
    rerender(<Frame teams={["A", "B"]} initialColumn={5} resetKey="2026-01" />);
    expect(frame().scrollLeft).toBe(900);
    rerender(<Frame teams={["A", "B"]} initialColumn={8} resetKey="2026-02" />);
    expect(frame().scrollLeft).toBe(8 * COL);
  });

  it("the handle scrolls to a column and reports the position", () => {
    const ref = createRef<ScrollFrameHandle>();
    render(<Frame teams={["A"]} frameRef={ref} />);
    act(() => ref.current?.scrollToColumn(30));
    expect(frame().scrollLeft).toBe(30 * COL);
    expect(ref.current?.position()).toEqual({ left: 30 * COL, top: 0, column: 30 });
    expect(ref.current?.element).toBe(frame());
  });

  it("the remounted frame opens at initialColumn again (once per mount)", () => {
    render(<Toggle />);
    act(() => {
      frame().scrollLeft = 0;
    });
    fireEvent.click(screen.getByText("toggle"));
    fireEvent.click(screen.getByText("toggle"));
    expect(frame().scrollLeft).toBe(12 * COL);
  });
});

describe("the scroll frame: panning (7)", () => {
  const press = (el: Element, x: number, y = 100, extra: Partial<PointerEventInit> = {}) =>
    fireEvent.pointerDown(el, {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      buttons: 1,
      clientX: x,
      clientY: y,
      ...extra,
    });
  const move = (el: Element, x: number, y = 100) =>
    fireEvent.pointerMove(el, {
      pointerId: 1,
      pointerType: "mouse",
      buttons: 1,
      clientX: x,
      clientY: y,
    });
  const release = (el: Element, x: number, y = 100) =>
    fireEvent.pointerUp(el, {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: x,
      clientY: y,
    });

  it("a drag on an empty part of the grid moves the strip sideways and down", () => {
    render(<Frame teams={["A", "B"]} initialColumn={20} />);
    const body = screen.getAllByTestId("scroll-frame-row-body")[0] as HTMLElement;
    const before = frame().scrollLeft;
    press(body, 500, 200);
    move(body, 350, 150);
    move(body, 200, 120);
    expect(frame().hasAttribute("data-panning")).toBe(true);
    release(body, 200, 120);
    expect(frame().scrollLeft).toBe(before + 300);
    expect(frame().scrollTop).toBe(80);
    expect(frame().hasAttribute("data-panning")).toBe(false);
  });

  it("the click that ends a pan is swallowed; a click without a move is a click", () => {
    const onClick = vi.fn();
    render(<Frame teams={["A"]} />);
    const body = screen.getAllByTestId("scroll-frame-row-body")[0] as HTMLElement;
    body.addEventListener("click", onClick);
    // A press and release that moves less than the threshold: a click, the strip stays.
    press(body, 400);
    move(body, 402);
    release(body, 402);
    fireEvent.click(body);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(frame().scrollLeft).toBe(0);
    // A pan: the click at its end does not reach the cell.
    press(body, 400);
    move(body, 100);
    release(body, 100);
    fireEvent.click(body);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(frame().scrollLeft).toBe(300);
  });

  it("no pan from a button, a link, an input or data-no-pan; none from touch or a right button", () => {
    render(
      <Frame teams={["A"]}>
        <div data-no-pan data-testid="nopan">
          drag me
        </div>
        <input aria-label="field" />
      </Frame>,
    );
    const targets = [
      screen.getByText("A-0 bar"),
      screen.getByTestId("nopan"),
      screen.getByLabelText("field"),
    ];
    for (const t of targets) {
      press(t, 500);
      move(t, 100);
      release(t, 100);
      expect(frame().scrollLeft).toBe(0);
    }
    const body = screen.getAllByTestId("scroll-frame-row-body")[0] as HTMLElement;
    press(body, 500, 100, { pointerType: "touch" });
    move(body, 100);
    release(body, 100);
    press(body, 500, 100, { button: 2, buttons: 2 });
    move(body, 100);
    release(body, 100);
    expect(frame().scrollLeft).toBe(0);
  });

  it("pan={false} turns panning off", () => {
    render(
      <ScrollFrame columns={112} columnWidth={COL} pan={false} aria-label="Plan">
        <Panels teams={["A"]} />
      </ScrollFrame>,
    );
    const body = screen.getAllByTestId("scroll-frame-row-body")[0] as HTMLElement;
    press(body, 500);
    move(body, 100);
    release(body, 100);
    expect(frame().scrollLeft).toBe(0);
  });
});

describe("the scroll frame: edge auto-scroll (9)", () => {
  function frames() {
    let queue: (() => void)[] = [];
    return {
      requestFrame: (cb: () => void) => queue.push(cb),
      cancelFrame: () => {
        queue = [];
      },
      run(n: number) {
        for (let i = 0; i < n; i++) {
          const next = queue;
          queue = [];
          for (const cb of next) cb();
        }
      },
    };
  }

  it("scrolls right near the right edge, left near the left (after the row heads), and stops", () => {
    render(<Frame teams={["A"]} initialColumn={20} />);
    const el = frame();
    const f = frames();
    const auto = createEdgeAutoScroll(el, { insetLeft: ROW_HEAD, zone: 48, maxSpeed: 20, ...f });
    const start = el.scrollLeft;
    auto.update(790, 200);
    expect(auto.active).toBe(true);
    act(() => f.run(10));
    expect(el.scrollLeft).toBeGreaterThan(start + 100);
    // Back in the middle: it stops.
    auto.update(400, 200);
    act(() => f.run(2));
    expect(auto.active).toBe(false);
    const mid = el.scrollLeft;
    // Near the left edge of the content (just right of the row heads): scrolls back.
    auto.update(ROW_HEAD + 4, 200);
    act(() => f.run(5));
    expect(el.scrollLeft).toBeLessThan(mid);
    auto.stop();
    expect(auto.active).toBe(false);
    const stopped = el.scrollLeft;
    act(() => f.run(5));
    expect(el.scrollLeft).toBe(stopped);
  });

  it("the frame's handle gives one whose left zone starts after the row heads", () => {
    const ref = createRef<ScrollFrameHandle>();
    render(<Frame teams={["A"]} frameRef={ref} initialColumn={20} />);
    const f = frames();
    const auto = ref.current?.edgeAutoScroll({ ...f });
    expect(auto).not.toBeNull();
    // Over the row heads (x < 192) is not the content's edge zone with an inset of 192 … but
    // 192 + 10 is.
    const before = frame().scrollLeft;
    auto?.update(ROW_HEAD + 10, 100);
    act(() => f.run(3));
    expect(frame().scrollLeft).toBeLessThan(before);
    auto?.stop();
  });

  it("scrolls only under a pointer inside the box: not from a list under or beside it", () => {
    render(<Frame teams={["A", "B", "C"]} initialColumn={20} />);
    const el = frame();
    const f = frames();
    const auto = createEdgeAutoScroll(el, { insetLeft: ROW_HEAD, vertical: true, ...f });
    const before = el.scrollLeft;
    // Under the frame (a panel of the host's), left by the row heads, then by its right edge.
    for (const x of [ROW_HEAD - 20, VIEW_W - 5]) {
      auto.update(x, VIEW_H + 60);
      expect(auto.active).toBe(false);
    }
    // Beside it (the unplaced column), as low as its bottom edge.
    auto.update(VIEW_W + 60, VIEW_H - 5);
    expect(auto.active).toBe(false);
    expect(el.scrollLeft).toBe(before);
    // Into the frame at the same edge: it scrolls; out under it: it stops.
    auto.update(VIEW_W - 5, 200);
    expect(auto.active).toBe(true);
    auto.update(VIEW_W - 5, VIEW_H + 60);
    act(() => f.run(2));
    expect(auto.active).toBe(false);
  });

  it("`restOnInset`: over the row heads the strip rests; beside them, and up and down, it scrolls", () => {
    render(<Frame teams={["A", "B", "C"]} initialColumn={20} />);
    const el = frame();
    const f = frames();
    const opts = { insetLeft: ROW_HEAD, vertical: true, ...f };
    // Without it: over the heads is past the left edge, at full speed.
    const plain = createEdgeAutoScroll(el, opts);
    plain.update(ROW_HEAD - 20, 200);
    expect(plain.active).toBe(true);
    plain.stop();

    const auto = createEdgeAutoScroll(el, { ...opts, restOnInset: true });
    const { scrollLeft } = el;
    auto.update(ROW_HEAD - 20, 200);
    expect(auto.active).toBe(false);
    // By the bottom edge, still over the heads: down only.
    Object.defineProperty(el, "scrollHeight", { configurable: true, value: VIEW_H * 3 });
    auto.update(ROW_HEAD - 20, VIEW_H - 5);
    expect(auto.active).toBe(true);
    act(() => f.run(3));
    expect(el.scrollTop).toBeGreaterThan(0);
    expect(el.scrollLeft).toBe(scrollLeft);
    // Just right of the heads: back, as before.
    auto.update(ROW_HEAD + 4, 200);
    act(() => f.run(3));
    expect(el.scrollLeft).toBeLessThan(scrollLeft);
    auto.stop();
  });

  it("does nothing at an end it cannot pass", () => {
    render(<Frame teams={["A"]} />);
    const f = frames();
    const auto = createEdgeAutoScroll(frame(), { ...f });
    auto.update(5, 100);
    expect(auto.active).toBe(false);
  });
});

describe("the scroll frame: the scrollbar and the look (8, 10)", () => {
  it("the frame's own container scrolls (one scrollbar), no panel hides or adds one", () => {
    render(<Frame teams={["A", "B", "C"]} />);
    expect(frame().style.overflowX).toBe("auto");
    expect(frame().className).not.toMatch(/scrollbar-none|no-scrollbar/);
    for (const p of panels()) expect(getComputedStyle(p).overflowX).toBe("visible");
  });

  it("floating panels: a ground under the rows and a border over them, kept in view sideways", () => {
    render(<Frame teams={["A", "B"]} />);
    // The visible width, measured (the vertical scrollbar left out), not read on scroll.
    expect(frame().style.getPropertyValue("--udc-frame-visible-width")).toBe(`${VIEW_W}px`);
    for (const p of panels()) {
      const ground = p.querySelector(".udc-scroll-frame-ground") as HTMLElement;
      const border = p.querySelector(".udc-scroll-frame-border") as HTMLElement;
      for (const layer of [ground, border]) {
        expect(layer.style.position).toBe("sticky");
        expect(layer.style.left).toBe("0px");
        expect(layer.style.width).toBe("min(100%, var(--udc-frame-visible-width, 100%))");
        expect(layer.parentElement).toHaveAttribute("aria-hidden", "true");
        expect(layer.parentElement?.style.pointerEvents).toBe("none");
      }
      // The ground is painted first (under the rows), the border last (over them).
      expect(p.firstElementChild).toBe(ground.parentElement);
      expect(p.lastElementChild).toBe(border.parentElement);
      expect(Number(border.parentElement?.style.zIndex)).toBeGreaterThan(
        Number(
          (p.querySelector("[data-testid=scroll-frame-row-head]") as HTMLElement).style.zIndex,
        ),
      );
      // The gap between panels is a margin (transparent), the bottom corners a strip.
      expect(p.style.marginBottom).toBe("var(--udc-frame-gap, 0.5rem)");
      expect(p.style.paddingBottom).toContain("--udc-frame-radius");
    }
  });

  it("props set the tokens on the frame; unset, the CSS variables (or the defaults) apply", () => {
    const { rerender } = render(
      <ScrollFrame
        columns={3}
        columnWidth="4rem"
        rowHeadWidth={200}
        gap="1rem"
        radius={0}
        aria-label="Plan"
      />,
    );
    expect(frame().style.getPropertyValue("--udc-frame-col-width")).toBe("4rem");
    expect(frame().style.getPropertyValue("--udc-frame-row-head-width")).toBe("200px");
    expect(frame().style.getPropertyValue("--udc-frame-gap")).toBe("1rem");
    expect(frame().style.getPropertyValue("--udc-frame-radius")).toBe("0px");
    rerender(<ScrollFrame columns={3} aria-label="Plan" />);
    expect(frame().style.getPropertyValue("--udc-frame-col-width")).toBe("");
  });
});

describe("the scroll frame: roles", () => {
  it("an ARIA grid of rows, row and column headers and cells, labelled by its props", () => {
    render(<Frame teams={["A"]} />);
    const grid = screen.getByRole("grid", { name: "Plan" });
    expect(grid).toHaveAttribute("tabindex", "0");
    expect(screen.getAllByRole("rowgroup")).toHaveLength(2); // the head and one panel
    expect(screen.getAllByRole("columnheader").map((c) => c.textContent)).toContain("January");
    expect(screen.getByRole("columnheader", { name: "People" })).toBeInTheDocument();
    expect(screen.getAllByRole("rowheader").map((c) => c.textContent)).toEqual([
      "A",
      "A person 0",
      "A person 1",
      "A person 2",
    ]);
    const cell = screen.getAllByRole("gridcell")[0] as HTMLElement;
    expect(cell).toHaveAttribute("aria-colindex", "4");
    expect(cell).toHaveAttribute("aria-colspan", "3");
    expect(cell.style.gridColumn).toBe("3 / span 3");
    expect(cell.style.gridRow).toBe("1");
  });

  it("a part outside a frame says so", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<ScrollFrameRow head="x" />)).toThrow(/inside a <ScrollFrame>/);
  });
});

// "No data layer" (the module graph) is in entries.test.ts: it needs the node environment.

describe("useScrollFrame", () => {
  it("attaches by its ref callback and follows a replaced container", () => {
    const { result } = renderHook(() =>
      useScrollFrame({ columns: 30, columnWidth: COL, initialColumn: 2 }),
    );
    const a = document.createElement("div");
    a.setAttribute("data-columns", "30");
    const b = document.createElement("div");
    b.setAttribute("data-columns", "30");
    act(() => result.current.ref(a));
    expect(a.scrollLeft).toBe(2 * COL);
    expect(result.current.controller.element).toBe(a);
    act(() => result.current.ref(null));
    act(() => result.current.ref(b));
    expect(result.current.controller.element).toBe(b);
    expect(b.scrollLeft).toBe(2 * COL);
  });
});

describe("resolveLength's probe", () => {
  it("is no new content: a frame whose columns measure 0 waits instead of measuring forever", async () => {
    // A CSS-length column width in a container that measures 0 (a hidden tab, jsdom with no
    // geometry): the probe `resolveLength` appends and removes must not wake the frame's
    // MutationObserver, or each measure would start another.
    const { resolveLength } = await import("../src/planner/scrollController");
    const el = document.createElement("div");
    document.body.appendChild(el);
    const seen: MutationRecord[] = [];
    const mo = new MutationObserver((records) => seen.push(...records));
    mo.observe(el, { childList: true, subtree: true });
    resolveLength(el, "3rem");
    await new Promise((r) => setTimeout(r, 0));
    mo.disconnect();
    el.remove();
    const nodes = seen.flatMap((r) => [...Array.from(r.addedNodes), ...Array.from(r.removedNodes)]);
    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes.every((n) => (n as Element).hasAttribute("data-scroll-frame-probe"))).toBe(true);
  });
});
