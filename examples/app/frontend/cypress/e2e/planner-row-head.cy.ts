/*
 * R8 (TCKMMM5YRU): the row heads' width. On `/planner?rowheads=resize` the line between the names
 * and the days dragged with the real pointer (CDP): a day's left edge goes by the same amount, in
 * the Week and in the Day, while the pointer still holds the line; the heads, the corner and the
 * unplaced column stay in place while the strip is scrolled; the limits, the keys, the double
 * click, a planner that shrinks under `minDays` and under `above`. On `/planner/linked` the same
 * day stays on one line in both planners through a drag in either.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);
const TODAY = "2026-10-27";
const HANDLE = '[data-testid="planner-row-head-handle"]';
const FRAME = '[data-testid="planner-frame"]';
const ROW_HEAD = '[data-testid="scroll-frame-row-head"]';
const TOP = '[data-testid="planner-linked-page"] [data-dock] > .udc-planner-layout';
const BOTTOM = '[data-testid="planner-dock"] .udc-planner-layout';

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;

/** A real mouse event at (`x`, `y`) of the app's viewport (CDP's are the runner page's). */
function mouse(
  type: "mouseMoved" | "mousePressed" | "mouseReleased" | "mouseWheel",
  x: number,
  y: number,
  more: Record<string, unknown> = {},
) {
  cy.window({ log: false }).then(() => {
    const frame = window.top?.document.querySelector("iframe.aut-iframe") as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    const button = type === "mousePressed" || type === "mouseReleased";
    cy.wrap(
      (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
        command: "Input.dispatchMouseEvent",
        params: {
          type,
          x: f.left + x * scale,
          y: f.top + y * scale,
          button: button ? "left" : "none",
          buttons: type === "mousePressed" ? 1 : 0,
          clickCount: button ? 1 : 0,
          pointerType: "mouse",
          ...more,
        },
      }),
      { log: false },
    );
  });
}
const rect = (el: Element | null | undefined) => (el as Element).getBoundingClientRect();
const el = (doc: Document, selector: string) => doc.querySelector(selector) as HTMLElement;

/** The middle of the handle in `scope`. */
const grab = (scope: string, then: (x: number, y: number) => void) =>
  cy.get(`${scope} ${HANDLE}`).then(($h) => {
    const r = rect($h[0]);
    then(r.left + r.width / 2, r.top + r.height / 2);
  });
/** Drag the line by `dx` px in steps; `held` runs before the pointer lets it go. */
function drag(scope: string, dx: number, held?: () => void) {
  grab(scope, (x, y) => {
    mouse("mouseMoved", x, y);
    mouse("mousePressed", x, y);
    for (const part of [0.25, 0.5, 0.75, 1]) {
      mouse("mouseMoved", x + dx * part, y, { button: "left", buttons: 1 });
    }
    held?.();
    mouse("mouseReleased", x + dx, y);
  });
}

const dayHead = (scope: string, day: string) =>
  `${scope} [data-testid="planner-day"][data-day="${day}"]`;
const edge = (scope: string, day: string, expected: number, why = "the day's left edge") =>
  cy.document().should((doc) => {
    expect(rect(el(doc, dayHead(scope, day))).left, why).to.be.closeTo(expected, 0.5);
  });

function visit(path: string, keep = false) {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit(path, {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      if (keep) return;
      for (const c of ["work_orders", "appointments"]) {
        for (const k of ["dock-size", "dock-folded", "folds", "row-head-width"]) {
          w.localStorage.removeItem(`udc:planner:${k}:${c}`);
        }
      }
    },
  });
  cy.get("[data-nav-bar]").should("have.length.greaterThan", 0);
}

describe("the row heads' width", () => {
  beforeEach(() => cy.viewport(1200, 900));

  it("the Week: the days go with the line while it is dragged, and the width is kept", () => {
    visit("/planner?rowheads=resize");
    cy.get(HANDLE).should(($h) => expect(rect($h[0]).width).to.eq(12));
    cy.document().then((doc) => {
      const from = rect(el(doc, dayHead("", TODAY))).left;
      const unplaced = rect(el(doc, '[data-testid="planner-unplaced"]')).left;
      const scrolled = el(doc, FRAME).scrollLeft;
      drag("", 90, () => {
        edge("", TODAY, from + 90, "while it is held");
        cy.get(HANDLE).should("have.attr", "aria-valuenow", "282");
        cy.screenshot("row-head-drag", { capture: "viewport" });
      });
      edge("", TODAY, from + 90);
      drag("", -50);
      edge("", TODAY, from + 40);
      cy.document().should((d) => {
        expect(el(d, FRAME).scrollLeft, "the strip is where it was").to.eq(scrolled);
        expect(rect(el(d, '[data-testid="planner-unplaced"]')).left).to.eq(unplaced);
        // The line, the heads' right edge and the corner's are one.
        const line = rect(el(d, HANDLE));
        const right = rect(el(d, ROW_HEAD)).right;
        expect(line.left + 6).to.be.closeTo(right, 1);
        expect(rect(el(d, '[data-testid="scroll-frame-corner"]')).right).to.be.closeTo(right, 0.5);
        const grid = rect(el(d, FRAME));
        expect(line.top).to.be.closeTo(grid.top, 1);
        expect(line.height).to.be.greaterThan(200);
      });
      visit("/planner?rowheads=resize", true);
      edge("", TODAY, from + 40, "after a reload");
    });
  });

  it("the heads stay at the left while the strip scrolls, under a wheel over the line too", () => {
    visit("/planner?rowheads=resize");
    drag("", 60);
    cy.document().then((doc) => {
      const head = rect(el(doc, ROW_HEAD)).left;
      const scrolled = el(doc, FRAME).scrollLeft;
      const top = el(doc, FRAME).scrollTop;
      grab("", (x, y) => mouse("mouseWheel", x, y, { deltaX: 200, deltaY: 60 }));
      cy.document().should((d) => {
        expect(el(d, FRAME).scrollLeft).to.eq(scrolled + 200);
        expect(el(d, FRAME).scrollTop).to.be.greaterThan(top);
        expect(rect(el(d, ROW_HEAD)).left).to.eq(head);
        expect(rect(el(d, HANDLE)).left + 6).to.be.closeTo(rect(el(d, ROW_HEAD)).right, 1);
      });
    });
  });

  it("scrolled to the strip's end, a drag leaves the strip there", () => {
    visit("/planner?rowheads=resize");
    cy.get(FRAME).then(($f) => {
      ($f[0] as Element).scrollLeft = 1e6;
    });
    cy.wait(300);
    cy.document().then((doc) => {
      const f = el(doc, FRAME);
      const scrolled = f.scrollLeft;
      drag("", 80);
      cy.get(HANDLE).should("have.attr", "aria-valuenow", "272");
      cy.document().should((d) => expect(el(d, FRAME).scrollLeft).to.eq(scrolled));
    });
  });

  it("the Day: its one column gives way live; over a range each day does", () => {
    visit("/planner?rowheads=resize&preset=day&date=2026-10-27");
    cy.document().then((doc) => {
      const day = rect(el(doc, dayHead("", TODAY)));
      drag("", 70, () => {
        edge("", TODAY, day.left + 70, "while it is held");
        cy.document().should((d) => {
          expect(rect(el(d, dayHead("", TODAY))).right, "as far as before").to.be.closeTo(
            day.right,
            1,
          );
        });
      });
      edge("", TODAY, day.left + 70);
    });
    cy.screenshot("row-head-day", { capture: "viewport" });
    visit("/planner?rowheads=resize&preset=day&date=2026-10-27&to=2026-10-28");
    cy.document().then((doc) => {
      const [first, second] = [TODAY, "2026-10-28"].map((d) => rect(el(doc, dayHead("", d))));
      const [a, b] = [first as DOMRect, second as DOMRect];
      // The two share what is left; both stay over their least width (10rem).
      drag("", 40);
      edge("", TODAY, a.left + 40);
      edge("", "2026-10-28", b.left + 20, "the second of two");
    });
  });

  it("the line's look, the keys, Home, End and the double click", () => {
    visit("/planner?rowheads=resize");
    const line = ($h: JQuery<HTMLElement>) =>
      getComputedStyle($h[0] as Element, "::before").backgroundColor;
    cy.get(HANDLE).should(($h) => {
      expect(line($h)).to.eq("rgba(0, 0, 0, 0)");
      expect(getComputedStyle($h[0] as Element).cursor).to.eq("col-resize");
    });
    grab("", (x, y) => mouse("mouseMoved", x, y));
    cy.get(HANDLE).should(($h) => expect(line($h)).not.to.eq("rgba(0, 0, 0, 0)"));
    grab("", (x, y) => mouse("mouseMoved", x + 200, y));
    cy.get(HANDLE).should(($h) => expect(line($h)).to.eq("rgba(0, 0, 0, 0)"));
    cy.document().then((doc) => {
      const from = rect(el(doc, dayHead("", TODAY))).left;
      cy.get(HANDLE).focus();
      cy.press(Cypress.Keyboard.Keys.RIGHT);
      edge("", TODAY, from + 16);
      cy.get(HANDLE).should(($h) => expect(line($h)).not.to.eq("rgba(0, 0, 0, 0)"));
      cy.press(Cypress.Keyboard.Keys.LEFT);
      cy.press(Cypress.Keyboard.Keys.LEFT);
      edge("", TODAY, from - 16);
      cy.press(Cypress.Keyboard.Keys.HOME);
      edge("", TODAY, from - 72, "at min, 120px");
      cy.press(Cypress.Keyboard.Keys.END);
      cy.get(HANDLE).then(($h) => {
        const max = Number($h.attr("aria-valuemax"));
        edge("", TODAY, from - 192 + max, "at the widest");
      });
      cy.focused().should("have.attr", "data-testid", "planner-row-head-handle");
      cy.get(HANDLE).dblclick();
      edge("", TODAY, from);
    });
  });

  it("the days keep their 240px; under 800px of the planner no handle and the token's width", () => {
    visit("/planner?rowheads=resize");
    drag("", 600);
    cy.document().should((doc) => {
      const days = el(doc, FRAME).clientWidth - rect(el(doc, ROW_HEAD)).width;
      expect(days, "what the days keep").to.be.closeTo(240, 1);
    });
    const width = (px: number, why: string) =>
      cy.document().should((doc) => expect(rect(el(doc, ROW_HEAD)).width, why).to.eq(px));
    cy.viewport(1120, 900);
    cy.get('[data-testid="planner"]').should(($p) => {
      expect(rect($p[0]).width).to.be.within(768, 799);
    });
    cy.get(HANDLE).should("not.exist");
    width(192, "the token's");
    cy.viewport(1000, 900);
    cy.get('[data-testid="planner"]').should("have.attr", "data-narrow");
    cy.get(HANDLE).should("not.exist");
    width(96, "the narrow layout's");
    cy.viewport(1200, 900);
    cy.get(HANDLE).should("exist");
    cy.document().should((doc) => expect(rect(el(doc, ROW_HEAD)).width).to.be.greaterThan(300));
  });
});

describe("the row heads' width in linked planners", () => {
  beforeEach(() => cy.viewport(1200, 900));

  /** The same day at the same px in both, `by` px from `from`. */
  const both = (day: string, expected: number) =>
    cy.document().should((doc) => {
      const [a, b] = [TOP, BOTTOM].map((s) => rect(el(doc, dayHead(s, day))).left);
      expect(a, "the first planner's").to.be.closeTo(expected, 0.5);
      expect(b, "the second one's").to.eq(a);
    });

  for (const query of ["", "?rowheads=page"]) {
    it(`a drag in either moves both, on one line${query ? ", the page keeping one width" : ""}`, () => {
      visit(`/planner/linked${query}`);
      cy.get(`${BOTTOM} [data-nav-bar]`).should("have.length.greaterThan", 0);
      cy.document().then((doc) => {
        const from = rect(el(doc, dayHead(TOP, TODAY))).left;
        both(TODAY, from);
        drag(BOTTOM, 80, () => both(TODAY, from + 80));
        both(TODAY, from + 80);
        drag(TOP, -120, () => both(TODAY, from - 40));
        both(TODAY, from - 40);
        if (query) cy.get('[data-testid="row-head-width"]').should("have.text", "Names 180px");
        else cy.screenshot("row-head-linked", { capture: "viewport" });
      });
    });
  }

  it("in the Day over a range as well", () => {
    visit("/planner/linked?preset=day&date=2026-10-27&to=2026-10-29");
    cy.get(dayHead(BOTTOM, "2026-10-29")).should("exist");
    cy.document().then((doc) => {
      const from = rect(el(doc, dayHead(TOP, TODAY))).left;
      drag(BOTTOM, 90);
      both(TODAY, from + 90);
      const third = () => rect(el(doc, dayHead(TOP, "2026-10-29"))).left;
      cy.document().should((d) =>
        expect(rect(el(d, dayHead(BOTTOM, "2026-10-29"))).left).to.eq(third()),
      );
    });
  });
});
