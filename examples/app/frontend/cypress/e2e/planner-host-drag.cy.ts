/*
 * R2-R4 (TCKKFEXYXE) on `/planner/dock`: the page's table of unassigned work orders as the source
 * and the target of the planner's drag, the unplaced column off, all with the real pointer (CDP):
 * a row carried as a small card onto a technician's day, a bar back onto the table; Escape; then
 * the same two without a pointer (`handle.openMoveTo`, `moveToUnplaced`).
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
type Point = { x: number; y: number };

/** A real mouse event at `p` of the app's viewport (CDP's are the runner page's). */
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", p: Point, buttons = 1) {
  cy.window({ log: false }).then(() => {
    const frame = window.top?.document.querySelector("iframe.aut-iframe") as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    cy.wrap(
      (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
        command: "Input.dispatchMouseEvent",
        params: {
          type,
          x: f.left + p.x * scale,
          y: f.top + p.y * scale,
          button: "left",
          buttons,
          clickCount: type === "mouseMoved" ? 0 : 1,
          pointerType: "mouse",
        },
      }),
      { log: false },
    );
  });
}
/**
 * Press at `from` and carry to `to`, not let go. In one move once it has started: a path over the
 * strip's edges would scroll it under the pointer (as it should).
 */
function carry(from: Point, to: Point) {
  mouse("mouseMoved", from, 0);
  mouse("mousePressed", from);
  mouse("mouseMoved", { x: from.x + 6, y: from.y - 6 });
  mouse("mouseMoved", to);
}
const drop = (at: Point) => mouse("mouseReleased", at, 0);

const PLANNER = '[data-testid="planner-dock-page"] > [data-testid="data-view"]';
const LAYOUT = `${PLANNER} [data-dock] > .udc-planner-layout`;
const TARGET = '[data-testid="unassigned-target"]';
const SOURCE = '[data-testid="unassigned-source"]';
const CARD = '[data-testid="planner-drag-card"]';
const DIALOG = '[data-testid="planner-move-to-dialog"]';
const WHO = "Aleksa Marković";
const rowSel = (who: string) => `${LAYOUT} [data-testid="planner-row"][data-row="${who}"]`;
const tableRow = (id: string) => `${TARGET} [data-testid="row"][data-row-id="${id}"]`;
const rect = (el: Element) => el.getBoundingClientRect();
const centre = (el: Element): Point => {
  const r = rect(el);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

function open() {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit("/planner/dock", {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      for (const k of ["dock-size", "dock-folded", "folds"]) {
        w.localStorage.removeItem(`udc:planner:${k}:work_orders`);
      }
    },
  });
  cy.get(`${LAYOUT} [data-testid="planner-bar"]`).should("have.length.greaterThan", 0);
  cy.get(SOURCE).should("have.length.greaterThan", 3);
}
/** The place of `who`'s row on `day` in the grid. */
const placeOf = (who: string, day: string) =>
  cy.get(`${LAYOUT} [data-testid="planner-day"][data-day="${day}"]`).then(($d) => {
    const x = centre($d[0] as Element).x;
    return cy.get(rowSel(who)).then(($r) => {
      const r = rect($r[0] as Element);
      // Near the row's top: its lower lines are by the grid's bottom edge, which scrolls too.
      return { x, y: r.top + 16 };
    });
  });
/**
 * The table's row of an order with (`dated`) or without a day, scrolled into the dock: its id and
 * its source's place.
 */
const sourceOf = (dated: boolean) =>
  cy
    .get(`${TARGET} [data-testid="row"]`)
    .should(($r) => expect(pick($r, dated)).to.not.eq(undefined))
    .then(($r) => {
      const row = pick($r, dated) as HTMLElement;
      const el = row.querySelector(SOURCE) as HTMLElement;
      el.scrollIntoView({ block: "center", inline: "nearest" });
      const r = rect(el);
      return { id: row.dataset.rowId as string, at: { x: r.left + 12, y: r.top + r.height / 2 } };
    });
const pick = ($r: JQuery<HTMLElement>, dated: boolean) =>
  $r.toArray().find((el) => /\d/.test(el.querySelector("td")?.textContent ?? "") === dated);

describe("a host's table as the source and the target of the planner's drag", () => {
  beforeEach(() => {
    cy.reseed();
    // The headless window is 1280px wide: a wider viewport's screenshots are cut.
    cy.viewport(1200, 900);
    open();
  });

  for (const dated of [true, false]) {
    it(`a row ${dated ? "with a day" : "with no day"} is carried to a technician's day, and its bar back`, () => {
      cy.get('[data-testid="planner-unplaced"]').should("not.exist");
      sourceOf(dated).then(({ id, at }) => {
        placeOf(WHO, "2026-10-29").then((to) => {
          carry(at, to);
          // The card is beside the pointer, small, and takes no pointer event.
          cy.get(CARD).should(($c) => {
            const r = rect($c[0] as Element);
            expect(r.left).to.be.closeTo(to.x + 12, 1);
            expect(r.top).to.be.closeTo(to.y + 12, 1);
            expect(r.width).to.be.within(40, 272);
            const style = getComputedStyle($c[0] as Element);
            expect(style.pointerEvents).to.eq("none");
            expect(style.maxWidth).to.eq("272px");
          });
          cy.get(`${CARD} [data-testid="carried-order"]`).should("be.visible");
          // The source's row fades by the page's rule; the grid's own preview is under the card.
          cy.get(tableRow(id)).should("have.css", "opacity", "0.45");
          cy.get(`${rowSel(WHO)} [data-testid="planner-bar-preview"]`).should("exist");
          cy.window().then((w) => expect(w.getSelection()?.toString()).to.eq(""));
          drop(to);
        });
        cy.get(CARD).should("not.exist");
        const bar = `${rowSel(WHO)} [data-testid="planner-bar"][data-id="${id}"]`;
        cy.get(bar).should("have.attr", "data-first", "2026-10-29");
        cy.get(tableRow(id)).should("not.exist");

        // And back: the bar onto the table; the order keeps its day.
        cy.get(bar).then(($b) => {
          const r = rect($b[0] as Element);
          const from = { x: r.left + Math.min(r.width / 2, 20), y: r.top + r.height / 2 };
          cy.get(TARGET).then(($t) => {
            const to = centre($t[0] as Element);
            carry(from, to);
            cy.get(TARGET).should("have.attr", "data-over");
            drop(to);
          });
        });
        cy.get(bar).should("not.exist");
        cy.get(TARGET).should("not.have.attr", "data-over");
        cy.get(tableRow(id)).should("contain.text", "2026");
      });
    });
  }

  it("Escape puts either back: the card goes, nothing is written", () => {
    sourceOf(true).then(({ id, at }) => {
      placeOf(WHO, "2026-10-29").then((to) => {
        carry(at, to);
        cy.get(CARD).should("exist");
        // Here, not before a drop on a day: a screenshot redraws the app unscaled, away from the
        // CDP pointer, which is then at the strip's edge and scrolls it.
        cy.screenshot("host-drag-carried", { capture: "viewport" });
        cy.press(Cypress.Keyboard.Keys.ESC);
        cy.get(CARD).should("not.exist");
        drop(to);
      });
      cy.get(tableRow(id)).should("have.css", "opacity", "1");
      cy.get(`${LAYOUT} [data-testid="planner-bar"][data-id="${id}"]`).should("not.exist");
    });
    // A bar over the table: the table says it takes it, until Escape.
    cy.get(`${rowSel(WHO)} [data-testid="planner-bar"][data-first="2026-10-28"]`).then(($b) => {
      const r = rect($b[0] as Element);
      const id = ($b[0] as HTMLElement).dataset.id as string;
      cy.get(TARGET).then(($t) => {
        const to = centre($t[0] as Element);
        carry({ x: r.left + 20, y: r.top + r.height / 2 }, to);
        cy.get(TARGET).should("have.attr", "data-over");
        cy.screenshot("host-drag-over-table", { capture: "viewport" });
        cy.press(Cypress.Keyboard.Keys.ESC);
        cy.get(TARGET).should("not.have.attr", "data-over");
        drop(to);
      });
      cy.get(`${rowSel(WHO)} [data-testid="planner-bar"][data-id="${id}"]`).should("exist");
      cy.get(tableRow(id)).should("not.exist");
    });
  });

  it("without a pointer: a row's Move to…, then the bar's, back to Unassigned", () => {
    sourceOf(false).then(({ id }) => {
      const button = `${tableRow(id)} [data-testid="unassigned-move-to"]`;
      // Cancelled: the focus is back on the row's button.
      cy.get(button).focus();
      cy.press(Cypress.Keyboard.Keys.SPACE);
      cy.get(DIALOG).should("be.visible");
      cy.get(`${DIALOG} [data-testid="planner-move-to-row"] option:selected`).should(
        "have.text",
        "Unassigned",
      );
      cy.screenshot("host-drag-move-to", { capture: "viewport" });
      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get(DIALOG).should("not.exist");
      cy.focused().should("have.attr", "data-testid", "unassigned-move-to");

      cy.press(Cypress.Keyboard.Keys.SPACE);
      cy.get(`${DIALOG} [data-testid="planner-move-to-row"]`).select(WHO);
      cy.get(`${DIALOG} [data-testid="planner-move-to-confirm"]`).click();
      const bar = `${rowSel(WHO)} [data-testid="planner-bar"][data-id="${id}"]`;
      cy.get(bar).should("have.attr", "data-first", "2026-10-27");
      cy.get(tableRow(id)).should("not.exist");

      cy.get(bar).focus();
      cy.get(bar).type("m");
      cy.get(`${DIALOG} [data-testid="planner-move-to-row"]`).select("Unassigned");
      cy.get(`${DIALOG} [data-testid="planner-move-to-confirm"]`).click();
      cy.get(bar).should("not.exist");
      cy.get(tableRow(id)).should("contain.text", "2026");
      // The keyboard is still in the grid, in the row the bar was in.
      cy.focused().should("have.attr", "data-nav-line", `row:${WHO}`);
    });
  });
});
