/*
 * 0.23.0, O2 (TCK75MTN95): `chrome.footerPlacement: "pinned"` (Infinite's last line a bar under
 * the list, where the pager stands) and `height="fit"` (the view as tall as what it shows, at most
 * what `"fill"` gives it). `/footer-fit/companies` (src/footerFit.tsx): Vivex CRM's list in a box
 * of a set height (`?box=`, 734 px by default), `?rows=N` the first N companies by PIB,
 * `?paging=pages`, `?height=fit`, `?footer=pinned`, `?pagesSize=N`, `?pageSize=N`, `?tabs=1`; the
 * toolbar is Vivex's one row. The companies view's rows are 48 px (`row_height: 48`, Vivex's are
 * 40) and its columns are wider than the pane: the table's scroller has a horizontal scrollbar at
 * its bottom, so a row "ends on" what is under the scroller at the scroller's inner bottom.
 */

// A module, so its names do not clash with another spec's in the Cypress typecheck.
export {};

const BOX = '[data-testid="footer-fit-box"]';
const VIEW = '[data-testid="data-view"]';
const FRAME = '[data-testid="data-view-frame"]';
const SCROLL = '[data-testid="table-scroll"]';
const ROWS = '[data-testid="row"]';
const BAR = '[data-testid="infinite-footer"]';
const PAGER = '[data-testid="pager"]';

const rect = (el: JQuery<HTMLElement>) => (el[0] as HTMLElement).getBoundingClientRect();
/** Where the scroller's rows end: its top, its top border and its client height (no scrollbar). */
const innerBottom = (s: JQuery<HTMLElement>) => {
  const el = s[0] as HTMLElement;
  return rect(s).top + el.clientTop + el.clientHeight;
};

function open(path: string, rows: number) {
  cy.viewport(1440, 900);
  cy.visit(path);
  cy.get(ROWS, { timeout: 15_000 }).should("have.length", rows);
}

/**
 * The box, as a picture: the same page again with `?shot=1` (at 85 %, CSS `zoom`), in a 1200 x 720
 * viewport. The headless window is 720 px tall and the page scrolls in a box of its own, which
 * Cypress does not stitch: at 100 % a 734 px box would be cut. The measures above are at 100 %.
 */
function shot(name: string, setup?: () => void) {
  cy.location().then((loc) => {
    cy.viewport(1200, 720);
    cy.visit(`${loc.pathname}${loc.search}&shot=1`);
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.at.least", 1);
    setup?.();
    cy.get(BOX).screenshot(name, { overwrite: true });
    cy.viewport(1440, 900);
  });
}

/** The frame's rect and the scroller's scroll metrics, for comparing two layouts. */
function frameOf(): Cypress.Chainable<{ top: number; bottom: number; height: number }> {
  return cy.get(FRAME).then((f) => {
    const r = rect(f);
    return { top: r.top, bottom: r.bottom, height: r.height };
  });
}

describe('Infinite: chrome.footerPlacement "pinned" (O2)', () => {
  beforeEach(() => cy.clearLocalStorage());

  it("23 rows in a 600 px box: the bar is in view without scrolling, the rows scroll above it", () => {
    open("/footer-fit/companies?rows=23&footer=pinned&box=600", 23);
    cy.get(BAR)
      .should("have.attr", "data-placement", "pinned")
      .and("contain.text", "All 23 rows loaded")
      .and("be.visible");
    // A bar of its own under the scroller, not inside it; the pager's 2.75 rem and top line.
    cy.get(SCROLL).then((s) => {
      cy.get(BAR).should((bar) => {
        expect(s[0]?.contains(bar[0] as Node), "bar outside the scroller").to.equal(false);
        expect(
          Math.abs(rect(bar).top - rect(s).bottom),
          "bar right under the scroller",
        ).to.be.lessThan(1);
        expect(rect(bar).height).to.be.within(44, 46);
        expect(getComputedStyle(bar[0] as HTMLElement).borderTopWidth).to.equal("1px");
      });
    });
    // The bar closes the frame, and the frame stays inside the box (the box is 600 px).
    cy.get(FRAME).then((frame) => {
      cy.get(BAR).should((bar) => {
        expect(
          Math.abs(rect(frame).bottom - rect(bar).bottom),
          "bar ends the frame",
        ).to.be.lessThan(2);
      });
      cy.get(BOX).should((box) => {
        expect(rect(frame).bottom).to.be.at.most(rect(box).bottom);
      });
    });
    // The rows scroll inside: 23 × 48 px do not fit.
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      expect(el.scrollHeight, "rows scroll inside").to.be.greaterThan(el.clientHeight + 100);
    });
    cy.get(BAR).then((bar) => {
      const before = rect(bar).top;
      cy.get(SCROLL).scrollTo("bottom");
      cy.get(BAR).should((b) => {
        expect(rect(b).top, "the bar does not move").to.be.closeTo(before, 0.5);
      });
      cy.get(SCROLL).then((s) => {
        cy.get(ROWS)
          .last()
          .should((last) => {
            // The scroller's 1 px sentinel follows the last row under `"fill"`.
            expect(
              Math.abs(rect(last).bottom - innerBottom(s)),
              "the last row ends the scroller",
            ).to.be.lessThan(2);
            expect(innerBottom(s)).to.be.at.most(before + 0.5);
          });
      });
    });
    shot("footer-fit-infinite-pinned-23");
  });

  it("a long list: the bar stays in view, keeps its height, and the next page still loads", () => {
    open("/footer-fit/companies?footer=pinned&box=600&pageSize=20", 20);
    cy.get(BAR).should("be.visible").and("have.attr", "data-placement", "pinned");
    cy.get(BAR).then((bar) => {
      const height = rect(bar).height;
      cy.get(SCROLL).scrollTo("bottom");
      cy.get(ROWS, { timeout: 10_000 }).should("have.length.greaterThan", 20);
      cy.get(BAR).should((b) => expect(rect(b).height).to.be.closeTo(height, 0.5));
    });
  });

  it("the cards: the bar under the grid", () => {
    open("/footer-fit/companies?rows=23&footer=pinned&box=600&tabs=1", 23);
    cy.get('[data-testid="tab-cards"]').click();
    cy.get('[data-testid="card"]').should("have.length", 23);
    cy.get('[data-testid="cards-scroll"]').then((s) => {
      cy.get(BAR).should((bar) => {
        expect(s[0]?.contains(bar[0] as Node)).to.equal(false);
        expect(Math.abs(rect(bar).top - rect(s).bottom)).to.be.lessThan(1);
      });
    });
    cy.get(BAR).should("be.visible").and("contain.text", "All 23 rows loaded");
    shot("footer-fit-cards-pinned-23", () => {
      cy.get('[data-testid="tab-cards"]').click();
      cy.get('[data-testid="card"]').should("have.length", 23);
    });
  });

  it('neither option: the line is the scroller\'s last thing, as in 0.22, and "fill" fills', () => {
    open("/footer-fit/companies?rows=23&box=600", 23);
    cy.get(VIEW).should("have.attr", "data-height", "fill");
    cy.get(BAR).should("have.attr", "data-placement", "inline");
    cy.get(SCROLL).then((s) => {
      cy.get(BAR).should((bar) => expect(s[0]?.contains(bar[0] as Node)).to.equal(true));
    });
  });
});

describe('height="fit" (O2)', () => {
  beforeEach(() => cy.clearLocalStorage());

  it("Pages, 10 rows in a 734 px box: header + 10 rows + pager, nothing empty in the card", () => {
    open("/footer-fit/companies?paging=pages&height=fit", 10);
    cy.get(VIEW).should("have.attr", "data-height", "fit");
    cy.get(PAGER).should("be.visible");
    // No inner scroll, the last row ends the scroller, the pager is right under it and ends the frame.
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      expect(el.scrollHeight, "no inner scroll").to.be.at.most(el.clientHeight + 1);
    });
    cy.get(SCROLL).then((s) => {
      cy.get(ROWS)
        .last()
        .should((last) => {
          expect(
            Math.abs(innerBottom(s) - rect(last).bottom),
            "no blank under the last row",
          ).to.be.lessThan(2);
        });
      cy.get(PAGER).should((pager) => {
        expect(
          Math.abs(rect(pager).top - rect(s).bottom),
          "pager under the scroller",
        ).to.be.lessThan(1);
      });
    });
    cy.get(FRAME).then((frame) => {
      cy.get(PAGER).should((pager) => {
        expect(
          Math.abs(rect(frame).bottom - rect(pager).bottom),
          "pager ends the frame",
        ).to.be.lessThan(2);
      });
      // The header row and the 10 rows are the scroller: 10 × 48 px plus the header row.
      cy.get(SCROLL).should((s) => {
        expect((s[0] as HTMLElement).clientHeight).to.be.within(10 * 48 + 30, 10 * 48 + 50);
      });
      cy.get(BOX).should((box) => {
        // The box's rest under the card: more than the frame's 24 px margin.
        expect(
          rect(box).bottom - rect(frame).bottom,
          "the card ends above the box",
        ).to.be.greaterThan(24 + 30);
      });
    });
    shot("footer-fit-pages-10");
  });

  it('Pages, 10 rows without "fit": the 0.22 frame fills the box, empty under the rows', () => {
    open("/footer-fit/companies?paging=pages", 10);
    cy.get(SCROLL).then((s) => {
      cy.get(ROWS)
        .last()
        .should((last) => {
          expect(innerBottom(s) - rect(last).bottom, "blank under the last row").to.be.greaterThan(
            30,
          );
        });
    });
    shot("footer-fit-pages-10-fill");
  });

  it('Pages, 50 rows: as "fill", the frame fills, the rows scroll inside, the pager at the bottom', () => {
    open("/footer-fit/companies?paging=pages&pagesSize=50", 50);
    frameOf().then((fill) => {
      open("/footer-fit/companies?paging=pages&pagesSize=50&height=fit", 50);
      cy.get(VIEW).should("have.attr", "data-height", "fit");
      frameOf().should((fit) => {
        expect(fit.top).to.be.closeTo(fill.top, 1);
        expect(fit.bottom, "the same frame as fill").to.be.closeTo(fill.bottom, 1);
      });
    });
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      expect(el.scrollHeight, "rows scroll inside").to.be.greaterThan(el.clientHeight + 100);
    });
    cy.get(FRAME).then((frame) => {
      cy.get(PAGER).should((pager) => {
        expect(Math.abs(rect(frame).bottom - rect(pager).bottom)).to.be.lessThan(2);
      });
    });
    shot("footer-fit-pages-50");
  });

  it("Infinite, 5 rows, pinned: the frame ends under its bar", () => {
    open("/footer-fit/companies?rows=5&height=fit&footer=pinned", 5);
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      expect(el.scrollHeight).to.be.at.most(el.clientHeight + 1);
    });
    cy.get(SCROLL).then((s) => {
      cy.get(ROWS)
        .last()
        .should((last) => {
          expect(Math.abs(innerBottom(s) - rect(last).bottom)).to.be.lessThan(2);
        });
      cy.get(BAR).should((bar) => {
        expect(Math.abs(rect(bar).top - rect(s).bottom)).to.be.lessThan(1);
      });
    });
    cy.get(FRAME).then((frame) => {
      cy.get(BAR).should((bar) => {
        expect(Math.abs(rect(frame).bottom - rect(bar).bottom)).to.be.lessThan(2);
      });
    });
    shot("footer-fit-infinite-5-pinned");
  });

  it("Infinite, all 200 rows loading: fills the box, the row window and loading work inside", () => {
    open("/footer-fit/companies?height=fit&footer=pinned&pageSize=50", 50);
    cy.get(FRAME).then((frame) => {
      cy.get(BOX).should((box) => {
        // The frame's own 24 px margin under it, as under "fill".
        expect(rect(box).bottom - rect(frame).bottom).to.be.within(20, 28);
      });
    });
    cy.get(SCROLL).scrollTo("bottom");
    cy.get(ROWS, { timeout: 10_000 }).should("have.length.greaterThan", 50);
  });
});
