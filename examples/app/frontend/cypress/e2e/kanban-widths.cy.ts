/*
 * L1 + L2 (TCK3JYPHY6): the kanban's column widths and its lane-names column, as a host styles
 * them — through `kanban_options.buckets.width_px` and CSS variables, never `!important` nor a
 * private selector. The tickets board (5 columns, `min_width_px: 280`, `buckets_foldable`), its
 * describe changed by an intercept where a test needs `width_px`; the host's rules are a
 * <style> added to the page, as an app's stylesheet would be.
 */

// A module (its helpers are its own, not globals shared with the other specs).
export {};

interface DescribeEnvelope {
  payload?: { view?: { kanban_options?: { buckets?: Record<string, unknown> } } };
}

/** The tickets view with `buckets.width_px`. */
function widthPx(px: number) {
  cy.intercept("POST", "/udc/describe", (req) => {
    if ((req.body as { collection?: string }).collection !== "tickets") return;
    req.continue((res) => {
      const buckets = (res.body as DescribeEnvelope).payload?.view?.kanban_options?.buckets;
      if (buckets) buckets.width_px = px;
    });
  });
}

function openBoard(width = 1440, height = 900) {
  cy.viewport(width, height);
  cy.visit("/udc/tickets", {
    onBeforeLoad(win) {
      win.localStorage.setItem("udc-locale", "en");
    },
  });
  cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
  cy.get('[data-testid="kanban-card"]').should("have.length.at.least", 1);
}

function lanesByPriority() {
  cy.get('[data-testid="kanban-lanes-select"]').select("priority");
  cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-lane-field", "priority");
}

/** A host's stylesheet: one <style> in the app's document. */
function hostCss(css: string) {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.setAttribute("data-host-css", "");
    style.textContent = css;
    doc.head.appendChild(style);
  });
}

const widthOf = (el: Element) => el.getBoundingClientRect().width;
const PLAIN = '[data-testid="kanban-column"]';
const LANE_HEADS = '[data-testid="kanban-lanes-header"] [data-testid="kanban-column-header"]';
const unfolded = (sel: string) => `${sel}:not([data-folded])`;

/** Every element of `sel`: its width, to the 1/10 px. */
const widths = ($els: JQuery<HTMLElement>) =>
  [...$els].map((el) => Math.round(widthOf(el) * 10) / 10);

/** The board's scroll box (its DOM element). */
const box = ($s: JQuery<HTMLElement>) => $s[0] as HTMLElement;
const scroller = () => cy.get('[data-testid="kanban-scroll"]');

describe("Kanban widths (L1): a fixed column width a host's media query can change", () => {
  beforeEach(() => cy.reseed());

  it("without width_px nor a variable: 0.19.0's widths on both boards", () => {
    openBoard();
    // The plain board: min_width_px (280) inline, as 0.19.0 drew it.
    cy.get(PLAIN).should(($c) => expect(widths($c)).to.deep.eq([280, 280, 280, 280, 280]));
    lanesByPriority();
    // The lanes board: what the variables' fallbacks give is what 0.19.0's literal template gave.
    cy.get('[data-testid="kanban-lanes"]').then(($g) => {
      const grid = $g[0] as HTMLElement;
      const now = widths(Cypress.$(grid).find(LANE_HEADS) as JQuery<HTMLElement>);
      const head = widthOf(grid.querySelector('[data-testid="kanban-lanes-corner"]') as Element);
      expect(now, "shared width").to.have.length(5);
      for (const w of now) expect(w).to.eq(now[0]);
      expect(now[0], "≥ 14rem").to.be.at.least(224);
      expect(Math.round(head), "8.5rem").to.eq(136);
      const ours = grid.style.gridTemplateColumns;
      grid.style.gridTemplateColumns = `8.5rem ${"minmax(14rem, 1fr) ".repeat(5)}auto`;
      const then = widths(Cypress.$(grid).find(LANE_HEADS) as JQuery<HTMLElement>);
      grid.style.gridTemplateColumns = ours;
      expect(now, "as 0.19.0").to.deep.eq(then);
    });
  });

  it("width_px: 330 — every unfolded column is 330 px on both boards, the board scrolls sideways, a folded one stays narrow", () => {
    widthPx(330);
    openBoard();
    cy.get(PLAIN).should(($c) => expect(widths($c)).to.deep.eq([330, 330, 330, 330, 330]));
    scroller().should(($s) => expect(box($s).scrollWidth).to.be.greaterThan(box($s).clientWidth));
    // A folded column keeps its 8.5rem whatever the width.
    cy.get(PLAIN).eq(1).find('[data-testid="kanban-column-fold"]').click();
    cy.get(`${PLAIN}[data-folded]`).should(($c) => expect(widths($c)).to.deep.eq([136]));
    cy.get(unfolded(PLAIN)).should(($c) => expect(widths($c)).to.deep.eq([330, 330, 330, 330]));
    cy.get(`${PLAIN}[data-folded]`).find('[data-testid="kanban-column-fold"]').click();
    cy.get(PLAIN).should(($c) => expect(widths($c)).to.deep.eq([330, 330, 330, 330, 330]));

    lanesByPriority();
    cy.get(LANE_HEADS).should(($h) => expect(widths($h)).to.deep.eq([330, 330, 330, 330, 330]));
    cy.get('[data-testid="kanban-cell"]').should(($c) => {
      for (const w of widths($c)) expect(w).to.eq(330);
    });
    scroller().should(($s) => expect(box($s).scrollWidth).to.be.greaterThan(box($s).clientWidth));
    cy.get(LANE_HEADS).eq(2).find('[data-testid="kanban-column-fold"]').click();
    cy.get(`${LANE_HEADS}[data-folded]`).should(($h) => expect(widths($h)).to.deep.eq([136]));
    cy.get(unfolded(LANE_HEADS)).should(($h) =>
      expect(widths($h)).to.deep.eq([330, 330, 330, 330]),
    );
    cy.get(`${LANE_HEADS}[data-folded]`).find('[data-testid="kanban-column-fold"]').click();
    cy.get(`${LANE_HEADS}[data-folded]`).should("not.exist");
  });

  it("width_px on a wide screen: columns do not stretch, the free space stays at the right", () => {
    widthPx(330);
    openBoard(3000, 900);
    cy.get(PLAIN).should(($c) => expect(widths($c)).to.deep.eq([330, 330, 330, 330, 330]));
    lanesByPriority();
    cy.get(LANE_HEADS).should(($h) => expect(widths($h)).to.deep.eq([330, 330, 330, 330, 330]));
    scroller().then(($s) => {
      const s = box($s);
      expect(s.scrollWidth, "no sideways scroll").to.eq(s.clientWidth);
      // The "+ Add bucket" slot (its auto track) keeps its own 16rem: it does not take the rest.
      const slot = s.querySelector(
        '[data-testid="kanban-lanes-header"] > [role="columnheader"]:last-child',
      ) as Element;
      expect(Math.round(widthOf(slot)), "the add slot is not stretched").to.eq(256);
      const grid = s.querySelector('[data-testid="kanban-lanes"]') as HTMLElement;
      const padRight = Number.parseFloat(getComputedStyle(grid).paddingRight);
      const free =
        grid.getBoundingClientRect().right - padRight - slot.getBoundingClientRect().right;
      expect(free, "free space at the right").to.be.greaterThan(100);
    });
  });

  it("a host rule under 768 px sets the variables, no !important: minmax(240px, 1fr) on both boards", () => {
    widthPx(330);
    openBoard(767, 900);
    hostCss(`
      @media (max-width: 767px) {
        :root {
          --udc-kanban-bucket-track: minmax(240px, 1fr);
          --udc-kanban-bucket-width: 240px;
          --udc-kanban-bucket-grow: 1;
        }
      }
    `);
    cy.get("style[data-host-css]").should(($s) => {
      expect($s.text()).not.to.contain("!important");
    });
    cy.get(PLAIN).should(($c) => expect(widths($c)).to.deep.eq([240, 240, 240, 240, 240]));
    lanesByPriority();
    // At this width the lanes board is in its phone layout (one lane at a time) or its grid,
    // depending on the app's chrome: either way a column is 240 px.
    cy.get('[data-testid="kanban-lanes"]').then(($g) => {
      const phone = $g.attr("data-layout") === "phone";
      cy.log(phone ? "phone layout" : "grid layout");
      const sel = phone ? '[data-testid="kanban-column-header"]' : LANE_HEADS;
      cy.get(sel).should(($h) => {
        for (const w of widths($h)) expect(w).to.eq(240);
      });
    });
    // Wider than the rule: width_px again.
    cy.viewport(1440, 900);
    cy.get('[data-testid="kanban-lanes"]').should("not.have.attr", "data-layout", "phone");
    cy.get(LANE_HEADS).should(($h) => expect(widths($h)).to.deep.eq([330, 330, 330, 330, 330]));
  });

  it("the grid track variable alone, set on the board: the lanes grid takes it", () => {
    openBoard(1440, 900);
    lanesByPriority();
    hostCss(
      `[data-testid="kanban-scroll"] { --udc-kanban-bucket-track: 300px; --udc-kanban-lane-head-w: 200px; }`,
    );
    cy.get(LANE_HEADS).should(($h) => expect(widths($h)).to.deep.eq([300, 300, 300, 300, 300]));
    cy.get('[data-testid="kanban-lanes-corner"]').should(($c) =>
      expect(Math.round(widthOf($c[0] as Element))).to.eq(200),
    );
  });
});

describe("Kanban lane-names column (L2): one surface a host can make glass", () => {
  beforeEach(() => cy.reseed());

  // `--card` is the host's token (shadcn's, as the design names it); the example's is jsudc's
  // `--surface`. Undefined, it would make the whole value invalid and the fallback show.
  const GLASS = `
    :root {
      --card: var(--surface);
      --udc-kanban-lane-head-bg: color-mix(in oklab, var(--card) 72%, transparent);
      --udc-kanban-lane-head-backdrop: blur(12px) saturate(1.4);
    }
  `;

  it("the glass covers the lane heads, the corner, the padding and the gap; cards under it are blurred, no seam", () => {
    widthPx(330);
    openBoard(1440, 900);
    lanesByPriority();
    hostCss(GLASS);
    cy.get('[data-part="lane-head-surface"]').should(($s) => {
      expect($s).to.have.length(2);
      for (const el of $s.toArray()) {
        const cs = getComputedStyle(el);
        expect(cs.backdropFilter).to.eq("blur(12px) saturate(1.4)");
        // Translucent: the design's 72 % of the card colour.
        expect(cs.backgroundColor).to.match(/\/ 0\.72\)$/);
      }
    });
    // The heads and the corner draw nothing of their own over the surface: one pane.
    cy.get('[data-testid="kanban-lane-header"], [data-testid="kanban-lanes-corner"]').should(
      ($h) => {
        for (const el of $h.toArray()) {
          expect(getComputedStyle(el).backgroundColor).to.eq("rgba(0, 0, 0, 0)");
          expect(getComputedStyle(el).backdropFilter).to.eq("none");
          expect(getComputedStyle(el, "::before").content).to.be.oneOf(["none", "normal"]);
          expect(getComputedStyle(el, "::after").content).to.be.oneOf(["none", "normal"]);
        }
      },
    );
    // Scroll sideways so the cards pass under the column and the gap.
    scroller().then(($s) => {
      box($s).scrollLeft = 170;
    });
    scroller().should(($s) => expect(box($s).scrollLeft).to.eq(170));
    scroller().then(($s) => {
      const s = box($s);
      const frame = s.getBoundingClientRect();
      const [corner, lanes] = [...s.querySelectorAll('[data-part="lane-head-surface"]')].map((e) =>
        e.getBoundingClientRect(),
      ) as [DOMRect, DOMRect];
      const head = (
        s.querySelector('[data-testid="kanban-lane-header"]') as Element
      ).getBoundingClientRect();
      const firstCell = (
        s.querySelector('[data-testid="kanban-cell"]') as Element
      ).getBoundingClientRect();
      // From the scroller's left edge to the gap's end, the corner's and the lanes' alike.
      expect(Math.round(corner.left), "corner from the edge").to.eq(Math.round(frame.left));
      expect(Math.round(lanes.left), "lanes from the edge").to.eq(Math.round(frame.left));
      expect(Math.round(corner.right), "corner to the gap's end").to.eq(Math.round(lanes.right));
      expect(Math.round(lanes.right - head.right), "the 12 px gap").to.eq(12);
      // The lanes' surface starts where the first lane does: under the corner, no gap between.
      expect(lanes.top - corner.bottom, "no seam").to.be.within(-1, 1);
      // A card has scrolled under the gap: the point in the gap belongs to the surface.
      expect(firstCell.left, "a cell under the column").to.be.lessThan(lanes.right);
      const y = head.top + head.height / 2;
      const atGap = s.ownerDocument.elementFromPoint(lanes.right - 6, y) as Element;
      expect(atGap.getAttribute("data-part"), "the gap is glass").to.eq("lane-head-surface");
      const atPad = s.ownerDocument.elementFromPoint(frame.left + 6, y) as Element;
      expect(atPad.getAttribute("data-part"), "the padding is glass").to.eq("lane-head-surface");
    });
    cy.screenshot("kanban-lane-glass", { capture: "viewport", overwrite: true });
  });

  it("without the variables: the 0.19.0 opaque --background", () => {
    openBoard(1440, 900);
    lanesByPriority();
    cy.get('[data-part="lane-head-surface"]').should(($s) => {
      for (const el of $s.toArray()) {
        expect(getComputedStyle(el).backdropFilter).to.eq("none");
        const color = getComputedStyle(el).backgroundColor;
        // The header row stands on bg-background (--background), as 0.19.0's heads did.
        const header = el.ownerDocument.querySelector('[data-testid="kanban-lanes-header"]');
        expect(color, "--background").to.eq(getComputedStyle(header as Element).backgroundColor);
        expect(color, "opaque").to.not.eq("rgba(0, 0, 0, 0)");
      }
    });
  });
});
