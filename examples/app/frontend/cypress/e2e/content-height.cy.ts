/*
 * 0.22.0, N11 (TCKKMQ3RXY): `UdcDataView height="content" maxRows={10}`, a list as tall as its
 * rows inside a record page that scrolls as a whole. `/record/companies`: a block of text, the
 * companies list (`?rows=N` the first N by PIB), another block of text. The companies view's
 * rows are 48 px (`row_height: 48`).
 */

// A module, so its names do not clash with another spec's in the Cypress typecheck.
export {};

const VIEW = '[data-testid="data-view"]';
const FRAME = '[data-testid="data-view-frame"]';
const SCROLL = '[data-testid="table-scroll"]';
const ROWS = '[data-testid="row"]';
const AFTER = '[data-testid="record-after"]';
const PAGE = '[data-testid="record-page"]';
const FOOTER = '[data-testid="infinite-footer"]';
const TOOLBAR = '[data-testid="toolbar"]';

const rect = (el: JQuery<HTMLElement>) => (el[0] as HTMLElement).getBoundingClientRect();

/** The view ends where the next block starts, and the scroller does not scroll. */
function expectNoGapNoInnerScroll() {
  cy.get(VIEW).then((view) => {
    cy.get(AFTER).should((after) => {
      expect(Math.abs(rect(after).top - rect(view).bottom), "gap under the view").to.be.lessThan(1);
    });
  });
  cy.get(SCROLL).should((s) => {
    const el = s[0] as HTMLElement;
    expect(el.scrollHeight, "no inner scroll").to.be.at.most(el.clientHeight + 1);
  });
}

/**
 * The view and the top of the block after it, in a viewport shot. The headless window is 1280 x
 * 720 px whatever the viewport says (a larger viewport is scaled, and an element shot past its
 * edge fails to crop), and the record page scrolls in a box of its own, which Cypress does not
 * scroll to stitch a tall element: the page is scrolled so the view's end and 72 px of the next
 * block show (its top too when it fits), and the shot is taken at 1200 x 720, after the 1440 x
 * 900 measures.
 */
function shot(name: string, width: number, height = 720) {
  cy.viewport(width, height);
  cy.get(VIEW).then((v) => {
    const page = (v[0] as HTMLElement).closest(PAGE) as HTMLElement;
    const r = rect(v);
    const below = r.bottom + 72 - height;
    if (below > 0) page.scrollTop += Math.min(below, Math.max(0, r.top - 8));
  });
  cy.screenshot(name, { capture: "viewport", overwrite: true });
}

describe("a list as tall as its rows (N11)", () => {
  beforeEach(() => {
    cy.clearLocalStorage();
  });

  it("2 rows: toolbar, header, 2 rows, footer, and the next block right under it", () => {
    cy.viewport(1440, 900);
    cy.visit("/record/companies?rows=2");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 2);
    cy.get(FOOTER).should("contain.text", "2");
    cy.get(VIEW).should("have.attr", "data-height", "content");
    cy.get(SCROLL).should("have.attr", "data-max-rows", "10");
    expectNoGapNoInnerScroll();
    // The footer is the scroller's last thing: no blank space under the last row but it.
    cy.get(ROWS)
      .last()
      .then((last) => {
        cy.get(FOOTER).should((footer) => {
          expect(Math.abs(rect(footer).top - rect(last).bottom)).to.be.lessThan(1);
        });
      });
    // The scroller's box ends at the footer (a sideways scrollbar under it, where the columns
    // are wider than the page, is the scroller's own).
    cy.get(SCROLL).then((s) => {
      const el = s[0] as HTMLElement;
      cy.get(FOOTER).should((footer) => {
        const inner = rect(s).top + el.clientTop + el.clientHeight;
        expect(Math.abs(inner - rect(footer).bottom)).to.be.lessThan(2);
      });
    });
    cy.get(FRAME).then((frame) => {
      cy.get(SCROLL).should((s) => {
        expect(
          Math.abs(rect(frame).bottom - rect(s).bottom),
          "scroller ends the frame",
        ).to.be.lessThan(2);
      });
    });
    shot("content-height-2-rows-desktop", 1200);
  });

  it("2 rows at 390 px: the toolbar wraps and the footer stays inside and visible", () => {
    cy.viewport(390, 844);
    cy.visit("/record/companies?rows=2");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 2);
    // Wrapped: taller than one line of 32 px controls and its padding.
    cy.get(TOOLBAR).should((t) => expect(rect(t).height).to.be.greaterThan(60));
    expectNoGapNoInnerScroll();
    cy.get(FRAME).then((frame) => {
      cy.get(FOOTER)
        .should("be.visible")
        .should((footer) => {
          expect(rect(footer).bottom).to.be.at.most(rect(frame).bottom + 0.5);
          expect(rect(footer).top).to.be.at.least(rect(frame).top);
        });
    });
    shot("content-height-2-rows-390", 390, 720);
  });

  it("0 rows: the empty state at its own height, the next block under it", () => {
    cy.viewport(1440, 900);
    cy.visit("/record/companies?rows=0");
    cy.get('[data-testid="table-empty-row"]', { timeout: 15_000 }).should("be.visible");
    cy.get(ROWS).should("not.exist");
    // The scroller holds the header row and the empty state, nothing more.
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      const head = (el.querySelector("thead") as HTMLElement).offsetHeight;
      const empty = (el.querySelector('[data-testid="table-empty-row"]') as HTMLElement)
        .offsetHeight;
      expect(empty, "the empty state's own height").to.be.lessThan(400);
      expect(Math.abs(el.clientHeight - head - empty)).to.be.lessThan(2);
    });
    expectNoGapNoInnerScroll();
    shot("content-height-0-rows", 1200);
  });

  it("25 rows in Infinite: 10 rows tall, scrolls inside, loads the rest at the end", () => {
    cy.viewport(1440, 900);
    cy.visit("/record/companies?rows=25&pageSize=10");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 10);
    // The box: the header row and exactly 10 rows.
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      const head = el.querySelector("thead") as HTMLElement;
      const row = el.querySelector("tr[data-row-id]") as HTMLElement;
      const want = head.offsetHeight + 10 * row.getBoundingClientRect().height;
      expect(Math.abs(el.clientHeight - want), `box ${el.clientHeight} vs ${want}`).to.be.lessThan(
        2,
      );
      expect(el.scrollHeight).to.be.greaterThan(el.clientHeight);
    });
    cy.get(VIEW).then((view) => {
      cy.get(AFTER).should((after) => {
        expect(Math.abs(rect(after).top - rect(view).bottom)).to.be.lessThan(1);
      });
    });
    shot("content-height-25-rows", 1200);
    cy.viewport(1440, 900);
    // Scrolling inside loads more, up to all 25, and leaves the page where it stood.
    let pageTop = 0;
    cy.get(PAGE).then((p) => {
      pageTop = (p[0] as HTMLElement).scrollTop;
    });
    cy.get(SCROLL).scrollTo("bottom");
    cy.get(ROWS).should("have.length.greaterThan", 10);
    cy.get(SCROLL).scrollTo("bottom");
    cy.get(SCROLL).scrollTo("bottom");
    cy.get(ROWS).should("have.length", 25);
    cy.get(FOOTER).should("contain.text", "25");
    // The page did not scroll: the inner box did.
    cy.get(PAGE).should((p) => expect((p[0] as HTMLElement).scrollTop).to.eq(pageTop));
  });

  it("Pages with a page of 10: no inner scrollbar", () => {
    cy.viewport(1440, 900);
    cy.visit("/record/companies?rows=25&paging=pages");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 10);
    cy.get('[data-testid="pager"]').should("be.visible");
    expectNoGapNoInnerScroll();
  });

  it("without maxRows every row is in the page's flow and the page's scroll loads more", () => {
    cy.viewport(1440, 900);
    cy.visit("/record/companies?maxRows=0&pageSize=20");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 20);
    cy.get(SCROLL).should("not.have.attr", "data-max-rows");
    expectNoGapNoInnerScroll();
    cy.get(PAGE).scrollTo("bottom");
    cy.get(ROWS).should("have.length.greaterThan", 20);
  });

  it("a tab that needs a height gets a box of its own, not 0 px", () => {
    cy.viewport(1440, 900);
    cy.visit("/record/companies?rows=2");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 2);
    cy.get('[data-testid="tab-map"]').click();
    cy.get(FRAME)
      .should("have.attr", "data-fill-box", "true")
      .should((f) => expect(rect(f).height).to.be.closeTo(480, 2));
  });

  it("height left out: the view still fills its parent and scrolls inside", () => {
    cy.viewport(1440, 900);
    cy.visit("/udc/companies");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 50);
    // The sizes the layout draws, first, for an A/B against a build of 0.21 (the run empties
    // the screenshots folder: copy the file out after it).
    cy.document().then((doc) => {
      const pick = (sel: string) => {
        const r = (doc.querySelector(sel) as HTMLElement).getBoundingClientRect();
        return [r.top, r.left, r.width, r.height].map((n) => Math.round(n * 10) / 10);
      };
      cy.writeFile("cypress/screenshots/content-height-fill-rects.json", {
        view: pick(VIEW),
        frame: pick(FRAME),
        toolbar: pick(TOOLBAR),
        scroll: pick(SCROLL),
        table: pick('[data-part="table"]'),
      });
    });
    cy.get(VIEW)
      .should("have.attr", "data-height", "fill")
      .then((view) => {
        const parent = (view[0] as HTMLElement).parentElement as HTMLElement;
        expect(Math.abs(rect(view).height - parent.getBoundingClientRect().height)).to.be.lessThan(
          1,
        );
      });
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      expect(el.scrollHeight).to.be.greaterThan(el.clientHeight);
      expect(el.style.maxHeight).to.eq("");
    });
  });
});
