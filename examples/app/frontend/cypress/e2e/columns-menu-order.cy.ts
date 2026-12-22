/*
 * Q4 (TCKHM9RY6K): the "Table columns" menu reorders the columns. The companies view turns on
 * `column_visibility` and `column_order`; the example registers the sortable list
 * (`ColumnsMenuDndList`, src/renderers.ts), so each movable row has a drag handle. Drags are real
 * input (the DevTools protocol's mouse and touch), so `touch-action`, the pointer capture and the
 * list's own scrolling are the browser's.
 */

// A module: its helpers are its own, not globals shared with the other specs.
export {};

const TABLE = '[data-testid="udc-table"]';
const ROWS = `${TABLE} tbody tr[data-row-id]`;
const PANEL = '[data-testid="columns-menu-panel"]';
const LIST = '[data-part="columns-menu-list"]';
const KEY = "udc:table:order:companies";
/** The companies' unpinned columns in the view's order; `legal_form` starts hidden. */
const VIEW = [
  "mb",
  "legal_form",
  "city",
  "industry",
  "employees",
  "revenue_eur",
  "founded",
  "active",
  "lat",
  "lng",
];
const PINNED = ["pib", "name"];
const shown = (ids: string[]) => [...PINNED, ...ids.filter((id) => id !== "legal_form")];
/** `VIEW` with `id` at `to`. */
const moved = (id: string, to: number) => {
  const next = VIEW.filter((x) => x !== id);
  next.splice(to, 0, id);
  return next;
};

const at = (testid: string) => cy.get(`[data-testid="${testid}"]`);
const handle = (id: string) => at(`columns-menu-handle-${id}`);
const menuRow = (id: string) => at(`columns-menu-row-${id}`);
const live = () => at("columns-menu-live");

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
/** A DevTools protocol command, sent when the queue reaches it. */
const cdp = (command: string, params: Record<string, unknown>) =>
  cy.wrap(null, { log: false }).then(() =>
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
  );

interface Point {
  x: number;
  y: number;
}
/** App-page coordinates → the browser window's (the app is a scaled frame in Cypress's page). */
const inWindow = (p: Point) =>
  cy.window({ log: false }).then((win) => {
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    return { x: f.left + p.x * scale, y: f.top + p.y * scale };
  });

type Kind = "mouse" | "touch";
type Phase = "down" | "move" | "up";
const MOUSE = { down: "mousePressed", move: "mouseMoved", up: "mouseReleased" };
const TOUCH = { down: "touchStart", move: "touchMove", up: "touchEnd" };
function input(kind: Kind, phase: Phase, p: Point) {
  inWindow(p).then(({ x, y }) => {
    if (kind === "touch") {
      cdp("Input.dispatchTouchEvent", {
        type: TOUCH[phase],
        touchPoints: phase === "up" ? [] : [{ x, y }],
      });
    } else {
      cdp("Input.dispatchMouseEvent", {
        type: MOUSE[phase],
        x,
        y,
        button: "left",
        buttons: phase === "up" ? 0 : 1,
        clickCount: phase === "move" ? 0 : 1,
        pointerType: "mouse",
      });
    }
  });
}

const middle = (el: HTMLElement | undefined): Point => {
  const r = (el as HTMLElement).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** Press `id`'s handle and hold it over the row `over`; `release()` drops it there. */
function hold(kind: Kind, id: string, over: string) {
  handle(id).then(($h) => {
    const start = middle($h[0]);
    input(kind, "down", start);
    input(kind, "move", { x: start.x, y: start.y - 8 });
  });
  menuRow(id).should("have.attr", "data-dragging");
  let end: Point = { x: 0, y: 0 };
  menuRow(over).then(($r) => {
    end = { x: middle($r[0]).x, y: middle($r[0]).y - 2 };
    input(kind, "move", { x: end.x, y: end.y + 10 });
    input(kind, "move", end);
  });
  // The rows make room (200 ms) before the drop. (No `cy.screenshot` while a row is held: it
  // resizes the window, and a resize ends a dnd-kit drag.)
  cy.wait(250);
  menuRow(id).should("have.attr", "data-dragging");
  return () => cy.then(() => input(kind, "up", end));
}

function open(url = "/udc/companies") {
  cy.visit(url);
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 0);
}
/** Open the menu and wait until it stands still. */
function openMenu() {
  at("columns-menu").click();
  cy.get(PANEL).should(($p) => expect($p[0]?.getAnimations()).to.have.length(0));
}

function expectTable(fields: string[]) {
  cy.get(`${TABLE} thead th[data-testid^="th-"]`).should(($ths) => {
    const ids = [...$ths].map((el) => el.getAttribute("data-testid")?.slice(3));
    expect(ids.filter((id) => id !== "actions")).to.deep.eq(fields);
  });
}
function expectMenu(ids: string[]) {
  cy.get(`${PANEL} [data-testid^="columns-menu-item-"]`).should(($items) => {
    expect([...$items].map((el) => el.getAttribute("data-testid")?.slice(18))).to.deep.eq(ids);
  });
}
const stored = () =>
  cy.window().then((win) => JSON.parse(win.localStorage.getItem(KEY) ?? "null") as unknown);

describe("dragging in the Table columns menu", () => {
  before(() => cy.reseed());

  it("a pinned row has no handle; the third movable row dropped on the first moves its column", () => {
    open();
    openMenu();
    expectMenu([...PINNED, ...VIEW]);
    cy.get(`${PANEL} [data-testid^="columns-menu-handle-"]`).should("have.length", VIEW.length);
    for (const id of PINNED) handle(id).should("not.exist");
    at("columns-menu-reset").should("be.disabled");

    const release = hold("mouse", "city", "mb");
    // Until the drop the table stays.
    expectTable(shown(VIEW));
    release();
    expectTable(shown(moved("city", 0)));
    expectMenu([...PINNED, ...moved("city", 0)]);
    stored().should("deep.eq", moved("city", 0));
    live().should("have.text", "City: position 3 of 12");

    // Still open, the drop ticked nothing, and the row's click ticks.
    at("columns-menu-item-city").should("not.have.attr", "data-hidden");
    at("columns-menu-item-city").click();
    expectTable(shown(moved("city", 0)).filter((id) => id !== "city"));
    at("columns-menu-item-city").click();
    cy.screenshot("columns-menu-moved", { capture: "viewport" });

    at("columns-menu-reset").should("be.enabled").click();
    expectTable(shown(VIEW));
    stored().should("eq", null);
  });

  it("dropped over a pinned row it lands after them; Escape puts it back, the menu stays", () => {
    open();
    openMenu();
    hold("mouse", "city", "pib")();
    expectMenu([...PINNED, ...moved("city", 0)]);
    at("columns-menu-reset").click();
    expectMenu([...PINNED, ...VIEW]);

    const release = hold("mouse", "city", "mb");
    cy.press(Cypress.Keyboard.Keys.ESC);
    menuRow("city").should("not.have.attr", "data-dragging");
    release();
    cy.get(PANEL).should("be.visible");
    expectMenu([...PINNED, ...VIEW]);
    expectTable(shown(VIEW));
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get(PANEL).should("not.exist");
  });

  it("keyboard: Tab to a handle, Arrow Down twice moves it two places, each one announced", () => {
    open();
    openMenu();
    at("columns-menu-item-mb").find('[role="checkbox"]').focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.attr", "data-testid", "columns-menu-handle-mb");
    cy.press(Cypress.Keyboard.Keys.DOWN);
    live().should("have.text", "Reg. no.: position 4 of 12");
    cy.focused().should("have.attr", "data-testid", "columns-menu-handle-mb");
    cy.press(Cypress.Keyboard.Keys.DOWN);
    live().should("have.text", "Reg. no.: position 5 of 12");
    cy.focused().should("have.attr", "data-testid", "columns-menu-handle-mb");
    expectTable(shown(moved("mb", 2)));
    // Down to the last place: the focused row stays in the list's box.
    for (let i = 3; i < VIEW.length; i++) cy.press(Cypress.Keyboard.Keys.DOWN);
    live().should("have.text", "Reg. no.: position 12 of 12");
    handle("mb").should(($h) => {
      const h = ($h[0] as HTMLElement).getBoundingClientRect();
      const l = ($h.closest(LIST)[0] as HTMLElement).getBoundingClientRect();
      expect(h.bottom).to.be.at.most(l.bottom + 1);
      expect(h.top).to.be.at.least(l.top - 1);
    });
  });

  it("held near the list's edge it scrolls the list, and the list does not grow", () => {
    open();
    openMenu();
    cy.get(LIST).then(($l) => {
      const list = $l[0] as HTMLElement;
      const full = list.scrollHeight;
      expect(full).to.be.greaterThan(list.clientHeight);
      const box = list.getBoundingClientRect();
      handle("mb").then(($h) => {
        const start = middle($h[0]);
        input("mouse", "down", start);
        input("mouse", "move", { x: start.x, y: start.y + 8 });
        input("mouse", "move", { x: start.x, y: box.bottom - 6 });
      });
      cy.get(LIST).should(() => {
        expect(list.scrollTop).to.be.closeTo(full - list.clientHeight, 1);
      });
      cy.wait(200).then(() => expect(list.scrollHeight).to.eq(full));
      cy.then(() => input("mouse", "up", { x: box.right - 20, y: box.bottom - 6 }));
    });
    expectMenu([...PINNED, ...moved("mb", VIEW.length - 1)]);
  });

  it("controlled: the row waits for the host's order and goes back when none comes", () => {
    open(`/column-order/companies?control=${VIEW.join(",")}`);
    openMenu();
    hold("mouse", "city", "mb")();
    at("order-calls").should("have.text", "1");
    at("order-last").should("have.text", moved("city", 0).join(","));
    // The page answers only on "Apply": the menu is back at the host's order after a moment.
    expectMenu([...PINNED, ...VIEW]);
    expectTable(shown(VIEW));
    at("order-apply").click();
    expectTable(shown(moved("city", 0)));
    at("order-calls").should("have.text", "1");
  });

  it("390 px, touch: a finger on the handle drags, and does not scroll the list", () => {
    cy.viewport(390, 844);
    cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    open();
    openMenu();
    const release = hold("touch", "city", "mb");
    cy.get(LIST).should(($l) => expect($l[0]?.scrollTop).to.eq(0));
    release();
    expectMenu([...PINNED, ...moved("city", 0)]);
    stored().should("deep.eq", moved("city", 0));
    cy.get(PANEL).should("be.visible");
    cy.screenshot("columns-menu-touch-390", { capture: "viewport" });
    cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
  });

  it("a view that only hides columns has the menu as before: no handle", () => {
    cy.intercept("POST", "/udc/describe", (req) => {
      req.continue((res) => {
        const view = (res.body as { payload?: { view?: Record<string, unknown> } }).payload?.view;
        if (view) delete view.column_order;
      });
    });
    open();
    openMenu();
    expectMenu([...PINNED, ...VIEW]);
    cy.get('[data-testid^="columns-menu-handle-"], [data-testid^="columns-menu-row-"]').should(
      "not.exist",
    );
    live().should("not.exist");
  });
});
