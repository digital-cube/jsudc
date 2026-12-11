/*
 * Resizing a table's columns by hand (TCK6Y3UJTW): a handle on the right edge of each resizable
 * header. `boards` resizes (its `key` column says `resizable: false`); `task_boards` sets
 * `column_resize: false`. The drag is a real one: the browser's own mouse through the DevTools
 * protocol (Chrome-family browsers: Electron, Chrome), so pointer capture and the cursor are the
 * browser's, not a synthetic event's.
 */

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
const cdp = (command: string, params: Record<string, unknown>) =>
  cy.wrap(
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
    { log: false },
  );

let held = false;
/** The real mouse at (`x`, `y`) of the app's viewport, the left button held while dragging. */
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    // The app's frame in the runner's page (`frameElement` is null from the spec's side).
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    expect(frame, "the app's frame").to.exist;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    const down = type === "mousePressed" || (type === "mouseMoved" && held);
    cdp("Input.dispatchMouseEvent", {
      type,
      x: f.left + x * scale,
      y: f.top + y * scale,
      button: type === "mouseMoved" && !held ? "none" : "left",
      buttons: down ? 1 : 0,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "mouse",
    });
    if (type === "mousePressed") held = true;
    if (type === "mouseReleased") held = false;
  });
}

const handle = (field: string) => cy.get(`[data-testid="col-resize-${field}"]`);
const th = (field: string) => cy.get(`[data-testid="th-${field}"]`);

/** Check the width of the `<col>` that sizes `field` (the colgroup lines up with the headers), retrying. */
function expectColWidth(field: string, check: (w: number) => void) {
  th(field).then(($th) => {
    const index = $th.index();
    cy.get('[data-testid="udc-table"] > colgroup > col')
      .eq(index)
      .should(($col) => check(Math.round(($col[0] as HTMLElement).getBoundingClientRect().width)));
  });
}

/** Press on `field`'s handle and drag its edge by `dx` px; `release: false` keeps it held. */
function dragHandle(field: string, dx: number, release = true) {
  handle(field)
    .scrollIntoView()
    .then(($h) => {
      const r = ($h[0] as HTMLElement).getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      mouse("mouseMoved", x, y);
      mouse("mousePressed", x, y);
      mouse("mouseMoved", x + dx / 2, y);
      mouse("mouseMoved", x + dx, y);
      if (release) mouse("mouseReleased", x + dx, y);
    });
}

describe("column resize", () => {
  before(() => cy.reseed());
  afterEach(() => {
    // Never leave the browser's button held for the next test.
    if (held) mouse("mouseReleased", 0, 0);
  });

  it("dragging the Description handle widens its <col>, and the width survives a reload", () => {
    cy.visit("/udc/boards");
    th("description").should("be.visible");
    expectColWidth("description", (w) => expect(w).to.eq(420));
    handle("description")
      .should("have.attr", "role", "separator")
      .and("have.attr", "aria-label", "Resize column Description");

    dragHandle("description", 120);
    expectColWidth("description", (w) => expect(w).to.be.within(538, 542));
    th("description").should("have.attr", "data-resized", "true");
    handle("description")
      .should("have.attr", "aria-valuenow")
      .and("match", /^5[34]\d$/);

    cy.reload();
    th("description").should("be.visible");
    expectColWidth("description", (w) => expect(w).to.be.within(538, 542));

    // A double click drops it: the view's 420 again, also after a reload.
    handle("description").dblclick();
    expectColWidth("description", (w) => expect(w).to.eq(420));
    th("description").should("not.have.attr", "data-resized");
    cy.reload();
    th("description").should("be.visible");
    expectColWidth("description", (w) => expect(w).to.eq(420));
  });

  it("the column follows the pointer while it is held, and Escape puts the width back", () => {
    cy.visit("/udc/boards");
    th("description").should("be.visible");
    dragHandle("description", -200, false);
    handle("description").should("have.attr", "data-dragging", "true");
    expectColWidth("description", (w) => expect(w).to.be.within(218, 222));
    cy.document().trigger("keydown", { key: "Escape" });
    handle("description").should("not.have.attr", "data-dragging");
    expectColWidth("description", (w) => expect(w).to.eq(420));
    mouse("mouseReleased", 0, 0);
    expectColWidth("description", (w) => expect(w).to.eq(420));
    th("description").should("not.have.attr", "data-resized");
  });

  it("a drag stops at the floor and does not sort the column", () => {
    cy.visit("/udc/boards");
    th("name").should("be.visible");
    dragHandle("name", -400);
    expectColWidth("name", (w) => expect(w).to.eq(60));
    th("name").should("not.have.attr", "aria-sort");
    cy.location("search").should("not.contain", "sort");
  });

  it("the keyboard resizes through the focused handle", () => {
    cy.visit("/udc/boards");
    th("description").should("be.visible");
    handle("description").focus();
    cy.press(Cypress.Keyboard.Keys.RIGHT);
    cy.press(Cypress.Keyboard.Keys.RIGHT);
    expectColWidth("description", (w) => expect(w).to.eq(420 + 2 * 16));
    cy.press(Cypress.Keyboard.Keys.LEFT);
    expectColWidth("description", (w) => expect(w).to.eq(420 + 16));
    cy.press(Cypress.Keyboard.Keys.HOME);
    expectColWidth("description", (w) => expect(w).to.eq(60));
    handle("description").should("have.attr", "aria-valuenow", "60");
  });

  it("a column with resizable: false has no handle", () => {
    cy.visit("/udc/boards");
    th("key").should("be.visible");
    th("key").find('[role="separator"]').should("not.exist");
    handle("name").should("exist");
    handle("color").should("exist");
  });

  it("a table with column_resize: false has no handle at all", () => {
    cy.visit("/udc/task_boards");
    th("name").should("be.visible");
    cy.get('[data-testid="udc-table"] thead [role="separator"]').should("not.exist");
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
