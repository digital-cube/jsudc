/*
 * 0.22.0, N12 (TCKH7PWMQ5): `UdcDataView chrome="bare"`, a collection's table flowing in a record
 * page: no toolbar, footer, frame or inner vertical scroll. `/record/bare`: a block of text, the
 * companies of Beograd (8 of 49, `pageSize={8}`), the 10 largest employers (`defaultSort`
 * employees desc, `pageSize={10}`), another block of text. The page scrolls as a whole; at 390 px
 * the wide companies table scrolls sideways inside its own box and the page does not.
 */

// A module, so its names do not clash with another spec's in the Cypress typecheck.
export {};

const PAGE = '[data-testid="record-page"]';
const FIRST = '[data-testid="bare-companies"]';
const SECOND = '[data-testid="bare-largest"]';
const VIEW = '[data-testid="data-view"]';
const SCROLL = '[data-testid="table-scroll"]';
const ROWS = '[data-testid="row"]';

const rect = (el: JQuery<HTMLElement>) => (el[0] as HTMLElement).getBoundingClientRect();

function theme(dark: boolean) {
  cy.get("html").then(($h) => {
    if ($h.hasClass("dark") !== dark) cy.get('[data-testid="theme-toggle"]').click({ force: true });
  });
  cy.get("html").should(dark ? "have.class" : "not.have.class", "dark");
}

function open() {
  cy.visit("/record/bare");
  cy.get(`${FIRST} ${ROWS}`, { timeout: 15_000 }).should("have.length", 8);
  cy.get(`${SECOND} ${ROWS}`, { timeout: 15_000 }).should("have.length", 10);
}

/** Each bare view: no toolbar, pager, last line, frame; its rows all in the page's flow. */
function expectBare(box: string) {
  cy.get(`${box} [data-testid="toolbar"]`).should("not.exist");
  cy.get(`${box} [data-testid="pager"]`).should("not.exist");
  cy.get(`${box} [data-testid="infinite-footer"]`).should("not.exist");
  cy.get(`${box} [data-testid="data-view-frame"]`).should("have.attr", "data-framed", "false");
  cy.get(`${box} ${VIEW}`).should("have.attr", "data-height", "content");
  cy.get(`${box} ${SCROLL}`).should((s) => {
    const el = s[0] as HTMLElement;
    const cs = getComputedStyle(el);
    expect(cs.overflowY, "no vertical scroller").to.eq("hidden");
    expect(el.scrollHeight, "every row in the flow").to.be.at.most(el.clientHeight + 1);
    expect(getComputedStyle(el.querySelector("thead") as Element).position).to.eq("relative");
  });
}

/** The page scrolls as a whole: taller than its box, and nothing wider than the viewport. */
function expectPageScrolls() {
  cy.get(PAGE).should((p) => {
    const el = p[0] as HTMLElement;
    expect(el.scrollHeight, "the page is taller than its box").to.be.greaterThan(el.clientHeight);
    expect(el.scrollWidth, "the page does not scroll sideways").to.be.at.most(el.clientWidth + 1);
  });
  cy.document().should((d) => {
    expect(d.documentElement.scrollWidth).to.be.at.most(d.documentElement.clientWidth + 1);
  });
}

/** Scroll the page so `sel`'s top is near the top, and take a viewport shot. */
function shot(name: string, sel: string) {
  cy.get(sel).then((v) => {
    const page = (v[0] as HTMLElement).closest(PAGE) as HTMLElement;
    page.scrollTop += rect(v).top - 56;
  });
  cy.screenshot(name, { capture: "viewport", overwrite: true });
}

describe('a table in the page\'s flow: chrome="bare" (N12)', () => {
  beforeEach(() => {
    cy.clearLocalStorage();
  });
  afterEach(() => theme(false));

  it("1440: both tables flow between the headings, one load each, a row opens", () => {
    cy.viewport(1440, 900);
    cy.intercept("POST", "**/udc/list").as("list");
    open();
    expectBare(FIRST);
    expectBare(SECOND);
    // The view's columns: the first header is the pinned PIB, then the name.
    cy.get(`${FIRST} thead th`).should("have.length.greaterThan", 6);
    // The headings frame the tables: each table starts under its heading.
    cy.get('[data-testid="heading-largest"]').then((h) => {
      cy.get(FIRST).should((t) => {
        expect(rect(t).bottom).to.be.at.most(rect(h).top);
      });
      cy.get(SECOND).should((t) => {
        expect(rect(t).top).to.be.at.least(rect(h).bottom - 0.5);
      });
    });
    // The largest employers come in the host's default sort, largest first.
    cy.get(`${SECOND} thead th`).then((ths) => {
      const at = [...ths].findIndex((th) => th.getAttribute("data-col-id") === "employees");
      expect(at, "the employees column").to.be.at.least(0);
      cy.get(`${SECOND} ${ROWS}`).then((rows) => {
        const n = [...rows].map((r) =>
          Number((r.children[at]?.textContent ?? "0").replace(/\D/g, "")),
        );
        expect(n.length).to.eq(10);
        for (let i = 1; i < n.length; i++) expect(n[i - 1]).to.be.at.least(n[i] as number);
      });
    });
    expectPageScrolls();
    // Scroll the page to the end: no more loads (one per table, the lookups aside).
    cy.get(PAGE).scrollTo("bottom");
    cy.wait(800);
    cy.get(`${FIRST} ${ROWS}`).should("have.length", 8);
    cy.get("@list.all").then((calls) => {
      const pages = (calls as unknown as { request: { body: Record<string, unknown> } }[])
        .map((c) => c.request.body)
        .filter((b) => b.collection === "companies")
        .map((b) => JSON.stringify(b.page));
      expect(pages.filter((p) => p.includes('"limit":8'))).to.have.length(1);
      expect(pages.filter((p) => p.includes('"limit":10'))).to.have.length(1);
    });
    cy.get(`${FIRST} ${ROWS}`).eq(2).click();
    cy.get('[data-testid="opened-row"]').should("contain.text", "Opened:");
    // The headless window is 1280 px wide whatever the viewport says: a 1440 shot is a crop with
    // the runner's own scrollbar under it. The measures above are at 1440, the shots at 1280.
    cy.viewport(1280, 720);
    expectPageScrolls();
    cy.get(PAGE).scrollTo("top");
    shot("bare-1280-light", '[data-testid="heading-companies"]');
    theme(true);
    shot("bare-1280-dark", '[data-testid="heading-companies"]');
  });

  it("390: the wide table scrolls sideways in its own box, the page does not", () => {
    cy.viewport(390, 844);
    open();
    expectBare(FIRST);
    cy.get(`${FIRST} ${SCROLL}`).should((s) => {
      const el = s[0] as HTMLElement;
      expect(getComputedStyle(el).overflowX).to.eq("auto");
      expect(el.scrollWidth, "wider than its box").to.be.greaterThan(el.clientWidth);
      expect(rect(s).right, "the box inside the viewport").to.be.at.most(390.5);
    });
    expectPageScrolls();
    // Sideways inside the box: the page stays where it is.
    cy.get(`${FIRST} ${SCROLL}`).scrollTo("right");
    cy.get(`${FIRST} ${SCROLL}`).should((s) => expect(s[0]?.scrollLeft).to.be.greaterThan(0));
    cy.get(PAGE).should((p) => expect(p[0]?.scrollLeft).to.eq(0));
    cy.get(`${FIRST} ${SCROLL}`).scrollTo("left");
    shot("bare-390-light", '[data-testid="heading-companies"]');
    theme(true);
    shot("bare-390-dark", '[data-testid="heading-companies"]');
  });
});
