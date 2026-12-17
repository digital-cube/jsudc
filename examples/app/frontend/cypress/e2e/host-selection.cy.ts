/*
 * M9 (TCKRQRJJEQ): row selection the host reads and sets. `/host-selection/companies`
 * (src/hostSelection.tsx) holds the selected ids itself (`selection` / `onSelectionChange`) and
 * shows their number on a button in the page header, outside the data view; the view draws no
 * bulk bar (`chrome.bulkBar: false`). The selection survives a search, so rows picked from
 * several filtered views are all kept. `?visibility=hover` draws the checkboxes on a row's real
 * hover (CDP mouse) or focus only, and always on a touch device.
 */

export {};

const TABLE = '[data-testid="udc-table"]';
const ROWS = `${TABLE} tbody tr[data-row-id]`;
const SEARCH = '[data-testid="search-input"]';
const COUNT = '[data-testid="host-selected-count"]';

function open(query = "") {
  cy.visit(`/host-selection/companies${query}`);
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 3);
}

const rowById = (id: string) => cy.get(`${ROWS}[data-row-id="${id}"]`);
const boxOf = (id: string) => rowById(id).find('[data-testid="select-row"]');

/** The ids of the rows drawn now, in order. */
const rowIds = () =>
  cy.get(ROWS).then(($r) => [...$r].map((r) => r.getAttribute("data-row-id") as string));

// --- The real mouse (CDP), as in kanban-lanes.cy.ts --------------------------------------------

type Cdp = (name: string, msg: { command: string; params: object }) => Promise<unknown>;
const cdp = (command: string, params: object) =>
  cy.wrap(
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
    { log: false },
  );

/** The real mouse to (`x`, `y`) of the app's viewport (the AUT frame, offset and scaled). */
function mouseAt(x: number, y: number) {
  cy.window({ log: false }).then(() => {
    const frame = window.top?.document.querySelector("iframe.aut-iframe") as HTMLIFrameElement;
    expect(frame, "the app's frame").to.exist;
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
/** The real mouse to the middle of `el`. */
const mouseTo = (el: Cypress.Chainable<JQuery<HTMLElement>>) =>
  el.then(($e) => {
    const r = ($e[0] as HTMLElement).getBoundingClientRect();
    mouseAt(r.left + r.width / 2, r.top + r.height / 2);
  });
/** The real mouse off the table, over the page's header. */
const mouseAway = () => mouseAt(2, 2);

/** The ids whose row checkbox is visible (opacity not 0, a fade included), `head` for the header's. */
const shown = ($labels: JQuery<HTMLElement>) =>
  [...$labels]
    .filter((l) => getComputedStyle(l).opacity !== "0")
    .map((l) => l.closest("tr")?.getAttribute("data-row-id") ?? "head");
/** Exactly these checkboxes are visible (retried: one may still be fading). */
const expectShown = (want: string[]) =>
  cy.get(`${TABLE} .udc-select-reveal`).should(($l) => {
    expect(shown($l), "the visible checkboxes").to.deep.eq(want);
  });
/** Every checkbox is visible. */
const expectAllShown = () =>
  cy.get(`${TABLE} .udc-select-reveal`).should(($l) => {
    expect($l.length).to.be.greaterThan(3);
    expect(shown($l)).to.have.length($l.length);
  });

describe("the selection the host holds (M9)", () => {
  it("survives a search: two rows, a search, one more, the search cleared: three, counted outside", () => {
    open();
    cy.get(COUNT).should("have.text", "0");
    cy.get('[data-testid="bulk-bar"]').should("not.exist");
    cy.get(`${TABLE} [data-testid="select-page"]`).should(
      "have.attr",
      "aria-label",
      "Select every company shown",
    );
    rowIds().then((ids) => {
      const [a, b] = ids as [string, string];
      boxOf(a).click();
      boxOf(b).click();
      cy.get(COUNT).should("have.text", "2");
      // No bulk bar, whatever is selected.
      cy.get('[data-testid="bulk-bar"]').should("not.exist");

      // Another filter: the search narrows the rows; the two stay selected.
      cy.get(SEARCH).type("Kragujevac");
      cy.get(ROWS).should("have.length.lessThan", ids.length);
      cy.get(COUNT).should("have.text", "2");
      rowIds().then((found) => {
        const c = found.find((id) => id !== a && id !== b) as string;
        expect(c, "a row of the search not yet selected").to.be.a("string");
        boxOf(c).click();
        cy.get(COUNT).should("have.text", "3");

        // The search cleared: the three are selected, and the page counts three.
        cy.get(SEARCH).clear();
        cy.get(ROWS).should("have.length.greaterThan", found.length);
        cy.get(COUNT).should("have.text", "3");
        boxOf(a).should("be.checked");
        boxOf(b).should("be.checked");
        cy.get('[data-testid="host-generate"]').click();
        cy.get('[data-testid="host-printed"]').should("have.text", "Labels for 3");
        cy.screenshot("host-selection-three", { capture: "viewport" });

        // The host clears it: the view follows.
        cy.get('[data-testid="host-clear"]').click();
        cy.get(COUNT).should("have.text", "0");
        boxOf(a).should("not.be.checked");
      });
    });
  });
});

describe('selectVisibility="hover" (M9)', () => {
  afterEach(() => {
    mouseAway();
    cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
    cdp("Emulation.setEmitTouchEventsForMouse", { enabled: false });
  });

  it("a row's checkbox shows on its real hover, the header's on the head's; the column keeps its width", () => {
    open("?visibility=hover");
    cy.get(TABLE).should("have.attr", "data-select-visibility", "hover");
    cy.get(`${TABLE} [data-testid="th-select"]`).then(($th) => {
      const width = ($th[0] as HTMLElement).getBoundingClientRect().width;
      mouseAway();
      expectShown([]);
      rowIds().then((ids) => {
        const second = ids[1] as string;
        mouseTo(rowById(second).find('[data-testid^="cell-"]').eq(2));
        expectShown([second]);
        mouseTo(cy.get(`${TABLE} thead th`).eq(2));
        expectShown(["head"]);
        mouseAway();
        expectShown([]);
        cy.get(`${TABLE} [data-testid="th-select"]`).should(($h) => {
          expect(($h[0] as HTMLElement).getBoundingClientRect().width).to.be.closeTo(width, 0.5);
        });
        // Anything selected: every checkbox shows, the pointer away.
        boxOf(second).click({ force: true });
        mouseAway();
        expectAllShown();
        boxOf(second).click({ force: true });
        mouseAway();
        // Unticked, but it holds the focus the click gave it: still shown, until it lets go.
        expectShown([second]);
        cy.focused().blur();
        expectShown([]);
        // Last: a screenshot rescales the app's frame, so the real mouse is aimed anew after it.
        mouseTo(rowById(second).find('[data-testid^="cell-"]').eq(2));
        expectShown([second]);
        cy.screenshot("host-selection-hover", { capture: "viewport" });
      });
    });
  });

  it("a hidden checkbox is a tab stop and shows while it holds the focus", () => {
    open("?visibility=hover");
    mouseAway();
    expectShown([]);
    cy.get(SEARCH).focus();
    // Tab on until the header checkbox has the focus (the toolbar's controls come first).
    const tabToHeader = (left: number): void => {
      cy.focused().then(($f) => {
        if ($f.attr("data-testid") === "select-page") return;
        expect(left, "tabs left before the header checkbox").to.be.greaterThan(0);
        cy.press(Cypress.Keyboard.Keys.TAB);
        tabToHeader(left - 1);
      });
    };
    tabToHeader(20);
    expectShown(["head"]);
    // On past the header's own controls (sort buttons, menus) to the first row's checkbox.
    const tabToRow = (left: number): void => {
      cy.press(Cypress.Keyboard.Keys.TAB);
      cy.focused().then(($f) => {
        if ($f.attr("data-testid") === "select-row") return;
        expect(left, "tabs left before the first row's checkbox").to.be.greaterThan(0);
        tabToRow(left - 1);
      });
    };
    tabToRow(60);
    cy.focused().should("have.attr", "data-testid", "select-row");
    rowIds().then((ids) => expectShown([ids[0] as string]));
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get(COUNT).should("have.text", "1");
    expectAllShown();
  });

  it("on a touch device every checkbox shows at once", () => {
    cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    cdp("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" });
    open("?visibility=hover");
    cy.window().then((win) => {
      expect(win.matchMedia("(hover: none)").matches, "(hover: none)").to.eq(true);
    });
    expectAllShown();
  });
});
