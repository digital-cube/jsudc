/*
 * 0.22.0, N10 (TCKWEWCDNM): a column's `cell_color`, one cell tinted edge to edge by a rule on its
 * row's data. The companies view tints `employees` of a company of 1,000 or more (`min: 1000`,
 * `bg: info`, `color: info`). In a real browser, light and dark: the tint is the td's own
 * background (its padding included, nothing inside paints over it), in the info colour and medium
 * weight; the row's other cells stay plain; a hovered row still reads as hovered and a selected
 * one as selected. The describe answer is edited on the way in to turn `multiselect` on.
 */

// A module, so its names do not clash with another spec's in the Cypress typecheck.
export {};

const TABLE = '[data-testid="udc-table"]';
const TINTED = `${TABLE} td[data-testid="cell-employees"][data-cell-tone="info"]`;
const TRANSPARENT = "rgba(0, 0, 0, 0)";

type Cdp = (name: string, opts: { command: string; params: Record<string, unknown> }) => unknown;
const cdp = (command: string, params: Record<string, unknown>) =>
  cy.wrap(
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
    { log: false },
  );

/** A real pointer move (CSS `:hover`), at app-page coordinates. */
function mouseTo(x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    cdp("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: f.left + x * scale,
      y: f.top + y * scale,
      button: "none",
      buttons: 0,
      pointerType: "mouse",
    });
  });
}

function theme(dark: boolean) {
  cy.get("html").then(($h) => {
    if ($h.hasClass("dark") !== dark) cy.get('[data-testid="theme-toggle"]').click({ force: true });
  });
  cy.get("html").should(dark ? "have.class" : "not.have.class", "dark");
}

function open() {
  cy.intercept("POST", "/udc/describe", (req) => {
    if ((req.body as { collection?: string }).collection !== "companies") return;
    req.continue((res) => {
      const view = (res.body as { payload?: { view?: Record<string, unknown> } }).payload?.view;
      if (view) view.multiselect = true;
    });
  });
  cy.viewport(1440, 900);
  cy.openCompanies();
  cy.get(TINTED, { timeout: 15_000 }).should("exist");
}

/** The first tinted cell wholly in view: below the sticky header, above the scroller's bottom. */
function tinted() {
  return cy
    .get(TINTED)
    .should(($tds) => {
      expect(pick($tds), "a tinted cell in view").to.exist;
    })
    .then(($tds) => cy.wrap(Cypress.$(pick($tds) as HTMLElement)));
}
function pick($tds: JQuery<HTMLElement>) {
  return $tds.toArray().find((td) => {
    const scroller = td.closest('[data-testid="table-scroll"]') as HTMLElement;
    const head = scroller.querySelector("thead") as HTMLElement;
    const r = td.getBoundingClientRect();
    return (
      r.top >= head.getBoundingClientRect().bottom &&
      r.bottom <= scroller.getBoundingClientRect().bottom
    );
  });
}

const bgOf = (el: Element) => getComputedStyle(el).backgroundColor;
const rowOf = ($td: JQuery<HTMLElement>) => ($td[0] as HTMLElement).closest("tr") as HTMLElement;
const cellIn = (tr: HTMLElement, field: string) =>
  tr.querySelector(`td[data-testid="cell-${field}"]`) as HTMLElement;

function check(dark: boolean) {
  open();
  theme(dark);
  // The rows whose head count is under 1,000 are not tinted; every tinted one is 1,000 or more.
  cy.get(`${TABLE} td[data-testid="cell-employees"]`).should(($tds) => {
    for (const td of $tds.toArray()) {
      const n = Number((td.textContent ?? "").replace(/\D/g, ""));
      expect(td.hasAttribute("data-cell-tone"), `${n} employees`).to.eq(n >= 1000);
    }
  });
  tinted().should(($td) => {
    const td = $td[0] as HTMLElement;
    const cs = getComputedStyle(td);
    // The tint is the td's own background, painted over its border box (padding included).
    expect(cs.backgroundColor, "the td is tinted").not.to.eq(TRANSPARENT);
    expect(cs.backgroundClip).to.eq("border-box");
    expect(Number.parseFloat(cs.paddingLeft), "the td has padding").to.be.greaterThan(0);
    expect(Number.parseFloat(cs.fontWeight), "medium weight").to.eq(500);
    // Nothing inside paints a box of its own over it.
    for (const el of td.querySelectorAll("*")) expect(bgOf(el)).to.eq(TRANSPARENT);
    // The box of the background is the td's box: its corners (in the padding) are the td.
    const r = td.getBoundingClientRect();
    for (const [x, y] of [
      [r.left + 1, r.top + 1],
      [r.right - 2, r.top + 1],
      [r.left + 1, r.bottom - 2],
      [r.right - 2, r.bottom - 2],
    ] as const) {
      expect(td.ownerDocument.elementFromPoint(x, y), `(${x}, ${y})`).to.eq(td);
    }
    // As tall as the row: the neighbours' height.
    const tr = rowOf($td);
    expect(r.height).to.be.closeTo(cellIn(tr, "revenue_eur").getBoundingClientRect().height, 0.5);
    // The row's other cells keep the surface.
    expect(bgOf(cellIn(tr, "revenue_eur"))).not.to.eq(cs.backgroundColor);
    expect(cellIn(tr, "revenue_eur").hasAttribute("data-cell-tone")).to.eq(false);
  });

  // Hover: the row's plain cells take the hover background; the tinted cell keeps its tint.
  tinted().then(($td) => {
    const tr = rowOf($td);
    const plain = cellIn(tr, "revenue_eur");
    const restPlain = bgOf(plain);
    const tint = bgOf($td[0] as HTMLElement);
    const r = plain.getBoundingClientRect();
    mouseTo(r.left + r.width / 2, r.top + r.height / 2);
    cy.wrap(null).should(() => {
      expect(bgOf(plain), "the row reads as hovered").not.to.eq(restPlain);
      expect(bgOf($td[0] as HTMLElement), "the tint stays while hovered").to.eq(tint);
    });
    mouseTo(5, 5);
  });

  // Selected: the whole row, the tinted cell too, wears the selection.
  tinted().then(($td) => {
    const tr = rowOf($td);
    cy.wrap(tr).find('[data-testid="select-row"]').click();
    cy.wrap(tr).should("have.attr", "data-selected", "true");
    cy.wrap(null).should(() => {
      expect(bgOf($td[0] as HTMLElement), "selected like its row").to.eq(
        bgOf(cellIn(tr, "revenue_eur")),
      );
    });
  });
  // The shot: the headless window is 1280 px wide, so a narrower viewport, the table at its top
  // and scrolled sideways (pib and name are pinned) to bring employees in view.
  cy.viewport(1200, 760);
  cy.get('[data-testid="table-scroll"]').then(($s) => {
    const el = $s[0] as HTMLElement;
    el.scrollTop = 0;
    el.scrollLeft = 0;
    // employees about 200 px right of the pinned name column, industry still in view.
    const pinned = (
      el.querySelector('td[data-testid="cell-name"]') as HTMLElement
    ).getBoundingClientRect();
    const emp = (
      el.querySelector('td[data-testid="cell-employees"]') as HTMLElement
    ).getBoundingClientRect();
    el.scrollLeft = emp.left - pinned.right - 200;
  });
  cy.get(TINTED).should("be.visible");
  mouseTo(5, 5);
  cy.screenshot(`cell-color-${dark ? "dark" : "light"}`, { capture: "viewport" });
}

describe("cell_color (N10)", () => {
  it("light: one cell tinted edge to edge; hover and selection still read", () => check(false));
  it("dark: the same", () => check(true));
});
