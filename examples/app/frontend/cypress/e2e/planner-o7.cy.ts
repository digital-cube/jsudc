/*
 * O7 + O8 (TCKJ2WMDM6) on `/planner?design=o7`: the Week as Vivex's design measures it — rows of
 * at least 72px with one line of 28px bars at the top and the name block at the top, 46px bars in
 * a 56px day with the priority edge inside the 1px border (`barEdge: "inside"`), an "Unassigned"
 * head of 60px without its line and with the fold button at its end on hover
 * (`unplacedFoldButton: "end-on-hover"`), an empty corner at rest whose fold-all shows on hover
 * (`cornerToday: false`, `cornerFold: "on-hover"`), an 82px head — and the Day at 390 × 844 with
 * `--udc-planner-day-column-min: 0px`: its one column exactly the width beside the row heads. The
 * drag, the resize handles and the keyboard's Move to… with the inset and the inner edge. Without
 * `design=o7` the page is 0.22.0's (measured too). `:hover` needs the real pointer: CDP.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
const cdp = (command: string, params: Record<string, unknown>) =>
  cy.wrap(
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
    { log: false },
  );

/** The AUT frame's offset and scale: CDP's coordinates are the runner page's. */
function toPage(x: number, y: number): Cypress.Chainable<{ x: number; y: number }> {
  return cy.window({ log: false }).then(() => {
    const frame = window.top?.document.querySelector("iframe.aut-iframe") as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    return { x: f.left + x * scale, y: f.top + y * scale };
  });
}

let held = false;

/** A real mouse event at (`x`, `y`) of the app's viewport (planner.cy.ts's helper). */
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
  toPage(x, y).then((p) => {
    const pressing = type === "mousePressed" || (type === "mouseMoved" && held);
    cdp("Input.dispatchMouseEvent", {
      type,
      x: p.x,
      y: p.y,
      button: type === "mouseMoved" && !held ? "none" : "left",
      buttons: pressing ? 1 : 0,
      clickCount: type === "mousePressed" || type === "mouseReleased" ? 1 : 0,
      pointerType: "mouse",
    });
    if (type === "mousePressed") held = true;
    if (type === "mouseReleased") held = false;
  });
}

/** A real drag from `from` to `to`, in steps. */
function drag(from: { x: number; y: number }, to: { x: number; y: number }, steps = 8) {
  mouse("mouseMoved", from.x, from.y);
  mouse("mousePressed", from.x, from.y);
  for (let i = 1; i <= steps; i++) {
    mouse(
      "mouseMoved",
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    );
  }
  mouse("mouseReleased", to.x, to.y);
}

/** The pointer away from everything that reveals on hover (the page's title). */
const rest = () => mouse("mouseMoved", 4, 4);

const rect = (el: Element) => el.getBoundingClientRect();
const css = (el: Element, prop: string, pseudo?: string) =>
  getComputedStyle(el, pseudo).getPropertyValue(prop).trim();
/** What the run measured, for the ticket's report. */
const measured: Record<string, unknown> = {};

const BAR = '[data-testid="planner-bar"]';
const ROW = '[data-testid="planner-row"]';
const UNPLACED = '[data-testid="planner-unplaced"]';
const dayHead = (day: string) => `[data-testid="planner-day"][data-day="${day}"]`;
const lastChange = '[data-testid="planner-last-change"]';
/** The head's panel, inside its sticky wrapper (which holds the gap under it too). */
const HEAD = '[data-testid="scroll-frame-head"] > .udc-scroll-frame-head';

/** `YYYY-MM-DD` plus `n` days. */
const plus = (day: string, n: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** 0 Sunday … 6 Saturday. */
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** A screenshot for the ticket, the viewport as it is. */
function shot(name: string) {
  cy.wait(250);
  cy.screenshot(name, { capture: "viewport" });
}

function open(query: string) {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit(`/planner${query}`, {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      w.localStorage.removeItem("udc:planner:folds:work_orders");
      w.localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
    },
  });
  cy.get(BAR).should("have.length.greaterThan", 20);
}

/**
 * A draggable bar of one day or more fully in view, not clipped, whose `ok(first, last)` holds:
 * its element (the frame scrolled so it is in view).
 */
function barInView(
  ok: (first: string, last: string) => boolean,
): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy.get('[data-testid="planner-frame"]').then(($f) => {
    const frame = $f[0] as HTMLElement;
    const f = rect(frame);
    const head = rect(frame.querySelector('[data-testid="scroll-frame-head"]') as Element);
    const rowHead = rect(frame.querySelector('[data-testid="scroll-frame-row-head"]') as Element);
    const bars = [...frame.querySelectorAll<HTMLElement>(`${BAR}[data-draggable]`)].filter(
      (b) =>
        !b.dataset.clippedStart &&
        !b.dataset.clippedEnd &&
        ok(b.dataset.first as string, b.dataset.last as string),
    );
    const inView = (b: HTMLElement) => {
      const r = rect(b);
      return (
        r.left > rowHead.right + 70 &&
        r.right < f.right - 70 &&
        r.top > head.bottom + 4 &&
        r.bottom < f.bottom - 8
      );
    };
    // On screen already, else the nearest one centred (a 72px row leaves few on screen).
    const mid = { x: (rowHead.right + f.right) / 2, y: (head.bottom + f.bottom) / 2 };
    const near = [...bars].sort((a, b) => {
      const d = (el: HTMLElement) => {
        const r = rect(el);
        return Math.hypot(r.left - mid.x, r.top - mid.y);
      };
      return d(a) - d(b);
    });
    let bar = near.find(inView);
    for (const b of near.slice(0, 12)) {
      if (bar) break;
      b.scrollIntoView({ block: "center", inline: "center" });
      if (inView(b)) bar = b;
    }
    expect(bar, "a draggable bar in view").to.exist;
    const b = bar as HTMLElement;
    return cy.wait(300).then(() => {
      expect(inView(b), "the bar still in view").to.eq(true);
      return Cypress.$(b);
    });
  });
}

beforeEach(() => {
  cy.reseed();
  held = false;
});

after(() => {
  cy.writeFile("../../../.thilo/e2e-o7-measured.json", measured);
});

describe("O7: the Week with the design's tokens and options", () => {
  beforeEach(() => cy.viewport(1280, 720));

  it("rows of 72px with the bars and the name block at the top; a 46px bar in a 56px day", () => {
    open("?design=o7");
    rest();
    // Every row: at least 72px; one of more lines grows past it, 1 + 8 + lines × 34 + 8. Its
    // first line's bars 28px, 12px under its top (its 1px line, the row's 8px, the cell's 3px);
    // its name block at the top, 12px in.
    cy.get(ROW).should(($rows) => {
      const heights: Record<string, number> = {};
      for (const row of $rows.toArray()) {
        const lines = Number(row.dataset.lines);
        const h = rect(row).height;
        expect(h, `${row.dataset.row}, ${lines} line(s)`).to.be.closeTo(
          Math.max(72, 1 + 16 + lines * 34),
          0.5,
        );
        heights[`${row.dataset.row} (${lines})`] = h;
        const head = row.querySelector('[data-testid="scroll-frame-row-head"]') as HTMLElement;
        expect(css(head, "align-items")).to.eq("start");
        expect(css(head, "padding-top")).to.eq("12px");
        const block = head.querySelector('[data-testid="design-row-head"]') as HTMLElement;
        // Under the row's 1px line and the 12px padding.
        expect(rect(block).top - rect(row).top).to.be.closeTo(13, 0.5);
        const first = row.querySelector(`[data-line="0"] > ${BAR}`);
        if (first) {
          expect(rect(first).height).to.be.closeTo(28, 0.5);
          expect(rect(first).top - rect(row).top).to.be.closeTo(12, 0.5);
        }
      }
      measured.rows = heights;
    });
    // A row of one line (or none): 72px, its name block and its bars at the top.
    cy.get(`${ROW}[data-lines="1"]`)
      .first()
      .should(($r) => {
        expect(rect($r[0] as Element).height).to.be.closeTo(72, 0.5);
      });
    // A one-day bar: 46px, 5px in from its day's edges; the edge a 3 × 26 stripe inside the
    // bar's 1px border, at its left.
    barInView((first, last) => first === last).then(($bar) => {
      const bar = $bar[0] as HTMLElement;
      cy.get(dayHead(bar.dataset.first as string)).should(($d) => {
        const day = rect($d[0] as Element);
        const b = rect(bar);
        expect(day.width).to.be.closeTo(56, 0.5);
        expect(b.width).to.be.closeTo(46, 0.5);
        expect(b.left - day.left).to.be.closeTo(5, 0.5);
        expect(day.right - b.right).to.be.closeTo(5, 0.5);
        expect(css(bar, "border-left-width")).to.eq("1px");
        expect(css(bar, "border-top-width")).to.eq("1px");
        expect(css(bar, "width", "::before")).to.eq("3px");
        expect(css(bar, "height", "::before")).to.eq("26px");
        expect(css(bar, "left", "::before")).to.eq("0px");
        measured.bar = {
          width: b.width,
          height: b.height,
          inset: b.left - day.left,
          border: css(bar, "border-left"),
          stripe: [css(bar, "width", "::before"), css(bar, "height", "::before")],
          stripeColor: css(bar, "background-color", "::before"),
        };
      });
    });
    // The head panel (not the gap under it): 24 (months) + 25 (weeks) + 33 (days, 32px cells).
    cy.get(HEAD).should(($h) => {
      expect(rect($h[0] as Element).height).to.be.closeTo(82, 0.5);
      measured.head = rect($h[0] as Element).height;
    });
    shot("o7-week-design-rest");
  });

  it("the Unassigned head: 60px, no line, the fold button at its end on hover and focus", () => {
    open("?design=o7");
    rest();
    cy.get(`${UNPLACED} [data-testid="planner-unplaced-head"]`).should(($h) => {
      const head = $h[0] as HTMLElement;
      expect(rect(head).height).to.be.closeTo(60, 0.5);
      expect(css(head, "border-bottom-style")).to.eq("none");
      const toggle = head.querySelector('[data-testid="planner-unplaced-toggle"]') as HTMLElement;
      expect(head.lastElementChild).to.eq(toggle);
      expect(rect(toggle).width).to.be.closeTo(24, 0.5);
      expect(rect(toggle).height).to.be.closeTo(24, 0.5);
      // At the right: 10px in from the head's end.
      expect(rect(head).right - rect(toggle).right).to.be.closeTo(10, 0.5);
      expect(css(toggle, "opacity")).to.eq("0");
      measured.unplacedHead = {
        height: rect(head).height,
        border: css(head, "border-bottom-style"),
        button: [rect(toggle).width, rect(toggle).height],
      };
    });
    cy.get(`${UNPLACED} [data-testid="design-unplaced-head"]`).should(
      "contain.text",
      "Drag onto a technician to assign",
    );
    // On hover of the head: shown.
    cy.get(`${UNPLACED} [data-testid="planner-unplaced-head"]`).then(($h) => {
      const r = rect($h[0] as Element);
      mouse("mouseMoved", r.left + 40, r.top + r.height / 2);
    });
    cy.get('[data-testid="planner-unplaced-toggle"]').should("have.css", "opacity", "1");
    // Away: hidden again; the keyboard's focus shows it, and it folds the column. (The screenshot
    // is the focus's: a screenshot redraws the app unscaled, away from the CDP pointer.)
    rest();
    cy.get('[data-testid="planner-unplaced-toggle"]').should("have.css", "opacity", "0");
    cy.get('[data-testid="planner-unplaced-toggle"]').focus();
    cy.get('[data-testid="planner-unplaced-toggle"]').should("have.css", "opacity", "1");
    shot("o7-unassigned-focus");
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get(UNPLACED).should("have.attr", "data-folded");
    // Folded: the strip's arrow first and shown, at rest.
    cy.get('[data-testid="planner-unplaced-toggle"]').should("have.css", "opacity", "1");
  });

  it("the corner: empty at rest; the fold-all (24 × 24) on hover and focus", () => {
    open("?design=o7");
    rest();
    cy.get('[data-testid="planner-today"]').should("not.exist");
    cy.get('[data-testid="planner-fold-all"]').should(($b) => {
      const b = $b[0] as HTMLElement;
      expect(css(b, "opacity")).to.eq("0");
      expect(rect(b).width).to.be.closeTo(24, 0.5);
      expect(rect(b).height).to.be.closeTo(24, 0.5);
      const corner = b.closest('[data-testid="scroll-frame-corner"]') as HTMLElement;
      expect(corner.textContent?.trim()).to.eq("");
      measured.corner = { button: [rect(b).width, rect(b).height], text: corner.textContent };
    });
    cy.get('[data-testid="scroll-frame-corner"]').then(($c) => {
      const r = rect($c[0] as Element);
      mouse("mouseMoved", r.left + r.width / 2, r.top + r.height / 2);
    });
    cy.get('[data-testid="planner-fold-all"]').should("have.css", "opacity", "1");
    cy.get('[data-testid="planner-fold-all"]').click();
    cy.get('[data-testid="planner-panel"][data-folded]').should("have.length.greaterThan", 0);
    rest();
    cy.get('[data-testid="planner-fold-all"]').focus();
    cy.get('[data-testid="planner-fold-all"]').should("have.css", "opacity", "1");
    shot("o7-corner-focus");
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get('[data-testid="planner-panel"][data-folded]').should("not.exist");
  });

  it("drag, the resize handles and the keyboard's Move to… with the inset and the inner edge", () => {
    open("?design=o7");
    // The end handle one day on (a weekday after a Monday–Thursday last day).
    barInView((_f, last) => weekday(last) >= 1 && weekday(last) <= 4).then(($bar) => {
      const bar = $bar[0] as HTMLElement;
      const r = rect(bar);
      const { first = "", last = "", row = "" } = bar.dataset;
      drag({ x: r.right - 2, y: r.top + r.height / 2 }, { x: r.right - 2 + 56, y: r.top + 14 });
      cy.get(lastChange).should(
        "contain.text",
        `resize: ${row} → ${row}, ${first}..${plus(last, 1)}`,
      );
    });
    // The start handle one day back (before a Tuesday–Friday first day).
    barInView((first) => weekday(first) >= 2 && weekday(first) <= 5).then(($bar) => {
      const bar = $bar[0] as HTMLElement;
      const r = rect(bar);
      const { first = "", last = "", row = "" } = bar.dataset;
      drag({ x: r.left + 2, y: r.top + r.height / 2 }, { x: r.left + 2 - 56, y: r.top + 14 });
      cy.get(lastChange).should(
        "contain.text",
        `resize: ${row} → ${row}, ${plus(first, -1)}..${last}`,
      );
    });
    // A move by a day: pressed on its middle (the stripe takes no pointer).
    barInView((first, last) => first === last && weekday(first) >= 1 && weekday(first) <= 4).then(
      ($bar) => {
        const bar = $bar[0] as HTMLElement;
        const r = rect(bar);
        const { first = "", row = "" } = bar.dataset;
        drag(
          { x: r.left + 8, y: r.top + r.height / 2 },
          { x: r.left + 8 + 56, y: r.top + r.height / 2 },
        );
        cy.get(lastChange).should(
          "contain.text",
          `move: ${row} → ${row}, ${plus(first, 1)}..${plus(first, 1)}`,
        );
      },
    );
    // The keyboard: M on a focused bar, Move to… another person.
    barInView(() => true).then(($bar) => {
      const bar = $bar[0] as HTMLElement;
      const { first = "", row = "", id = "" } = bar.dataset;
      const to = row === "Vesna Jović" ? "Aleksa Marković" : "Vesna Jović";
      cy.wrap(bar).focus();
      cy.press("m");
      cy.get('[data-testid="planner-move-to-dialog"]').should("be.visible");
      cy.get('[data-testid="planner-move-to-row"]').select(to);
      cy.get('[data-testid="planner-move-to-confirm"]').focus();
      cy.press(Cypress.Keyboard.Keys.SPACE);
      cy.get(lastChange).should("contain.text", `move: ${row} → ${to}, ${first}`);
      cy.get(`${ROW}[data-row="${to}"] ${BAR}[data-id="${id}"]`).should("exist");
    });
  });
});

describe("without the options: 0.22.0's measures", () => {
  beforeEach(() => cy.viewport(1280, 720));

  it("rows by their lines, 2px insets, the edge a border, the heads and the corner as before", () => {
    open("");
    rest();
    cy.get(`${ROW}[data-lines="1"]`)
      .first()
      .should(($r) => {
        const row = $r[0] as HTMLElement;
        // One 2.25rem line (a row with no bar, its 1px line inside it).
        expect(rect(row).height).to.be.closeTo(36, 0.5);
        const head = row.querySelector('[data-testid="scroll-frame-row-head"]') as HTMLElement;
        expect(css(head, "align-items")).to.eq("center");
        expect(css(head, "padding-left")).to.eq("12px");
        expect(css(head, "padding-top")).to.eq("0px");
        measured.before = { oneLineRow: rect(row).height };
      });
    barInView((first, last) => first === last).then(($bar) => {
      const bar = $bar[0] as HTMLElement;
      cy.get(dayHead(bar.dataset.first as string)).should(($d) => {
        const day = rect($d[0] as Element);
        const b = rect(bar);
        expect(b.width).to.be.closeTo(52, 0.5);
        expect(b.left - day.left).to.be.closeTo(2, 0.5);
        expect(css(bar, "border-left-width")).to.eq("3px");
        expect(css(bar, "content", "::before")).to.be.oneOf(["none", "normal"]);
      });
    });
    cy.get(`${UNPLACED} [data-testid="planner-unplaced-toggle"]`).should(($t) => {
      const t = $t[0] as HTMLElement;
      // 2.5rem, its 1px line inside it; the arrow first, shown.
      expect(rect(t).height).to.be.closeTo(40, 0.5);
      expect(css(t, "border-bottom-style")).to.eq("solid");
      expect(t.firstElementChild?.classList.contains("udc-planner-unplaced-chevron")).to.eq(true);
      expect(css(t, "opacity")).to.eq("1");
    });
    cy.get('[data-testid="planner-today"]').should("be.visible");
    cy.get('[data-testid="planner-fold-all"]').should("have.css", "opacity", "1");
    cy.get(HEAD).should(($h) => {
      measured.before = { ...(measured.before as object), head: rect($h[0] as Element).height };
    });
  });
});

describe("O8: the Day at 390 × 844", () => {
  beforeEach(() => cy.viewport(390, 844));

  const measureDay = (key: string) =>
    cy.get('[data-testid="planner-frame"]').should(($f) => {
      const frame = $f[0] as HTMLElement;
      const head = rect(frame.querySelector('[data-testid="scroll-frame-row-head"]') as Element);
      const body = rect(frame.querySelector('[data-testid="scroll-frame-row-body"]') as Element);
      measured[key] = {
        visible: frame.clientWidth,
        rowHeads: head.width,
        column: body.width,
        scrollWidth: frame.scrollWidth,
      };
    });

  it("--udc-planner-day-column-min: 0px — the column is the width beside the row heads", () => {
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/planner?design=o7&preset=day", {
      onBeforeLoad: (w) => {
        w.localStorage.setItem("udc-locale", "en");
        w.localStorage.setItem("udc:planner:unplaced-folded:work_orders", "1");
      },
    });
    cy.get('[data-testid="planner"]').should("have.attr", "data-preset", "day");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 0);
    cy.get('[data-testid="planner-frame"]').should(($f) => {
      const frame = $f[0] as HTMLElement;
      const head = rect(frame.querySelector('[data-testid="scroll-frame-row-head"]') as Element);
      const body = rect(frame.querySelector('[data-testid="scroll-frame-row-body"]') as Element);
      expect(body.width).to.be.closeTo(frame.clientWidth - head.width, 1);
      expect(frame.scrollWidth - frame.clientWidth).to.be.at.most(1);
    });
    measureDay("dayDesign");
    cy.get('[data-testid="planner-frame"]').scrollIntoView({ offset: { top: -60, left: 0 } });
    shot("o8-day-390");
  });

  it("unset: 16rem at least, as 0.22.0 (the column runs past the screen)", () => {
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/planner?preset=day", {
      onBeforeLoad: (w) => {
        w.localStorage.setItem("udc-locale", "en");
        w.localStorage.setItem("udc:planner:unplaced-folded:work_orders", "1");
      },
    });
    cy.get('[data-testid="planner"]').should("have.attr", "data-preset", "day");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 0);
    cy.get('[data-testid="planner-frame"]').should(($f) => {
      const frame = $f[0] as HTMLElement;
      const body = rect(frame.querySelector('[data-testid="scroll-frame-row-body"]') as Element);
      expect(body.width).to.be.closeTo(256, 0.5);
      expect(frame.scrollWidth).to.be.greaterThan(frame.clientWidth);
    });
    measureDay("dayBefore");
    cy.get('[data-testid="planner-frame"]').scrollIntoView({ offset: { top: -60, left: 0 } });
    shot("o8-day-390-before");
  });
});
