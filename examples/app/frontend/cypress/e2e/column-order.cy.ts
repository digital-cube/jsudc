/*
 * Q1-Q3 (TCKXH2XP9E): a person's own order of the table's columns. The companies view sets
 * `column_order: {enabled: true, persist: local}`; `/column-order/companies` has a host's menu
 * that drives the order through `useUdcTableColumns()` (move, setOrder, reset). The order is kept
 * in localStorage (`udc:table:order:companies`) and survives a reload; pinned columns keep their
 * place; a hidden column keeps its position. `?control=ids` hands the order to the host
 * (`columnOrder` + `onColumnOrderChange`): nothing is stored. The comments' Table tab orders
 * columns sized by their content (`column_resize.layout: auto`).
 */

const TABLE = '[data-testid="udc-table"]';
const ROWS = `${TABLE} tbody tr[data-row-id]`;
const KEY = "udc:table:order:companies";

/** The companies' unpinned columns in the view's order; `legal_form` starts hidden. */
const VIEW = [
  "mb",
  "legal_form",
  "city",
  "industry",
  "employees",
  "revenue_eur",
  "founded",
  "active",
  "lat",
  "lng",
];
const PINNED = ["pib", "name"];
const without = (ids: string[], ...gone: string[]) => ids.filter((id) => !gone.includes(id));

const at = (testid: string) => cy.get(`[data-testid="${testid}"]`);

function open(url = "/column-order/companies", order?: string[]) {
  cy.visit(url, {
    onBeforeLoad: (win) => {
      if (order) win.localStorage.setItem(KEY, JSON.stringify(order));
    },
  });
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
}

const openMenu = () => at("arrange").find("summary").click();

/** The view's columns among `els`, by `prefix`-ed test id (the row actions' cell left out). */
const drawn = (els: JQuery<HTMLElement>, prefix: string) =>
  [...els]
    .map((el) => el.getAttribute("data-testid")?.slice(prefix.length))
    .filter((id) => id !== "actions");

/** The header's fields, and the first row's cells, both in this order. */
function expectOrder(fields: string[]) {
  cy.get(`${TABLE} thead th[data-testid^="th-"]`).should(($ths) => {
    expect(drawn($ths, "th-")).to.deep.eq(fields);
  });
  cy.get(ROWS)
    .first()
    .find('td[data-testid^="cell-"]')
    .should(($tds) => {
      expect(drawn($tds, "cell-")).to.deep.eq(fields);
    });
}

const stored = () =>
  cy.window().then((win) => JSON.parse(win.localStorage.getItem(KEY) ?? "null") as unknown);

describe("a person's order of the table's columns", () => {
  before(() => cy.reseed());

  it("move: the table follows at once, the order is stored and a reload keeps it; reset removes it", () => {
    open();
    expectOrder([...PINNED, ...without(VIEW, "legal_form")]);
    openMenu();
    // Pinned columns are listed, in their place, and cannot be moved.
    cy.get('[data-testid^="arrange-item-"]').should(($items) => {
      expect([...$items].map((el) => el.getAttribute("data-testid")?.slice(13))).to.deep.eq([
        ...PINNED,
        ...VIEW,
      ]);
    });
    at("arrange-item-name").should("have.attr", "data-pin", "left");
    at("arrange-down-name").should("be.disabled");
    at("arrange-reset").should("be.disabled");

    at("arrange-up-industry").click();
    const moved = without(VIEW, "industry");
    moved.splice(2, 0, "industry");
    expectOrder([...PINNED, ...without(moved, "legal_form")]);
    // The whole order, the hidden column included.
    stored().should("deep.eq", moved);
    cy.screenshot("column-order-moved", { capture: "viewport" });

    cy.reload();
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
    expectOrder([...PINNED, ...without(moved, "legal_form")]);

    openMenu();
    at("arrange-reset").should("be.enabled").click();
    expectOrder([...PINNED, ...without(VIEW, "legal_form")]);
    at("arrange-reset").should("be.disabled");
    stored().should("eq", null);
  });

  it("a hidden column keeps its position; the built-in menu lists the order and resets both", () => {
    open();
    openMenu();
    at("arrange-reverse").click();
    const reversed = [...VIEW].reverse();
    expectOrder([...PINNED, ...without(reversed, "legal_form")]);
    openMenu();

    at("columns-menu").click();
    cy.get('[data-testid^="columns-menu-item-"]').should(($items) => {
      expect([...$items].map((el) => el.getAttribute("data-testid")?.slice(18))).to.deep.eq([
        ...PINNED,
        ...reversed,
      ]);
    });
    const box = (id: string) => at(`columns-menu-item-${id}`).find('[role="checkbox"]');
    box("industry").click();
    expectOrder([...PINNED, ...without(reversed, "legal_form", "industry")]);
    box("industry").click();
    box("legal_form").click();
    expectOrder([...PINNED, ...reversed]);
    at("columns-menu-reset").click();
    expectOrder([...PINNED, ...without(VIEW, "legal_form")]);
    stored().should("eq", null);
  });

  it("an unknown stored id is ignored; a column the order does not name follows its neighbour", () => {
    // The view's columns after `mb` that are not named follow it; the rest is as stored.
    open("/column-order/companies", ["lng", "gone", "active", "name", "mb"]);
    expectOrder([
      ...PINNED,
      "lng",
      "active",
      "lat",
      "mb",
      "city",
      "industry",
      "employees",
      "revenue_eur",
      "founded",
    ]);
  });

  it("the plain view reads the same order", () => {
    open("/udc/companies", ["city", "mb", ...without(VIEW, "city", "mb")]);
    expectOrder([...PINNED, "city", "mb", ...without(VIEW, "city", "mb", "legal_form")]);
  });

  it("controlled: the host's list is drawn, one call per move, nothing stored", () => {
    const start = ["industry", "city", ...without(VIEW, "industry", "city")];
    open(`/column-order/companies?control=${start.join(",")}`);
    expectOrder([...PINNED, ...without(start, "legal_form")]);
    openMenu();
    at("arrange-up-city").click();
    const next = ["city", "industry", ...without(VIEW, "industry", "city")];
    at("order-calls").should("have.text", "1");
    at("order-last").should("have.text", next.join(","));
    // Not until the host passes it back.
    expectOrder([...PINNED, ...without(start, "legal_form")]);
    at("order-apply").click();
    expectOrder([...PINNED, ...without(next, "legal_form")]);
    at("order-calls").should("have.text", "1");
    cy.window().then((win) => expect(win.localStorage.getItem(KEY)).to.eq(null));
  });

  it("Tab in the inline editor goes to the next column as drawn", () => {
    const order = ["industry", "city", ...without(VIEW, "industry", "city")];
    open("/column-order/companies", order);
    cy.get(ROWS).first().find('[data-testid="cell-industry"]').dblclick();
    cy.focused().closest("td").should("have.attr", "data-testid", "cell-industry");
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().closest("td").should("have.attr", "data-testid", "cell-city");
    cy.focused().type("{esc}");
  });

  it("columns sized by their content: each cell keeps its header's place, the pinned one stays", () => {
    // columns_mode all: the fields the view does not list stand by their neighbours in the schema.
    const view = ["parent_id", "order", "author_initials", "body", "score", "created_at"];
    cy.visit("/column-order/comments");
    at("tab-table").click();
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
    openMenu();
    at("arrange-reverse").click();
    expectOrder(["author", ...[...view].reverse()]);
    openMenu();
    cy.get(`${TABLE} thead th[data-col-id]`).then(($ths) => {
      cy.get(ROWS)
        .first()
        .find('td[data-testid^="cell-"]')
        .should(($tds) => {
          for (const [i, th] of [...$ths].entries()) {
            const h = th.getBoundingClientRect();
            const c = $tds[i]?.getBoundingClientRect();
            expect(c?.left).to.be.closeTo(h.left, 1);
            expect(c?.width).to.be.closeTo(h.width, 1);
          }
        });
    });
    // `persist: none`: nothing stored, and a reload brings the view's order back.
    cy.window().then((win) =>
      expect(win.localStorage.getItem("udc:table:order:comments")).to.eq(null),
    );
    cy.reload();
    at("tab-table").click();
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
    expectOrder(["author", ...view]);
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
