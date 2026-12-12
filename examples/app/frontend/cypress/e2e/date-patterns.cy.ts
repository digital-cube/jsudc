import type { FilterNode, Row } from "@jsudc/core";

/*
 * J6 (TCKXEY7M9N): `/dates/:collection` is the plain view under
 * `<UdcI18nProvider dateFormat="DD/MM/YYYY" dateTimeFormat="DD/MM/YYYY, HH:mm">`. A table cell,
 * a kanban card and a filter pill show the app's pattern; a column with its own `date_format`
 * keeps it; the same collection under `/udc/` (no props) is as before.
 */

const DAY = /^\d{2}\/\d{2}\/\d{4}$/;
const DAY_TIME = /^\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/;

/** `2022-04-13` → `13/04/2022`. */
const slashed = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** `?f=` as the data view writes it: base64url of the tree's JSON. */
function fParam(tree: FilterNode): string {
  const bin = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(tree)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The first ticket by key that has a due date and a start. */
function datedTicket() {
  return cy
    .udc("list", {
      collection: "tickets",
      filter: {
        and: [
          { field: "due", op: "is_not_null" },
          { field: "starts_at", op: "is_not_null" },
        ],
      },
      sort: [{ field: "key", dir: "asc" }],
      page: { limit: 1 },
    })
    .then((res) => res.rows[0] as Row);
}

const cellOf = (key: string, field: string) =>
  cy
    .contains('[data-testid="row"]', key, { timeout: 15_000 })
    .find(`[data-testid="cell-${field}"]`);

describe("date patterns: one date and datetime pattern for the whole app", () => {
  before(() => cy.reseed());

  it("a table cell: the date in DD/MM/YYYY, the datetime in DD/MM/YYYY, HH:mm", () => {
    datedTicket().then((t) => {
      const key = String(t.key);
      cy.visit(`/dates/tickets?tab=table&f=${fParam({ field: "key", op: "eq", value: key })}`);
      cy.get('[data-testid="date-patterns"]').should("exist");
      cellOf(key, "due").should("have.text", slashed(String(t.due)));
      cellOf(key, "starts_at").invoke("text").should("match", DAY_TIME);

      // The same row without the props: Intl's medium date, as before.
      cy.visit(`/udc/tickets?tab=table&f=${fParam({ field: "key", op: "eq", value: key })}`);
      cellOf(key, "due")
        .invoke("text")
        .should("not.match", DAY)
        .and("match", /\d{4}$/);
    });
  });

  it("a column with its own date_format keeps it (companies.founded: DD.MM.YYYY)", () => {
    cy.visit("/dates/companies");
    cy.get('[data-testid="cell-founded"]', { timeout: 15_000 })
      .first()
      .invoke("text")
      .should("match", /^\d{2}\.\d{2}\.\d{4}$/);
  });

  it("a kanban card: the due date in the app's pattern", () => {
    cy.visit("/dates/tickets");
    cy.get('[data-testid="kanban-card-due"]', { timeout: 15_000 }).should(($due) => {
      expect($due.length).to.be.greaterThan(0);
      for (const el of $due) expect((el.textContent ?? "").trim()).to.match(DAY);
    });
  });

  it("a filter pill: a date operand in the app's pattern", () => {
    const tree: FilterNode = { and: [{ field: "due", op: "lt", value: "2030-04-13" }] };
    cy.visit(`/dates/tickets?tab=table&f=${fParam(tree)}`);
    cy.get('[data-testid="fb-pill-0"]', { timeout: 15_000 }).should("contain.text", "13/04/2030");
    // Without the props the operand reads as stored.
    cy.visit(`/udc/tickets?tab=table&f=${fParam(tree)}`);
    cy.get('[data-testid="fb-pill-0"]', { timeout: 15_000 }).should("contain.text", "2030-04-13");
  });
});
