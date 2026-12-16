/*
 * 0.19.0, J4 (TCKUDJ6R9T): hiding and showing the table's columns at run time. The companies
 * view sets `column_visibility: {enabled: true, persist: local}`; `name` says `hideable: false`
 * and `legal_form` `hidden_by_default: true`. The "Table columns" menu stands in the toolbar's
 * right-hand group; the choice is kept in localStorage (`udc:table:hidden:companies`) and
 * survives a reload. "Reset to default" (L9, TCKKMJCFD2) removes it. With columns hidden the table still resizes, keeps its header stuck, windows
 * its rows and scrolls sideways.
 */

const TABLE = '[data-testid="udc-table"]';
const ROWS = `${TABLE} tbody tr[data-row-id]`;
const PANEL = '[data-testid="columns-menu-panel"]';

function open() {
  cy.visit("/udc/companies");
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
}

const th = (field: string) => cy.get(`${TABLE} [data-testid="th-${field}"]`);
const item = (id: string) => cy.get(`${PANEL} [data-testid="columns-menu-item-${id}"]`);
const box = (id: string) => item(id).find('[role="checkbox"]');

function openMenu() {
  cy.get('[data-part="toolbar-info"] [data-testid="columns-menu"]').click();
  cy.get(PANEL).should("be.visible");
}

/** The headers' fields, in the order the table draws them. */
function expectHeaders(check: (fields: string[]) => void) {
  cy.get(`${TABLE} thead th[data-testid^="th-"]`).should(($ths) => {
    const fields = [...$ths]
      .map((el) => el.getAttribute("data-testid")?.slice(3) ?? "")
      .filter((f) => f !== "select" && f !== "actions");
    check(fields);
  });
}

describe("table columns hidden at run time", () => {
  before(() => cy.reseed());

  it("lists the columns in order; unticking hides at once, the menu stays open, a reload keeps it", () => {
    open();
    // hidden_by_default: absent on a first visit.
    th("legal_form").should("not.exist");
    th("industry").should("exist");
    openMenu();
    cy.get(`${PANEL} [data-testid^="columns-menu-item-"]`).should(($items) => {
      expect([...$items].map((el) => el.getAttribute("data-testid")?.slice(18))).to.deep.eq([
        "pib",
        "name",
        "mb",
        "legal_form",
        "city",
        "industry",
        "employees",
        "revenue_eur",
        "founded",
        "active",
        // columns_mode all: the schema's fields the view does not list, after its own.
        "lat",
        "lng",
      ]);
    });
    item("legal_form").should("contain.text", "Legal form");
    box("legal_form").should("have.attr", "aria-checked", "false");

    box("industry").click();
    th("industry").should("not.exist");
    cy.get(`${TABLE} [data-testid="cell-industry"]`).should("not.exist");
    // Still open, and the count of hidden columns on the button.
    cy.get(PANEL).should("be.visible");
    box("industry").should("have.attr", "aria-checked", "false");
    cy.get('[data-testid="columns-menu-count"]').should("have.text", "2");
    cy.screenshot("columns-menu-open", { capture: "viewport" });
    // Each row has one cell fewer: the header's and a row's cell counts agree.
    cy.get(`${TABLE} thead tr > th`).then(($ths) => {
      cy.get(ROWS).first().children("td").should("have.length", $ths.length);
    });

    cy.window().then((win) =>
      expect(JSON.parse(win.localStorage.getItem("udc:table:hidden:companies") ?? "{}")).to.deep.eq(
        { industry: true },
      ),
    );
    cy.reload();
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
    th("industry").should("not.exist");
    th("legal_form").should("not.exist");
    th("city").should("exist");
  });

  it("a hidden_by_default column ticked is present; Show every column shows them all", () => {
    open();
    openMenu();
    box("legal_form").click();
    th("legal_form").should("exist");
    expectHeaders((fields) => expect(fields.indexOf("legal_form")).to.eq(fields.indexOf("mb") + 1));
    box("city").click();
    box("employees").click();
    th("city").should("not.exist");
    th("employees").should("not.exist");

    cy.get('[data-testid="columns-menu-show-all"]').click();
    expectHeaders((fields) =>
      expect(fields).to.include.members([
        "pib",
        "name",
        "mb",
        "legal_form",
        "city",
        "industry",
        "employees",
        "revenue_eur",
        "founded",
        "active",
      ]),
    );
    cy.get(PANEL).should("be.visible");
    cy.get('[data-testid="columns-menu-show-all"]').should("be.disabled");
    // Shown stays shown after a reload: the stored choice wins over hidden_by_default.
    cy.reload();
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
    th("legal_form").should("exist");
  });

  it("Reset to default brings the first-visit set back, and a reload keeps it (L9)", () => {
    open();
    openMenu();
    cy.get('[data-testid="columns-menu-reset"]')
      .should("have.text", "Reset to default")
      .and("be.disabled");
    // After Show every column, in the menu's footer.
    cy.get('[data-testid="columns-menu-show-all"]')
      .next()
      .should("have.attr", "data-testid", "columns-menu-reset");
    box("industry").click();
    box("legal_form").click();
    th("industry").should("not.exist");
    th("legal_form").should("exist");

    cy.get('[data-testid="columns-menu-reset"]').should("be.enabled").click();
    th("industry").should("exist");
    th("legal_form").should("not.exist");
    cy.get('[data-testid="columns-menu-count"]').should("have.text", "1");
    cy.get('[data-testid="columns-menu-reset"]').should("be.disabled");
    // The stored choice is removed, not overwritten with the defaults.
    cy.window().then((win) =>
      expect(win.localStorage.getItem("udc:table:hidden:companies")).to.eq(null),
    );
    cy.screenshot("columns-menu-reset", { capture: "viewport" });

    cy.reload();
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
    th("industry").should("exist");
    th("legal_form").should("not.exist");
  });

  it("a non-hideable column cannot be hidden", () => {
    open();
    openMenu();
    item("name").should("have.attr", "data-hideable", "false");
    box("name").should("be.disabled").and("have.attr", "aria-checked", "true");
    box("name").click({ force: true });
    th("name").should("exist");
  });

  it("a host toolbar outside the view draws the menu; resize, sticky header, windowing, sideways scroll", () => {
    // /host-columns/companies: no toolbar of the view's own; the host's bar draws the menu from
    // `onTableColumns`, and the rows are always windowed.
    cy.visit("/host-columns/companies");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
    cy.get('[data-testid="toolbar"]').should("not.exist");
    cy.get('[data-testid="host-columns-bar"] [data-testid="columns-menu"]').click();
    cy.get(PANEL).should("be.visible");
    box("industry").click();
    box("revenue_eur").click();
    th("industry").should("not.exist");
    th("revenue_eur").should("not.exist");
    // The trigger closes it again.
    cy.get('[data-testid="host-columns-bar"] [data-testid="columns-menu"]').click();
    cy.get(PANEL).should("not.exist");

    // Resize: the keyboard on the city column's handle widens it.
    th("city").then(($th) => {
      const before = Math.round($th[0]?.getBoundingClientRect().width ?? 0);
      cy.get('[data-testid="col-resize-city"]').focus();
      cy.press(Cypress.Keyboard.Keys.RIGHT);
      cy.press(Cypress.Keyboard.Keys.RIGHT);
      th("city").should(($after) => {
        expect(Math.round($after[0]?.getBoundingClientRect().width ?? 0)).to.be.greaterThan(before);
      });
    });

    // Windowing: spacer rows stand for the rows off screen, one cell over the visible columns.
    cy.get('[data-testid="row-spacer"]', { timeout: 15_000 }).should("exist");
    cy.get(`${TABLE} thead tr > th`).then(($ths) => {
      cy.get('[data-testid="row-spacer"] > td')
        .first()
        .should("have.attr", "colspan", String($ths.length));
      cy.get(ROWS).first().children("td").should("have.length", $ths.length);
    });

    // The sticky header: scrolled down, the header stays at the top of the scroller.
    cy.get('[data-testid="table-scroll"]').then(($s) => {
      const el = $s[0] as HTMLElement;
      el.scrollTop = 2000;
      const top = el.getBoundingClientRect().top;
      cy.wrap(el).should(() => expect(el.scrollTop).to.be.greaterThan(0));
      cy.get(`${TABLE} thead`).should(($head) => {
        expect($head[0]?.getBoundingClientRect().top).to.be.closeTo(top, 1);
      });
    });

    // The sideways scroll: still wider than its pane; the pinned name stays put.
    cy.get('[data-testid="table-scroll"]').then(($s) => {
      const el = $s[0] as HTMLElement;
      expect(el.scrollWidth).to.be.greaterThan(el.clientWidth);
      const nameLeft = Math.round(
        el.querySelector('[data-testid="th-name"]')?.getBoundingClientRect().left ?? 0,
      );
      el.scrollLeft = el.scrollWidth;
      cy.wrap(el).should(() => {
        expect(el.scrollLeft).to.be.greaterThan(0);
        const now = el.querySelector('[data-testid="th-name"]')?.getBoundingClientRect().left ?? 0;
        expect(Math.round(now)).to.be.closeTo(nameLeft, 1);
      });
    });
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
