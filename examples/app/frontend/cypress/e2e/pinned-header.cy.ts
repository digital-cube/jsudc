/*
 * Q6 (c), TCK23EY97D: the header cell of a pinned column is over the body's pinned cells and over
 * the other header cells while the table is scrolled both ways, in Infinite with every row
 * mounted and with the row window on.
 */
import {
  eachScreen,
  expectAdjacent,
  expectCovering,
  expectOnTop,
  layout,
  open,
  pinnedHooks,
  scrollTo,
} from "../support/pinned";

describe("the pinned header cell in a content-sized table (Q6 c)", () => {
  pinnedHooks();

  eachScreen(({ w, h, dark, on }) => {
    for (const virtual of [false, true])
      it(`is on top, scrolled both ways: ${on}${virtual ? ", row window" : ""}`, () => {
        cy.viewport(w, h);
        open(`companies${virtual ? "?virtualize=1" : ""}`, dark);
        // The row window holds the measured widths, so its table is fixed from the first rows on.
        layout(virtual ? "fixed" : "auto");
        for (const [x, y] of [
          [150, 110],
          [180, 700],
          [90, 1400],
        ] as const) {
          scrollTo(x, y);
          for (const field of ["pib", "name"]) {
            expectOnTop(field);
            expectCovering(field, "its body cells");
          }
          // The unpinned headers slide under the second pinned one first.
          expectCovering("name", "another header cell");
          expectAdjacent("pib", "name");
        }
      });
  });
});
