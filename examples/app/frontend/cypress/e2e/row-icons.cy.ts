import type { Row } from "@jsudc/core";

// The companies' row actions sit in a `hover` bar with icons @jsudc/react does not bundle
// (`lucide:power-off`, `lucide:power`): the frontend registers them through `UdcProvider
// icons` (src/icons.ts), so each is a round icon button in the bar, not an item behind ⋮.

const row = (id: string) => cy.get(`[data-testid="row"][data-row-id="${id}"]`);
const bar = (id: string) => row(id).find('[data-testid="row-actions"]');

/** The first active company as the server has it (default order: id asc, as the table). */
function firstActive() {
  return cy
    .udc("list", {
      collection: "companies",
      filter: { field: "active", op: "eq", value: true },
      page: { limit: 1 },
    })
    .then((res) => res.rows[0] as Row);
}

describe("row actions with the host's icons", () => {
  before(() => cy.reseed());

  it("on hover a registered icon is a button in the bar, and it runs the action", () => {
    cy.intercept("POST", "/udc/mutate_many").as("mutate");
    cy.openCompanies();
    firstActive().then((company) => {
      const id = company.__meta.id;
      row(id).trigger("mouseover");
      bar(id).should("have.attr", "data-display", "hover");
      // Every eligible action has an icon: nothing waits behind a ⋮.
      bar(id).find('[data-testid="row-actions-more"]').should("not.exist");
      bar(id).find('[data-testid="row-action-activate"]').should("not.exist");
      // CSS :hover cannot be faked from a test: the focus shows the bar as the mouse would.
      bar(id)
        .find('[data-testid="row-action-deactivate"]')
        .focus()
        .should("be.visible")
        .and("have.attr", "aria-label", "Deactivate")
        .find("svg.lucide-power-off")
        .should("exist");
      bar(id).find('[data-testid="row-action-deactivate"]').click();
      // A `set` on a source with `mutate_many`: one update by id, the row inactive on the server.
      cy.wait("@mutate");
      cy.udc("read", { collection: "companies", id }).its("row.active").should("eq", false);
      // The `when` now offers the other one, with the other registered icon (disabled while
      // the action still settles).
      bar(id)
        .find('[data-testid="row-action-activate"]')
        .should("not.be.disabled")
        .focus()
        .should("be.visible")
        .find("svg.lucide-power")
        .should("exist");
    });
  });
});
