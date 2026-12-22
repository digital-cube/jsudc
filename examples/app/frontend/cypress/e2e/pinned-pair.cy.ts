/*
 * Q6 (b), TCK23EY97D: of two adjacent pinned columns (`companies`: `pib`, `name`) the second
 * stands at the first one's right edge as drawn: sized by content, dragged wider, after a reload
 * with the kept widths, and when the content's width changes later, with a render of the table (a
 * page of wider rows) or without one (a token set at run time; a late web font is the same).
 */
import {
  drag,
  eachScreen,
  expectAdjacent,
  expectAtLeft,
  expectShadow,
  layout,
  open,
  PANE,
  pinnedHooks,
  ROWS,
  scrollTo,
  TABLE,
  th,
} from "../support/pinned";

const width = ($th: JQuery<HTMLElement>) => ($th[0] as HTMLElement).getBoundingClientRect().width;

describe("two adjacent pinned columns in a content-sized table (Q6 b)", () => {
  pinnedHooks();

  eachScreen(({ w, h, dark, on }) => {
    for (const select of [false, true]) {
      const query = select ? "?select=1" : "";
      const edge = select ? 40 : 0;
      const where = `${on}${select ? ", checkboxes" : ""}`;

      it(`the second follows the first, dragged and reloaded: ${where}`, () => {
        cy.viewport(w, h);
        open(`companies${query}`, dark);
        layout("auto");
        scrollTo(150, 0);
        expectAtLeft("pib", edge);
        expectAdjacent("pib", "name");
        expectShadow("name", true);
        th("pib").then(($th) => {
          const before = width($th);
          drag("pib", 60);
          layout("fixed");
          expectAtLeft("pib", edge);
          expectAdjacent("pib", "name");
          cy.reload();
          cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 10);
          layout("fixed");
          scrollTo(150, 0);
          th("pib").should(($now) => expect(width($now)).to.be.closeTo(before + 60, 1));
        });
        expectAtLeft("pib", edge);
        expectAdjacent("pib", "name");
      });

      it(`the second follows a width that changed without a render: ${where}`, () => {
        cy.viewport(w, h);
        open(`companies${query}`, dark);
        layout("auto");
        scrollTo(150, 0);
        expectAdjacent("pib", "name");
        th("pib").then(($th) => {
          const before = width($th);
          cy.document().then((d) =>
            d.documentElement.style.setProperty("--udc-table-cell-px", "2.5rem"),
          );
          th("pib").should(($now) => expect(width($now)).to.be.greaterThan(before + 10));
        });
        expectAdjacent("pib", "name");
        cy.document().then((d) => d.documentElement.style.removeProperty("--udc-table-cell-px"));
        expectAdjacent("pib", "name");
      });
    }
  });

  it("the second follows the first when a page of wider rows arrives", () => {
    cy.viewport(1440, 900);
    // Every page after the first (its request carries a cursor) has long registration numbers.
    cy.intercept("POST", "**/udc/list", (req) => {
      if (!JSON.stringify(req.body).includes('"cursor":"')) return;
      req.continue((res) => {
        const text = typeof res.body === "string" ? res.body : JSON.stringify(res.body);
        res.body = JSON.parse(text.replace(/"pib":"(\d+)"/g, '"pib":"$1-$1-$1"'));
      });
    });
    open("companies");
    layout("auto");
    scrollTo(150, 0);
    expectAdjacent("pib", "name");
    cy.get(PANE).scrollTo(150, 100_000, { ensureScrollable: false });
    cy.get(`${TABLE} tbody`).contains('[data-testid="cell-pib"]', /^\d+-\d+-\d+$/);
    th("pib").should(($th) => expect(width($th)).to.be.greaterThan(150));
    expectAdjacent("pib", "name");
  });
});
