/*
 * `/planner/rows` (TCKY77Q2DW). R13: a design's row heights by the tokens alone, measured — rows of
 * at least 52px, lines of 34px with 6px under the last, a second planner in 40px rows, the Day's
 * rows as tall as their cards, the head 12px above the rows. R11: the days in sight and `atToday`
 * while a real wheel scrolls the strip. R12: a real press on the empty grid pans it, `pan: false`
 * does not. R10: a hatched day is under the bars and leaves the pan alone.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);
const ORDERS = '[data-testid="rows-orders"]';
const VISITS = '[data-testid="rows-visits"]';
const FRAME = '[data-testid="planner-frame"]';
const ROW = '[data-testid="planner-row"]';
const VIEW = '[data-testid="rows-view"]';
const BOX = '[data-testid="planner-cell-box"]';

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
function drag(x: number, y: number, dx: number) {
  mouse("mouseMoved", x, y);
  mouse("mousePressed", x, y);
  mouse("mouseMoved", x + dx / 2, y, { button: "left", buttons: 1 });
  mouse("mouseMoved", x + dx, y, { button: "left", buttons: 1 });
  mouse("mouseReleased", x + dx, y);
}

const rect = (el: Element | null | undefined) => (el as Element).getBoundingClientRect();
const one = (root: ParentNode, selector: string) => root.querySelector(selector) as HTMLElement;
const all = (root: ParentNode, selector: string) =>
  Array.from(root.querySelectorAll<HTMLElement>(selector));

function open(query = "") {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit(`/planner/rows${query}`, {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      for (const c of ["work_orders", "appointments"]) {
        w.localStorage.removeItem(`udc:planner:folds:${c}`);
      }
    },
  });
  for (const planner of [ORDERS, VISITS]) {
    cy.get(`${planner} [data-nav-bar]`).should("have.length.greaterThan", 5);
  }
}

/** The days of the strip the page draws wholly beside the row heads, read from their boxes. */
function daysOnScreen(doc: Document): { from: string; to: string } {
  const frame = one(doc, `${ORDERS} ${FRAME}`);
  const left = rect(one(frame, '[data-testid="scroll-frame-corner"]')).right;
  const right = rect(frame).left + frame.clientWidth;
  const days = all(frame, '[data-testid="planner-day"]').filter(
    (d) => rect(d).left >= left - 1 && rect(d).right <= right + 1,
  );
  return { from: days[0]?.dataset.day ?? "", to: days.at(-1)?.dataset.day ?? "" };
}
/** The ISO week of a `YYYY-MM-DD`. */
function isoWeek(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  return 1 + Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 604_800_000);
}
/** An empty point of the grid in the frame: no bar there nor a box, on a row in sight. */
function emptyPoint(doc: Document): { x: number; y: number } {
  const frame = one(doc, `${ORDERS} ${FRAME}`);
  const f = rect(frame);
  const top = rect(one(frame, '[data-testid="scroll-frame-head"]')).bottom;
  for (let y = top + 45; y < f.bottom - 20; y += 9) {
    for (let x = f.left + f.width * 0.75; x > f.left + f.width * 0.5; x -= 11) {
      if (doc.elementFromPoint(x, y)?.matches('[data-testid="scroll-frame-row-body"]')) {
        return { x, y };
      }
    }
  }
  throw new Error("no empty point in the grid");
}

describe("a design's rows (R13)", () => {
  beforeEach(() => cy.viewport(1400, 1000));

  it("the Week: 52px at least, 34px a line, 6px under the last; 40px in the second planner", () => {
    open();
    cy.document().should((doc) => {
      const lineCounts = new Set<number>();
      for (const row of all(doc, `${ORDERS} ${ROW}`)) {
        const lines = Number(row.dataset.lines);
        lineCounts.add(lines);
        const r = rect(row);
        expect(r.height, `${row.dataset.row}, ${lines} line(s)`).to.be.closeTo(
          Math.max(52, 1 + 34 * lines + 6),
          0.5,
        );
        for (const cell of all(row, ".udc-planner-bar-cell")) {
          const c = rect(cell);
          const line = Number(cell.dataset.line);
          expect(c.height, "a line").to.be.closeTo(34, 0.5);
          expect(c.top - r.top, "nothing over the first line").to.be.closeTo(1 + 34 * line, 0.5);
          expect(r.bottom - c.bottom, "under the line").to.be.gte(5.5);
        }
      }
      // One line made up to 52px and more lines past it are both on the page.
      expect(Math.min(...lineCounts)).to.eq(1);
      expect(Math.max(...lineCounts)).to.be.greaterThan(1);
      for (const row of all(doc, `${VISITS} ${ROW}`)) {
        expect(rect(row).height, `${row.dataset.row}`).to.be.closeTo(
          Math.max(40, 1 + 34 * Number(row.dataset.lines)),
          0.5,
        );
      }
    });
    cy.screenshot("planner-rows", { capture: "viewport" });
  });

  it("the Day: a row is as tall as its cards", () => {
    open();
    cy.get('[data-testid="rows-preset"]').click();
    cy.get(`${ORDERS} [data-testid="planner-card"]`).should("have.length.greaterThan", 0);
    cy.document().should((doc) => {
      for (const row of all(doc, `${ORDERS} ${ROW}`)) {
        const cards = all(row, '[data-testid="planner-card"]').map(rect);
        const tall = cards.length
          ? Math.max(...cards.map((c) => c.bottom)) - Math.min(...cards.map((c) => c.top))
          : 0;
        // A line at least (its 34px), and the row's 1px line.
        expect(rect(row).height, `${row.dataset.row}`).to.be.closeTo(1 + Math.max(34, tall), 0.5);
      }
    });
  });

  it("the head is a panel 12px above the rows, and nothing shows in the gap", () => {
    open();
    const gaps = (doc: Document) => {
      const frame = one(doc, `${ORDERS} ${FRAME}`);
      const head = rect(one(frame, ".udc-scroll-frame-head"));
      const panels = all(frame, '[data-testid="planner-panel"]').map(rect);
      return {
        head: (panels[0]?.top ?? 0) - head.bottom,
        panels: (panels[1]?.top ?? 0) - (panels[0]?.bottom ?? 0),
      };
    };
    cy.document().should((doc) => {
      expect(gaps(doc).head).to.be.closeTo(12, 0.5);
      expect(gaps(doc).panels).to.be.closeTo(12, 0.5);
    });
    cy.document().then((doc) => {
      const frame = one(doc, `${ORDERS} ${FRAME}`);
      frame.scrollTop = 60;
      const wrap = one(frame, '[data-testid="scroll-frame-head"]');
      const r = rect(wrap);
      expect(r.top, "the head stays").to.be.closeTo(rect(frame).top, 1);
      expect(doc.elementFromPoint(rect(frame).left + 400, r.bottom - 6), "over the rows").to.eq(
        wrap,
      );
      expect(getComputedStyle(wrap).backgroundColor).to.eq(
        getComputedStyle(doc.body).backgroundColor,
      );
      frame.scrollTop = 0;
      // The head's own gap without a token of its own: the frame's, set on the head alone.
      wrap.style.setProperty("--udc-frame-gap", "24px");
      expect(gaps(doc).head).to.be.closeTo(24, 0.5);
      expect(gaps(doc).panels).to.be.closeTo(12, 0.5);
    });
  });
});

describe("the week in sight (R11)", () => {
  beforeEach(() => cy.viewport(1400, 1000));

  const agrees = (doc: Document) => {
    const el = one(doc, VIEW);
    const seen = daysOnScreen(doc);
    expect(el.dataset.from, "from").to.eq(seen.from);
    expect(el.dataset.to, "to").to.eq(seen.to);
    expect(el.textContent).to.contain(`Week ${isoWeek(seen.from)}:`);
  };

  it("follows a real wheel, through weeks loaded at the end; Today is off where it stands", () => {
    open();
    cy.document().should(agrees);
    cy.get(VIEW).should("have.attr", "data-told", "1");
    cy.get('[data-testid="rows-today"]').should("be.disabled");
    cy.document().then((doc) => {
      const { x, y } = emptyPoint(doc);
      const from = one(doc, VIEW).dataset.from;
      mouse("mouseMoved", x, y);
      // Less than a day's worth cuts the first day: the next one is the first whole one.
      mouse("mouseWheel", x, y, { deltaX: 20, deltaY: 0 });
      cy.get(VIEW).should(($v) => expect($v[0]?.dataset.from).to.not.eq(from));
      cy.document().should(agrees);
      cy.get('[data-testid="rows-today"]').should("not.be.disabled");
      cy.get(VIEW)
        .invoke("attr", "data-told")
        .then((told) => {
          // 10px more changes neither day: nothing is told.
          mouse("mouseWheel", x, y, { deltaX: 10, deltaY: 0 });
          cy.get(`${ORDERS} ${FRAME}`).should(($f) => {
            expect(($f[0] as HTMLElement).scrollLeft % 56).to.be.closeTo(30, 1);
          });
          cy.wait(100);
          cy.get(VIEW).should("have.attr", "data-told", told);
        });
      for (let i = 0; i < 6; i++) mouse("mouseWheel", x, y, { deltaX: 700, deltaY: 0 });
      cy.get('[data-testid="planner"]')
        .first()
        .should(($p) => expect(Number($p[0]?.dataset.days)).to.be.greaterThan(112));
      cy.document().should(agrees);
    });
    cy.get('[data-testid="rows-today"]').click().should("be.disabled");
    cy.document().should(agrees);
  });

  it("weeks loaded at the start leave the days in sight as they are", () => {
    open();
    cy.document().then((doc) => {
      const first = one(doc, '[data-testid="planner"]').dataset.from;
      const { x, y } = emptyPoint(doc);
      mouse("mouseMoved", x, y);
      for (let i = 0; i < 4; i++) mouse("mouseWheel", x, y, { deltaX: -700, deltaY: 0 });
      cy.get('[data-testid="planner"]')
        .first()
        .should(($p) => expect($p[0]?.dataset.from).to.not.eq(first));
      cy.document().should(agrees);
    });
  });
});

describe("the empty grid and a hatched day (R12, R10)", () => {
  beforeEach(() => cy.viewport(1400, 1000));
  const left = (doc: Document) => one(doc, `${ORDERS} ${FRAME}`).scrollLeft;

  it("a press on the empty grid pans the strip; so does one on a hatched day", () => {
    open();
    cy.document().then((doc) => {
      const from = left(doc);
      const { x, y } = emptyPoint(doc);
      drag(x, y, -200);
      cy.document().should((d) => expect(left(d)).to.eq(from + 200));
      drag(x - 200, y, 200);
      cy.document().should((d) => expect(left(d)).to.eq(from));
      cy.document().then((d) => {
        const box = all(d, BOX).find((b) => {
          const r = rect(b);
          return d.elementFromPoint(r.left + r.width / 2, r.bottom - 4) === b;
        }) as HTMLElement;
        const r = rect(box);
        expect(box.title).to.contain("on a course");
        drag(r.left + r.width / 2, r.bottom - 4, -100);
      });
      cy.document().should((d) => expect(left(d)).to.eq(from + 100));
    });
  });

  it("pan: false: the press moves nothing", () => {
    open("?pan=off");
    cy.document().then((doc) => {
      const from = left(doc);
      const { x, y } = emptyPoint(doc);
      drag(x, y, -200);
      cy.wait(100);
      cy.document().should((d) => expect(left(d)).to.eq(from));
    });
  });

  it("a hatched day fills its row's day, under the bars; no box for any other day", () => {
    open();
    cy.document().should((doc) => {
      const boxes = all(doc, BOX);
      expect(boxes.length).to.be.greaterThan(0);
      for (const box of boxes) {
        expect(new Date(`${box.dataset.day}T12:00:00Z`).getUTCDay(), "a Friday").to.eq(5);
        const body = rect(box.closest('[data-testid="scroll-frame-row-body"]'));
        expect(rect(box).height, "under its 1px line").to.be.closeTo(body.height - 1, 0.5);
        expect(rect(box).width).to.be.closeTo(56, 0.5);
        expect(getComputedStyle(box).backgroundImage).to.contain("repeating-linear-gradient");
      }
      // Where a bar and a hatched day meet, the bar is what is there.
      let met = 0;
      for (const bar of all(doc, `${ORDERS} [data-testid="planner-bar"]`)) {
        const b = rect(bar);
        for (const box of boxes) {
          const r = rect(box);
          const x = r.left + r.width / 2;
          const y = b.top + b.height / 2;
          const over = x > b.left && x < b.right && y > r.top && y < r.bottom;
          const hit = over ? doc.elementFromPoint(x, y) : null;
          if (!hit?.closest(FRAME) || hit.closest('[data-testid="scroll-frame-row-head"]'))
            continue;
          met++;
          expect(bar.contains(hit), "the bar").to.eq(true);
        }
      }
      expect(met, "bars over a hatched day in sight").to.be.greaterThan(0);
    });
  });
});
