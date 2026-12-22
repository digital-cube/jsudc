/*
 * Q5 (TCKT3Y7XF6): `pin_above`, a column pinned only while the table's pane is at least that
 * wide. The work orders' Table tab pins its first two columns, `scheduled_for` and
 * `customer_name`, with `pin_above: 640`: held on a 1200 px screen, scrolling with the rest on a
 * 390 px one, the first two columns on both. Crossing the threshold keeps the table's elements,
 * the scroll position and an open editor. The companies' `pin` without `pin_above`
 * holds on a phone too, as before.
 */

const PANE = '[data-testid="table-scroll"]';
const TABLE = '[data-testid="udc-table"]';
const ROWS = `${TABLE} tbody tr[data-row-id]`;
const FIRST = "scheduled_for";
const SECOND = "customer_name";
const NEXT = "scheduled_to";
const THRESHOLD = 640;

const wide = () => cy.viewport(1200, 800);
const phone = () => cy.viewport(390, 800);

function open(collection: string) {
  cy.visit(`/udc/${collection}?tab=table`);
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 10);
}

/** The pane is on this side of the threshold (its own width, not the window's). */
const expectPane = (side: "under" | "over") =>
  cy.get(PANE).should(($p) => {
    const w = ($p[0] as HTMLElement).clientWidth;
    if (side === "over") expect(w).to.be.at.least(THRESHOLD);
    else expect(w).to.be.lessThan(THRESHOLD);
  });

const scrollTo = (left: number, top: number) => cy.get(PANE).scrollTo(left, top);

const expectScroll = (left: number, top: number) =>
  cy.get(PANE).should(($p) => {
    expect($p[0]?.scrollLeft, "scrollLeft").to.eq(left);
    expect($p[0]?.scrollTop, "scrollTop").to.eq(top);
  });

/** Where a column's header and its cell in a row on screen stand, from the pane's left edge. */
function lefts(field: string): number[] {
  const doc = Cypress.$(PANE)[0] as HTMLElement;
  const from = doc.getBoundingClientRect().left;
  const cells = [
    doc.querySelector(`[data-testid="th-${field}"]`),
    doc.querySelector(`tr[data-row-id] [data-testid="cell-${field}"]`),
  ];
  return cells.map((el) => (el as HTMLElement).getBoundingClientRect().left - from);
}

/** The header and the cells of the column stand at `left`, measured from the pane's left edge. */
const expectAt = (field: string, left: number) =>
  cy.get(PANE).should(() => {
    for (const x of lefts(field)) expect(x, field).to.be.closeTo(left, 1);
  });

const expectSticky = (field: string, sticky: boolean) =>
  cy.get(`[data-testid="th-${field}"], [data-testid="cell-${field}"]`).should(($els) => {
    const positions = new Set([...$els].map((el) => getComputedStyle(el).position));
    expect([...positions], field).to.deep.eq([sticky ? "sticky" : "relative"]);
  });

/** The shadow at the column's right edge. */
const expectShadow = (field: string, shown: boolean) =>
  cy.get(`[data-testid="th-${field}"]`).should(($th) => {
    const after = getComputedStyle($th[0] as HTMLElement, "::after");
    expect(after.content !== "none" && after.opacity === "1", `${field} shadow`).to.eq(shown);
  });

const expectFirstColumns = () =>
  cy.get(`${TABLE} thead th[data-col-id]`).should(($ths) => {
    const ids = [...$ths].map((el) => el.getAttribute("data-col-id"));
    expect(ids.slice(0, 3)).to.deep.eq([FIRST, SECOND, NEXT]);
  });

/** The table, its header cells and its mounted rows' cells: the nodes, for an identity check. */
const nodes = (win: Window) => [
  win.document.querySelector(TABLE) as Element,
  ...win.document.querySelectorAll(`${TABLE} th, ${ROWS}:nth-child(-n+5) td`),
];

describe("pin_above: pinned only while the pane is wide enough", () => {
  before(() => cy.reseed());

  it("at 1200 px the two columns stay while the rest scrolls, the shadow after the second", () => {
    wide();
    open("work_orders");
    expectPane("over");
    expectFirstColumns();
    expectSticky(FIRST, true);
    expectSticky(SECOND, true);
    expectShadow(SECOND, false);
    cy.get(PANE).then(() => {
      const at = Object.fromEntries([FIRST, SECOND, NEXT].map((f) => [f, lefts(f)[0] as number]));
      scrollTo(200, 0);
      expectAt(FIRST, at[FIRST] as number);
      expectAt(SECOND, at[SECOND] as number);
      expectAt(NEXT, (at[NEXT] as number) - 200);
    });
    expectShadow(SECOND, true);
    expectShadow(FIRST, false);
    cy.screenshot("pin-above-1200", { capture: "viewport" });
  });

  it("at 390 px the whole table scrolls and they are still the first two columns", () => {
    phone();
    open("work_orders");
    expectPane("under");
    expectFirstColumns();
    expectSticky(FIRST, false);
    expectSticky(SECOND, false);
    cy.screenshot("pin-above-390", { capture: "viewport" });
    cy.get(PANE).then(() => {
      const at = Object.fromEntries([FIRST, SECOND, NEXT].map((f) => [f, lefts(f)[0] as number]));
      scrollTo(200, 0);
      for (const f of [FIRST, SECOND, NEXT]) expectAt(f, (at[f] as number) - 200);
    });
    expectShadow(SECOND, false);
    cy.screenshot("pin-above-390-scrolled", { capture: "viewport" });
  });

  it("a resize across the threshold keeps the elements, the scroll and an open editor", () => {
    wide();
    open("work_orders");
    cy.get(ROWS).eq(2).find(`[data-testid="cell-${SECOND}"]`).dblclick();
    cy.focused().type("{selectall}Typed, not saved");
    scrollTo(150, 60);
    expectScroll(150, 60);
    cy.window().then((win) => {
      const before = nodes(win);
      const same = () => {
        const now = nodes(win);
        expect(now.length).to.eq(before.length);
        expect(
          now.every((el, i) => el === before[i]),
          "the same elements",
        ).to.eq(true);
      };
      const editor = () => cy.get(`${ROWS} input`).should("have.value", "Typed, not saved");

      phone();
      expectPane("under");
      expectSticky(SECOND, false);
      expectScroll(150, 60);
      cy.get(TABLE).should(same);
      editor();

      wide();
      expectPane("over");
      expectSticky(SECOND, true);
      expectShadow(SECOND, true);
      expectScroll(150, 60);
      cy.get(TABLE).should(same);
      editor();
    });
    cy.focused().type("{esc}");
  });

  it("a pin without pin_above holds at 390 px, as before", () => {
    phone();
    open("companies");
    expectSticky("pib", true);
    expectSticky("name", true);
    scrollTo(100, 0);
    expectShadow("name", true);
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
