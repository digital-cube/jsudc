/*
 * 0.19.0, J14 (TCKDMYE9K9): `HoverCard` and `Command` from `@jsudc/react/ui` on a host page,
 * `/ui-kit` (src/uiKit.tsx). The hover card's pointer is the browser's own (the DevTools
 * protocol), so `pointerenter` / `pointerleave` are real; its timers run on `cy.clock`, so
 * "after 200 ms" and "300 ms after the pointer left" are exact. The keyboard focus is a real Tab
 * (`cy.press`), so the trigger matches `:focus-visible`.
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

/** The real mouse to (`x`, `y`) of the app's viewport. */
function mouseTo(x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    // The app's frame in the runner's page (`frameElement` is null from the spec's side).
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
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

/** The real mouse to the middle of `selector`. */
function mouseOnto(selector: string) {
  cy.get(selector).then(($el) => {
    const r = ($el[0] as HTMLElement).getBoundingClientRect();
    mouseTo(r.left + r.width / 2, r.top + r.height / 2);
  });
}

const CARD = '[data-testid="hc-card"]';
const STATE = '[data-testid="hc-state"]';

function open() {
  cy.visit("/ui-kit");
  cy.get('[data-testid="ui-kit-page"]').should("be.visible");
}

describe("HoverCard (J14)", () => {
  beforeEach(() => {
    open();
    // A spot of the page away from every trigger: the pointer rests there between tests.
    mouseTo(5, 5);
    cy.clock(Date.now(), ["setTimeout", "clearTimeout"]);
  });

  it("opens 200 ms after the pointer rests on a tabindex=0 trigger", () => {
    cy.get('[data-testid="hc-trigger"]').should("have.attr", "tabindex", "0");
    mouseOnto('[data-testid="hc-trigger"]');
    cy.tick(190);
    cy.get(CARD).should("not.exist");
    cy.get(STATE).should("have.text", "closed");
    cy.tick(10);
    cy.get(CARD).should("be.visible").and("contain.text", "Analytical Engine");
    cy.get(STATE).should("have.text", "open");
    // The card is described to the trigger while it is open, and drawn in the kit's scope.
    cy.get(CARD).then(($c) => {
      cy.get('[data-testid="hc-trigger"]').should("have.attr", "aria-describedby", $c[0]?.id);
    });
    cy.get(CARD).should("have.class", "udc-scope");
  });

  it("stays while the pointer is on the trigger or the card, closes 300 ms after it left both", () => {
    mouseOnto('[data-testid="hc-trigger"]');
    cy.tick(200);
    cy.get(CARD).should("be.visible");
    // Across the gap onto the card: the close that leaving the trigger set up is called off.
    mouseOnto(CARD);
    cy.tick(1000);
    cy.get(CARD).should("be.visible");
    mouseTo(5, 5);
    cy.tick(290);
    cy.get(CARD).should("be.visible");
    cy.tick(10);
    cy.get(CARD).should("not.exist");
    cy.get(STATE).should("have.text", "closed");
  });

  it("opens at once on keyboard focus, and Escape closes it", () => {
    // A focus set by script, then a real Tab: the next trigger has the keyboard's focus.
    cy.get('[data-testid="hc-trigger"]').focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.attr", "data-testid", "hc-trigger-plain");
    // No tick: the keyboard does not wait for the delay.
    cy.get('[data-testid="hc-card-plain"]').should("be.visible").and("contain.text", "1791");
    cy.focused().type("{esc}");
    cy.get('[data-testid="hc-card-plain"]').should("not.exist");
    cy.focused().should("have.attr", "data-testid", "hc-trigger-plain");
  });
});

const option = (testId: string) => cy.get(`[data-testid="${testId}"]`);
const activeText = (input: string) =>
  cy.get(`[data-testid="${input}"]`).should(($i) => {
    expect($i.attr("aria-activedescendant"), "an active item").to.be.a("string");
  });

describe("Command (J14)", () => {
  beforeEach(open);

  it("filters as one types, moves with the keyboard and ticks several", () => {
    cy.get('[data-testid="cmd-list"]').should("have.attr", "role", "listbox");
    cy.get('[data-testid="cmd-list"]').should("have.attr", "aria-multiselectable", "true");
    cy.get('[data-testid="cmd-state"]').should("have.text", "Lime");
    cy.get('[data-testid="cmd-input"]').type("an");
    cy.get('[data-testid="cmd-list"] [role="option"]').should(($o) => {
      expect([...$o].map((o) => o.textContent)).to.deep.eq(["Banana", "Mango"]);
    });
    // The Sour group holds no match: it is hidden, its separator too.
    cy.get('[data-testid="cmd-list"] [role="group"]').eq(1).should("not.be.visible");
    cy.get('[data-testid="cmd-list"] hr').should("not.exist");
    cy.get('[data-testid="cmd-input"]').type("{downArrow}{enter}{upArrow}{enter}");
    cy.get('[data-testid="cmd-state"]').should("have.text", "Lime, Mango, Banana");
    option("cmd-item-Banana").should("have.attr", "aria-selected", "true");
    option("cmd-item-Mango").find('[data-slot="command-check"]').should("be.visible");
    cy.get('[data-testid="cmd-input"]').clear().type("zz");
    cy.get('[data-testid="cmd-empty"]').should("be.visible").and("have.text", "No match");
    cy.get('[data-testid="cmd-input"]').clear();
    cy.get('[data-testid="cmd-list"] [role="option"]').should("have.length", 7);
    // Home / End, Enter toggles the active item off again.
    cy.get('[data-testid="cmd-input"]').type("{end}");
    activeText("cmd-input");
    option("cmd-item-Grapefruit").should("have.attr", "data-active", "true");
    cy.get('[data-testid="cmd-input"]').type("{home}{enter}");
    option("cmd-item-Apple").should("have.attr", "data-active", "true");
    cy.get('[data-testid="cmd-state"]').should("have.text", "Lime, Mango, Banana, Apple");
    cy.get('[data-testid="cmd-input"]').type("{enter}");
    cy.get('[data-testid="cmd-state"]').should("have.text", "Lime, Mango, Banana");
  });

  it("in the kit's Popover: a single choice closes it, keepOpen keeps it", () => {
    cy.get('[data-testid="combo-owner"]').click();
    cy.focused().should("have.attr", "data-testid", "combo-owner-input");
    cy.focused().should("have.attr", "role", "combobox").and("have.attr", "aria-expanded", "true");
    cy.focused().type("hop");
    cy.get('[data-testid="combo-owner-panel"] [role="option"]').should("have.length", 1);
    cy.focused().type("{enter}");
    cy.get('[data-testid="combo-owner-panel"]').should("not.exist");
    cy.get('[data-testid="combo-owner-state"]').should("have.text", "grace");
    cy.get('[data-testid="combo-owner"]').should("contain.text", "Grace Hopper");

    // keepOpen: the panel stays after a choice; End goes to the last item.
    cy.get('[data-testid="combo-keep-open"]').check();
    cy.get('[data-testid="combo-owner"]').click();
    option("combo-owner-grace").should("have.attr", "aria-selected", "true");
    cy.focused().type("{end}");
    option("combo-owner-margaret").should("have.attr", "data-active", "true");
    cy.focused().type("{enter}");
    cy.get('[data-testid="combo-owner-panel"]').should("be.visible");
    cy.get('[data-testid="combo-owner-state"]').should("have.text", "margaret");
    option("combo-owner-grace").should("have.attr", "aria-selected", "false");
    cy.focused().type("{esc}");
    cy.get('[data-testid="combo-owner-panel"]').should("not.exist");
  });

  it("in the kit's Popover: multiple stays open and ticks several", () => {
    cy.get('[data-testid="combo-team"]').click();
    cy.focused().type("{enter}{downArrow}{downArrow}{enter}");
    cy.get('[data-testid="combo-team-panel"]').should("be.visible");
    cy.get('[data-testid="combo-team-state"]').should("have.text", "ada, alan");
    cy.get('[data-testid="combo-team-panel"] [aria-selected="true"]').should("have.length", 2);
    cy.focused().type("{esc}");
    cy.get('[data-testid="combo-team"]').should("contain.text", "Ada Lovelace, Alan Turing");
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
