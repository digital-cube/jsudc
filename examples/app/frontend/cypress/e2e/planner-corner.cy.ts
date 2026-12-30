/*
 * R9 (TCKUY9FREC): `/planner?rowheads=columns`, row heads of five columns with their names in the
 * corner (`renderCorner`) and a sideways scroll of their own (`rowHeadScroll`). With the real
 * pointer (CDP): a wheel, a drag and the scrollbar over the heads move the names and every head
 * together and no day's left edge; the days' scroll does not move them; the names stand over
 * their columns and on the days' line; Tab reaches a name out of view without moving the days.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);
const TODAY = "2026-10-27";
const FRAME = '[data-testid="planner-frame"]';
const ROW_HEAD = '[data-testid="scroll-frame-row-head"]';
const COLUMNS = '[data-testid="host-head-columns"]';
const NAMES = '[data-testid="host-corner-names"]';
const BAR = '[data-testid="scroll-frame-row-head-scrollbar"]';
const DAY = `[data-testid="planner-day"][data-day="${TODAY}"]`;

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
const lefts = (box: Element) => Array.from(box.children).map((c) => rect(c).left);

/** Where the heads' content, a day and the strip are now. */
const now = (doc: Document) => ({
  names: rect(el(doc, NAMES)).left,
  heads: [...new Set(Array.from(doc.querySelectorAll(COLUMNS)).map((c) => rect(c).left))],
  cell: rect(el(doc, ROW_HEAD)).left,
  day: rect(el(doc, DAY)).left,
  strip: el(doc, FRAME).scrollLeft,
});
type Now = ReturnType<typeof now>;
/** The heads' content went `by` px to the left, all of it; no day moved. */
const headsMoved = (from: Now, by: number) =>
  cy.document().should((doc) => {
    const n = now(doc);
    expect(n.names, "the names").to.be.closeTo(from.names - by, 1);
    expect(n.heads, "every head as one").to.have.length(1);
    expect(n.heads[0], "with the names").to.be.closeTo(n.names, 0.5);
    expect(n.day, "a day's left edge").to.eq(from.day);
    expect(n.strip, "the strip").to.eq(from.strip);
    expect(n.cell, "the heads' own edge").to.eq(from.cell);
  });
/** The middle of the second row's head. */
const overHead = (then: (x: number, y: number, from: Now) => void) =>
  cy.document().then((doc) => {
    const r = rect(doc.querySelectorAll(ROW_HEAD)[1]);
    then(r.left + r.width / 2, r.top + r.height / 2, now(doc));
  });

function visit(path = "/planner?rowheads=columns") {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit(path, {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      for (const k of ["folds", "row-head-width"]) {
        w.localStorage.removeItem(`udc:planner:${k}:work_orders`);
      }
    },
  });
  cy.get("[data-nav-bar]").should("have.length.greaterThan", 0);
  cy.get(BAR).should("exist");
}

describe("row heads with columns", () => {
  beforeEach(() => cy.viewport(1200, 900));

  it("the names stand over their columns, on the days' line; the library's buttons beside", () => {
    visit();
    cy.document().should((doc) => {
      const names = lefts(el(doc, NAMES));
      expect(names).to.have.length(5);
      for (const head of Array.from(doc.querySelectorAll(COLUMNS))) {
        lefts(head).forEach((x, i) => {
          expect(x, `column ${i}`).to.be.closeTo(names[i] as number, 0.5);
        });
      }
      const line = rect(el(doc, '[data-testid="planner-days"]'));
      expect(rect(el(doc, NAMES)).top, "the days' line").to.be.closeTo(line.top, 1);
      expect(rect(el(doc, NAMES)).bottom).to.be.closeTo(line.bottom, 1);
      const filter = rect(el(doc, '[data-testid="host-corner-filter"]'));
      expect(rect(el(doc, '[data-testid="planner-fold-all"]')).left).to.be.gte(filter.right);
    });
    cy.screenshot("planner-corner", { capture: "viewport" });
    cy.get('[data-testid="host-corner-filter"]').click();
    cy.get('[data-testid="planner-show-free"]').should("have.attr", "data-state", "unchecked");
  });

  it("a wheel over the heads scrolls them and no day; over the days, the days alone", () => {
    visit();
    overHead((x, y, from) => {
      mouse("mouseMoved", x, y);
      mouse("mouseWheel", x, y, { deltaX: 120, deltaY: 0 });
      headsMoved(from, 120);
      // Past the end: they stop, and the days still rest.
      mouse("mouseWheel", x, y, { deltaX: 3000, deltaY: 0 });
      mouse("mouseWheel", x, y, { deltaX: 300, deltaY: 0 });
      cy.document().should((doc) => {
        const head = rect(el(doc, ROW_HEAD));
        const last = rect(el(doc, `${COLUMNS} > :last-child`));
        expect(last.right, "the last column in view").to.be.closeTo(head.right - 13, 1.5);
        expect(now(doc).day).to.eq(from.day);
      });
      cy.document().then((doc) => {
        const at = now(doc);
        mouse("mouseWheel", x + 400, y, { deltaX: 150, deltaY: 0 });
        cy.document().should((d) => {
          const n = now(d);
          expect(n.strip).to.eq(at.strip + 150);
          expect(n.day).to.be.closeTo(at.day - 150, 0.5);
          expect(n.names, "the names rest").to.eq(at.names);
          expect(n.heads, "the heads rest").to.deep.eq(at.heads);
          expect(n.cell).to.eq(at.cell);
        });
      });
    });
  });

  it("up and down over the heads the planner scrolls, the names stay on top", () => {
    visit();
    let namesTop = 0;
    cy.get(NAMES).then(($n) => {
      namesTop = rect($n[0]).top;
    });
    overHead((x, y, from) => {
      mouse("mouseMoved", x, y);
      mouse("mouseWheel", x, y, { deltaX: 0, deltaY: 120 });
      cy.document().should((doc) => {
        expect(el(doc, FRAME).scrollTop).to.be.greaterThan(40);
        expect(now(doc).names).to.eq(from.names);
        expect(now(doc).strip).to.eq(from.strip);
        expect(rect(el(doc, NAMES)).top, "on top").to.eq(namesTop);
      });
    });
  });

  it("a drag over the heads, then the scrollbar's thumb", () => {
    visit();
    overHead((x, y, from) => {
      mouse("mouseMoved", x, y);
      mouse("mousePressed", x, y);
      mouse("mouseMoved", x - 30, y, { button: "left", buttons: 1 });
      mouse("mouseMoved", x - 60, y, { button: "left", buttons: 1 });
      mouse("mouseReleased", x - 60, y);
      headsMoved(from, 60);
      cy.get('[data-testid="scroll-frame-row-head-thumb"]').then(($t) => {
        const t = rect($t[0]);
        const [tx, ty] = [t.left + t.width / 2, t.top + t.height / 2];
        mouse("mouseMoved", tx, ty);
        mouse("mousePressed", tx, ty);
        mouse("mouseMoved", tx - 400, ty, { button: "left", buttons: 1 });
        mouse("mouseReleased", tx - 400, ty);
      });
      headsMoved(from, 0);
    });
  });

  it("the scrollbar shows under the pointer or the focus, and its keys scroll", () => {
    visit();
    mouse("mouseMoved", 600, 5);
    cy.get(BAR).should(($b) => expect($b.css("opacity")).to.eq("0"));
    overHead((x, y, from) => {
      mouse("mouseMoved", x + 400, y);
      cy.get(BAR).should(($b) => {
        expect($b.css("opacity")).to.eq("1");
        const head = rect(el($b[0]?.ownerDocument as Document, ROW_HEAD));
        expect(rect($b[0]).left).to.be.closeTo(head.left, 1);
        expect(rect($b[0]).width).to.be.closeTo(head.width, 1);
      });
      mouse("mouseMoved", 600, 5);
      cy.get(BAR).focus();
      cy.press(Cypress.Keyboard.Keys.RIGHT);
      cy.press(Cypress.Keyboard.Keys.RIGHT);
      headsMoved(from, 80);
      cy.get(BAR).should(($b) => expect($b.css("opacity")).to.eq("1"));
      cy.screenshot("planner-corner-scrolled", { capture: "viewport" });
      cy.press(Cypress.Keyboard.Keys.LEFT);
      headsMoved(from, 40);
      cy.press(Cypress.Keyboard.Keys.HOME);
      headsMoved(from, 0);
    });
  });

  it("Tab to a name out of view brings it in, and moves no day; back again too", () => {
    visit();
    cy.document().then((doc) => {
      const from = now(doc);
      const seen = (selector: string) =>
        cy.document().should((d) => {
          const b = rect(d.activeElement);
          const c = rect(el(d, '[data-testid="scroll-frame-corner"]'));
          expect(d.activeElement?.matches(selector), selector).to.eq(true);
          expect(b.left).to.be.gte(c.left);
          expect(b.right).to.be.lte(c.right);
          expect(now(d).day, "a day's left edge").to.eq(from.day);
          expect(now(d).strip).to.eq(from.strip);
          expect(now(d).heads[0]).to.be.closeTo(now(d).names, 0.5);
        });
      cy.get('[data-testid="host-corner-filter"]').focus();
      cy.press(Cypress.Keyboard.Keys.TAB);
      seen(`${NAMES} button`);
      cy.document().should((d) => expect(now(d).names).to.be.lessThan(from.names - 100));
      cy.press(Cypress.Keyboard.Keys.TAB);
      cy.focused().should("have.attr", "data-testid", "planner-fold-all");
    });
  });

  it("the Day, and a phone: the same grid under narrow heads", () => {
    visit("/planner?rowheads=columns&preset=day&date=2026-10-27");
    overHead((x, y, from) => {
      mouse("mouseMoved", x, y);
      mouse("mouseWheel", x, y, { deltaX: 90, deltaY: 0 });
      headsMoved(from, 90);
    });
    cy.viewport(390, 844);
    visit();
    cy.get(ROW_HEAD).should(($h) => expect(rect($h[0]).width).to.eq(96));
    cy.document().should((doc) => {
      const names = lefts(el(doc, NAMES));
      lefts(el(doc, COLUMNS)).forEach((x, i) => {
        expect(x).to.be.closeTo(names[i] as number, 0.5);
      });
      // The page's control and the library's buttons, side by side in 6rem.
      const filter = rect(el(doc, '[data-testid="host-corner-filter"]'));
      expect(rect(el(doc, '[data-testid="planner-fold-all"]')).left).to.be.gte(filter.right);
    });
    cy.get(BAR).focus();
    cy.document().then((doc) => {
      const from = now(doc);
      cy.press(Cypress.Keyboard.Keys.RIGHT);
      headsMoved(from, 40);
      cy.screenshot("planner-corner-narrow", { capture: "viewport" });
    });
  });
});
