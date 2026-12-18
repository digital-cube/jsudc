import type { Row } from "@jsudc/core";

/*
 * M1 (0.21.0): a kanban card's menu supplied by the host (`kanban.cardMenu`), on the plain board
 * and the lanes board. The example's tickets host (`ticketsKanban.tsx`) gives, under `?menu=1`,
 * "Move to" (a submenu of the board's columns) and "Priority" (a radio group) — the lanes board
 * adds its own "Move to…" after them — and under `?menu=body` draws the card itself with the
 * trigger (vertical dots) at the end of its first row (`renderCardBody`'s `ctx.menu`). The
 * items write through `useUdcMutate`; the server is read back. Seeded: the first board
 * ("Product roadmap") has 5 buckets and 20 tickets.
 */

const { Keys } = Cypress.Keyboard;

interface Seeded {
  buckets: Row[];
  tickets: Row[];
}

function seeded(): Cypress.Chainable<Seeded> {
  return cy
    .udc("list", { collection: "boards", sort: [{ field: "order" }] })
    .then(({ rows: boards }) => {
      const board = (boards[0] as Row).__meta.id;
      return cy
        .udc("list", {
          collection: "buckets",
          filter: { field: "board_id", op: "eq", value: board },
          sort: [{ field: "order" }],
        })
        .then(({ rows: buckets }) =>
          cy
            .udc("list", {
              collection: "tickets",
              filter: { field: "board_id", op: "eq", value: board },
              sort: [{ field: "order" }],
              page: { limit: 200 },
            })
            .then(({ rows: tickets }) => ({ buckets, tickets })),
        );
    });
}

const idOf = (buckets: Row[], name: string) =>
  (buckets.find((b) => b.name === name) as Row).__meta.id;

function openBoard(query: string) {
  cy.visit(`/udc/tickets${query}`);
  cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
  cy.get('[data-testid="kanban-card"]').should("have.length.at.least", 1);
}

function lanesByPriority() {
  cy.get('[data-testid="kanban-lanes-select"]').select("priority");
  cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-lane-field", "priority");
}

/** The card (its `role="button"`), on the plain board or in a lane. */
const cardEl = (id: string, lane?: string) =>
  cy.get(
    `[data-testid="kanban-card"][data-card-id="${id}"]${lane === undefined ? "" : `[data-lane="${lane}"]`}`,
  );
/** The card's menu trigger: beside the card, or in the host's body. */
const triggerOf = (id: string, lane?: string) =>
  cardEl(id, lane).parent().find('[data-part="card-menu-trigger"]');
/** Scroll the card to the middle of the board (instantly), clear of the sticky heads. */
const onScreen = (lane: string | undefined, id: string) => {
  cardEl(id, lane).then(($c) => {
    ($c[0] as HTMLElement).scrollIntoView({
      block: "center",
      inline: "center",
      behavior: "instant",
    });
  });
  cy.wait(100);
};
const menu = () => cy.get('[role="menu"]').first();
/** The open menu's entries, in order: test ids, "|" for a separator. */
const entries = () =>
  menu().then(($m) =>
    [...($m[0] as HTMLElement).querySelectorAll('[role="menuitem"], [role="separator"]')].map(
      (el) => (el.getAttribute("role") === "separator" ? "|" : el.getAttribute("data-testid")),
    ),
  );
const opacity = ($e: JQuery<HTMLElement>) => getComputedStyle($e[0] as HTMLElement).opacity;

/** Focus the card, Tab to its trigger (shown while it has the focus), Space opens the menu. */
function openByKeyboard(id: string, lane?: string) {
  cardEl(id, lane).focus();
  cy.press(Keys.TAB);
  cy.focused().should("have.attr", "data-part", "card-menu-trigger");
  triggerOf(id, lane).should(($t) => expect(opacity($t)).to.eq("1"));
  cy.press(Keys.SPACE);
  menu().should("be.visible");
}

/** The real mouse (DevTools protocol): CSS `:hover` follows only the browser's own pointer. */
type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
function mouseAt(x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    cy.wrap(
      (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
        command: "Input.dispatchMouseEvent",
        params: {
          type: "mouseMoved",
          x: f.left + x * scale,
          y: f.top + y * scale,
          button: "none",
          pointerType: "mouse",
        },
      }),
      { log: false },
    );
  });
}
const mouseOnto = (el: Cypress.Chainable<JQuery<HTMLElement>>) =>
  el.then(($e) => {
    const r = ($e[0] as HTMLElement).getBoundingClientRect();
    mouseAt(r.left + r.width / 2, r.top + r.height / 2);
  });

describe("kanban card menu (M1)", () => {
  beforeEach(() => cy.reseed());

  it("plain board: Tab reaches the trigger; Move to ▸ a column moves the card, Priority ▸ a value sets it", () => {
    seeded().then(({ buckets, tickets }) => {
      const backlog = idOf(buckets, "Backlog");
      const ready = idOf(buckets, "Ready");
      const ticket = tickets.find((t) => t.bucket_id === backlog && t.priority !== "urgent") as Row;
      const id = ticket.__meta.id;
      openBoard("?menu=1");
      cy.get('[data-testid="kanban-lanes"]').should("not.exist");
      // One trigger per card, beside the card's button (not in it), hidden until hover or focus.
      cy.get('[data-testid="kanban-card"]').then(($cards) => {
        cy.get('[data-part="card-menu-trigger"]').should("have.length", $cards.length);
      });
      cardEl(id).find('[data-part="card-menu-trigger"]').should("not.exist");
      mouseAt(2, 2);
      triggerOf(id).should(($t) => expect(opacity($t)).to.eq("0"));

      openByKeyboard(id);
      entries().should("deep.eq", [
        "ticket-menu-move",
        "ticket-menu-priority",
        "|",
        "ticket-menu-archive",
      ]);
      cy.get('[data-testid="ticket-menu-move"]').click();
      cy.get('[data-testid="ticket-menu-move-column"]').should("have.length", 5);
      cy.contains('[data-testid="ticket-menu-move-column"]', "Backlog").should(
        "have.attr",
        "data-disabled",
      );
      cy.contains('[data-testid="ticket-menu-move-column"]', "Ready").click();
      cy.get('[role="menu"]').should("not.exist");
      cardEl(id).should("have.attr", "data-bucket-id", ready);
      cy.udc("read", { collection: "tickets", id }).its("row.bucket_id").should("eq", ready);

      // The card is drawn anew in its new column (its old trigger is gone): open it there.
      openByKeyboard(id);
      cy.get('[data-testid="ticket-menu-priority"]').click();
      cy.get(`[data-testid="ticket-menu-priority-${ticket.priority}"]`).should(
        "have.attr",
        "aria-checked",
        "true",
      );
      cy.get('[data-testid="ticket-menu-priority-urgent"]')
        .should("have.attr", "aria-checked", "false")
        .click();
      cy.get('[role="menu"]').should("not.exist");
      cy.udc("read", { collection: "tickets", id }).its("row.priority").should("eq", "urgent");
      // The card stayed: the menu gave the focus back to its trigger; Space opens it again.
      cy.focused().should("have.attr", "data-part", "card-menu-trigger");
      cy.press(Keys.SPACE);
      cy.get('[data-testid="ticket-menu-priority"]').click();
      cy.get('[data-testid="ticket-menu-priority-urgent"]').should(
        "have.attr",
        "aria-checked",
        "true",
      );
      cy.press(Keys.ESC);
      cy.press(Keys.ESC);
      cy.get('[role="menu"]').should("not.exist");
      cy.get('[role="dialog"]').should("not.exist");
    });
  });

  it("lanes board: the host's items, a separator, Move to…; Priority ▸ a value moves the card to that lane", () => {
    seeded().then(({ buckets, tickets }) => {
      const backlog = idOf(buckets, "Backlog");
      const ticket = tickets.find((t) => t.bucket_id === backlog && t.priority === "normal") as Row;
      const id = ticket.__meta.id;
      openBoard("?menu=1");
      lanesByPriority();
      onScreen("normal", id);
      openByKeyboard(id, "normal");
      entries().should("deep.eq", [
        "ticket-menu-move",
        "ticket-menu-priority",
        "|",
        "ticket-menu-archive",
        "|",
        "kanban-move-to",
      ]);
      cy.get('[data-testid="ticket-menu-priority"]').click();
      cy.get('[data-testid="ticket-menu-priority-high"]').click();
      cy.udc("read", { collection: "tickets", id }).its("row.priority").should("eq", "high");
      cardEl(id, "high")
        .closest('[data-testid="kanban-cell"]')
        .should("have.attr", "data-bucket-id", backlog);
      cardEl(id, "normal").should("not.exist");
      // The built-in item still opens the board's dialog; M on the card too.
      onScreen("high", id);
      openByKeyboard(id, "high");
      cy.get('[data-testid="kanban-move-to"]').click();
      cy.get('[data-testid="kanban-move-to-dialog"]').should("be.visible");
      cy.press(Keys.ESC);
      cy.get('[data-testid="kanban-move-to-dialog"]').should("not.exist");
    });
  });

  for (const board of ["plain", "lanes"] as const) {
    it(`${board}: renderCardBody places the trigger in the card's first row; it opens the menu, not the card`, () => {
      seeded().then(({ buckets, tickets }) => {
        const backlog = idOf(buckets, "Backlog");
        const ticket = tickets.find(
          (t) => t.bucket_id === backlog && t.priority === "normal",
        ) as Row;
        const id = ticket.__meta.id;
        const lane = board === "lanes" ? "normal" : undefined;
        openBoard("?menu=body");
        if (board === "lanes") lanesByPriority();
        onScreen(lane, id);
        // In the host's first row, the only trigger of the card; none in the corner.
        cardEl(id, lane)
          .find('[data-testid="ticket-card-first-row"] [data-part="card-menu-trigger"]')
          .should("have.length", 1)
          .and("not.have.css", "position", "absolute");
        cardEl(id, lane).parent().find('[data-part="card-menu-trigger"]').should("have.length", 1);
        // Hidden until the card is hovered, its box kept: the row does not move.
        mouseAt(2, 2);
        triggerOf(id, lane).should(($t) => expect(opacity($t)).to.eq("0"));
        cardEl(id, lane)
          .find('[data-testid="ticket-card-first-row"]')
          .then(($row) => {
            const before = ($row[0] as HTMLElement).getBoundingClientRect().height;
            mouseOnto(cardEl(id, lane));
            triggerOf(id, lane).should(($t) => expect(opacity($t)).to.eq("1"));
            cy.wrap($row).should(($r) => {
              expect(($r[0] as HTMLElement).getBoundingClientRect().height).to.eq(before);
            });
          });
        // The real pointer off the board again: resting under the open menu, a layout change
        // (a list refetch) would hand its items a mouse move and close the submenu.
        mouseAt(2, 2);
        // A click on it opens the menu, not the card's detail.
        triggerOf(id, lane).click();
        menu().should("be.visible");
        cy.get('[data-testid="kanban-detail"]').should("not.exist");
        entries().should(
          "deep.eq",
          board === "lanes"
            ? [
                "ticket-menu-move",
                "ticket-menu-priority",
                "ticket-menu-move-dialog",
                "|",
                "ticket-menu-archive",
              ]
            : ["ticket-menu-move", "ticket-menu-priority", "|", "ticket-menu-archive"],
        );
        cy.get('[data-testid="ticket-menu-move"]').click();
        cy.get('[data-testid="ticket-menu-move-columns"]').should("be.visible");
        cy.get('[data-testid="ticket-menu-move-column"]').should("have.length", 5);
        cy.wait(250);
        cy.screenshot(`kanban-card-menu-${board}`, { capture: "viewport" });
        cy.contains('[data-testid="ticket-menu-move-column"]', "Ready").click();
        const ready = idOf(buckets, "Ready");
        cy.udc("read", { collection: "tickets", id }).its("row.bucket_id").should("eq", ready);
        if (board === "lanes") {
          // `ctx.moveTo` from the host's own item opens the board's "Move to…".
          cardEl(id, lane).should("have.attr", "data-bucket-id", ready);
          onScreen(lane, id);
          triggerOf(id, lane).click();
          cy.get('[data-testid="ticket-menu-move-dialog"]').click();
          cy.get('[data-testid="kanban-move-to-dialog"]').should("be.visible");
        }
      });
    });
  }
});
