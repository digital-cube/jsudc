/*
 * 0.22.0, N6 (TCKJ37NKWT): a page size for pages mode. `/page-size/companies`: 200 rows, the view
 * infinite with `page_size_default: 50`, the host's `pagesPageSize={10}`. Pages shows 10 rows a
 * page, Infinite loads 50, and switching back and forth keeps each, landing on page 1.
 */

// A module, so its names do not clash with another spec's in the Cypress typecheck.
export {};

const ROWS = '[data-testid="row"]';
const COUNT = '[data-testid="row-count"]';
const PAGER = '[data-testid="pager"]';

describe("a page size for pages mode (N6)", () => {
  beforeEach(() => {
    cy.viewport(1200, 900);
    cy.clearLocalStorage();
  });

  it("Pages shows 10 rows, Infinite loads 50, each kept across a switch", () => {
    const seen: { limit: number; offset?: number; cursor?: string }[] = [];
    cy.intercept("POST", "/udc/list", (req) => {
      if (req.body?.collection === "companies" && req.body?.page?.limit !== 1) {
        seen.push(req.body.page);
      }
    });
    cy.visit("/page-size/companies");

    // Infinite, the view's default: one load of 50.
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 50);
    cy.get(COUNT).should("have.text", "Showing 50 of 200");
    cy.get(PAGER).should("not.exist");
    cy.screenshot("page-size-infinite", { capture: "viewport", overwrite: true });

    // Pages: 10 a page, page 1, the pager by 10.
    cy.get('[data-testid="paging-pages"]').click();
    cy.get(ROWS).should("have.length", 10);
    cy.get(COUNT).should("have.text", "Showing 10 of 200");
    cy.get(PAGER).should("contain.text", "1–10 of 200");
    cy.get('[data-testid="pager-status"]').should("have.text", "Page 1 of 20");
    cy.screenshot("page-size-pages", { capture: "viewport", overwrite: true });

    cy.get('[data-testid="pager-next"]').click();
    cy.get(PAGER).should("contain.text", "11–20 of 200");
    cy.location("search").should("contain", "p=2");

    // Back to Infinite: 50 again, no ?p=.
    cy.get('[data-testid="paging-infinite"]').click();
    cy.get(ROWS).should("have.length", 50);
    cy.get(COUNT).should("have.text", "Showing 50 of 200");
    cy.location("search").should("not.contain", "p=");

    // And Pages once more: page 1 of 10 rows, not page 2, not 50 rows.
    cy.get('[data-testid="paging-pages"]').click();
    cy.get(ROWS).should("have.length", 10);
    cy.get(PAGER).should("contain.text", "1–10 of 200");

    // Every page request was 10 rows, every infinite load 50.
    cy.wrap(seen).should((s) => {
      expect(s.length).to.be.greaterThan(0);
      for (const p of s) expect(p.limit).to.eq(p.offset === undefined ? 50 : 10);
    });
  });
});
