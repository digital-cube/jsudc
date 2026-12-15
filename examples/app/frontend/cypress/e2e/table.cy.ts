import type { FilterNode } from "@jsudc/core";
import { decodeParam } from "../support/e2e";

const rows = () => cy.get('[data-testid="row"]');
const totalShown = () => cy.get('[data-testid="row-count"]');

/** The server's total for a filter, straight from `/udc/list`. */
function serverTotal(filter?: FilterNode) {
  return cy
    .udc("list", { collection: "companies", ...(filter ? { filter } : {}), page: { limit: 1 } })
    .then((res) => res.total as number);
}

describe("companies table", () => {
  before(() => cy.reseed());

  it("renders the view's columns with translated headers", () => {
    cy.udc("describe", { collection: "companies" }).then(({ view }) => {
      cy.openCompanies();
      cy.get("thead th[data-testid^='th-']")
        .then(($th) => [...$th].map((th) => th.dataset.testid?.slice(3)))
        .should(
          "deep.equal",
          // J4: a hidden_by_default column (legal_form) is absent until someone shows it.
          view.columns
            .filter((c) => (c as { hidden_by_default?: boolean }).hidden_by_default !== true)
            .map((c) => c.field),
        );
    });
    cy.get('[data-testid="th-name"]').should("have.text", "Name");
    cy.get('[data-testid="th-revenue_eur"]').should("have.text", "Revenue (EUR)");
    cy.get('[data-testid="th-mb"]').should("have.text", "Reg. no.");
    rows().should("have.length", 50);
    totalShown().should("have.attr", "data-total", "200");
  });

  it("sorts by employees: asc, then desc with the maximum first", () => {
    cy.udc("list", {
      collection: "companies",
      sort: [{ field: "employees", dir: "desc" }],
      page: { limit: 1 },
    }).then(({ rows: [top] }) => {
      const max = Number(top?.employees).toLocaleString("en-US");
      cy.openCompanies();
      cy.get('[data-testid="sort-employees"]').click();
      cy.location("search").should("contain", "sort=employees%3Aasc");
      cy.get('[data-testid="th-employees"]').should("have.attr", "aria-sort", "ascending");
      cy.get('[data-testid="sort-employees"]').click();
      cy.location("search").should("contain", "sort=employees%3Adesc");
      cy.get('[data-testid="th-employees"]').should("have.attr", "aria-sort", "descending");
      rows().first().find('[data-testid="cell-employees"]').should("have.text", max);
    });
  });

  it("search narrows the rows and the count matches /udc/list", () => {
    cy.udc("describe", { collection: "companies" }).then(({ view }) => {
      const fields = view.search?.fields ?? [];
      const filter: FilterNode = {
        or: fields.map((field) => ({
          field,
          op: "contains" as const,
          value: "Beograd",
          case_insensitive: true,
        })),
      };
      serverTotal(filter).then((total) => {
        expect(total).to.be.within(1, 199);
        cy.openCompanies();
        cy.get('[data-testid="search-input"]').type("Beograd");
        cy.location("search").should("contain", "q=Beograd");
        totalShown().should("have.attr", "data-total", String(total));
        rows().should("have.length", Math.min(total, 50));
        cy.get('[data-testid="cell-city"]').each(($c) => expect($c.text()).to.eq("Beograd"));
      });
    });
  });

  it("chip active = false filters", () => {
    serverTotal({ field: "active", op: "eq", value: false }).then((total) => {
      cy.openCompanies();
      cy.get('[data-testid="chip-active"]').click();
      cy.get('[data-testid="chip-option-false"]').click();
      cy.location("search").should((s) =>
        expect(decodeParam(s, "cf")).to.deep.eq({ active: { kind: "bool", value: false } }),
      );
      totalShown().should("have.attr", "data-total", String(total));
      cy.get('[data-testid="cell-active"] [data-bool="true"]').should("not.exist");
      cy.get('[data-testid="cell-active"] [data-bool="false"]').should(
        "have.length",
        Math.min(total, 50),
      );
      cy.get('[data-testid="chip-clear-active"]').click();
      totalShown().should("have.attr", "data-total", "200");
    });
  });

  it("filter builder: employees between 100 and 200 is encoded in ?f= and survives a reload", () => {
    const expected: FilterNode = {
      and: [{ field: "employees", op: "between", value: [100, 200] }],
    };
    serverTotal(expected).then((total) => {
      cy.openCompanies();
      cy.get('[data-testid="fb-open"]').click();
      // Since 0.12.0 an empty filter opens as an empty group ("No conditions yet"),
      // not with one blank row: the first condition is added like any other.
      cy.get('[data-testid="fb-panel"]').should("contain.text", "No conditions yet");
      cy.get('[data-testid="fb-row-0"]').should("not.exist");
      cy.get('[data-testid="fb-add"]').click();
      cy.get('[data-testid="fb-field-0"]').click();
      cy.contains('[role="option"]', "Employees").click();
      cy.get('[data-testid="fb-op-0"]').click();
      cy.contains('[role="option"]', "between").click();
      cy.get('[data-testid="fb-value-0"]').type("100");
      cy.get('[data-testid="fb-value2-0"]').type("200");
      cy.get('[data-testid="fb-apply"]').click();

      cy.location("search").should((s) => expect(decodeParam(s, "f")).to.deep.eq(expected));
      totalShown().should("have.attr", "data-total", String(total));

      cy.reload();
      cy.location("search").should((s) => expect(decodeParam(s, "f")).to.deep.eq(expected));
      cy.get('[data-testid="fb-pill-0"]')
        .should("contain.text", "Employees")
        .and("contain.text", "between")
        .and("contain.text", "100 and 200");
      totalShown().should("have.attr", "data-total", String(total));
      cy.get('[data-testid="cell-employees"]').each(($c) => {
        const n = Number($c.text().replace(/,/g, ""));
        expect(n).to.be.within(100, 200);
      });
      cy.get('[data-testid="fb-pill-remove-0"]').click();
      cy.location("search").should("not.contain", "f=");
      totalShown().should("have.attr", "data-total", "200");
    });
  });

  it("pages mode: page 3 in the URL; back to infinite, scrolling loads more", () => {
    cy.openCompanies();
    cy.get('[data-testid="paging-pages"]').click();
    cy.location("search").should("contain", "mode=pages");
    cy.get('[data-testid="pager"]').should("be.visible");
    cy.get('[data-testid="pager-page-3"]').click();
    cy.location("search").should("contain", "p=3");
    cy.get('[data-testid="pager-status"]').should("have.text", "Page 3 of 4");
    cy.get('[data-testid="pager-page-3"]').should("have.attr", "aria-current", "page");
    rows().should("have.length", 50);
    totalShown().should("contain.text", "Showing 50 of 200");

    // The choice is remembered for the collection.
    cy.window().then((w) => expect(w.localStorage.getItem("udc:paging:companies")).to.eq("pages"));
    cy.openCompanies();
    cy.get('[data-testid="pager"]').should("be.visible");

    cy.get('[data-testid="paging-infinite"]').click();
    cy.location("search").should("contain", "mode=infinite").and("not.contain", "p=");
    cy.get('[data-testid="pager"]').should("not.exist");
    rows().should("have.length", 50);
    cy.get('[data-testid="table-scroll"]').scrollTo("bottom");
    rows().should("have.length", 100);
    cy.get('[data-testid="table-scroll"]').scrollTo("bottom");
    rows().should("have.length", 150);
    cy.get('[data-testid="table-scroll"]').scrollTo("bottom");
    rows().should("have.length", 200);
    cy.get('[data-testid="infinite-footer"]').should("contain.text", "All 200 rows loaded");
  });

  it("pages mode: › after scrolling page 1 to its end opens page 2 at its first row", () => {
    // The list for page 2 (offset 50), so its first row is known by id.
    cy.intercept("POST", "/udc/list", (req) => {
      if (req.body?.page?.offset === 50) req.alias = "page2";
    });
    cy.openCompanies("?mode=pages");
    cy.get('[data-testid="pager-status"]').should("have.text", "Page 1 of 4");
    rows().should("have.length", 50);
    cy.get('[data-testid="table-scroll"]').scrollTo("bottom");
    cy.get('[data-testid="table-scroll"]').its("0.scrollTop").should("be.greaterThan", 0);

    cy.get('[data-testid="pager-next"]').click();
    cy.get('[data-testid="pager-status"]').should("have.text", "Page 2 of 4");
    cy.wait("@page2")
      .its("response.body.payload.rows.0.__meta.id")
      .then((firstId: string) => {
        cy.get('[data-testid="table-scroll"]').its("0.scrollTop").should("eq", 0);
        rows().first().should("have.attr", "data-row-id", firstId);
        cy.get('[data-testid="table-scroll"]').then(($scroll) => {
          const box = ($scroll[0] as HTMLElement).getBoundingClientRect();
          cy.get(`[data-testid="row"][data-row-id="${firstId}"]`).should(($row) => {
            const r = ($row[0] as HTMLElement).getBoundingClientRect();
            expect(r.top, "first row's top inside the table").to.be.at.least(box.top);
            expect(r.bottom, "first row's bottom inside the table").to.be.at.most(box.bottom);
          });
        });
      });
  });

  it("locale switch to sr changes the headers and persists", () => {
    cy.openCompanies();
    cy.get('[data-testid="locale-sr"]').click();
    cy.get('[data-testid="th-name"]').should("have.text", "Naziv");
    cy.get('[data-testid="th-city"]').should("have.text", "Grad");
    cy.get('[data-testid="th-revenue_eur"]').should("have.text", "Prihod (EUR)");
    cy.get('[data-testid="row-count"]').should("contain.text", "Prikazano");
    cy.reload();
    cy.get('[data-testid="th-name"]').should("have.text", "Naziv");
    cy.get('[data-testid="locale-en"]').click();
    cy.get('[data-testid="th-name"]').should("have.text", "Name");
  });

  it("the locale switch offers German and Italian, and the library's chrome follows", () => {
    cy.openCompanies();
    cy.get("html").should("have.attr", "lang", "en-US");
    cy.get('[data-testid="locale-de"]').click();
    cy.get("html").should("have.attr", "lang", "de-DE");
    cy.get('[data-testid="row-count"]').should("contain.text", "angezeigt");
    cy.get('[data-testid="search-input"]').should("have.attr", "aria-label", "Unternehmen suchen");
    cy.get('[data-testid="locale-it"]').click();
    cy.get("html").should("have.attr", "lang", "it-IT");
    cy.get('[data-testid="row-count"]').should("contain.text", "mostrati");
    cy.get('[data-testid="search-input"]').should("have.attr", "aria-label", "Cerca aziende");
    cy.get('[data-testid="locale-en"]').click();
    cy.get('[data-testid="row-count"]').should("contain.text", "Showing");
  });

  it("dark mode toggle persists", () => {
    cy.openCompanies();
    cy.get("html").should("not.have.class", "dark");
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get("html").should("have.class", "dark");
    cy.reload();
    cy.get("html").should("have.class", "dark");
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get("html").should("not.have.class", "dark");
  });

  it("/ redirects to the first collection", () => {
    cy.udc("collections", {}).then(({ collections }) => {
      const first = collections[0]?.name as string;
      cy.visit("/");
      cy.location("pathname").should("eq", `/udc/${first}`);
      cy.get(`[data-testid="nav-${first}"]`).should("have.attr", "aria-current", "page");
    });
  });
});
