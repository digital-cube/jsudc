/*
 * 0.23.0, O1 (TCK35NTT3Q): the data view's toolbar at narrow widths. The groups after the search
 * share one wrapping row: a group goes to the next row only when it does not fit beside the
 * previous one. A host's slot is as wide as its content and never wider than the row; a filter
 * group with nothing in it is not drawn (no gap); the info group stays at the row's end.
 *
 * `/toolbar-wrap/companies` (src/toolbarWrap.tsx): Vivex CRM's list. The toolbar outside the
 * frame, the paging toggle in it, no count / chips / filter builder / live dot, the tokens at
 * 28 px / 12 px, a 70 px Filter button after the search; under 640 px the search takes a line of
 * its own. `?pane=<px>` draws it in a pane that wide, `?overview=1` adds a 28 px button before the
 * toggle, `?columns=icon` a 28 px "Table columns" button of the host's, `?columns=1` the view's own
 * columns menu, `?after=long` a Filter label wider than a phone's row.
 */

// A module, so its names do not clash with another spec's in the Cypress typecheck.
export {};

const TOOLBAR = '[data-testid="toolbar"]';
const GAP = 8;

interface Box {
  part: string;
  left: number;
  top: number;
  right: number;
  width: number;
  height: number;
}

interface Bar {
  width: number;
  height: number;
  scrollWidth: number;
  clientWidth: number;
  groups: Box[];
}

function open(path: string, width: number, height = 900) {
  cy.viewport(width, height);
  cy.visit(path);
  cy.get('[data-testid="row"]', { timeout: 15_000 }).should("have.length.at.least", 1);
  cy.get(TOOLBAR).should("be.visible");
}

/** The toolbar's box and its groups' boxes, relative to the toolbar, in whole px. */
function measure(): Cypress.Chainable<Bar> {
  return cy.get(TOOLBAR).then(($t) => {
    const bar = $t[0] as HTMLElement;
    const r = bar.getBoundingClientRect();
    const groups = Array.from(bar.children).map((c) => {
      const k = c.getBoundingClientRect();
      return {
        part: c.getAttribute("data-part") ?? c.tagName,
        left: Math.round(k.left - r.left),
        top: Math.round(k.top - r.top),
        right: Math.round(k.right - r.left),
        width: Math.round(k.width),
        height: Math.round(k.height),
      };
    });
    return {
      width: Math.round(r.width),
      height: Math.round(r.height),
      scrollWidth: bar.scrollWidth,
      clientWidth: bar.clientWidth,
      groups,
    };
  });
}

/** The tops of the rows the groups stand on, top to bottom. */
const rows = (bar: Bar) => [...new Set(bar.groups.map((g) => g.top))].sort((a, b) => a - b);
const group = (bar: Bar, part: string) => {
  const g = bar.groups.find((x) => x.part === part);
  if (!g) throw new Error(`no ${part}`);
  return g;
};

/**
 * The rule: every group that starts a row after the first did not fit beside the group before
 * it, and nothing runs past the toolbar's right edge.
 */
function wrapsOnlyWhenFull(bar: Bar) {
  bar.groups.forEach((g, i) => {
    expect(g.right, `${g.part} inside the toolbar`).to.be.at.most(bar.width);
    const prev = bar.groups[i - 1];
    if (prev && g.top > prev.top) {
      expect(prev.right + GAP + g.width, `${g.part} did not fit beside ${prev.part}`).to.be.above(
        bar.width,
      );
    }
  });
  expect(bar.scrollWidth, "no sideways scroll").to.be.at.most(bar.clientWidth);
}

describe("O1: the toolbar's groups at narrow widths", () => {
  it("390 px: the search, then Filter and Pages · Infinite side by side — two rows, 64 px", () => {
    open("/toolbar-wrap/companies", 390, 844);
    cy.get('[data-part="toolbar-filters"]').should("not.exist");
    measure().then((bar) => {
      expect(bar.groups.map((g) => g.part)).to.deep.equal([
        "toolbar-search",
        "toolbar-after-search",
        "toolbar-info",
      ]);
      expect(bar.height).to.equal(64);
      expect(rows(bar)).to.deep.equal([0, 36]);
      const search = group(bar, "toolbar-search");
      expect(search.width, "the search across the row").to.equal(bar.width);
      const filter = group(bar, "toolbar-after-search");
      const info = group(bar, "toolbar-info");
      expect(filter.width, "the slot as wide as its button").to.equal(70);
      expect(filter.top).to.equal(36);
      expect(info.top, "the toggle beside Filter").to.equal(36);
      expect(info.right, "the toggle at the row's end").to.equal(bar.width);
      wrapsOnlyWhenFull(bar);
    });
    cy.screenshot("o1-toolbar-390", { capture: "viewport" });
  });

  it("a 720 px pane: search · Filter · space · Overview · Pages/Infinite — one row, 28 px", () => {
    open("/toolbar-wrap/companies?pane=720&overview=1", 1200);
    measure().then((bar) => {
      expect(bar.height).to.equal(28);
      expect(rows(bar)).to.deep.equal([0]);
      expect(group(bar, "toolbar-search").width).to.equal(288);
      expect(group(bar, "toolbar-after-search").width).to.equal(70);
      const info = group(bar, "toolbar-info");
      expect(info.right, "Overview and the toggle at the row's end").to.equal(bar.width);
      expect(info.left - group(bar, "toolbar-after-search").right, "space between").to.be.above(
        GAP,
      );
      wrapsOnlyWhenFull(bar);
    });
    cy.get('[data-testid="toolbar-wrap-pane"]').screenshot("o1-toolbar-720");
  });

  it("a 620 px pane: still one row — no empty filter group costs the row a gap", () => {
    // 288 + 8 + 70 + 8 + 197 = 571 of 572 px; 0.22.0 drew an empty `toolbar-filters` and its
    // 8 px gap, 579 px, so the info group dropped to a second row there.
    open("/toolbar-wrap/companies?pane=620&overview=1", 1200);
    measure().then((bar) => {
      expect(bar.width).to.equal(572);
      expect(bar.height).to.equal(28);
      expect(rows(bar)).to.deep.equal([0]);
      wrapsOnlyWhenFull(bar);
    });
  });

  it("390 px, the Support shape: Filter, Overview, Table columns and the toggle share one row", () => {
    open("/toolbar-wrap/companies?overview=1&columns=icon", 390, 844);
    measure().then((bar) => {
      expect(bar.height).to.equal(64);
      expect(rows(bar)).to.deep.equal([0, 36]);
      expect(group(bar, "toolbar-info").top).to.equal(36);
      expect(group(bar, "toolbar-info").right).to.equal(bar.width);
      wrapsOnlyWhenFull(bar);
    });
    cy.get('[data-testid="host-overview"]').should("be.visible");
    cy.get('[data-testid="host-columns"]').should("be.visible");
    cy.screenshot("o1-toolbar-390-support", { capture: "viewport" });
  });

  it("390 px with the view's own columns menu: the info group wraps only because it does not fit", () => {
    // Overview 28 + "Columns" 115 + the toggle 161 + gaps = 320 px: not beside the 70 px Filter
    // in a 342 px row, so it takes the next row, whole, at the row's end.
    open("/toolbar-wrap/companies?overview=1&columns=1", 390, 844);
    measure().then((bar) => {
      expect(rows(bar)).to.have.length(3);
      const info = group(bar, "toolbar-info");
      expect(info.height, "the group on one line of its own").to.equal(28);
      expect(info.right).to.equal(bar.width);
      wrapsOnlyWhenFull(bar);
    });
  });

  it("a slot's content wider than the row: the slot stops at the row's edge", () => {
    open("/toolbar-wrap/companies?after=long", 390, 844);
    measure().then((bar) => {
      const slot = group(bar, "toolbar-after-search");
      expect(slot.width).to.equal(bar.width);
      wrapsOnlyWhenFull(bar);
    });
    cy.get('[data-testid="host-filter"]').then(($b) => {
      const b = $b[0] as HTMLElement;
      expect(b.scrollWidth, "the label truncates").to.be.above(b.clientWidth);
    });
  });

  it("1440 px: the Vivex toolbar is one row, and the default view's toolbar is as in 0.22.0", () => {
    open("/toolbar-wrap/companies?overview=1&columns=1", 1440);
    measure().then((bar) => {
      expect(bar.height).to.equal(28);
      expect(rows(bar)).to.deep.equal([0]);
      expect(group(bar, "toolbar-info").right).to.equal(bar.width);
    });
    // The default chrome (the toolbar inside the frame): the 0.22.0 geometry, measured then.
    open("/udc/companies", 1440);
    measure().then((bar) => {
      expect(bar.height).to.equal(53);
      expect(bar.groups.map((g) => [g.part, g.left, g.top, g.width])).to.deep.equal([
        ["toolbar-search", 12, 10, 288],
        ["toolbar-filters", 308, 12, 504],
        ["toolbar-info", 854, 12, 284],
      ]);
    });
  });
});
