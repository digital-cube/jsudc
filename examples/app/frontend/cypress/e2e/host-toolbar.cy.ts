/*
 * 0.19.0, J1-J3 (TCKYRKU2E3): the data view's toolbar for a host. `/host-toolbar/companies`
 * (src/hostToolbar.tsx) titles the page "Companies (N)" from `onCount`, puts an "Active only"
 * switch of the host's right after the search (`toolbarAfterSearch`), takes the search's
 * debounce from `?debounce=` and draws no toolbar with `?toolbar=off`. The seed has 200
 * companies, 174 of them active.
 *
 * L6 + L7 (TCKWW9RCHX): an "Overview" button before the columns menu and the paging toggle
 * (`toolbarBeforePaging`), and "N of M rows match" while a search is on (`countUnfiltered`).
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
    // The app's clock is frozen while typing (`cy.clock`): a debounce is a `setTimeout`, so it
    // cannot fire until `cy.tick`. What reaches the URL with the clock stopped went up without a
    // timer; and the 300 ms are measured on that clock, not on the runner's, so a slow CI runner
    // cannot make either half pass or fail by itself (a 100 ms `cy.location` timeout did).
    // `cy.tick(1000)` at the end of each half runs what the frozen clock held (React Query's
    // notifications are a `setTimeout(0)` too) before the clock goes back to normal.
    const eager = recordSearches();
    open("?debounce=0");
    cy.clock();
    // Each key: its text in the URL at once, and, 50 ms of the app's clock later (150 ms in all,
    // under the 300 a debounce would need), its own list request.
    for (const text of ["B", "Be", "Beo"]) {
      cy.get(SEARCH).type(text.at(-1) as string);
      cy.location("search").should("contain", `q=${text}`);
      cy.tick(50);
      cy.wrap(eager).should("include", text);
    }
    cy.tick(1000);
    cy.clock().then((clock) => clock.restore());
    cy.get('[data-testid="row-count"]').should("not.have.attr", "data-total", "200");

    // Left out: nothing while typing nor 299 ms (of the app's clock) after the last key, then the
    // whole word, once.
    const lazy = recordSearches();
    open();
    cy.clock();
    cy.get(SEARCH).type("Beo", { delay: 60 });
    q().should("eq", null);
    cy.tick(299);
    q().should("eq", null);
    cy.tick(1000);
    cy.location("search").should("contain", "q=Beo");
    cy.clock().then((clock) => clock.restore());
    cy.get('[data-testid="row-count"]').should("not.have.attr", "data-total", "200");
    cy.wrap(lazy).should("deep.equal", ["Beo"]);
  });

  it("J3: the search input is named by the collection's SEARCH_LABEL", () => {
    open();
    cy.get(SEARCH).should("have.attr", "aria-label", "Search companies");
  });

  it("L6: toolbarBeforePaging stands after the count, before the columns menu", () => {
    open();
    cy.get('[data-part="toolbar-info"]').within(() => {
      cy.get('[data-testid="toolbar-before-paging"]')
        .should("have.attr", "data-part", "toolbar-before-paging")
        .and("contain.text", "Overview")
        .prev()
        .should("have.attr", "data-testid", "row-count");
      cy.get('[data-testid="toolbar-before-paging"]')
        .next()
        .should("have.attr", "data-part", "columns-menu");
    });
    // The paging toggle stands above the view (its default placement): the slot is still drawn.
    cy.get('[data-testid="paging-toggle"]').should("be.visible");
    cy.get('[data-testid="toolbar"]').find('[data-testid="paging-toggle"]').should("not.exist");
    // On one line, left to right: the count, the button, the menu.
    cy.get('[data-testid="host-overview"]').then(($b) => {
      const button = ($b.get(0) as HTMLElement).getBoundingClientRect();
      const count = one('[data-testid="row-count"]').getBoundingClientRect();
      const menu = one('[data-testid="columns-menu"]').getBoundingClientRect();
      expect(button.left, "after the count").to.be.gte(count.right);
      expect(menu.left, "before the columns menu").to.be.gte(button.right);
      expect(Math.abs(button.top + button.height / 2 - (menu.top + menu.height / 2))).to.be.lt(4);
    });
    cy.get('[data-testid="host-overview"]').click();
    cy.get('[data-testid="host-overview"]').should("have.attr", "data-opened", "1");
  });

  it("L7: with a search on the count reads N of M rows match; cleared, the plain count", () => {
    const counts: unknown[] = [];
    cy.intercept("POST", "**/udc/list", (req) => {
      const body = req.body as { page?: { limit?: number } };
      if (body.page?.limit === 1) counts.push(req.body);
    });
    open("?debounce=0");
    cy.get('[data-testid="row-count"]').should("have.text", "Showing 50 of 200");
    cy.wrap(counts).should("have.length", 0);

    cy.get(SEARCH).type("Beograd");
    cy.get('[data-testid="row-count"]')
      .should("have.attr", "data-total")
      .and("not.eq", "200")
      .then((total) =>
        cy.get('[data-testid="row-count"]').should("have.text", `${total} of 200 rows match`),
      );
    // One count-only list, without the search.
    cy.wrap(counts).should("have.length", 1);
    cy.wrap(counts).its(0).should("not.have.property", "filter");

    // The host's own filter is kept in the unfiltered count: "of 174".
    cy.get('[data-testid="host-active-only"] input').check();
    cy.get('[data-testid="row-count"]').should("contain.text", "of 174 rows match");
    cy.wrap(counts).its(1).its("filter").should("deep.equal", {
      field: "active",
      op: "eq",
      value: true,
    });

    cy.get(SEARCH).clear();
    cy.get('[data-testid="row-count"]').should("have.text", "Showing 50 of 174");
  });
});
