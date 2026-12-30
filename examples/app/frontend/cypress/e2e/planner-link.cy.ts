/*
 * R7 (TCKXCHNXQX) on `/planner/linked`: two planners of two collections (the work orders, and the
 * appointments in their dock) under one `<UdcPlannerLink>`. A day has the same left edge in both,
 * to the pixel, at two window widths, while either is scrolled with a real wheel (CDP) — in every
 * animation frame of it —, with a vertical scrollbar needed in only one of them, in the Day over
 * a range of days, after weeks are loaded at an end, and when the second planner is hidden and
 * shown again.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);
const TODAY = "2026-10-27";
const TOP = '[data-testid="planner-linked-page"] [data-dock] > .udc-planner-layout';
const BOTTOM = '[data-testid="planner-dock"] .udc-planner-layout';
const FRAME = '[data-testid="planner-frame"]';

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
const send = (params: Record<string, unknown>) =>
  (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
    command: "Input.dispatchMouseEvent",
    params,
  });

/** Real wheel events over the middle of `selector`'s frame, one after another. */
function wheel(selector: string, deltas: { x?: number; y?: number }[]) {
  cy.get(`${selector} ${FRAME}`).then(($f) => {
    // Narrow, the two stand one under the other in one scroll: the second may be out of view.
    ($f[0] as Element).scrollIntoView({ block: "center" });
    const at = ($f[0] as Element).getBoundingClientRect();
    const frame = window.top?.document.querySelector("iframe.aut-iframe") as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    const point = {
      x: f.left + (at.left + at.width / 2) * scale,
      y: f.top + (at.top + at.height * 0.7) * scale,
    };
    cy.wrap(
      (async () => {
        await send({ type: "mouseMoved", ...point, button: "none", buttons: 0 });
        for (const d of deltas) {
          await send({
            type: "mouseWheel",
            ...point,
            button: "none",
            buttons: 0,
            deltaX: d.x ?? 0,
            deltaY: d.y ?? 0,
          });
        }
      })(),
      { log: false },
    );
  });
}
/** A trackpad's flick: a run of wheel events that dies away. */
const flick = (dir: 1 | -1) =>
  Array.from({ length: 30 }, (_, i) => ({ x: dir * Math.max(1, Math.round(60 * 0.88 ** i)) }));

const one = (doc: Document, selector: string) => doc.querySelector(selector) as HTMLElement;
const headOf = (selector: string, day: string) =>
  `${selector} [data-testid="planner-day"][data-day="${day}"]`;
/** The left edge of `day` in either planner. */
const edges = (doc: Document, day = TODAY) =>
  [TOP, BOTTOM].map((s) => one(doc, headOf(s, day)).getBoundingClientRect().left);
const left = (doc: Document, s: string) => one(doc, `${s} ${FRAME}`).scrollLeft;

/** The same day at the same px in both, now and once everything has come to rest. */
function aligned(day = TODAY) {
  cy.document().should((doc) => {
    const [a, b] = edges(doc, day);
    expect(b, `${day}'s left edge`).to.eq(a);
  });
}
/** Watch every animation frame from now on: how far apart the two were at most. */
function watch() {
  cy.window().then((w) => {
    const seen = { apart: 0, at: new Set<number>(), on: true };
    (w as unknown as { __seen: typeof seen }).__seen = seen;
    const tick = () => {
      const [a = 0, b = 0] = edges(w.document);
      seen.apart = Math.max(seen.apart, Math.abs(a - b));
      seen.at.add(a);
      if (seen.on) w.requestAnimationFrame(tick);
    };
    w.requestAnimationFrame(tick);
  });
}
function watched(positions: number) {
  cy.window().should((w) => {
    const seen = (w as unknown as { __seen: { apart: number; at: Set<number>; on: boolean } })
      .__seen;
    expect(seen.at.size, "positions passed").to.be.greaterThan(positions);
    expect(seen.apart, "the most the two were apart in a frame").to.eq(0);
  });
}

function open(query = "") {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit(`/planner/linked${query}`, {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      for (const c of ["work_orders", "appointments"]) {
        for (const k of ["dock-size", "dock-folded", "folds", "row-head-width"]) {
          w.localStorage.removeItem(`udc:planner:${k}:${c}`);
        }
      }
    },
  });
  for (const s of [TOP, BOTTOM]) {
    cy.get(`${s} [data-nav-bar]`).should("have.length.greaterThan", 0);
  }
}

for (const width of [1200, 900]) {
  describe(`two linked planners, the window ${width}px wide`, () => {
    beforeEach(() => cy.viewport(width, 900));

    it("open on one strip, the first one's, and scroll as one in every frame", () => {
      open();
      for (const s of [TOP, BOTTOM]) {
        cy.get(s).parent().should("have.attr", "data-from", "2026-09-21");
        cy.get(s).parent().should("have.attr", "data-days", "112");
      }
      aligned();
      cy.document().then((doc) => {
        const start = left(doc, TOP);
        // The appointments scrolled: the work orders go with them.
        watch();
        wheel(BOTTOM, flick(1));
        cy.document().should((d) => expect(left(d, TOP)).to.be.greaterThan(start + 200));
        watched(5);
        // And the other way round.
        wheel(TOP, flick(-1));
        cy.document().should((d) => expect(left(d, BOTTOM)).to.be.lessThan(start + 100));
        watched(10);
      });
      aligned();
      if (width === 1200) cy.screenshot("linked-weeks", { capture: "viewport" });
    });

    it("a vertical scrollbar in only one of them shifts no day; up and down each is its own", () => {
      open();
      // The groups folded: the work orders fit, the appointments do not.
      cy.get(`${TOP} [data-testid="planner-fold-all"]`).click();
      cy.document().should((doc) => {
        const a = one(doc, `${TOP} ${FRAME}`);
        const b = one(doc, `${BOTTOM} ${FRAME}`);
        expect(a.scrollHeight, "the first has nothing to scroll").to.eq(a.clientHeight);
        expect(b.scrollHeight, "the second has").to.be.greaterThan(b.clientHeight + 20);
        expect(b.clientWidth, "the same visible width").to.eq(a.clientWidth);
        expect(b.offsetWidth - b.clientWidth, "a scrollbar that takes room").to.be.greaterThan(0);
      });
      aligned();
      wheel(BOTTOM, [{ y: 60 }]);
      cy.document().should((doc) => {
        expect(one(doc, `${BOTTOM} ${FRAME}`).scrollTop).to.be.greaterThan(10);
        expect(one(doc, `${TOP} ${FRAME}`).scrollTop).to.eq(0);
      });
      wheel(TOP, [{ x: 400 }]);
      cy.document().should((doc) => expect(left(doc, BOTTOM)).to.be.greaterThan(2200));
      aligned();
      // At the far end too, where the narrower of the two could scroll further.
      cy.get(`${TOP} ${FRAME}`).then(($f) => {
        ($f[0] as Element).scrollLeft = 1e6;
      });
      aligned("2027-01-08");
    });

    it("the Day over a range: the same columns, the same edges", () => {
      open("?preset=day&date=2026-10-27&to=2026-10-31");
      for (const s of [TOP, BOTTOM]) cy.get(headOf(s, "2026-10-31")).should("exist");
      cy.get(`${TOP} [data-testid="planner-fold-all"]`).click();
      for (const day of ["2026-10-27", "2026-10-29", "2026-10-31"]) aligned(day);
      cy.get('[data-testid="planner-day-next"]').click();
      cy.location("search").should("contain", "date=2026-11-01");
      for (const day of ["2026-11-01", "2026-11-05"]) aligned(day);
      if (width === 1200) cy.screenshot("linked-day-range", { capture: "viewport" });
    });
  });
}

describe("two linked planners", () => {
  beforeEach(() => cy.viewport(1200, 900));

  it("weeks loaded at the left end by one are loaded in both, and nothing moves", () => {
    open();
    aligned();
    cy.get(`${BOTTOM} ${FRAME}`).then(($f) => {
      ($f[0] as Element).scrollLeft = 100;
    });
    for (const s of [TOP, BOTTOM]) {
      cy.get(s).parent().should("have.attr", "data-from", "2026-08-24");
      cy.get(s).parent().should("have.attr", "data-days", "140");
    }
    aligned();
    // The day that was at the edge (the strip's first, 100px of it scrolled away) still is.
    cy.document().should((doc) => expect(left(doc, TOP)).to.eq(28 * 56 + 100));
  });

  it("hidden and shown again, the second joins the first where it is", () => {
    open();
    wheel(TOP, [{ x: 900 }]);
    cy.document().should((doc) => expect(left(doc, TOP)).to.be.greaterThan(2500));
    aligned();
    cy.wait(300);
    cy.document().then((doc) => {
      const at = left(doc, TOP);
      cy.get('[data-testid="linked-toggle"]').click();
      cy.get(BOTTOM).should("not.exist");
      cy.document().should((d) => expect(left(d, TOP)).to.eq(at));
      cy.get('[data-testid="linked-toggle"]').click();
      cy.get(`${BOTTOM} [data-nav-bar]`).should("have.length.greaterThan", 0);
      aligned();
      cy.document().should((d) => expect(left(d, TOP)).to.eq(at));
    });
  });

  it("Today of either brings both back; the other's wheel takes over from a smooth scroll", () => {
    open();
    cy.document().then((doc) => {
      const home = left(doc, TOP);
      cy.get(`${TOP} ${FRAME}`).then(($f) => {
        ($f[0] as Element).scrollLeft = 4000;
      });
      cy.document().should((d) => expect(left(d, BOTTOM)).to.eq(4000));
      watch();
      cy.get(`${BOTTOM} [data-testid="planner-today"]`).click();
      cy.document().should((d) => expect(left(d, TOP)).to.eq(home));
      watched(3);
      aligned();
      // Half way back to today in one, the wheel in the other: it stays where the wheel left it.
      cy.get(`${TOP} ${FRAME}`).then(($f) => {
        ($f[0] as Element).scrollLeft = 4500;
      });
      cy.document().should((d) => expect(left(d, BOTTOM)).to.eq(4500));
      cy.get(`${BOTTOM} [data-testid="planner-today"]`).then(($b) => {
        ($b[0] as HTMLElement).click();
      });
      wheel(TOP, [{ x: 20 }, { x: 20 }]);
      cy.wait(800);
      cy.document().should((d) => expect(left(d, TOP)).to.be.greaterThan(home + 100));
      aligned();
    });
  });

  it("?preset= is one for both; without a head the second's days still stand under the first's", () => {
    open("?head=off");
    cy.get(`${BOTTOM} [data-testid="planner-day"]`).should("not.exist");
    cy.get(`${BOTTOM} [data-testid="planner-today"]`).should("not.exist");
    cy.document().should((doc) => {
      const bar = one(doc, `${BOTTOM} [data-testid="planner-bar"][data-first="2026-10-28"]`);
      const cell = bar.closest('[role="gridcell"]') as Element;
      const day = one(doc, headOf(TOP, "2026-10-28"));
      expect(cell.getBoundingClientRect().left).to.eq(day.getBoundingClientRect().left);
    });
    cy.screenshot("linked-no-head", { capture: "viewport" });
    cy.get('[data-testid="planner-preset-day"]').should("have.length", 1).click();
    cy.location("search").should("contain", "preset=day");
    for (const s of [TOP, BOTTOM]) cy.get(s).parent().should("have.attr", "data-preset", "day");
    cy.get(`${BOTTOM} [data-testid="planner-card"]`).should("have.length.greaterThan", 0);
  });

  it("narrow (a phone's width), linking holds", () => {
    cy.viewport(420, 900);
    open();
    cy.get(TOP).parent().should("have.attr", "data-narrow");
    cy.get(BOTTOM).parent().should("have.attr", "data-narrow");
    aligned();
    cy.get(`${BOTTOM} ${FRAME}`).then(($f) => {
      ($f[0] as Element).scrollLeft = 3000;
    });
    cy.document().should((doc) => expect(left(doc, TOP)).to.eq(3000));
    aligned();
  });
});
