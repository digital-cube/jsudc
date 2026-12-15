/*
 * 0.19.0, J1-J3 (TCKYRKU2E3): the data view's toolbar for a host. `/host-toolbar/companies`
 * (src/hostToolbar.tsx) titles the page "Companies (N)" from `onCount`, puts an "Active only"
 * switch of the host's right after the search (`toolbarAfterSearch`), takes the search's
 * debounce from `?debounce=` and draws no toolbar with `?toolbar=off`. The seed has 200
 * companies, 174 of them active.
 */

const TITLE = '[data-testid="host-title"]';
const SEARCH = '[data-testid="search-input"]';

/** The one element `selector` finds in the app's document (the test fails when there is none). */
function one(selector: string): HTMLElement {
  const el = Cypress.$(selector).get(0);
  if (!el) throw new Error(`no ${selector}`);
  return el;
}

function open(query = "") {
  cy.visit(`/host-toolbar/companies${query}`);
  cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
}

/** The `"value":"…"` texts the list requests searched for, in the order they went out. */
function recordSearches(): string[] {
  const texts: string[] = [];
  cy.intercept("POST", "**/udc/list", (req) => {
    const m = /"op":"contains","value":"([^"]*)"/.exec(JSON.stringify(req.body));
    if (m?.[1] !== undefined && texts.at(-1) !== m[1]) texts.push(m[1]);
  });
  return texts;
}

describe("the toolbar for a host (0.19.0)", () => {
  it("J1: the host's title counts with the toolbar, and follows a search and its own filter", () => {
    open("?debounce=0");
    cy.get(TITLE).should("have.text", "Companies (200)");
    cy.get('[data-testid="row-count"]').should("have.attr", "data-total", "200");

    cy.get(SEARCH).type("Beograd");
    cy.get('[data-testid="row-count"]')
      .should("have.attr", "data-total")
      .and("not.eq", "200")
      .then((total) => cy.get(TITLE).should("have.text", `Companies (${total})`));

    cy.get(SEARCH).clear();
    cy.get(TITLE).should("have.text", "Companies (200)");
    cy.get('[data-testid="host-active-only"] input').check();
    cy.get(TITLE).should("have.text", "Companies (174)");
    cy.get('[data-testid="row-count"]').should("have.attr", "data-total", "174");
  });

  it("J1: with chrome.toolbar: false the title still counts, after a search and a host filter", () => {
    open("?toolbar=off");
    cy.get('[data-testid="toolbar"]').should("not.exist");
    cy.get('[data-testid="row-count"]').should("not.exist");
    cy.get(TITLE).should("have.text", "Companies (200)");
    // One call per settled count: the first page, nothing more while it stays.
    cy.get('[data-testid="host-count-calls"]').should("have.text", "1");

    cy.get('[data-testid="host-active-outside"]').click();
    cy.get(TITLE).should("have.text", "Companies (174)");
    cy.get('[data-testid="host-count-calls"]').should("have.text", "2");

    // The search comes from the URL here (no box): `?q=` still applies with the toolbar off.
    open("?toolbar=off&q=Beograd");
    cy.get(TITLE)
      .invoke("text")
      .should("match", /^Companies \((\d+)\)$/)
      .and("not.eq", "Companies (200)");
  });

  it("J2: toolbarAfterSearch stands between the search and the chips, with stable data-parts", () => {
    open();
    cy.get('[data-testid="toolbar"]').should("have.attr", "data-part", "toolbar");
    cy.get('[data-part="toolbar-search"]')
      .should("contain.html", 'data-testid="search-input"')
      .next()
      .should("have.attr", "data-testid", "toolbar-after-search")
      .and("have.attr", "data-part", "toolbar-after-search")
      .and("contain.text", "Active only")
      .next()
      .should("have.attr", "data-part", "toolbar-filters");
    cy.get('[data-part="toolbar-info"]').find('[data-testid="row-count"]').should("exist");

    // On the left of the chips, on the search's line, at 1440 px.
    cy.get('[data-testid="toolbar-after-search"]').then(($slot) => {
      const slot = ($slot.get(0) as HTMLElement).getBoundingClientRect();
      const search = one('[data-part="toolbar-search"]').getBoundingClientRect();
      const filters = one('[data-part="toolbar-filters"]').getBoundingClientRect();
      expect(slot.left, "after the search").to.be.gte(search.right);
      expect(filters.left, "before the chips").to.be.gte(slot.right);
      expect(Math.abs(slot.top + slot.height / 2 - (search.top + search.height / 2))).to.be.lt(4);
    });

    // The plain route has no slot: the 0.18.0 toolbar, plus the data-parts.
    cy.visit("/udc/companies");
    cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
    cy.get('[data-testid="toolbar-after-search"]').should("not.exist");
    cy.get('[data-part="toolbar-search"]')
      .next()
      .should("have.attr", "data-part", "toolbar-filters");
  });

  it("J2: a host rule on [data-part=toolbar-search] takes effect (its own line under 640 px)", () => {
    cy.viewport(560, 900);
    open();
    cy.get('[data-testid="toolbar"]').then(($bar) => {
      const bar = $bar.get(0) as HTMLElement;
      const cs = getComputedStyle(bar);
      const inner =
        bar.clientWidth - Number.parseFloat(cs.paddingLeft) - Number.parseFloat(cs.paddingRight);
      const search = one('[data-part="toolbar-search"]');
      expect(getComputedStyle(search).flexBasis).to.eq("100%");
      expect(search.getBoundingClientRect().width, "the whole row").to.be.closeTo(inner, 1);
      const slot = one('[data-part="toolbar-after-search"]');
      expect(slot.getBoundingClientRect().top, "the slot wraps under it").to.be.gte(
        search.getBoundingClientRect().bottom,
      );
    });
    // At 1440 px the rule does not apply: the search keeps its 18rem.
    cy.viewport(1440, 900);
    cy.get('[data-part="toolbar-search"]').should(($s) => {
      expect(($s.get(0) as HTMLElement).getBoundingClientRect().width).to.be.closeTo(288, 1);
    });
  });

  it("J3: searchDebounceMs={0} searches on every keystroke; left out, the 300 ms stay", () => {
    const q = () => cy.location("search").then((search) => new URLSearchParams(search).get("q"));
    // No wait: each keystroke is the view's search at once (`?q=` follows within 100 ms, which
    // a 300 ms debounce could not), and the first one already goes out as a list request.
    const eager = recordSearches();
    open("?debounce=0");
    for (const text of ["B", "Be", "Beo"]) {
      cy.get(SEARCH).type(text.at(-1) as string);
      cy.location("search", { timeout: 100 }).should("contain", `q=${text}`);
    }
    cy.get('[data-testid="row-count"]').should("not.have.attr", "data-total", "200");
    cy.wrap(eager).should("include", "B").and("include", "Beo");

    // Left out: nothing while typing, then the whole word once, 300 ms after the last key.
    const lazy = recordSearches();
    open();
    cy.get(SEARCH).type("Beo", { delay: 60 });
    q().should("eq", null);
    cy.location("search").should("contain", "q=Beo");
    cy.get('[data-testid="row-count"]').should("not.have.attr", "data-total", "200");
    cy.wrap(lazy).should("deep.equal", ["Beo"]);
  });

  it("J3: the search input is named by the collection's SEARCH_LABEL", () => {
    open();
    cy.get(SEARCH).should("have.attr", "aria-label", "Search companies");
  });
});
