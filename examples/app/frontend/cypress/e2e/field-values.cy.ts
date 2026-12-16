/*
 * L8 (TCK2DKK25M): the values found in a column. `/host-toolbar/companies` (src/hostToolbar.tsx)
 * has an "Industry" chip of the host's fed by `useUdcFieldValues`: one `distinct` request to the
 * server, "Any industry" plus every industry found with its count, under the host's "Active
 * only". The seed has 200 companies in 15 industries; 174 of them are active.
 */

const CHIP = '[data-testid="host-industry"]';
const TOTAL = '[data-testid="row-count"]';

interface Option {
  value: string;
  count: number;
}

/** The chip's options after "Any industry": value and count. */
function options(): Cypress.Chainable<Option[]> {
  return cy.get(`${CHIP} option`).then(($opts) =>
    $opts
      .toArray()
      .slice(1)
      .map((o) => ({
        value: (o as HTMLOptionElement).value,
        count: Number(o.getAttribute("data-count")),
      })),
  );
}

function open() {
  cy.visit("/host-toolbar/companies");
  cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
}

describe("the values found in a column (L8, useUdcFieldValues)", () => {
  it("lists Any + every industry, sorted, with counts that add up, from one distinct call", () => {
    const bodies: unknown[] = [];
    cy.intercept("POST", "**/udc/distinct", (req) => {
      bodies.push(req.body);
    }).as("distinct");
    open();
    cy.wait("@distinct");
    cy.get(`${CHIP} option`).first().should("have.text", "Any industry");
    cy.get(`${CHIP} option`).should("have.length", 16);
    options().then((opts) => {
      const names = opts.map((o) => o.value);
      expect(names).to.deep.equal(
        [...names].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())),
      );
      expect(names[0]).to.equal("Energetika");
      expect(names.at(-1)).to.equal("Zdravstvo");
      expect(opts.reduce((n, o) => n + o.count, 0)).to.equal(200);
      expect(bodies).to.deep.equal([{ collection: "companies", field: "industry", counts: true }]);
    });
  });

  it("filters the view by the picked value: the total is that value's count", () => {
    open();
    cy.get(`${CHIP} option`).should("have.length", 16);
    options().then((opts) => {
      const pick = opts.find((o) => o.value === "Telekomunikacije");
      expect(pick, "Telekomunikacije is listed").to.exist;
      cy.get(CHIP).select("Telekomunikacije");
      cy.get(TOTAL).should("have.attr", "data-total", String(pick?.count));
      cy.get('[data-testid="udc-table"]').should("contain.text", "Telekomunikacije");
      cy.get(CHIP).select("Any industry");
      cy.get(TOTAL).should("have.attr", "data-total", "200");
    });
  });

  it("follows the host's own filter: under Active only the counts add up to 174", () => {
    cy.intercept("POST", "**/udc/distinct").as("distinct");
    open();
    cy.wait("@distinct");
    cy.get('[data-testid="host-active-only"] input').check();
    cy.wait("@distinct")
      .its("request.body.filter")
      .should("deep.equal", { field: "active", op: "eq", value: true });
    cy.get(TOTAL).should("have.attr", "data-total", "174");
    cy.get(CHIP).should("not.have.attr", "data-loading");
    // Retried until the new answer replaced the one kept while it loaded.
    cy.get(`${CHIP} option`).should(($opts) => {
      const sum = $opts
        .toArray()
        .slice(1)
        .reduce((n, o) => n + Number(o.getAttribute("data-count")), 0);
      expect(sum).to.equal(174);
    });
  });
});
