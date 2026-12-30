/*
 * R1 (TCKKJ75MTF) on `/planner/dock`: `planner.dock`, the page's panel under the planner's grid.
 * The handle dragged with the real pointer (CDP) moves the line between the two, stops where the
 * grid would go under `minGrid` (224px) and folds the dock under `minSize` (88px) to the page's
 * strip of tabs; the size survives a reload; the keys and the double click; a planner in the
 * dock with its own box and its own look; the narrow layout and a planner with no height of its
 * own, both without a handle.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);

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

/** A real mouse event at (`x`, `y`) of the app's viewport (CDP's are the runner page's). */
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
  cy.window({ log: false }).then(() => {
    const frame = window.top?.document.querySelector("iframe.aut-iframe") as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    cdp("Input.dispatchMouseEvent", {
      type,
      x: f.left + x * scale,
      y: f.top + y * scale,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "mouse",
    });
  });
}

const PLANNER = '[data-testid="planner-dock-page"] > [data-testid="data-view"]';
const HANDLE = '[data-testid="planner-dock-handle"]';
const DOCK = '[data-testid="planner-dock"]';
const LAYOUT = `${PLANNER} [data-dock] > .udc-planner-layout`;
const rect = (el: Element) => el.getBoundingClientRect();
const at = ($e: JQuery<HTMLElement>) => rect($e[0] as Element);

/** Drag the handle by `dy` px (down: positive), in steps, without letting it go when `hold`. */
function drag(dy: number, hold = false) {
  cy.get(HANDLE).then(($h) => {
    const r = at($h);
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    mouse("mouseMoved", x, y);
    mouse("mousePressed", x, y);
    for (const part of [0.25, 0.5, 0.75, 1]) mouse("mouseMoved", x, y + dy * part);
    if (!hold) mouse("mouseReleased", x, y + dy);
  });
}

function open(query = "", keep = false) {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit(`/planner/dock${query}`, {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      if (keep) return;
      for (const k of ["dock-size", "dock-folded", "folds"]) {
        w.localStorage.removeItem(`udc:planner:${k}:work_orders`);
      }
    },
  });
  cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 0);
}
const height = (selector: string, expected: number, delta = 1.5) =>
  cy.get(selector).should(($e) => expect(at($e).height).to.be.closeTo(expected, delta));

describe("the planner's dock", () => {
  // The headless window is 1280px wide: a wider viewport's screenshots are cut.
  beforeEach(() => cy.viewport(1200, 900));

  it("shares the height with the grid; a drag of the handle moves the line", () => {
    open();
    cy.get(HANDLE).should("have.attr", "aria-valuenow", "40");
    cy.get(HANDLE).should(($h) => expect(at($h).height).to.eq(12));
    cy.get(`${DOCK} [data-testid="data-view"]`).should("have.attr", "data-height", "fill");
    cy.get(`${DOCK} [data-testid="row"]`).should("have.length.greaterThan", 0);
    // The table fills the dock and scrolls inside it: the page does not.
    cy.get(DOCK).should(($d) => {
      const view = $d[0]?.querySelector('[data-testid="data-view"]') as Element;
      expect(rect(view).bottom).to.be.closeTo(at($d).bottom, 1);
    });
    cy.get(DOCK).then(($d) => {
      const before = at($d).height;
      cy.get(LAYOUT).then(($l) => {
        const grid = at($l).height;
        drag(-80);
        height(DOCK, before + 80);
        height(LAYOUT, grid - 80);
        drag(120);
        height(DOCK, before - 40);
      });
    });
    cy.screenshot("dock-table", { capture: "viewport" });
    // Kept per collection.
    cy.get(HANDLE)
      .invoke("attr", "aria-valuenow")
      .then((share) => {
        open("", true);
        cy.get(HANDLE).should("have.attr", "aria-valuenow", share);
      });
  });

  it("stops at the grid's 224px and folds under 88px to the strip, which stays reachable", () => {
    open();
    drag(-600);
    height(LAYOUT, 224);
    drag(200);
    cy.get(HANDLE)
      .invoke("attr", "aria-valuenow")
      .then((share) => {
        drag(500);
        cy.get(DOCK).should("have.attr", "data-folded");
        cy.get(DOCK).should(($d) => expect(at($d).height).to.be.within(24, 88));
        cy.get(HANDLE).should("have.attr", "aria-valuenow", "0");
        cy.get('[data-testid="dock-tab-planner"]').should("be.visible");
        cy.screenshot("dock-folded", { capture: "viewport" });
        // Dragged up it opens at the size the fold's drag began from.
        drag(-90);
        cy.get(DOCK).should("not.have.attr", "data-folded");
        cy.get(HANDLE).should("have.attr", "aria-valuenow", share);
      });
  });

  it("the keys and a double click", () => {
    open();
    cy.get(HANDLE).focus();
    cy.press(Cypress.Keyboard.Keys.UP);
    cy.get(HANDLE).should("have.attr", "aria-valuenow", "45");
    cy.press(Cypress.Keyboard.Keys.HOME);
    height(LAYOUT, 224);
    cy.press(Cypress.Keyboard.Keys.END);
    cy.get(DOCK).should("have.attr", "data-folded");
    cy.focused().should("have.attr", "data-testid", "planner-dock-handle");
    cy.get(HANDLE).dblclick();
    cy.get(HANDLE).should("have.attr", "aria-valuenow", "40");
  });

  it("controlled: the page holds the size and the fold", () => {
    open("?dock=controlled");
    drag(-60);
    cy.get('[data-testid="dock-state"]').should("not.contain.text", "40%");
    cy.get('[data-testid="dock-toggle"]').click();
    cy.get(DOCK).should("have.attr", "data-folded");
    cy.get('[data-testid="dock-toggle"]').click();
    cy.get(DOCK).should("not.have.attr", "data-folded");
    cy.window().then((w) => {
      expect(w.localStorage.getItem("udc:planner:dock-size:work_orders")).to.eq(null);
      expect(w.localStorage.getItem("udc:planner:dock-folded:work_orders")).to.eq(null);
    });
  });

  it("a planner in the dock: its own look, and the grid's tab stop stays where it was", () => {
    open();
    cy.get(`${LAYOUT} [data-testid="planner-frame"] [tabindex="0"]`)
      .should("have.length", 1)
      .then(($stop) => {
        cy.get('[data-testid="dock-tab-planner"]').click();
        cy.get(`${DOCK} [data-testid="planner-bar"]`).should("have.length.greaterThan", 0);
        cy.get(`${DOCK} [data-testid="planner"]`).should("not.have.attr", "data-dock");
        cy.get(`${LAYOUT} [data-testid="planner-frame"] [tabindex="0"]`).should(($now) => {
          expect($now[0]).to.eq($stop[0]);
        });
      });
    // The outer planner's `barEdge: "inside"` is not the inner one's.
    cy.get(`${LAYOUT} [data-testid="planner-bar"]`).should(($b) =>
      expect(getComputedStyle($b[0] as Element).borderLeftWidth).to.eq("0px"),
    );
    cy.get(`${DOCK} [data-testid="planner-bar"]`).should(($b) =>
      expect(getComputedStyle($b[0] as Element).borderLeftWidth).to.eq("3px"),
    );
    cy.screenshot("dock-planner", { capture: "viewport" });
  });

  it('height="content": the data view\'s own box is the height they share', () => {
    open("?height=content");
    cy.get(HANDLE).should("exist");
    cy.get(DOCK).should("have.attr", "data-mode", "split");
    drag(-40);
    cy.get(HANDLE).should("not.have.attr", "aria-valuenow", "40");
  });

  it("no height to share: the dock at its content's height, no handle", () => {
    open("?page=flow");
    cy.get(DOCK).should("have.attr", "data-mode", "content");
    cy.get(HANDLE).should("not.exist");
    cy.get(`${DOCK} [data-testid="data-view"]`).should("have.attr", "data-height", "content");
    // Nothing is cut: the page scrolls to the dock's end.
    cy.get('[data-testid="planner-dock-page"]').should(($p) => {
      const el = $p[0] as HTMLElement;
      expect(el.scrollHeight).to.be.greaterThan(el.clientHeight);
      const dock = el.querySelector(DOCK) as HTMLElement;
      const frame = el.querySelector('[data-testid="planner-frame"]') as HTMLElement;
      expect(frame.scrollHeight - frame.clientHeight).to.be.lessThan(2);
      expect(dock.scrollHeight - dock.clientHeight).to.be.lessThan(2);
    });
  });

  for (const query of ["", "?height=content"]) {
    it(`a phone${query ? ` (${query})` : ""}: the grid over the dock at full height, one scroll`, () => {
      cy.viewport(390, 844);
      open(query);
      cy.get(HANDLE).should("not.exist");
      cy.get(DOCK).should("have.attr", "data-mode", "narrow");
      cy.get(`${PLANNER} [data-dock]`).should(($p) => {
        const root = $p[0] as HTMLElement;
        const frame = root.querySelector('[data-testid="planner-frame"]') as HTMLElement;
        const dock = root.querySelector(DOCK) as HTMLElement;
        // Neither scrolls down inside.
        expect(frame.scrollHeight - frame.clientHeight).to.be.lessThan(2);
        expect(rect(dock).top).to.be.at.least(rect(frame).bottom - 1);
        const scroller = query
          ? (root.closest('[data-testid="planner-dock-page"]') as HTMLElement)
          : root;
        expect(scroller.scrollHeight).to.be.greaterThan(scroller.clientHeight);
        if (query) expect(root.scrollHeight - root.clientHeight).to.be.lessThan(2);
      });
      cy.get(`${DOCK} [data-testid="data-view"]`).scrollIntoView();
      cy.screenshot(`dock-phone${query ? "-content" : ""}`, { capture: "viewport" });
    });
  }
});
