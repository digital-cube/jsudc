import type { FilterNode } from "@jsudc/core";

/*
 * J1: `/layout/:collection` mounts the view with
 * `chrome={{ toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" }}` —
 * the toolbar a row of its own on the page, the bordered frame under it holding only the
 * renderer, the pages / infinite toggle in the toolbar, filter pills between the two.
 */

/** `?f=` as the data view writes it: base64url of the tree's JSON. */
function fParam(tree: FilterNode): string {
  const bin = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(tree)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const box = (testId: string) =>
  cy
    .get(`[data-testid="${testId}"]`)
    .then(($el) => ($el[0] as HTMLElement).getBoundingClientRect());

/** The toolbar, then the frame: siblings, the frame starting below the toolbar, the gap 8 px. */
function toolbarBeforeFrame() {
  cy.get('[data-testid="data-view"] > [data-testid="toolbar"]').should("be.visible");
  cy.get('[data-testid="data-view-frame"] [data-testid="toolbar"]').should("not.exist");
  // No border, background or bottom line of its own.
  cy.get('[data-testid="toolbar"]').should(($t) => {
    const s = getComputedStyle($t[0] as HTMLElement);
    expect(s.borderBottomWidth).to.eq("0px");
    expect(s.borderTopWidth).to.eq("0px");
    expect(s.backgroundColor).to.eq("rgba(0, 0, 0, 0)");
  });
  box("toolbar").then((t) =>
    box("data-view-frame").then((f) => {
      expect(f.top).to.be.at.least(t.bottom);
      expect(f.top - t.bottom).to.be.closeTo(8, 0.5);
      // The same side inset as the frame.
      expect(t.left).to.be.closeTo(f.left, 0.5);
      expect(t.right).to.be.closeTo(f.right, 0.5);
    }),
  );
}

/** Pills between the toolbar and the frame, outside the frame's border. */
function pillsBetween() {
  cy.get('[data-testid="data-view"] > [data-testid="filter-pills"]').should("be.visible");
  cy.get('[data-testid="data-view-frame"] [data-testid="filter-pills"]').should("not.exist");
  cy.get('[data-testid="toolbar"]').next().should("have.attr", "data-testid", "filter-pills");
  cy.get('[data-testid="filter-pills"]')
    .next()
    .should("have.attr", "data-testid", "data-view-frame");
  box("toolbar").then((t) =>
    box("filter-pills").then((p) =>
      box("data-view-frame").then((f) => {
        expect(p.top).to.be.at.least(t.bottom);
        expect(f.top).to.be.at.least(p.bottom);
      }),
    ),
  );
}

describe("the toolbar outside the frame (J1)", () => {
  it("is linked from the examples page", () => {
    cy.visit("/examples");
    cy.get('[data-testid="examples-link-layout-companies"]').click();
    cy.location("pathname").should("eq", "/layout/companies");
    cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
  });

  it("table: the toolbar stands before the frame and the toggle in it switches pages / infinite", () => {
    cy.visit("/layout/companies");
    cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
    cy.get('[data-testid="row-count"]').should("have.attr", "data-total", "200");
    toolbarBeforeFrame();
    cy.get('[data-testid="data-view-frame"]').within(() => {
      cy.get('[data-testid="udc-table"]').should("exist");
    });

    // The toggle: in the toolbar, after the count; nothing of it above.
    cy.get("[data-testid=data-view] > header [data-testid=paging-toggle]").should("not.exist");
    cy.get('[data-testid="toolbar"] [data-testid="paging-toggle"]').should("be.visible");
    box("row-count").then((c) =>
      box("paging-toggle").then((g) => expect(g.left).to.be.at.least(c.right)),
    );

    cy.get('[data-testid="paging-pages"]').click();
    cy.location("search").should("contain", "mode=pages");
    cy.get('[data-testid="data-view-frame"] [data-testid="pager"]').should("be.visible");
    cy.get('[data-testid="paging-infinite"]').click();
    cy.location("search").should("contain", "mode=infinite");
    cy.get('[data-testid="pager"]').should("not.exist");
  });

  it("table: a filter pill row stands between the toolbar and the frame", () => {
    const tree: FilterNode = { and: [{ field: "city", op: "eq", value: "Beograd" }] };
    cy.visit(`/layout/companies?f=${fParam(tree)}`);
    cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
    cy.get('[data-testid="fb-pill-0"]').should("contain.text", "Beograd");
    pillsBetween();
    cy.get('[data-testid="filter-pills"]').contains("button", "Clear").click();
    cy.get('[data-testid="filter-pills"]').should("not.exist");
    toolbarBeforeFrame();
  });

  it("kanban: the columns stand in the frame under the toolbar; the pills between", () => {
    cy.visit("/layout/tickets");
    cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length.at.least", 1);
    toolbarBeforeFrame();
    cy.get('[data-testid="data-view-frame"] [data-testid="kanban-column"]').should(
      "have.length.at.least",
      1,
    );
    box("toolbar").then((t) =>
      cy
        .get('[data-testid="kanban-column"]')
        .first()
        .then(($c) =>
          expect(($c[0] as HTMLElement).getBoundingClientRect().top).to.be.above(t.bottom),
        ),
    );

    const tree: FilterNode = { and: [{ field: "title", op: "contains", value: "a" }] };
    cy.visit(`/layout/tickets?f=${fParam(tree)}`);
    cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length.at.least", 1);
    cy.get('[data-testid="fb-pill-0"]').should("be.visible");
    pillsBetween();
  });

  it("kanban → table: the toggle shows up in the toolbar of a paging renderer", () => {
    cy.visit("/layout/tickets?tab=table");
    cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
    toolbarBeforeFrame();
    cy.get('[data-testid="toolbar"] [data-testid="paging-toggle"]').should("be.visible");
    cy.get('[data-testid="paging-pages"]').click();
    cy.get('[data-testid="pager"]').should("be.visible");
  });
});
