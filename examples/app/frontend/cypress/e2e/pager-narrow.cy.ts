/*
 * 0.22.0, N1 (TCKXT9DRJU): the pager on a narrow box. Below `chrome.pager.compactBelow` (40rem)
 * of its OWN width the footer wraps — the range on the first line, the pages on the second —
 * Previous / Next are chevrons alone, First / Last and "Page N of M" are left out, and the window
 * is the first, the last and the current page's neighbours. Nothing may run past the edge.
 *
 * `/pager/companies`: 200 rows, 20 a page, 10 pages, the vivex-crm-app set (`?pager=default`:
 * no `chrome.pager`, 0.21's pager; `?pane=<px>`: the view in a pane that wide).
 */

// A module, so its names do not clash with another spec's in the Cypress typecheck.
export {};

const PAGER = '[data-testid="pager"]';
const PAGES = `${PAGER} [data-part="pager-pages"]`;

function openPager(query: string) {
  cy.visit(`/pager/companies${query}`);
  cy.get('[data-testid="row"]', { timeout: 15_000 }).should("have.length.at.least", 1);
  cy.get(PAGER).should("be.visible");
}

/** The pager's controls as a person reads them: a number, "…", or the button's name. */
function reading(): Cypress.Chainable<string[]> {
  return cy
    .get(PAGES)
    .then(($p) =>
      Array.from($p[0]?.children ?? []).map((c) =>
        c.getAttribute("data-part") === "pager-gap"
          ? "…"
          : c.textContent || `[${c.getAttribute("aria-label")}]`,
      ),
    );
}

/** Nothing scrolls sideways in the nav and every control lies inside it and the viewport. */
function nothingCutOff() {
  cy.get(PAGER).then(($nav) => {
    const nav = $nav[0] as HTMLElement;
    expect(nav.scrollWidth, "nav scrollWidth").to.be.at.most(nav.clientWidth);
    const box = nav.getBoundingClientRect();
    const vw = nav.ownerDocument.documentElement.clientWidth;
    for (const el of Array.from(nav.querySelectorAll("button, [data-part='pager-range']"))) {
      const r = el.getBoundingClientRect();
      const name = el.getAttribute("data-testid") ?? el.getAttribute("data-part");
      expect(r.left, `${name} left`).to.be.at.least(box.left);
      expect(r.right, `${name} right`).to.be.at.most(box.right + 0.5);
      expect(r.right, `${name} inside the viewport`).to.be.at.most(vw + 0.5);
    }
  });
}

function theme(dark: boolean) {
  cy.get("html").then(($h) => {
    if ($h.hasClass("dark") !== dark) cy.get('[data-testid="theme-toggle"]').click({ force: true });
  });
  cy.get("html").should(dark ? "have.class" : "not.have.class", "dark");
}

describe("pager on a narrow box (N1)", () => {
  before(() => cy.reseed());
  afterEach(() => theme(false));

  it("390 px, the app's set: the range, then ‹ 1 2 3 4 5 … 10 ›; the last page is reachable", () => {
    cy.viewport(390, 844);
    openPager("?p=4");
    cy.get(PAGER).should("have.attr", "data-compact", "true");
    cy.get(`${PAGER} [data-part="pager-range"]`).should("have.text", "61–80 of 200");
    reading().should("deep.equal", [
      "[Previous page]",
      "1",
      "2",
      "3",
      "4",
      "5",
      "…",
      "10",
      "[Next page]",
    ]);
    cy.get(`${PAGER} [data-part="pager-nav-label"]`).should("not.exist");
    cy.get('[data-testid="pager-status"]').should("not.exist");
    // Two lines: the pages under the range.
    cy.get(`${PAGER} [data-part="pager-range"]`).then(($r) => {
      const range = $r[0]?.getBoundingClientRect() as DOMRect;
      cy.get(PAGES).then(($p) => {
        expect(($p[0] as HTMLElement).getBoundingClientRect().top).to.be.at.least(range.bottom);
      });
    });
    nothingCutOff();
    cy.get(PAGER).then(($nav) => {
      const right = ($nav[0] as HTMLElement).getBoundingClientRect().right;
      cy.get('[data-testid="pager-page-10"]').then(($b) => {
        expect(($b[0] as HTMLElement).getBoundingClientRect().right).to.be.at.most(right);
      });
    });
    cy.screenshot("pager-390-light", { capture: "viewport" });
    theme(true);
    cy.screenshot("pager-390-dark", { capture: "viewport" });

    cy.get('[data-testid="pager-page-10"]').click();
    cy.location("search").should("contain", "p=10");
    cy.get('[data-testid="pager-page-10"]').should("have.attr", "aria-current", "page");
    cy.get(`${PAGER} [data-part="pager-range"]`).should("have.text", "181–200 of 200");
    nothingCutOff();
    cy.get('[data-testid="pager-prev"]').click();
    cy.location("search").should("contain", "p=9");
  });

  it("390 px with no options (0.21's pager): no First / Last or status, nothing cut off", () => {
    cy.viewport(390, 844);
    openPager("?pager=default&p=4");
    cy.get(PAGER).should("have.attr", "data-compact", "true");
    cy.get(`${PAGER} [data-part="pager-range"]`).should("have.text", "61–80 of 200·20 per page");
    cy.get('[data-testid="pager-first"]').should("not.exist");
    cy.get('[data-testid="pager-last"]').should("not.exist");
    cy.get('[data-testid="pager-status"]').should("not.exist");
    nothingCutOff();
    cy.screenshot("pager-390-defaults", { capture: "viewport" });
  });

  it("1440 px: one row as before, the words beside the chevrons", () => {
    cy.viewport(1440, 900);
    openPager("?p=4");
    cy.get(PAGER).should("not.have.attr", "data-compact");
    cy.get(PAGER).invoke("outerHeight").should("be.closeTo", 44, 1);
    cy.get('[data-testid="pager-prev"]').should("have.text", "Previous");
    reading().should("deep.equal", ["Previous", "1", "2", "3", "4", "5", "…", "10", "Next"]);
    nothingCutOff();
    cy.screenshot("pager-1440-light", { capture: "viewport" });
    theme(true);
    cy.screenshot("pager-1440-dark", { capture: "viewport" });
  });

  it("a 420 px pane at 1440: compact, as on a phone", () => {
    cy.viewport(1440, 900);
    openPager("?pane=420&p=4");
    cy.get(PAGER).should("have.attr", "data-compact", "true");
    cy.get('[data-testid="pager-prev"]').should("have.attr", "aria-label", "Previous page");
    cy.get(`${PAGER} [data-part="pager-nav-label"]`).should("not.exist");
    nothingCutOff();
    cy.screenshot("pager-pane-420", { capture: "viewport" });
  });

  it("a nav of 640–700 px with no options: the full pager, nothing cut off", () => {
    cy.viewport(1440, 900);
    // The framed view stands 1.5rem in from either side of its 720 px pane.
    openPager("?pane=720&pager=default&p=6");
    cy.get(PAGER).invoke("outerWidth").should("be.within", 640, 700);
    cy.get(PAGER).should("not.have.attr", "data-compact");
    cy.get('[data-testid="pager-first"]').should("exist");
    cy.get('[data-testid="pager-last"]').should("exist");
    cy.get('[data-testid="pager-status"]').should("have.text", "Page 6 of 10");
    nothingCutOff();
    cy.get(PAGER).invoke("outerHeight").should("be.closeTo", 44, 1);
    cy.screenshot("pager-pane-720-defaults", { capture: "viewport" });
  });
});
