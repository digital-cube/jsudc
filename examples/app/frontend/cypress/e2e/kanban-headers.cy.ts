import type { Row } from "@jsudc/core";

/*
 * J5: the kanban's column and lane headers as the design draws them. The tickets board has
 * `buckets.count_style: plain` (the count as muted text after the name, no pill),
 * `buckets.name_overflow: wrap` (a long name on up to two lines) and `lanes.count_label: true`
 * ("6 tickets" under a lane's name; the noun is TBL_TICKETS.KANBAN_LANE_COUNT_LABEL in the
 * example's messages, a plural message). In en and in sr (1 tiket, 2–4 tiketa, 5 tiketa).
 */

const LONG = "Waiting for the client to confirm the final scope of the release";

/** Serbian: 1, 21, 31… tiket; everything else tiketa (2–4 are `few`, 5+ `other`: same word). */
const tiket = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "tiket" : "tiketa");

function firstBoard(): Cypress.Chainable<{ board: Row; buckets: Row[] }> {
  return cy.udc("list", { collection: "boards", sort: [{ field: "order" }] }).then(({ rows }) => {
    const board = rows[0] as Row;
    return cy
      .udc("list", {
        collection: "buckets",
        filter: { field: "board_id", op: "eq", value: board.__meta.id },
        sort: [{ field: "order" }],
      })
      .then(({ rows: buckets }) => ({ board, buckets }));
  });
}

/** The second column of the first board takes a name too long for one line. */
function longName() {
  firstBoard().then(({ buckets }) => {
    const b = buckets[1] as Row;
    cy.udc("mutate", {
      collection: "buckets",
      op: "update",
      id: b.__meta.id,
      expected_version: b.__meta.version,
      row: { name: LONG },
    });
  });
}

function openBoard(locale: "en" | "sr") {
  cy.viewport(1440, 900);
  cy.visit("/udc/tickets", {
    onBeforeLoad(win) {
      win.localStorage.setItem("udc-locale", locale);
    },
  });
  cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
  cy.get('[data-testid="kanban-card"]').should("have.length.at.least", 1);
}

/** "Lanes:" → priority; waits for the lanes board. */
function lanesByPriority() {
  cy.get('[data-testid="kanban-lanes-select"]').select("priority");
  cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-lane-field", "priority");
}

/** Every element's height, rounded. */
const heights = ($els: JQuery<HTMLElement>) =>
  [...$els].map((el) => Math.round(el.getBoundingClientRect().height));

/** The long name: two lines (not one, not three), cut with an ellipsis past the second. */
function nameOnTwoLines() {
  cy.get(`[data-testid="kanban-column-name"][title="${LONG}"]`).should(($n) => {
    const el = $n[0] as HTMLElement;
    const line = Number.parseFloat(getComputedStyle(el).lineHeight);
    const h = el.getBoundingClientRect().height;
    expect(h, "two lines").to.be.closeTo(2 * line, 2);
    // More text than two lines hold: clamped, not grown.
    expect(el.scrollHeight, "clamped").to.be.greaterThan(el.clientHeight);
    expect(getComputedStyle(el).webkitLineClamp).to.eq("2");
  });
}

/** Every column header of the plain board as tall as the tallest; every card list starts on one line. */
function headersAligned() {
  cy.get('[data-testid="kanban-column-header"]').should(($h) => {
    const hs = heights($h);
    expect(new Set(hs).size, `one height: ${hs.join(", ")}`).to.eq(1);
    expect(hs[0], "taller than one line").to.be.greaterThan(44);
  });
  cy.get('[data-testid="kanban-column-cards"]').should(($c) => {
    const tops = [...$c].map((el) => Math.round(el.getBoundingClientRect().top));
    expect(new Set(tops).size, `cards start at ${tops.join(", ")}`).to.eq(1);
  });
}

/** The column count: muted text, no pill (no background, no ring). */
function plainCounts() {
  cy.get('[data-testid="kanban-column-count"]').should(($c) => {
    expect($c.length).to.be.greaterThan(0);
    for (const el of $c.toArray()) {
      expect(el.getAttribute("data-count-style")).to.eq("plain");
      const s = getComputedStyle(el);
      expect(s.backgroundColor, "no pill background").to.match(/rgba\(0, 0, 0, 0\)|transparent/);
      expect(s.boxShadow, "no ring").to.eq("none");
      expect(el.textContent).to.match(/^\d+$/);
    }
  });
}

/** The lanes board's header row: one height; it stays at the top while the board scrolls. */
function lanesHeaderHolds() {
  cy.get('[data-testid="kanban-lanes-header"] [data-testid="kanban-column-header"]').should(
    ($h) => {
      const hs = heights($h);
      expect(new Set(hs).size, `one height: ${hs.join(", ")}`).to.eq(1);
      expect(hs[0]).to.be.greaterThan(44);
    },
  );
  cy.get('[data-testid="kanban-lanes-header"]').then(($h) => {
    const top = Math.round($h[0]?.getBoundingClientRect().top ?? 0);
    cy.get('[data-testid="kanban-scroll"]').scrollTo(0, 400, { ensureScrollable: true });
    cy.get('[data-testid="kanban-scroll"]').should(($el) =>
      expect($el[0]?.scrollTop, "scrolled").to.be.greaterThan(0),
    );
    cy.get('[data-testid="kanban-lanes-header"]').should(($x) => {
      expect(Math.round($x[0]?.getBoundingClientRect().top ?? -1), "sticky").to.eq(top);
    });
    cy.get('[data-testid="kanban-scroll"]').scrollTo(0, 0);
  });
}

/** Each lane's count reads "<n> <noun>"; `say` gives the expected text for a count. */
function laneLabels(say: (n: number) => string) {
  cy.get('[data-testid="kanban-lane-count"]').should(($c) => {
    expect($c.length).to.be.greaterThan(1);
    for (const el of $c.toArray()) {
      const n = Number(el.getAttribute("data-count"));
      expect(el.textContent, `lane of ${n}`).to.eq(say(n));
      // The full label stays for a screen reader / a tooltip.
      expect(el.getAttribute("title")).to.contain(String(n));
    }
  });
}

describe("Kanban headers (J5): plain count, two-line names, lane count labels", () => {
  beforeEach(() => {
    cy.reseed();
    longName();
  });

  it("en: the plain board and the lanes board read as in the design", () => {
    openBoard("en");
    plainCounts();
    nameOnTwoLines();
    headersAligned();
    // A double click still renames: the input replaces the two-line name.
    cy.get(`[data-testid="kanban-column-name"][title="${LONG}"]`).dblclick();
    cy.get('[data-testid="kanban-rename-input"]').should("have.value", LONG);
    cy.get('[data-testid="kanban-rename-input"]').type("{esc}");
    cy.get(`[data-testid="kanban-column-name"][title="${LONG}"]`).should("be.visible");

    lanesByPriority();
    plainCounts();
    nameOnTwoLines();
    laneLabels((n) => `${n} ${n === 1 ? "ticket" : "tickets"}`);
    lanesHeaderHolds();
    cy.screenshot("kanban-headers-en", { capture: "viewport" });

    // A folded lane: the label on its one line.
    cy.get('[data-testid="kanban-lane-fold"]').first().click({ scrollBehavior: "center" });
    cy.get('[data-testid="kanban-lane-header"]')
      .first()
      .should("have.attr", "data-folded", "true")
      .find('[data-testid="kanban-lane-count"]')
      .should(($c) => {
        const el = $c[0] as HTMLElement;
        expect(el.textContent).to.match(/^\d+ tickets?$/);
        const line = Number.parseFloat(getComputedStyle(el).lineHeight);
        expect(el.getBoundingClientRect().height, "one line").to.be.closeTo(line, 2);
      });
    cy.get('[data-testid="kanban-lane-fold"]').first().click({ scrollBehavior: "center" });
  });

  it("sr: tiket / tiketa by Serbian plural rules, the counts in the locale", () => {
    openBoard("sr");
    plainCounts();
    headersAligned();
    lanesByPriority();
    laneLabels((n) => `${new Intl.NumberFormat("sr-Latn-RS").format(n)} ${tiket(n)}`);
    cy.get('[data-testid="kanban-lane-count"]')
      .first()
      .should("have.attr", "title")
      .and("match", /u ovoj traci$/);
    cy.screenshot("kanban-headers-sr", { capture: "viewport" });
  });
});

describe("Kanban headers (K4): stable hooks, the lane head does not slide", () => {
  beforeEach(() => {
    cy.reseed();
    longName();
  });

  it("[data-part] marks the dots on both boards; the corner prints the field; the lane head holds sideways", () => {
    openBoard("en");
    cy.get('[data-testid="kanban-column-header"]').should(($h) => {
      for (const h of $h.toArray())
        expect(h.querySelectorAll('[data-part="column-dot"]'), "one dot").to.have.length(1);
    });
    lanesByPriority();
    cy.get('[data-testid="kanban-lanes-header"] [data-testid="kanban-column-header"]').should(
      ($h) => {
        expect($h.length).to.eq(5);
        for (const h of $h.toArray())
          expect(h.querySelectorAll('[data-part="column-dot"]'), "one dot").to.have.length(1);
      },
    );
    cy.get('[data-testid="kanban-lane-header"] [data-part="lane-dot"]').should(
      "have.length.at.least",
      2,
    );
    cy.get('[data-testid="kanban-lanes-corner"] [data-part="corner-label"]').should(
      "have.text",
      "Priority",
    );
    // The two-line column names make the header row taller: the lane heads still hold.
    cy.get('[data-testid="kanban-scroll"]').then(($s) => {
      const box = $s[0] as HTMLElement;
      const x = (sel: string) =>
        (box.ownerDocument.querySelector(sel) as Element).getBoundingClientRect().x;
      const head0 = x('[data-testid="kanban-lane-header"]');
      const corner0 = x('[data-testid="kanban-lanes-corner"]');
      // 0.17.0's place: the board's 16 px padding in from the scroll box.
      expect(head0 - box.getBoundingClientRect().x).to.eq(16);
      for (const by of [1, 16, 400]) {
        cy.then(() => {
          box.scrollLeft = by;
        });
        cy.wrap(box).should(() => {
          expect(box.scrollLeft).to.eq(by);
          expect(x('[data-testid="kanban-lane-header"]'), `lane head at ${by}`).to.eq(head0);
          expect(x('[data-testid="kanban-lanes-corner"]'), `corner at ${by}`).to.eq(corner0);
        });
      }
      cy.then(() => {
        box.scrollLeft = 0;
      });
    });
  });
});
