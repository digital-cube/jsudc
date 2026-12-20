/*
 * P1 (TCK5TPFW2F): `chrome.footerPlacement: "after-rows"`, the footer follows the rows. Under
 * `height="fill"` Infinite's bar (and the pager of Pages) stands right under the last row while
 * the rows are fewer than the frame holds, and the frame keeps its height, empty under the bar;
 * once the rows fill the frame it is `"pinned"`. `chrome.pager.afterRows: "center"` stands the
 * pager in the middle of the room left. `/footer-fit/companies` (src/footerFit.tsx, 0.23.0's
 * route): `?footer=after-rows|pinned|inline`, `?pagerAt=center`, `?rows=N`, `?paging=pages`,
 * `?box=`, `?tabs=1`. The companies view's columns are wider than the pane, so the table's
 * scroller has a horizontal scrollbar at its bottom: the rows end at the scroller's inner bottom
 * and the bar stands at its outer bottom, the scrollbar between them (see footer-fit.cy.ts).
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
const ROOM_BELOW = '[data-testid="footer-room-below"]';
const ROOM_ABOVE = '[data-testid="footer-room-above"]';

const rect = (el: JQuery<HTMLElement>) => (el[0] as HTMLElement).getBoundingClientRect();
/** Where the scroller's rows end: its top, its top border and its client height (no scrollbar). */
const innerBottom = (s: JQuery<HTMLElement>) => {
  const el = s[0] as HTMLElement;
  return rect(s).top + el.clientTop + el.clientHeight;
};
/** The scroller's horizontal scrollbar (and bottom border): what stands between rows and bar. */
const underRows = (s: JQuery<HTMLElement>) => rect(s).bottom - innerBottom(s);

function open(path: string, rows: number) {
  cy.viewport(1440, 900);
  cy.visit(path);
  cy.get(ROWS, { timeout: 15_000 }).should("have.length", rows);
}

/** The box at 85 % (`?shot=1`) in a 1200 x 720 window, as footer-fit.cy.ts takes it. */
function shot(name: string) {
  cy.location().then((loc) => {
    cy.viewport(1200, 720);
    cy.visit(`${loc.pathname}${loc.search}&shot=1`);
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.at.least", 1);
    cy.get(BOX).screenshot(name, { overwrite: true });
    cy.viewport(1440, 900);
  });
}

function frameOf(): Cypress.Chainable<{ top: number; bottom: number }> {
  return cy.get(FRAME).then((f) => ({ top: rect(f).top, bottom: rect(f).bottom }));
}

/** The frame of the same list under another placement: unchanged by `after-rows`. */
function sameFrameAs(path: string, rows: number) {
  frameOf().then((mine) => {
    open(path, rows);
    frameOf().should((other) => {
      expect(other.top).to.be.closeTo(mine.top, 1);
      expect(other.bottom, "the frame keeps its height").to.be.closeTo(mine.bottom, 1);
    });
  });
}

describe('Infinite: chrome.footerPlacement "after-rows" (P1)', () => {
  beforeEach(() => cy.clearLocalStorage());

  it("4 rows under fill: the bar right under the last row, the frame to the box's foot", () => {
    open("/footer-fit/companies?rows=4&footer=after-rows", 4);
    cy.get(VIEW).should("have.attr", "data-height", "fill");
    cy.get(BAR)
      .should("have.attr", "data-placement", "after-rows")
      .and("contain.text", "All 4 rows loaded")
      .and("be.visible");
    // The scroller as tall as its rows: no inner scroll, the last row ends it.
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
            "the last row ends the scroller",
          ).to.be.lessThan(1);
        });
      cy.get(ROWS)
        .last()
        .then((last) => {
          cy.get(BAR).should((bar) => {
            expect(
              Math.abs(rect(bar).top - rect(s).bottom),
              "bar right under the scroller",
            ).to.be.lessThan(1);
            // The bar's top is the last row's bottom, but for the scroller's horizontal scrollbar.
            expect(rect(bar).top - rect(last).bottom).to.be.closeTo(underRows(s), 1);
            // Drawn as the pinned bar: the pager's 2.75 rem and its top line.
            expect(rect(bar).height).to.be.within(44, 46);
            expect(getComputedStyle(bar[0] as HTMLElement).borderTopWidth).to.equal("1px");
          });
        });
    });
    // The frame keeps its height: its foot far under the bar, the room empty between.
    cy.get(FRAME).then((frame) => {
      cy.get(BAR).should((bar) => {
        expect(rect(frame).bottom - rect(bar).bottom, "room under the bar").to.be.greaterThan(300);
      });
      cy.get(ROOM_BELOW).should((room) => {
        expect(room.children().length).to.equal(0);
        expect(Math.abs(rect(frame).bottom - rect(room).bottom), "room to the foot").to.be.lessThan(
          2,
        );
      });
      cy.get(BOX).should((box) => {
        // The frame's own 24 px margin under it, as under "fill".
        expect(rect(box).bottom - rect(frame).bottom).to.be.within(20, 28);
      });
    });
    sameFrameAs("/footer-fit/companies?rows=4&footer=pinned", 4);
    open("/footer-fit/companies?rows=4&footer=after-rows", 4);
    shot("footer-after-rows-infinite-4");
  });

  it("23 rows in a 600 px box: as pinned, the bar at the frame's foot, the rows scroll above it", () => {
    open("/footer-fit/companies?rows=23&footer=after-rows&box=600", 23);
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      expect(el.scrollHeight, "rows scroll inside").to.be.greaterThan(el.clientHeight + 100);
    });
    cy.get(FRAME).then((frame) => {
      cy.get(BAR).should((bar) => {
        expect(
          Math.abs(rect(frame).bottom - rect(bar).bottom),
          "bar ends the frame",
        ).to.be.lessThan(2);
      });
    });
    cy.get(ROOM_BELOW).should((room) => expect(rect(room).height).to.be.lessThan(0.5));
    cy.get(BAR).then((bar) => {
      const before = rect(bar).top;
      cy.get(SCROLL).scrollTo("bottom");
      cy.get(BAR).should((b) => {
        expect(rect(b).top, "the bar does not move").to.be.closeTo(before, 0.5);
      });
    });
    sameFrameAs("/footer-fit/companies?rows=23&footer=pinned&box=600", 23);
    cy.get(SCROLL).then((pinned) => {
      const pinnedHeight = rect(pinned).height;
      open("/footer-fit/companies?rows=23&footer=after-rows&box=600", 23);
      cy.get(SCROLL).should((s) =>
        expect(rect(s).height, "the scroller as pinned's").to.be.closeTo(pinnedHeight, 1),
      );
    });
    shot("footer-after-rows-infinite-23");
  });

  it("a long list: the bar at the foot, and the next page still loads", () => {
    open("/footer-fit/companies?footer=after-rows&box=600&pageSize=20", 20);
    cy.get(SCROLL).scrollTo("bottom");
    cy.get(ROWS, { timeout: 10_000 }).should("have.length.greaterThan", 20);
    cy.get(FRAME).then((frame) => {
      cy.get(BAR).should((bar) => {
        expect(Math.abs(rect(frame).bottom - rect(bar).bottom)).to.be.lessThan(2);
      });
    });
  });

  it("the cards: the bar under the last card, the room under it", () => {
    // Three cards: one row of the grid at 1440 px.
    open("/footer-fit/companies?rows=3&footer=after-rows&tabs=1", 3);
    cy.get('[data-testid="tab-cards"]').click();
    cy.get('[data-testid="card"]').should("have.length", 3);
    cy.get('[data-testid="cards-scroll"]').then((s) => {
      cy.get(BAR).should((bar) => {
        expect(s[0]?.contains(bar[0] as Node)).to.equal(false);
        expect(Math.abs(rect(bar).top - rect(s).bottom)).to.be.lessThan(1);
      });
      cy.get('[data-testid="card"]')
        .last()
        .should((card) => {
          // The grid's 16 px padding under the last card, then the bar.
          expect(rect(s).bottom - rect(card).bottom).to.be.within(14, 18);
        });
    });
    cy.get(FRAME).then((frame) => {
      cy.get(BAR).should((bar) => {
        expect(rect(frame).bottom - rect(bar).bottom, "room under the bar").to.be.greaterThan(150);
      });
      cy.get(ROOM_BELOW).should((room) => {
        expect(Math.abs(rect(frame).bottom - rect(room).bottom)).to.be.lessThan(2);
      });
    });
  });

  it('under "fit" it is "pinned": the frame ends under its bar', () => {
    open("/footer-fit/companies?rows=4&footer=after-rows&height=fit", 4);
    cy.get(VIEW).should("have.attr", "data-height", "fit");
    cy.get(ROOM_BELOW).should("not.exist");
    cy.get(FRAME).then((frame) => {
      cy.get(BAR).should((bar) => {
        expect(Math.abs(rect(frame).bottom - rect(bar).bottom)).to.be.lessThan(2);
      });
    });
  });
});

describe('Pages: "after-rows" and chrome.pager.afterRows "center" (P1)', () => {
  beforeEach(() => cy.clearLocalStorage());

  it("4 rows: the pager right under the last row, the frame keeps its height", () => {
    open("/footer-fit/companies?rows=4&paging=pages&footer=after-rows", 4);
    cy.get(SCROLL).then((s) => {
      cy.get(PAGER).should((pager) => {
        expect(Math.abs(rect(pager).top - rect(s).bottom)).to.be.lessThan(1);
        expect(rect(pager).height).to.be.within(44, 46);
      });
    });
    cy.get(ROOM_ABOVE).should("not.exist");
    cy.get(FRAME).then((frame) => {
      cy.get(PAGER).should((pager) => {
        expect(rect(frame).bottom - rect(pager).bottom).to.be.greaterThan(300);
      });
    });
    sameFrameAs("/footer-fit/companies?rows=4&paging=pages", 4);
    open("/footer-fit/companies?rows=4&paging=pages&footer=after-rows", 4);
    shot("footer-after-rows-pages-4");
  });

  it("centred: the pager's middle is the middle of the room under the rows", () => {
    open("/footer-fit/companies?rows=4&paging=pages&footer=after-rows&pagerAt=center", 4);
    cy.get(SCROLL).then((s) => {
      cy.get('[data-part="table"]').then((root) => {
        cy.get(PAGER).should((pager) => {
          const p = rect(pager);
          // The room: from under the rows (the scroller's foot) to the frame's foot (the
          // table's own foot, inside the frame's border).
          const room = (rect(s).bottom + rect(root).bottom) / 2;
          expect((p.top + p.bottom) / 2, "pager centred in the room").to.be.closeTo(room, 1);
          expect(p.height, "its own height").to.be.within(44, 46);
          expect(p.top - rect(s).bottom, "room above it").to.be.greaterThan(150);
        });
      });
    });
    cy.get(ROOM_ABOVE).then((above) => {
      cy.get(ROOM_BELOW).should((below) => {
        expect(rect(below).height).to.be.closeTo(rect(above).height, 1);
      });
    });
    shot("footer-after-rows-pages-4-center");
  });

  it("centred, 50 rows: no room left, the pager at the frame's foot as before", () => {
    open("/footer-fit/companies?paging=pages&pagesSize=50&footer=after-rows&pagerAt=center", 50);
    cy.get(ROOM_ABOVE).should((r) => expect(rect(r).height).to.be.lessThan(0.5));
    cy.get(FRAME).then((frame) => {
      cy.get(PAGER).should((pager) => {
        expect(Math.abs(rect(frame).bottom - rect(pager).bottom)).to.be.lessThan(2);
      });
    });
    cy.get(SCROLL).should((s) => {
      const el = s[0] as HTMLElement;
      expect(el.scrollHeight).to.be.greaterThan(el.clientHeight + 100);
    });
  });
});

describe('"pinned" and "inline" unchanged (P1)', () => {
  beforeEach(() => cy.clearLocalStorage());

  it("pinned, 4 rows: the bar at the frame's foot, no room", () => {
    open("/footer-fit/companies?rows=4&footer=pinned", 4);
    cy.get(BAR).should("have.attr", "data-placement", "pinned");
    cy.get(ROOM_BELOW).should("not.exist");
    cy.get(FRAME).then((frame) => {
      cy.get(BAR).should((bar) => {
        expect(Math.abs(rect(frame).bottom - rect(bar).bottom)).to.be.lessThan(2);
      });
    });
  });

  it("inline, 4 rows: the line inside the scroller", () => {
    open("/footer-fit/companies?rows=4&footer=inline", 4);
    cy.get(BAR).should("have.attr", "data-placement", "inline");
    cy.get(SCROLL).then((s) => {
      cy.get(BAR).should((bar) => expect(s[0]?.contains(bar[0] as Node)).to.equal(true));
    });
    cy.get(ROOM_BELOW).should("not.exist");
  });

  it('Pages, pinned with pager.afterRows "center": the pager at the foot as in 0.23.0', () => {
    open("/footer-fit/companies?rows=4&paging=pages&footer=pinned&pagerAt=center", 4);
    cy.get(ROOM_ABOVE).should("not.exist");
    cy.get(FRAME).then((frame) => {
      cy.get(PAGER).should((pager) => {
        expect(Math.abs(rect(frame).bottom - rect(pager).bottom)).to.be.lessThan(2);
      });
    });
  });
});
