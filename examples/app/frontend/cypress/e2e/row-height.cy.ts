/*
 * 0.19.0, J7 (TCKY3RKRFP): the table's row height follows the columns drawn. A column's
 * `row_height` raises every row while the column is shown; hiding it from the "Table columns"
 * menu (J4) gives the rows the view's height back, in pages mode and in infinite mode with the
 * rows windowed. The describe answer of companies is edited on the way in: the view's
 * `row_height: 40` and `industry`'s `row_height: 52` (the demo's view.yaml sets neither).
 */

// A module, so its names do not clash with another spec's in the Cypress typecheck.
export {};

const TABLE = '[data-testid="udc-table"]';
const ROWS = `${TABLE} tbody tr[data-row-id]`;
const PANEL = '[data-testid="columns-menu-panel"]';
const BASE = 40;
const TALL = 52;

interface DescribeEnvelope {
  payload?: {
    view?: {
      row_height?: number;
      pagination?: string;
      columns?: { field: string; row_height?: number }[];
    };
  };
}

/** Companies with a 40 px view and a 52 px industry column, in `pagination`. */
function tallIndustry(pagination: "pages" | "infinite") {
  cy.intercept("POST", "/udc/describe", (req) => {
    if ((req.body as { collection?: string }).collection !== "companies") return;
    req.continue((res) => {
      const view = (res.body as DescribeEnvelope).payload?.view;
      if (!view) return;
      view.row_height = BASE;
      view.pagination = pagination;
      for (const c of view.columns ?? []) if (c.field === "industry") c.row_height = TALL;
    });
  });
}

function visit(path: string) {
  cy.visit(path, {
    onBeforeLoad: (w) => w.localStorage.removeItem("udc:table:hidden:companies"),
  });
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 10);
}

/** Every drawn row is `h` px: the style the table gives it and the height it takes. */
function expectRows(h: number) {
  cy.get(ROWS).should(($rows) => {
    for (const tr of [...$rows].slice(0, 15)) {
      expect((tr as HTMLElement).style.height).to.eq(`${h}px`);
      expect(tr.getBoundingClientRect().height).to.be.closeTo(h, 1.5);
    }
  });
  cy.get('[data-part="table"]').should(($root) => {
    expect(
      getComputedStyle($root[0] as HTMLElement).getPropertyValue("--udc-table-row-height"),
    ).to.eq(`${h}px`);
  });
}

const box = (id: string) =>
  cy.get(`${PANEL} [data-testid="columns-menu-item-${id}"]`).find('[role="checkbox"]');

/** The row under the sticky header: its id and how far below the header's bottom it starts. */
function topRow(scroller: HTMLElement): { id: string; offset: number } {
  const head = scroller.querySelector("thead") as HTMLElement;
  const line = head.getBoundingClientRect().bottom;
  const rows = [...scroller.querySelectorAll<HTMLElement>("tbody tr[data-row-id]")];
  const tr = rows.find((r) => r.getBoundingClientRect().bottom > line + 1) as HTMLElement;
  return { id: tr.dataset.rowId ?? "", offset: tr.getBoundingClientRect().top - line };
}

/** A point in the middle of the visible rows lands on a row, not on a spacer. */
function expectNoGap(scroller: HTMLElement) {
  const r = scroller.getBoundingClientRect();
  for (const y of [0.3, 0.6, 0.9]) {
    const el = scroller.ownerDocument.elementFromPoint(r.left + 40, r.top + r.height * y);
    expect(el?.closest("tr")?.getAttribute("data-testid"), `row at ${y}`).to.eq("row");
  }
}

describe("the row height follows the columns drawn", () => {
  before(() => cy.reseed());

  it("pages mode: 52 px while industry is drawn, 40 px when the person hides it, 52 again shown", () => {
    tallIndustry("pages");
    visit("/udc/companies");
    cy.get('[data-testid="pager"]').should("exist");
    expectRows(TALL);

    cy.get('[data-part="toolbar-info"] [data-testid="columns-menu"]').click();
    box("industry").click();
    cy.get(`${TABLE} [data-testid="th-industry"]`).should("not.exist");
    expectRows(BASE);

    box("industry").click();
    cy.get(`${TABLE} [data-testid="th-industry"]`).should("exist");
    expectRows(TALL);
  });

  it("a view without a column row_height keeps its own height", () => {
    // No intercept: the demo's view.yaml, `row_height: 48` and no column of its own.
    visit("/udc/companies");
    expectRows(48);
  });

  it("infinite, windowed: the top row stays on top and no band of spacer shows as the height changes", () => {
    tallIndustry("infinite");
    // /host-columns/companies windows the rows at any count, with the menu in the host's bar.
    visit("/host-columns/companies");
    cy.get('[data-testid="row-spacer"]').should("exist");
    expectRows(TALL);

    // Mid-list: twenty rows down and a bit.
    cy.get('[data-testid="table-scroll"]').then(($s) => {
      const el = $s[0] as HTMLElement;
      el.scrollTop = 20 * TALL + 13;
    });
    cy.get('[data-testid="table-scroll"]').should(($s) => {
      expect(topRow($s[0] as HTMLElement).id).to.not.eq("");
    });

    cy.get('[data-testid="table-scroll"]').then(($s) => {
      const el = $s[0] as HTMLElement;
      const before = topRow(el);
      const scrolled = el.scrollTop;

      cy.get('[data-testid="host-columns-bar"] [data-testid="columns-menu"]').click();
      box("industry").click();
      cy.get(`${TABLE} [data-testid="th-industry"]`).should("not.exist");
      expectRows(BASE);
      cy.get('[data-testid="table-scroll"]').should(($after) => {
        const now = $after[0] as HTMLElement;
        // The same row on top, the part of it scrolled past scaled by 40 / 52.
        expect(topRow(now).id).to.eq(before.id);
        expect(topRow(now).offset).to.be.closeTo(before.offset * (BASE / TALL), 2);
        expect(now.scrollTop).to.be.closeTo(scrolled * (BASE / TALL), 2 * 20);
        expectNoGap(now);
      });

      box("industry").click();
      cy.get(`${TABLE} [data-testid="th-industry"]`).should("exist");
      expectRows(TALL);
      cy.get('[data-testid="table-scroll"]').should(($after) => {
        const now = $after[0] as HTMLElement;
        expect(topRow(now).id).to.eq(before.id);
        expect(topRow(now).offset).to.be.closeTo(before.offset, 2);
        expectNoGap(now);
      });
    });
    cy.screenshot("row-height-windowed", { capture: "viewport" });
  });
});
