/*
 * P8 + P9 + P10 + P11 (TCKDFPFFP5), vivex-crm-app on 0.23.0:
 *
 * - P8: `--udc-pager-nav-px`, the padding on both sides of the worded Previous / Next. Unset,
 *   0.23.0's 6 px on the chevron's side and 10 px on the word's.
 * - P9: `chrome.pagingToggleIcons`. `/pager/companies?icons=design` passes lucide's `Table` and
 *   `Infinity`, `?icons=none` nulls (the labels alone), no `icons` keeps `Rows3` / `Infinity`.
 * - P10: `sortIndicator="user"` on `/sort-user/faults?tab=table`, a view whose `default_sort` is
 *   `week` descending: no arrow at rest in the default order, the arrow on hover, ↑ / ↓ at rest
 *   once the user sorts otherwise (another column, the default reversed, a sort restored from
 *   the URL); `aria-sort` throughout.
 * - P11: `--udc-search-inset-end`, the search input's end padding; at least the clear button's
 *   32 px while the box has text.
 *
 * Hover uses the browser's own mouse through the DevTools protocol, as table-header.cy.ts does.
 */

// A module: its helpers are its own, not globals shared with another spec.
export {};

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;

/** The real mouse to (`x`, `y`) of the app's viewport. */
function mouseTo(x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    expect(frame, "the app's frame").to.exist;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    cy.wrap(
      (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
        command: "Input.dispatchMouseEvent",
        params: {
          type: "mouseMoved",
          x: f.left + x * scale,
          y: f.top + y * scale,
          button: "none",
          buttons: 0,
          pointerType: "mouse",
        },
      }),
      { log: false },
    );
  });
}

/** The real mouse over the middle of `sel`. */
function hover(sel: string) {
  cy.get(sel).then(($el) => {
    const r = ($el[0] as HTMLElement).getBoundingClientRect();
    mouseTo(r.left + r.width / 2, r.top + r.height / 2);
  });
}

const css = (el: Element) => getComputedStyle(el);
const q = (doc: Document, sel: string) => doc.querySelector(sel) as HTMLElement;

/** Variables set the way a host sets them: a <style> on the view, nothing else. */
function setTokens(rules: string) {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.dataset.test = "p8-p11";
    style.textContent = `.udc-data-view { ${rules} }`;
    doc.head.appendChild(style);
  });
}

function openPager(query = "") {
  // 1200 px: an element screenshot captures nothing past x = 1280 in the headless window.
  cy.viewport(1200, 900);
  cy.visit(`/pager/companies${query}`);
  cy.get('[data-testid="row"]', { timeout: 15_000 }).should("have.length.at.least", 1);
  cy.get('[data-testid="pager"]').should("be.visible");
}

describe("P8: --udc-pager-nav-px", () => {
  /** Previous' and Next's left / right padding, retried past the first paint. */
  function assertNavPadding(prev: [string, string], next: [string, string]) {
    cy.document().should((doc) => {
      const p = q(doc, '[data-testid="pager-prev"]');
      const n = q(doc, '[data-testid="pager-next"]');
      expect([css(p).paddingLeft, css(p).paddingRight], "Previous").to.deep.eq(prev);
      expect([css(n).paddingLeft, css(n).paddingRight], "Next").to.deep.eq(next);
    });
  }

  it("unset: 0.23.0's 6 px on the chevron's side, 10 px on the word's", () => {
    openPager();
    assertNavPadding(["6px", "10px"], ["10px", "6px"]);
  });

  it("set: 10 px on both sides, each button 4 px wider", () => {
    openPager();
    const widths: number[] = [];
    cy.get('[data-testid="pager-prev"], [data-testid="pager-next"]').each(($b) => {
      widths.push(($b[0] as HTMLElement).getBoundingClientRect().width);
    });
    setTokens("--udc-pager-nav-px: 10px;");
    assertNavPadding(["10px", "10px"], ["10px", "10px"]);
    cy.document().should((doc) => {
      const now = ["pager-prev", "pager-next"].map(
        (id) => q(doc, `[data-testid="${id}"]`).getBoundingClientRect().width,
      );
      expect(now[0], "Previous").to.be.closeTo((widths[0] ?? 0) + 4, 0.5);
      expect(now[1], "Next").to.be.closeTo((widths[1] ?? 0) + 4, 0.5);
    });
  });

  it("with the design's other pager tokens: a screenshot for the ticket", () => {
    openPager();
    setTokens("--udc-pager-icon-size: 12px; --udc-pager-nav-gap: 6px; --udc-pager-nav-px: 10px;");
    assertNavPadding(["10px", "10px"], ["10px", "10px"]);
    cy.get('[data-testid="pager"]').screenshot("p8-pager-design", { overwrite: true });
  });
});

describe("P9: chrome.pagingToggleIcons", () => {
  const PAGES = '[data-testid="paging-pages"]';
  const INFINITE = '[data-testid="paging-infinite"]';

  it("unset: Rows3 and Infinity, as in 0.23.0", () => {
    openPager();
    cy.get(`${PAGES} svg`).should("have.length", 1).and("have.class", "lucide-rows-3");
    cy.get(`${INFINITE} svg`).should("have.length", 1).and("have.class", "lucide-infinity");
  });

  it("draws the icons passed: Table for Pages", () => {
    openPager("?icons=design");
    cy.get(`${PAGES} svg`)
      .should("have.length", 1)
      .and("have.class", "lucide-table")
      .and("have.attr", "data-testid", "toggle-icon-pages");
    cy.get(PAGES).should("contain.text", "Pages");
    cy.get(`${INFINITE} svg`).should("have.length", 1).and("have.class", "lucide-infinity");
    cy.get('[data-testid="paging-toggle"]').screenshot("p9-toggle-table-icon", {
      overwrite: true,
    });
  });

  it("null draws the label alone", () => {
    openPager("?icons=none");
    cy.get(PAGES).should("contain.text", "Pages").find("svg").should("not.exist");
    cy.get(INFINITE).should("contain.text", "Infinite").find("svg").should("not.exist");
  });
});

describe("P10: sortIndicator user", () => {
  const icon = (f: string) => `[data-testid="sort-icon-${f}"]`;
  const th = (f: string) => `[data-testid="th-${f}"]`;
  const opacity = (sel: string, want: string) =>
    cy.get(sel).should(($e) => expect(css($e[0] as Element).opacity, sel).to.eq(want));

  function open(query = "?tab=table") {
    cy.viewport(1200, 900);
    cy.visit(`/sort-user/faults${query}`);
    cy.get('[data-testid="row"]', { timeout: 15_000 }).should("have.length.at.least", 1);
    // Away from the header: no hover at rest.
    mouseTo(5, 890);
  }

  it("the view's default sort marks no column at rest; the arrow shows on hover", () => {
    open();
    cy.get(th("week")).should("have.attr", "aria-sort", "descending");
    opacity(icon("week"), "0");
    opacity(icon("category"), "0");
    cy.get(icon("week")).should("have.class", "lucide-arrow-down");
    hover(th("week"));
    opacity(icon("week"), "1");
    mouseTo(5, 890);
    opacity(icon("week"), "0");
    // An unsorted column: its ↕ on hover as under `sorted`.
    hover(th("category"));
    opacity(icon("category"), "0.6");
    mouseTo(5, 890);
    cy.get("thead").first().screenshot("p10-default-sort-at-rest", {
      overwrite: true,
    });
  });

  it("a click on another column is marked at rest, and stays marked from the URL", () => {
    open();
    cy.get('[data-testid="sort-category"]').click();
    mouseTo(5, 890);
    cy.get(th("category")).should("have.attr", "aria-sort", "ascending");
    cy.get(th("week")).should("not.have.attr", "aria-sort");
    opacity(icon("category"), "1");
    cy.get(icon("category")).should("have.class", "lucide-arrow-up");
    opacity(icon("week"), "0");
    cy.get("thead").first().screenshot("p10-user-sort-marked", { overwrite: true });
    // A restored sort is the user's too.
    cy.location("search").then((search) => {
      expect(search).to.match(/sort=/);
      open(search);
    });
    cy.get(th("category")).should("have.attr", "aria-sort", "ascending");
    opacity(icon("category"), "1");
  });

  it("the default reversed by clicks is marked; back to none, nothing is marked", () => {
    open();
    // cycle: desc → none → asc.
    cy.get('[data-testid="sort-week"]').click();
    mouseTo(5, 890);
    cy.get(th("week")).should("not.have.attr", "aria-sort");
    opacity(icon("week"), "0");
    cy.get('[data-testid="sort-week"]').click();
    mouseTo(5, 890);
    cy.get(th("week")).should("have.attr", "aria-sort", "ascending");
    opacity(icon("week"), "1");
    cy.get(icon("week")).should("have.class", "lucide-arrow-up");
  });
});

describe("P11: --udc-search-inset-end", () => {
  const SEARCH = '[data-testid="search-input"]';
  const end = (want: string) =>
    cy.get(SEARCH).should(($e) => expect(css($e[0] as Element).paddingRight).to.eq(want));

  it("unset: 32 px at the end, as 0.23.0's pr-8", () => {
    openPager();
    end("32px");
    cy.get(SEARCH).type("abc");
    end("32px");
  });

  it("set: 10 px while empty, the clear button's 32 px while it has text", () => {
    openPager();
    setTokens("--udc-search-inset-end: 10px;");
    end("10px");
    cy.get('[data-part="toolbar-search"]').screenshot("p11-search-end-10px", { overwrite: true });
    cy.get(SEARCH).type("a long query that runs to the end of the box");
    cy.get('[aria-label="Clear search"]').should("be.visible");
    end("32px");
    cy.get('[aria-label="Clear search"]').click();
    end("10px");
  });

  it("set above 32 px: the token wins with text too", () => {
    openPager();
    setTokens("--udc-search-inset-end: 40px;");
    end("40px");
    cy.get(SEARCH).type("abc");
    end("40px");
  });
});
