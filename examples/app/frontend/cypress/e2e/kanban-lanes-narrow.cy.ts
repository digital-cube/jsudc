import type { Row } from "@jsudc/core";

/*
 * O6 (TCKTY6KKN7): `kanbanLanes.lanesNarrow: "grid"` — the lanes board in a phone-width
 * container keeps the wide board's grid of lanes × columns, scrolling sideways and down inside
 * the renderer's scroll box (`kanban-scroll`), the column heads on top and the lane heads at the
 * left. The example's tickets route passes it on `?lanesNarrow=grid`; without it the board keeps
 * 0.22.0's phone layout (one lane under a picker). Seeded: the first board ("Product roadmap"),
 * 5 buckets, tickets in every priority.
 */

const PHONE = [390, 844] as const;
const HEADS = '[data-testid="kanban-lanes-header"] [data-testid="kanban-column-header"]';
const LANE_HEADS = '[data-testid="kanban-lane-header"]';

const widthOf = (el: Element) => el.getBoundingClientRect().width;
const widths = ($els: JQuery<HTMLElement>) =>
  [...$els].map((el) => Math.round(widthOf(el) * 10) / 10);
const scroller = () => cy.get('[data-testid="kanban-scroll"]');

function openBoard(query = "") {
  cy.viewport(...PHONE);
  cy.visit(`/udc/tickets${query}`, {
    onBeforeLoad(win) {
      win.localStorage.setItem("udc-locale", "en");
    },
  });
  cy.get('[data-testid="kanban-card"]', { timeout: 15_000 }).should("have.length.at.least", 1);
  cy.get('[data-testid="kanban-lanes-select"]').select("priority");
  cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-lane-field", "priority");
}

function hostCss(css: string) {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.setAttribute("data-host-css", "");
    style.textContent = css;
    doc.head.appendChild(style);
  });
}

function firstBoard(): Cypress.Chainable<{ buckets: Row[] }> {
  return cy
    .udc("list", { collection: "boards", sort: [{ field: "order" }] })
    .then(({ rows: boards }) =>
      cy
        .udc("list", {
          collection: "buckets",
          filter: { field: "board_id", op: "eq", value: (boards[0] as Row).__meta.id },
          sort: [{ field: "order" }],
        })
        .then(({ rows: buckets }) => ({ buckets })),
    );
}

describe('Kanban lanes at phone width: lanesNarrow "grid" (O6)', () => {
  it("without the option: 0.22.0's phone layout, one lane under a picker", () => {
    openBoard();
    cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-layout", "phone");
    cy.get('[data-testid="kanban-lane-picker"]').should("be.visible");
    cy.get('[data-testid="kanban-lane"]').should("have.length", 1);
  });

  it('"grid" at 390 × 844: every lane, 136px lane heads, columns at their minimum, two-way scroll with sticky heads', () => {
    openBoard("?lanesNarrow=grid");
    // `not.have.attr` yields the attribute (none): no `.and()` after it.
    cy.get('[data-testid="kanban-lanes"]').should("have.attr", "role", "grid");
    cy.get('[data-testid="kanban-lanes"]').should("not.have.attr", "data-layout");
    cy.get('[data-testid="kanban-lane-picker"]').should("not.exist");
    // Every priority lane is on the page, each with its head.
    cy.get('[data-testid="kanban-lane"]').should(($l) => {
      expect($l.length, "lanes").to.be.at.least(4);
      expect($l.find(LANE_HEADS).length).to.eq($l.length);
    });
    cy.get('[data-testid="kanban-lanes-corner"]').should(($c) =>
      expect(Math.round(widthOf($c[0] as Element))).to.eq(136),
    );
    cy.get(LANE_HEADS).should(($h) => {
      for (const w of widths($h)) expect(Math.round(w)).to.eq(136);
    });
    // The shared track (`minmax(14rem, 1fr)`) is not squeezed below its 224px minimum.
    cy.get(HEADS).should(($h) => {
      expect($h.length).to.eq(5);
      for (const w of widths($h)) expect(w).to.be.at.least(224);
    });
    // The page itself does not scroll sideways: the board's box does, both ways.
    cy.document().should((doc) => {
      expect(doc.documentElement.scrollWidth, "no sideways page scroll").to.be.at.most(
        doc.documentElement.clientWidth,
      );
    });
    scroller().should(($s) => {
      const box = $s[0] as HTMLElement;
      expect(box.scrollWidth, "sideways").to.be.greaterThan(box.clientWidth);
      expect(box.scrollHeight, "down").to.be.greaterThan(box.clientHeight);
    });
    // Scrolled right and down: the lane heads stay where they rest (the board's left padding),
    // the header row on top — measured at scroll 0, then again scrolled.
    const rest = { left: 0, top: 0 };
    scroller().then(($s) => {
      const box = $s[0] as HTMLElement;
      box.scrollTo({ left: 0, top: 0, behavior: "instant" });
      rest.left = Math.round(
        (box.querySelector(LANE_HEADS) as Element).getBoundingClientRect().left,
      );
      rest.top = Math.round(
        (
          box.querySelector('[data-testid="kanban-lanes-header"]') as Element
        ).getBoundingClientRect().top,
      );
      box.scrollTo({ left: 400, top: 200, behavior: "instant" });
    });
    scroller().should(($s) => {
      const box = $s[0] as HTMLElement;
      expect(box.scrollLeft, "scrolled sideways").to.be.greaterThan(0);
      expect(box.scrollTop, "scrolled down").to.be.greaterThan(0);
      const boxRect = box.getBoundingClientRect();
      const visible = [...box.querySelectorAll(LANE_HEADS)].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > boxRect.top + 60 && r.top < boxRect.bottom;
      });
      expect(visible.length, "a lane head in view").to.be.at.least(1);
      for (const el of visible) {
        expect(Math.round(el.getBoundingClientRect().left), "sticky left").to.be.closeTo(
          rest.left,
          1,
        );
      }
      const header = box.querySelector('[data-testid="kanban-lanes-header"]') as Element;
      expect(Math.round(header.getBoundingClientRect().top), "sticky top").to.be.closeTo(
        rest.top,
        1,
      );
    });
  });

  it('"grid" with a host track of 240px: every column is 240px, the lane heads 136px', () => {
    openBoard("?lanesNarrow=grid");
    hostCss(":root { --udc-kanban-bucket-track: 240px; }");
    cy.get(HEADS).should(($h) => expect(widths($h)).to.deep.eq([240, 240, 240, 240, 240]));
    cy.get(LANE_HEADS).should(($h) => {
      for (const w of widths($h)) expect(Math.round(w)).to.eq(136);
    });
    // The ticket's pictures: the grid at rest, then every lane folded (each lane on the page).
    scroller().then(($s) =>
      ($s[0] as HTMLElement).scrollTo({ left: 0, top: 0, behavior: "instant" }),
    );
    cy.wait(200);
    cy.screenshot("kanban-lanes-narrow-grid-390", { capture: "viewport" });
    cy.get('[data-testid="kanban-fold-all"]').click();
    cy.get('[data-testid="kanban-lane"]:not([data-folded])').should("not.exist");
    cy.wait(200);
    cy.screenshot("kanban-lanes-narrow-grid-390-folded", { capture: "viewport" });
    cy.get('[data-testid="kanban-fold-all"]').click();
    cy.get('[data-testid="kanban-lane"][data-folded]').should("not.exist");
  });

  it('"grid": a lane, a column and every lane fold as on the desktop', () => {
    openBoard("?lanesNarrow=grid");
    cy.get(HEADS).eq(1).find('[data-testid="kanban-column-fold"]').click();
    cy.get(`${HEADS}[data-folded]`).should(($h) => expect(widths($h)).to.deep.eq([136]));
    cy.get(`${HEADS}[data-folded]`).find('[data-testid="kanban-column-fold"]').click();
    cy.get(`${HEADS}[data-folded]`).should("not.exist");
    // Centred in the box: scrolled to its top, the button would sit under the sticky header row.
    cy.get('[data-testid="kanban-lane"][data-lane="high"]')
      .find('[data-testid="kanban-lane-fold"]')
      .click({ scrollBehavior: "center" });
    cy.get('[data-testid="kanban-lane"][data-lane="high"]').should("have.attr", "data-folded");
    cy.get('[data-testid="kanban-fold-all"]').click({ scrollBehavior: "center" });
    cy.get('[data-testid="kanban-lane"]:not([data-folded])').should("not.exist");
    cy.get('[data-testid="kanban-fold-all"]').click({ scrollBehavior: "center" });
    cy.get('[data-testid="kanban-lane"][data-folded]').should("not.exist");
  });

  it('"grid": "Move to…" moves a card to another column and lane, and it is shown there', () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    firstBoard().then(({ buckets }) => {
      const backlog = (buckets.find((b) => b.name === "Backlog") as Row).__meta.id;
      const ready = (buckets.find((b) => b.name === "Ready") as Row).__meta.id;
      openBoard("?lanesNarrow=grid");
      const inCell = (bucket: string, lane: string) =>
        cy.get(
          `[data-testid="kanban-cell"][data-bucket-id="${bucket}"][data-lane="${lane}"] [data-testid="kanban-card"]`,
        );
      inCell(backlog, "normal")
        .first()
        .invoke("attr", "data-card-id")
        .then((id) => {
          inCell(backlog, "normal").first().focus();
          cy.press("m");
          cy.get('[data-testid="kanban-move-to-dialog"]').should("be.visible");
          cy.get('[data-testid="kanban-move-to-bucket"]').select(ready);
          cy.get('[data-testid="kanban-move-to-lane"]').select("high");
          cy.get('[data-testid="kanban-move-to-confirm"]').click();
          cy.get('[data-testid="kanban-move-to-dialog"]').should("not.exist");
          cy.wait("@mutate").then(({ request }) => {
            expect(request.body).to.include({ op: "update", id });
            expect(request.body.row).to.include({ bucket_id: ready, priority: "high" });
          });
          // Still the grid (no lane switch), the card in its new cell.
          cy.get('[data-testid="kanban-lanes"]').should("not.have.attr", "data-layout");
          inCell(ready, "high").first().should("have.attr", "data-card-id", id);
        });
    });
  });
});
