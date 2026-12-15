/*
 * 0.19.0, J6 + J8 + J10 (TCKHUCNEMH): the table for a host.
 * J6: `boards` sets `sort_cycle: toggle` (backend/collections/boards/view.yaml), so its headers
 * go asc → desc → asc; `companies` leaves it out and keeps asc → desc → none.
 * J8: the scroller carries `data-part="table-scroll"`, a stable hook a host's CSS can target.
 * J10: `boards.color` is drawn by the example's `copy_token` cell (src/mail/cells.tsx), whose
 * copy trigger is marked `data-row-activate="false"`: a click on it, or Enter on it, copies
 * and neither activates the row (`/activate/boards`, src/App.tsx, counts the activations) nor
 * follows the view's `row_link` to the board's tickets (`/udc/boards`).
 */

const Keys = Cypress.Keyboard.Keys;
const th = (field: string) => cy.get(`[data-testid="th-${field}"]`);
const sortBy = (field: string) => cy.get(`[data-testid="sort-${field}"]`).click();
const firstRow = () => cy.get('[data-testid="row"]').first();
const trigger = () => firstRow().find('[data-testid="copy-token-trigger"]');

function open(path: string) {
  cy.visit(path);
  cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
}

describe("J6: sort_cycle", () => {
  it("toggle: three clicks give asc, desc, asc; aria-sort and the URL follow", () => {
    open("/udc/boards");
    th("order").should("not.have.attr", "aria-sort");
    sortBy("order");
    th("order").should("have.attr", "aria-sort", "ascending");
    cy.location("search").should("contain", "sort=order%3Aasc");
    sortBy("order");
    th("order").should("have.attr", "aria-sort", "descending");
    cy.location("search").should("contain", "sort=order%3Adesc");
    sortBy("order");
    th("order").should("have.attr", "aria-sort", "ascending");
    cy.location("search").should("contain", "sort=order%3Aasc");
    // Another column takes the sort over; the first one is left unsorted, as before.
    sortBy("name");
    th("name").should("have.attr", "aria-sort", "ascending");
    th("order").should("not.have.attr", "aria-sort");
    cy.location("search").should("contain", "sort=name%3Aasc").and("not.contain", "order");
  });

  it("left out: the third click clears the sort, as before", () => {
    open("/udc/companies");
    sortBy("employees");
    th("employees").should("have.attr", "aria-sort", "ascending");
    sortBy("employees");
    th("employees").should("have.attr", "aria-sort", "descending");
    sortBy("employees");
    th("employees").should("not.have.attr", "aria-sort");
    cy.location("search").should("not.contain", "sort=");
  });
});

describe("J8: the scroller's stable hook", () => {
  it('is [data-part="table-scroll"], the box that scrolls; a host rule on it applies', () => {
    open("/udc/companies");
    cy.get('[data-testid="row"]').should("have.length.at.least", 20);
    cy.get('[data-part="table-scroll"]')
      .should("have.length", 1)
      .and("have.attr", "data-testid", "table-scroll")
      .and("have.class", "udc-scroll-thin")
      .and(($el) => {
        const el = $el[0] as HTMLElement;
        expect(el.scrollHeight, "it scrolls the rows").to.be.greaterThan(el.clientHeight);
        expect(el.querySelector('[data-testid="row"]'), "the rows are inside it").to.exist;
      })
      .then(($el) => {
        const el = $el[0] as HTMLElement;
        const win = el.ownerDocument.defaultView as Window;
        expect(win.getComputedStyle(el).overflowY).to.eq("auto");
        // The rule the docs show for a host that hides the vertical scrollbar.
        const style = el.ownerDocument.createElement("style");
        style.textContent = '[data-part="table-scroll"] { scrollbar-width: none; }';
        el.ownerDocument.head.appendChild(style);
        expect(win.getComputedStyle(el).scrollbarWidth).to.eq("none");
        style.remove();
      });
  });
});

describe('J10: a cell\'s own trigger, data-row-activate="false"', () => {
  it("a click and Enter on it do not activate the row; a click elsewhere in the cell does", () => {
    open("/activate/boards");
    cy.get('[data-testid="host-activated"]').should("have.attr", "data-count", "0");
    trigger().should("have.attr", "data-row-activate", "false").click();
    trigger().should("have.attr", "data-copied", "true");
    trigger().focus();
    cy.press(Keys.ENTER);
    cy.get('[data-testid="host-activated"]')
      .should("have.attr", "data-count", "0")
      .and("have.text", "");
    firstRow().should("not.have.attr", "data-active");

    firstRow().find('[data-testid="copy-token-text"]').click();
    cy.get('[data-testid="host-activated"]').should("have.attr", "data-count", "1");
    firstRow()
      .should("have.attr", "data-active", "true")
      .find('[data-testid="cell-name"]')
      .invoke("text")
      .then((name) => cy.get('[data-testid="host-activated"]').should("have.text", name.trim()));
  });

  it("a click and Enter on it do not follow the row_link; a click elsewhere in the cell does", () => {
    open("/udc/boards");
    trigger().click();
    trigger().should("have.attr", "data-copied", "true");
    trigger().focus();
    cy.press(Keys.ENTER);
    cy.location("pathname").should("eq", "/udc/boards");
    firstRow().find('[data-testid="copy-token-text"]').click();
    cy.location("pathname").should("eq", "/udc/tickets");
  });
});
