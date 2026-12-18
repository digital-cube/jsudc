/*
 * M15: "Faults by category" (the faults collection, seed.json as committed): horizontal bars
 * sorted largest first, each total at its bar's end, and the "Chart · Table" switch showing the
 * same totals as a table. Screenshots of both at 1280 and 390 px.
 */

/** The seed's totals per category, both sites, largest first. */
const ALL = [
  ["Electrical", "141"],
  ["Hydraulics", "88"],
  ["Sensors and instrumentation", "79"],
  ["Mechanical wear", "75"],
  ["Control software", "63"],
  ["Pneumatics and compressed air", "48"],
  ["Cooling", "36"],
  ["Network", "21"],
] as const;

/** The North plant's alone. */
const NORTH = [
  ["Electrical", "86"],
  ["Hydraulics", "47"],
  ["Sensors and instrumentation", "43"],
  ["Mechanical wear", "36"],
  ["Control software", "34"],
  ["Pneumatics and compressed air", "22"],
  ["Cooling", "15"],
  ["Network", "8"],
] as const;

const CHART = '[data-testid="chart"]';

function visit() {
  cy.visit("/udc/faults");
  cy.get(CHART, { timeout: 15_000 }).should("have.attr", "data-orientation", "horizontal");
}

/** The texts of `sel`, asserted with retries (a `.then` before `.should` would not re-query). */
const expectTexts = (sel: string, want: readonly string[]) =>
  cy.get(sel).should(($e) => {
    expect([...$e].map((e) => e.textContent ?? "")).to.deep.equal(want);
  });

function expectBars(totals: readonly (readonly [string, string])[]) {
  cy.get(CHART).should("have.attr", "data-categories", totals.map(([c]) => c).join("|"));
  expectTexts(
    `${CHART} [data-testid="chart-value-label"]`,
    totals.map(([, n]) => n),
  );
}

function expectTable(totals: readonly (readonly [string, string])[]) {
  cy.get('[data-testid="chart-table-row"]').should("have.length", totals.length);
  expectTexts(
    '[data-testid="chart-table-row"] th',
    totals.map(([c]) => c),
  );
  expectTexts(
    '[data-testid="chart-table-cell"]',
    totals.map(([, n]) => n),
  );
}

describe("faults: horizontal bars with values and a table switch", () => {
  beforeEach(() => cy.viewport(1280, 900));

  it("draws the categories down the left, largest first, the total at each bar's end", () => {
    visit();
    cy.get(CHART).should("have.attr", "data-sort", "desc");
    expectBars(ALL);
    // Horizontal: each bar is wider than tall, all start at the same x, top to bottom by total.
    cy.get(`${CHART} .recharts-bar-rectangle path`).then(($bars) => {
      const boxes = [...$bars].map((b) => b.getBoundingClientRect());
      expect(boxes).to.have.length(ALL.length);
      const first = boxes[0] as DOMRect;
      expect(first.width).to.be.greaterThan(first.height * 4);
      for (let i = 1; i < boxes.length; i++) {
        const b = boxes[i] as DOMRect;
        const prev = boxes[i - 1] as DOMRect;
        expect(Math.abs(b.left - first.left)).to.be.lessThan(1);
        expect(b.top).to.be.greaterThan(prev.top);
        expect(b.width).to.be.at.most(prev.width + 0.5);
      }
    });
    // Each label sits after its bar's end or inside it, never past the plot.
    cy.get(`${CHART} .recharts-cartesian-grid`).then(($grid) => {
      const plot = ($grid[0] as unknown as SVGGElement).getBoundingClientRect();
      cy.get(`${CHART} [data-testid="chart-value-label"]`).each(($l) => {
        const box = ($l[0] as unknown as SVGTextElement).getBoundingClientRect();
        expect(box.right).to.be.at.most(plot.right + 1);
        expect($l.attr("data-placement")).to.be.oneOf(["inside", "outside"]);
      });
    });
    // The long category is cut, its whole name in the tick's title.
    cy.get(`${CHART} [data-testid="chart-category-tick"][data-cut="true"]`)
      .should("have.length.at.least", 1)
      .find("title")
      .should("contain.text", "Pneumatics and compressed air");
    // The tooltip of the top bar: its category and total.
    cy.get(`${CHART} .recharts-bar-rectangle path`)
      .first()
      .then(($bar) => {
        const bar = ($bar[0] as unknown as SVGPathElement).getBoundingClientRect();
        cy.get(`${CHART} .recharts-surface`).then(($svg) => {
          const box = ($svg[0] as unknown as SVGSVGElement).getBoundingClientRect();
          cy.wrap($svg).trigger(
            "mousemove",
            bar.left - box.left + bar.width / 2,
            bar.top - box.top + bar.height / 2,
          );
        });
      });
    cy.get('[data-testid="chart-tooltip-x"]').should("have.text", "Electrical");
    cy.get('[data-testid="chart-tooltip-value"]').should("have.text", "141");
    cy.get('[data-testid="chart-tooltip"]').should("contain.text", "24 rows in this category");
    // The hover band is the one category's row, not a stretch of the plot.
    cy.get(`${CHART} .recharts-tooltip-cursor`).then(($c) => {
      const band = ($c[0] as unknown as SVGPathElement).getBoundingClientRect();
      cy.get(`${CHART} .recharts-bar-rectangle path`)
        .first()
        .then(($bar) => {
          const bar = ($bar[0] as unknown as SVGPathElement).getBoundingClientRect();
          expect(band.height).to.be.lessThan(bar.height * 2);
          expect(band.top).to.be.at.most(bar.top);
          expect(band.bottom).to.be.at.least(bar.bottom);
        });
    });
    cy.screenshot("faults-chart-1280", { capture: "viewport", overwrite: true });
  });

  it("Table shows the same totals in the same order; Chart brings the bars back", () => {
    visit();
    cy.get('[data-testid="chart-view"]').should("have.attr", "role", "radiogroup");
    cy.get('[data-testid="chart-view-table"]').click();
    cy.get('[data-testid="chart-tab"]').should("have.attr", "data-view", "table");
    cy.get(CHART).should("not.exist");
    cy.get('[data-testid="chart-table"] caption').should("have.text", "Faults by Category");
    expectTexts('[data-testid="chart-table"] thead th', ["Category", "Faults"]);
    expectTable(ALL);
    cy.screenshot("faults-table-1280", { capture: "viewport", overwrite: true });
    cy.get('[data-testid="chart-view-chart"]').click();
    expectBars(ALL);
  });

  it("the Site chip re-draws both: the North plant's totals", () => {
    visit();
    cy.get('[data-testid="chip-site"]').click();
    cy.get('[data-testid="chip-option-North plant"]').click();
    cy.get("body").type("{esc}");
    expectBars(NORTH);
    cy.get('[data-testid="chart-view-table"]').click();
    expectTable(NORTH);
  });

  it("at 390 px: the bars and the table fit the phone", () => {
    cy.viewport(390, 844);
    visit();
    expectBars(ALL);
    cy.get(`${CHART} svg.recharts-surface`).then(($svg) => {
      expect(($svg[0] as unknown as SVGSVGElement).getBoundingClientRect().right).to.be.at.most(
        390,
      );
    });
    cy.get(CHART).scrollIntoView();
    cy.screenshot("faults-chart-390", { capture: "viewport", overwrite: true });
    cy.get('[data-testid="chart-view-table"]').click();
    expectTable(ALL);
    cy.screenshot("faults-table-390", { capture: "viewport", overwrite: true });
  });
});
