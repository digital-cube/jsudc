/*
 * 0.19.0, J9 (TCKCQNC9K7): an empty state the host decides. `/host-empty/companies`
 * (src/hostEmpty.tsx) draws the companies view, selectable; `?custom=1` passes the host's
 * `emptyState`, and the host's "No companies" button sets a filter of its own that leaves
 * nothing, with `filtered`. The table draws either empty state as one row under its header.
 */

const SEARCH = '[data-testid="search-input"]';
const EMPTY_ROW = '[data-testid="udc-table"] tbody [data-testid="table-empty-row"]';

function open(query = "") {
  cy.visit(`/host-empty/companies${query}`);
  cy.get('[data-testid="udc-table"] tbody tr[data-row-id]', { timeout: 15_000 }).should(
    "have.length.greaterThan",
    0,
  );
}

/** The empty row: one cell over every `<col>`, under a header that is still drawn. */
function expectEmptyRowSpansTheTable() {
  cy.get(EMPTY_ROW).should("be.visible");
  cy.get('[data-testid="udc-table"] thead tr').should("be.visible");
  cy.get('[data-testid="udc-table"] colgroup > col').then((cols) => {
    cy.get(`${EMPTY_ROW} > td`)
      .should("have.length", 1)
      .and("have.attr", "colspan", String(cols.length));
  });
  // The header's width and the empty row's width are the table's.
  cy.get('[data-testid="udc-table"] thead tr').then((head) => {
    cy.get(EMPTY_ROW).should(($row) => {
      expect($row[0]?.getBoundingClientRect().width).to.be.closeTo(
        head[0]?.getBoundingClientRect().width ?? 0,
        1,
      );
    });
  });
  // The view selects: its checkbox column is one of the `<col>`s the cell spans.
  cy.get('[data-testid="udc-table"] colgroup > col').should("have.length.greaterThan", 3);
}

describe("the host's empty state (0.19.0, J9)", () => {
  it("built-in: under the header, inside the table, with Clear filters after a search", () => {
    open();
    cy.get(SEARCH).type("zz-no-such-company");
    expectEmptyRowSpansTheTable();
    cy.get(`${EMPTY_ROW} [data-testid="table-empty"]`)
      .should("contain.text", "No rows match")
      .find("button")
      .should("have.text", "Clear all filters")
      .click();
    cy.get(SEARCH).should("have.value", "");
    cy.get('[data-testid="udc-table"] tbody tr[data-row-id]').should("have.length.greaterThan", 0);
    cy.get(EMPTY_ROW).should("not.exist");
  });

  it("built-in with the host's filter flagged: the filtered words, no Clear filters", () => {
    open();
    cy.get('[data-testid="host-none"]').click();
    expectEmptyRowSpansTheTable();
    cy.get(`${EMPTY_ROW} [data-testid="table-empty"]`)
      .should("contain.text", "No rows match")
      .find("button")
      .should("not.exist");
  });

  it("emptyState: the host's tile under the header; ctx.filtered after a search; ctx.clear()", () => {
    open("?custom=1");
    cy.get(SEARCH).type("zz-no-such-company");
    expectEmptyRowSpansTheTable();
    cy.get(`${EMPTY_ROW} [data-testid="table-empty"][data-part="empty-state"]`).should("exist");
    cy.get('[data-testid="host-empty"]').should("have.attr", "data-filtered", "true");
    cy.get('[data-testid="host-empty-title"]').should("have.text", "No company fits");
    cy.get('[data-testid="host-empty-text"]').should("contain.text", "start over");
    cy.contains("Clear all filters").should("not.exist");
    cy.screenshot("host-empty-state", { capture: "viewport" });

    cy.get('[data-testid="host-empty-reset"]').click();
    cy.get(SEARCH).should("have.value", "");
    cy.get('[data-testid="udc-table"] tbody tr[data-row-id]').should("have.length.greaterThan", 0);
    cy.get('[data-testid="host-empty"]').should("not.exist");
  });

  it("emptyState with the host's filter flagged: ctx.filtered without any search", () => {
    open("?custom=1");
    cy.get('[data-testid="host-none"]').click();
    expectEmptyRowSpansTheTable();
    cy.get('[data-testid="host-empty"]').should("have.attr", "data-filtered", "true");
    cy.get(SEARCH).should("have.value", "");
    cy.get('[data-testid="host-empty-reset"]').click();
    cy.get('[data-testid="udc-table"] tbody tr[data-row-id]').should("have.length.greaterThan", 0);
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
