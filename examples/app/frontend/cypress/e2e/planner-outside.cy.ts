/*
 * R6 (TCKC59KRHD) on `/planner/linked`, with the real pointer (CDP): an appointment of the second
 * planner, and a doctor by the name, dragged onto a technician's day of the first. The drop makes
 * a work order through the backend (`onOutsideDrop`) and changes no appointment; a weekend refuses
 * it; within its own planner the appointment is still moved; Escape; the Day; without a pointer.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);
const TODAY = "2026-10-27";
const THURSDAY = "2026-10-29";
const SATURDAY = "2026-10-31";
const WHO = "Aleksa Marković";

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
/** Press at `from` and carry to `to`, not let go; one move, not along a strip's edges. */
function carry(from: Point, to: Point) {
  mouse("mouseMoved", from, 0);
  mouse("mousePressed", from);
  mouse("mouseMoved", { x: from.x + 6, y: from.y - 6 });
  mouse("mouseMoved", to);
}
const drop = (at: Point) => mouse("mouseReleased", at, 0);

const TOP = '[data-testid="planner-linked-page"] [data-dock] > .udc-planner-layout';
const BOTTOM = '[data-testid="planner-dock"] .udc-planner-layout';
const CARD = '[data-testid="planner-drag-card"]';
const CELL = '[data-testid="planner-drop-cell"]';
const DIALOG = '[data-testid="planner-drop-to-dialog"]';
const techRow = `${TOP} [data-testid="planner-row"][data-row="${WHO}"]`;
const orders = (day: string) => `${techRow} [data-testid="planner-bar"][data-first="${day}"]`;
const visits = (day: string) => `${BOTTOM} [data-testid="planner-bar"][data-first="${day}"]`;
const rect = (el: Element) => el.getBoundingClientRect();
const centre = (el: Element): Point => {
  const r = rect(el);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

const count = (selector: string) => cy.document().then((d) => d.querySelectorAll(selector).length);
/** Every page of both listings is there and drawn: nothing moves under the pointer any more. */
function settled() {
  let was = "";
  let same = 0;
  cy.document().should((d) => {
    const now = [...d.querySelectorAll(`${TOP} [data-nav-bar], ${BOTTOM} [data-nav-bar]`)]
      .map((b) => `${Math.round(rect(b).left)},${Math.round(rect(b).top)}`)
      .join(" ");
    same = now === was ? same + 1 : 0;
    was = now;
    expect(same, "looks at the same bars in the same places").to.be.greaterThan(15);
  });
}

/** The technician's row at `day`. */
const dayPoint = (day: string) =>
  cy.document().then((d) => {
    const head = d.querySelector(`${TOP} [data-testid="planner-day"][data-day="${day}"]`);
    const row = d.querySelector(techRow);
    return { x: centre(head as Element).x, y: centre(row as Element).y };
  });
/** An appointment on `day` that is in view, clear of its ⋯ and its edges. */
const visitOn = (day: string) =>
  cy.get(visits(day)).then(($b) => {
    const frame = rect(Cypress.$(`${BOTTOM} [data-testid="planner-frame"]`)[0] as Element);
    const seen = [...$b].find((b) => rect(b).top > frame.top + 85 && rect(b).bottom < frame.bottom);
    expect(seen, `an appointment in view on ${day}`).to.not.eq(undefined);
    const el = seen as HTMLElement;
    const r = rect(el);
    return {
      id: el.dataset.id as string,
      name: el.textContent as string,
      at: { x: r.left + r.width / 2 - 4, y: r.top + r.height / 2 },
    };
  });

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
  settled();
}
const mutations: { collection: string; op: string; row: Record<string, unknown> }[] = [];

describe("a payload from one planner to the other", () => {
  beforeEach(() => {
    cy.viewport(1200, 1000);
    mutations.length = 0;
    cy.intercept("POST", "**/udc/mutate", (req) => {
      mutations.push(typeof req.body === "string" ? JSON.parse(req.body) : req.body);
      // Long enough to see the pending cell.
      req.on("response", (res) => {
        res.setDelay(700);
      });
    });
    open();
  });

  it("an appointment onto a technician's day makes a work order; a weekend refuses it", () => {
    count(orders(THURSDAY)).then((had) => {
      visitOn(TODAY).then(({ id, name, at }) => {
        dayPoint(SATURDAY).then((saturday) => {
          carry(at, saturday);
          cy.get(`${techRow} ${CELL}`).should("have.attr", "data-drop", "refused");
        });
        dayPoint(THURSDAY).then((to) => {
          mouse("mouseMoved", to);
          cy.get(`${techRow} ${CELL}`)
            .should("have.attr", "data-drop", "allowed")
            .then(($c) => {
              // The ring is the cell: the day's column, the row's height.
              const c = rect($c[0] as Element);
              expect(c.left).to.be.lessThan(to.x);
              expect(c.right).to.be.greaterThan(to.x);
              expect(c.width).to.be.closeTo(56, 1);
              const row = rect(Cypress.$(techRow)[0] as Element);
              expect(c.height).to.be.closeTo(row.height, 2);
            });
          cy.get(`${CARD} [data-testid="carried-visit"]`).should("contain.text", "Follow-up");
          cy.get('[data-testid="planner-bar-preview"]').should("not.exist");
          drop(to);
        });
        cy.get(CARD).should("not.exist");
        cy.get(`${techRow} ${CELL}`).should("have.attr", "data-pending");
        cy.get(orders(THURSDAY)).should("have.length", had + 1);
        cy.get(orders(THURSDAY)).should("contain.text", name.trim());
        cy.get(CELL).should("not.exist");
        // The appointment is where it was, and nothing of it was written.
        cy.get(`${BOTTOM} [data-testid="planner-bar"][data-id="${id}"]`)
          .should("have.attr", "data-first", TODAY)
          .then(() => {
            expect(mutations.map((m) => [m.collection, m.op])).to.deep.eq([
              ["work_orders", "insert"],
            ]);
          });
      });
    });
  });

  it("a doctor by the name; Escape first, then a drop", () => {
    count(orders(THURSDAY)).then((had) => {
      cy.get(`${BOTTOM} [data-testid="scroll-frame-row-head"][data-draggable]`)
        .first()
        .then(($h) => {
          const name = $h.attr("aria-label") as string;
          const at = centre($h[0] as Element);
          dayPoint(THURSDAY).then((to) => {
            carry(at, to);
            cy.get(CARD).should("contain.text", `Equipment check: ${name}`);
            // Here, not before a drop: a screenshot redraws the app unscaled, away from the pointer.
            cy.screenshot("outside-doctor", { capture: "viewport" });
            cy.press(Cypress.Keyboard.Keys.ESC);
            cy.get(CARD).should("not.exist");
            cy.get(CELL).should("not.exist");
            drop(to);
            carry(at, to);
            cy.get(`${techRow} ${CELL}`).should("have.attr", "data-drop", "allowed");
            drop(to);
          });
          cy.get(orders(THURSDAY)).should("have.length", had + 1);
          cy.get(orders(THURSDAY)).should("contain.text", name);
        });
    });
  });

  it("Escape over a day that takes it and one that does not: nothing is written", () => {
    for (const [day, drop_, shot] of [
      [THURSDAY, "allowed", "outside-allowed"],
      [SATURDAY, "refused", "outside-refused"],
    ] as const) {
      visitOn(TODAY).then(({ at }) => {
        dayPoint(day).then((to) => {
          carry(at, to);
          cy.get(`${techRow} ${CELL}`).should("have.attr", "data-drop", drop_);
          cy.screenshot(shot, { capture: "viewport" });
          cy.press(Cypress.Keyboard.Keys.ESC);
          cy.get(CELL).should("not.exist");
          drop(to);
        });
      });
      settled();
    }
    cy.then(() => expect(mutations).to.have.length(0));
  });

  it("within its own planner the appointment is moved, as without a payload", () => {
    visitOn(TODAY).then(({ id, at }) => {
      const bar = `${BOTTOM} [data-testid="planner-bar"][data-id="${id}"]`;
      // A day on, and back again: the next test finds the appointment where this one did.
      for (const [step, day] of [
        [56, "2026-10-28"],
        [-56, TODAY],
      ] as const) {
        cy.get(bar).then(($b) => {
          const from = { x: centre($b[0] as Element).x - 4, y: centre($b[0] as Element).y };
          const to = { x: from.x + step, y: at.y };
          carry(from, to);
          cy.get(CARD).should("not.exist");
          cy.get(`${BOTTOM} [data-testid="planner-bar-preview"]`).should("exist");
          drop(to);
        });
        cy.get(bar).should("have.attr", "data-first", day);
        // The bar is there before its write is, and has the row's new version once it is listed
        // again: moved before that, the second write would be a version conflict.
        const writes = step > 0 ? 1 : 2;
        cy.wrap(mutations).should((m) => {
          expect(m.map((x) => [x.collection, x.op])).to.deep.eq(
            Array(writes).fill(["appointments", "update"]),
          );
        });
        cy.get(bar).should("not.have.attr", "data-pending");
        cy.get(bar).should("have.attr", "data-first", day);
      }
    });
  });

  it("in the Day the technician's cell takes it", () => {
    open(`?preset=day&date=${THURSDAY}`);
    const cards = `${techRow} [data-testid="planner-card"]`;
    cy.get(`${techRow} [data-testid="planner-day-cell"]`).then(($cell) => {
      const had = $cell.find('[data-testid="planner-card"]').length;
      const r = rect($cell[0] as Element);
      const to = { x: r.right - 60, y: r.top + r.height / 2 };
      cy.get(`${BOTTOM} [data-testid="planner-card"]`)
        .first()
        .then(($c) => {
          carry(centre($c[0] as Element), to);
          cy.get(`${techRow} [data-testid="planner-day-cell"]`).should(
            "have.attr",
            "data-drop",
            "allowed",
          );
          drop(to);
        });
      cy.get(cards).should("have.length", had + 1);
    });
  });

  it("without a pointer: M on a doctor's name, the row and the day", () => {
    count(orders(TODAY)).then((had) => {
      const head = `${BOTTOM} [data-testid="scroll-frame-row-head"][data-draggable]`;
      cy.get(head).first().focus();
      cy.get(head).first().type("m");
      cy.get(DIALOG).should("be.visible").and("contain.text", "Place Equipment check");
      cy.get(`${DIALOG} [data-testid="planner-move-to-confirm"]`).should("be.disabled");
      cy.screenshot("outside-dialog", { capture: "viewport" });
      cy.get(`${DIALOG} [data-testid="planner-move-to-row"]`).select(WHO);
      cy.get(`${DIALOG} [data-testid="planner-move-to-confirm"]`).click();
      cy.get(orders(TODAY)).should("have.length", had + 1);
      cy.focused().should("have.attr", "data-testid", "scroll-frame-row-head");
    });
  });
});
