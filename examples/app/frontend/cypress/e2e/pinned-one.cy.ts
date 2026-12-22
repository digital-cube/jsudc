/*
 * Q6 (a), TCK23EY97D: one pinned column in a content-sized table (`repos`) stays put and its
 * shadow shows once the table is scrolled sideways, before and after the first drag freezes the
 * widths.
 */
import {
  drag,
  eachScreen,
  expectAtLeft,
  expectShadow,
  layout,
  open,
  pinnedHooks,
  scrollTo,
} from "../support/pinned";

describe("one pinned column in a content-sized table (Q6 a)", () => {
  pinnedHooks();

  eachScreen(({ w, h, dark, on }) => {
    it(`stays put, its shadow with the sideways scroll: ${on}`, () => {
      cy.viewport(w, h);
      open("repos?tab=table", dark);
      layout("auto");
      for (const frozen of [false, true]) {
        if (frozen) {
          drag("name", -10);
          layout("fixed");
        }
        expectAtLeft("name");
        expectShadow("name", false);
        scrollTo(1, 0);
        expectShadow("name", true);
        scrollTo(180, 0);
        expectAtLeft("name");
        expectShadow("name", true);
        scrollTo(0, 0);
        expectShadow("name", false);
      }
    });
  });
});
