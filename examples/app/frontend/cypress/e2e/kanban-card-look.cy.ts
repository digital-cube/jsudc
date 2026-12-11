/*
 * J4: the kanban card's look. The tickets board has `card.tags_color: field` (each tag the tone
 * of its value's badge in the table: the `tags` column's `render_options.map`) and
 * `card.body_icon: file-text`. Computed colours in Chromium at 1440 px, light and dark: a tag
 * and the table's badge of the same value are the same colours.
 */

/** The `tags` column's map in tickets/view.yaml; a value it does not name is muted. */
const TONES: Record<string, string> = {
  bug: "danger",
  security: "danger",
  "urgent-customer": "danger",
  performance: "warning",
  billing: "warning",
  ux: "accent",
  a11y: "accent",
  api: "info",
  data: "info",
  infra: "info",
  mobile: "info",
  release: "success",
  qa: "success",
};

interface Look {
  tone: string;
  bg: string;
  fg: string;
}

const lookOf = (el: Element, tone: string | null): Look => {
  const s = getComputedStyle(el);
  return { tone: tone ?? "", bg: s.backgroundColor, fg: s.color };
};

function openBoard() {
  cy.visit("/udc/tickets");
  cy.get('[data-testid="kanban-card"]', { timeout: 15_000 }).should("have.length.at.least", 1);
}

/** Every tag value on the board, with its tone and colours (the first card that has it). */
function boardTags(): Cypress.Chainable<Record<string, Look>> {
  return cy.get('[data-testid="kanban-card-tag"]').then(($tags) => {
    const out: Record<string, Look> = {};
    for (const el of $tags.toArray()) {
      const value = el.getAttribute("data-tag") as string;
      out[value] ??= lookOf(el, el.getAttribute("data-tone"));
    }
    return out;
  });
}

/** Every tag value in the table's `tags` column, with its badge's tone and colours. */
function tableBadges(): Cypress.Chainable<Record<string, Look>> {
  cy.visit("/udc/tickets?tab=table");
  return cy
    .get('[data-testid="badge"]', { timeout: 15_000 })
    .should("have.length.at.least", 1)
    .then(($badges) => {
      const out: Record<string, Look> = {};
      for (const el of $badges.toArray()) {
        out[el.textContent ?? ""] ??= lookOf(el, el.getAttribute("data-tone"));
      }
      return out;
    });
}

/** The board's tags have the tones of the map and the colours of the table's badges. */
function tagsMatchBadges() {
  openBoard();
  boardTags().then((tags) => {
    const values = Object.keys(tags);
    expect(values.length, "tag values on the board").to.be.at.least(3);
    for (const v of values) {
      expect(tags[v]?.tone, `tone of ${v}`).to.eq(TONES[v] ?? "muted");
    }
    // Several tones, so a grey board would not pass.
    const tones = new Set(values.map((v) => tags[v]?.tone));
    expect(tones.size, "distinct tones").to.be.at.least(3);
    tableBadges().then((badges) => {
      const common = values.filter((v) => badges[v]);
      expect(common.length, "values both on the board and in the table").to.be.at.least(3);
      for (const v of common) {
        expect(tags[v], `the tag ${v} against its badge`).to.deep.eq(badges[v]);
      }
    });
  });
}

describe("kanban card look: coloured tags and the body icon", () => {
  beforeEach(() => cy.reseed());

  it("a tag has its badge's tone and colours, in light and in dark", () => {
    cy.visit("/udc/tickets");
    cy.get("html").should("not.have.class", "dark");
    tagsMatchBadges();
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get("html").should("have.class", "dark");
    tagsMatchBadges();
    // Back to light for the tests after this one (the choice is kept).
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get("html").should("not.have.class", "dark");
  });

  it("a coloured tag has no border and round ends; the chip's variables size it", () => {
    openBoard();
    cy.get('[data-testid="kanban-card-tag"][data-tone="info"]')
      .first()
      .should(($t) => {
        const s = getComputedStyle($t[0] as Element);
        expect(s.borderTopWidth).to.eq("0px");
        expect(Number.parseFloat(s.borderTopLeftRadius)).to.be.at.least(10);
        // Today's size by default: 20 px high, 11 px text.
        expect(($t[0] as HTMLElement).getBoundingClientRect().height).to.eq(20);
        expect(s.fontSize).to.eq("11px");
      });
    // A host reaches Vivex's 22 px / 12 px with the variables alone.
    cy.get('[data-testid="kanban"]').then(($k) => {
      $k[0]?.style.setProperty("--udc-chip-height", "22px");
      $k[0]?.style.setProperty("--udc-chip-font-size", "12px");
    });
    cy.get('[data-testid="kanban-card-tag"]')
      .first()
      .should(($t) => {
        expect(($t[0] as HTMLElement).getBoundingClientRect().height).to.eq(22);
        expect(getComputedStyle($t[0] as Element).fontSize).to.eq("12px");
      });
  });

  it("the body icon is before the body's text, muted and hidden from a screen reader", () => {
    openBoard();
    cy.get('[data-testid="kanban-card-body"]')
      .first()
      .then(($body) => {
        const icon = $body[0]?.firstElementChild as SVGElement;
        expect(icon.getAttribute("data-testid")).to.eq("kanban-card-body-icon");
        expect(icon.getAttribute("aria-hidden")).to.eq("true");
        expect(icon.getBoundingClientRect().width).to.eq(14);
        expect(getComputedStyle(icon).color).to.eq(getComputedStyle($body[0] as Element).color);
        // On the body's first line.
        const line = Number.parseFloat(getComputedStyle($body[0] as Element).lineHeight);
        const top =
          icon.getBoundingClientRect().top - ($body[0] as Element).getBoundingClientRect().top;
        expect(top).to.be.within(0, line);
      });
    cy.get('[data-testid="kanban-card"]').each(($card) => {
      const bodies = $card.find('[data-testid="kanban-card-body"]').length;
      expect($card.find('[data-testid="kanban-card-body-icon"]').length).to.eq(bodies);
    });
  });

  it("a card without a body has no icon", () => {
    // A ticket of the board that opens: the first by order.
    cy.udc("list", { collection: "boards", sort: [{ field: "order" }], page: { limit: 1 } })
      .then(({ rows: boards }) =>
        cy.udc("list", {
          collection: "tickets",
          filter: { field: "board_id", op: "eq", value: boards[0]?.__meta.id },
          sort: [{ field: "order" }],
          page: { limit: 1 },
        }),
      )
      .then(({ rows }) => {
        const t = rows[0];
        cy.udc("mutate", {
          collection: "tickets",
          op: "update",
          id: t?.__meta.id,
          expected_version: t?.__meta.version,
          row: { body: "" },
        });
        openBoard();
        cy.get(`[data-testid="kanban-card"][data-card-id="${t?.__meta.id}"]`).within(() => {
          cy.get('[data-testid="kanban-card-title"]').should("be.visible");
          cy.get('[data-testid="kanban-card-body"]').should("not.exist");
          cy.get('[data-testid="kanban-card-body-icon"]').should("not.exist");
        });
      });
  });

  it("screenshots: the board, light and dark", () => {
    openBoard();
    // The second board, Support desk: its first columns have tagged tickets.
    cy.udc("list", { collection: "boards", sort: [{ field: "order" }] }).then(({ rows }) => {
      cy.visit(`/udc/tickets?board=${rows[1]?.__meta.id}`);
    });
    cy.get('[data-testid="kanban-card-tag"]', { timeout: 15_000 }).should(
      "have.length.at.least",
      3,
    );
    cy.get('[data-testid="kanban"]').screenshot("kanban-card-look-light");
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get("html").should("have.class", "dark");
    cy.get('[data-testid="kanban"]').screenshot("kanban-card-look-dark");
    cy.get('[data-testid="theme-toggle"]').click();
  });
});
