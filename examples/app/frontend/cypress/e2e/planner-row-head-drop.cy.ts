/*
 * R5 (TCK62R6X99) on `/planner/dock`: a drop on a technician's name means "theirs, on the order's
 * own day" (`planner.rowHeadDrop`), with the real pointer (CDP): a bar onto another name, a row of
 * the page's table with a day and with none, Escape, the name it is on already. The strip is
 * scrolled away from its start and must rest while the pointer is on the names.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);
const TODAY = "2026-10-27";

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
/** Press at `from` and carry to `to`, not let go. */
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
const FRAME = `${LAYOUT} .udc-planner-frame`;
const PREVIEW = `${LAYOUT} [data-testid="planner-bar-preview"]`;
/** The first name of the grid: what is dropped goes on it, away from the grid's edges. */
const TO = "Aleksa Marković";
const rowSel = (who: string) => `${LAYOUT} [data-testid="planner-row"][data-row="${who}"]`;
const headSel = (who: string) => `${rowSel(who)} [data-testid="scroll-frame-row-head"]`;
const barSel = (who: string, id: string) =>
  `${rowSel(who)} [data-testid="planner-bar"][data-id="${id}"]`;
const tableRow = (id: string) => `${TARGET} [data-testid="row"][data-row-id="${id}"]`;
const rect = (el: Element) => el.getBoundingClientRect();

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

/** The technician of the row under `TO`'s. */
const nextRow = () =>
  cy.get(`${LAYOUT} [data-testid="planner-row"]`).then(($r) => {
    const names = $r.toArray().map((r) => r.dataset.row as string);
    return names[names.indexOf(TO) + 1] as string;
  });
/** A place on the name of `who`, near its top (a tall row's foot is by the grid's edge). */
const onHead = (who: string) =>
  cy.get(headSel(who)).then(($h) => {
    const r = rect($h[0] as Element);
    return { x: r.left + 30, y: r.top + 16 };
  });
/** A bar of `from` that starts in view and that `TO` does not have: its id, days and place. */
const barOf = (from: string) =>
  cy.get(`${rowSel(from)} [data-testid="planner-bar"][data-draggable]`).then(($b) => {
    const left = rect(Cypress.$(headSel(from))[0] as Element).right;
    const bar = $b
      .toArray()
      .find((b) => rect(b).left > left && !Cypress.$(barSel(TO, b.dataset.id as string)).length);
    if (!bar) throw new Error("no bar to drag");
    const r = rect(bar);
    return {
      id: bar.dataset.id as string,
      first: bar.dataset.first as string,
      last: bar.dataset.last as string,
      at: { x: r.left + 16, y: r.top + r.height / 2 },
    };
  });
const pick = ($r: JQuery<HTMLElement>, dated: boolean) =>
  $r.toArray().find((el) => /\d/.test(el.querySelector("td")?.textContent ?? "") === dated);
/** The table's row of an order with (`dated`) or without a day: its id and its source's place. */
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

describe("a drop on a technician's name", () => {
  beforeEach(() => {
    cy.reseed();
    // The headless window is 1280px wide: a wider viewport's screenshots are cut.
    cy.viewport(1200, 900);
    cy.intercept("POST", "**/udc/mutate").as("write");
    open();
  });

  it("a bar onto another's name keeps its days; the strip rests under the pointer", () => {
    nextRow().then((from) => {
      barOf(from).then((bar) => {
        onHead(TO).then((at) => {
          carry(bar.at, at);
          cy.get(headSel(TO))
            .should("have.attr", "data-drop", "allowed")
            .and("have.css", "outline-style", "solid")
            .and("have.css", "outline-width", "2px");
          cy.get(PREVIEW).should("not.exist");
          // At rest on the names the strip stays where it is: it can still scroll back (it opened
          // away from its start), and half a second of scrolling would show.
          cy.get(FRAME).then(($f) => {
            const left = ($f[0] as HTMLElement).scrollLeft;
            expect(left).to.be.greaterThan(100);
            mouse("mouseMoved", { x: at.x + 3, y: at.y });
            cy.wait(500);
            cy.get(FRAME).should(($g) => expect(($g[0] as HTMLElement).scrollLeft).to.eq(left));
          });
          drop({ x: at.x + 3, y: at.y });
        });
        cy.get(headSel(TO)).should("not.have.attr", "data-drop");
        cy.get(barSel(TO, bar.id))
          .should("have.attr", "data-first", bar.first)
          .and("have.attr", "data-last", bar.last);
        cy.get(barSel(from, bar.id)).should("not.exist");
        cy.wait("@write").then(({ request }) => {
          const body = typeof request.body === "string" ? JSON.parse(request.body) : request.body;
          expect(Object.keys(body.row)).to.deep.eq(["technicians"]);
        });
      });
    });
  });

  it("a row of the page's table: with a day it keeps it, with none the page plans today", () => {
    for (const dated of [true, false]) {
      sourceOf(dated).then(({ id, at }) => {
        onHead(TO).then((to) => {
          carry(at, to);
          cy.get(headSel(TO)).should("have.attr", "data-drop", "allowed");
          cy.get(PREVIEW).should("not.exist");
          drop(to);
        });
        cy.get(tableRow(id)).should("not.exist");
        cy.wait("@write").then(({ request }) => {
          const body = typeof request.body === "string" ? JSON.parse(request.body) : request.body;
          expect(body.row).to.deep.eq({
            technicians: [TO],
            ...(dated ? {} : { scheduled_for: TODAY }),
          });
        });
        if (!dated) cy.get(barSel(TO, id)).should("have.attr", "data-first", TODAY);
      });
    }
  });

  it("Escape over a name, and a drop on the name it is on already, write nothing", () => {
    nextRow().then((from) => {
      barOf(from).then((bar) => {
        onHead(TO).then((at) => {
          carry(bar.at, at);
          cy.get(headSel(TO)).should("have.attr", "data-drop", "allowed");
          // Here, not before a drop: a screenshot redraws the app away from the CDP pointer.
          cy.screenshot("row-head-drop", { capture: "viewport" });
          cy.press(Cypress.Keyboard.Keys.ESC);
          cy.get(headSel(TO)).should("not.have.attr", "data-drop");
          drop(at);
        });
        onHead(from).then((at) => {
          carry(bar.at, at);
          cy.get(`${PLANNER} [data-testid="planner"]`).should("have.attr", "data-dragging");
          cy.get(headSel(from)).should("not.have.attr", "data-drop");
          drop(at);
        });
        cy.get(barSel(from, bar.id)).should("have.attr", "data-first", bar.first);
        cy.get("@write.all").should("have.length", 0);
      });
    });
  });
});
