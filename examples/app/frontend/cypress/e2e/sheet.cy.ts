/*
 * M12 (TCKHEQPNRD): `Sheet` from `@jsudc/react/ui` on `/ui-kit` (src/uiKit.tsx, "Sheet: the part
 * panel"). A part's name opens its panel: 704 px wide at the right of a 1280 px window, the
 * window's height, the body scrolling between a fixed header and footer; the whole width of a
 * 390 px phone. Focus trapped and given back, Escape and the overlay close, `side="left"`, the
 * width token, a right-to-left document, and no motion under prefers-reduced-motion.
 */

// A module: its helpers are its own, not globals shared with the other specs.
export {};

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
/** A DevTools protocol command, sent when the queue reaches it (not when the test is read). */
const cdp = (command: string, params: Record<string, unknown>) =>
  cy.wrap(null, { log: false }).then(() =>
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
  );

const PANEL = '[data-testid="sheet-part"]';
const OPEN = '[data-testid="sheet-open-p4711"]';
const rect = (el: Element) => el.getBoundingClientRect();
const first = ($el: JQuery<HTMLElement>): HTMLElement => $el[0] as HTMLElement;

function visit(width: number, height: number) {
  cy.viewport(width, height);
  cy.visit("/ui-kit");
  cy.get('[data-testid="ui-kit-page"]').should("be.visible");
  cy.get('[data-testid="sheet-section"]').scrollIntoView();
}

/** Open the part's panel and wait until it has slid in: its edge at `right`. */
function openPart(right: number) {
  cy.get(OPEN).click();
  cy.get(PANEL).should(($p) => expect(rect(first($p)).right).to.be.closeTo(right, 0.5));
}

describe("Sheet at 1280 px", () => {
  // 720 high: the headless window is 1280 × 720, and a taller viewport is cut in the screenshot.
  beforeEach(() => visit(1280, 720));
  // The emulated media outlives a test: drop it whatever the test did.
  afterEach(() => cdp("Emulation.setEmulatedMedia", { features: [] }));

  it("704 px wide at the right, the window's height, a modal dialog named by its title", () => {
    openPart(1280);
    cy.get(PANEL).should(($p) => {
      const r = rect(first($p));
      expect(r.width, "width").to.eq(704);
      expect(r.left).to.eq(576);
      expect(r.top).to.eq(0);
      expect(r.height, "height").to.eq(720);
    });
    cy.get(PANEL).should("have.attr", "role", "dialog").and("have.attr", "data-side", "right");
    cy.get(PANEL).then(($p) => {
      const title = $p.attr("aria-labelledby") as string;
      expect(first($p).ownerDocument.getElementById(title)?.textContent).to.eq(
        "Brake pad, front axle",
      );
    });
    // The overlay dims the rest of the window.
    cy.get('[data-part="sheet-overlay"]').should(($o) => {
      const r = rect(first($o));
      expect([r.left, r.top, r.width, r.height]).to.deep.eq([0, 0, 1280, 720]);
    });
    cy.get('[data-testid="sheet-state"]').should("have.text", "4711");
  });

  it("the body scrolls between a fixed header and footer", () => {
    openPart(1280);
    cy.get(`${PANEL} [data-part="sheet-header"]`).as("head");
    cy.get(`${PANEL} [data-part="sheet-footer"]`).as("foot");
    cy.get("@foot").should(($f) => expect(rect(first($f)).bottom).to.eq(720));
    cy.get('[data-testid="sheet-part-body"]').should(($b) => {
      expect(first($b).scrollHeight).to.be.greaterThan(first($b).clientHeight);
    });
    cy.get('[data-testid="sheet-part-body"]').scrollTo("bottom");
    cy.get('[data-testid="sheet-part-body"]').should(($b) =>
      expect(first($b).scrollTop).to.be.greaterThan(0),
    );
    cy.get("@head").should(($h) => expect(rect(first($h)).top).to.eq(0));
    cy.get("@foot").should(($f) => expect(rect(first($f)).bottom).to.eq(720));
  });

  it("traps the focus, Escape closes and gives it back to the row", () => {
    openPart(1280);
    cy.get(PANEL).then(($p) => {
      cy.focused().should(($f) => expect(first($p).contains(first($f))).to.eq(true));
      for (let i = 0; i < 6; i++) {
        cy.press(Cypress.Keyboard.Keys.TAB);
        cy.focused().should(($f) => expect(first($p).contains(first($f))).to.eq(true));
      }
    });
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get(PANEL).should("not.exist");
    cy.get(OPEN).should("be.focused");
    cy.get('[data-testid="sheet-state"]').should("have.text", "closed");
  });

  it("a click on the overlay closes it; so do Cancel and the × button", () => {
    openPart(1280);
    cy.get('[data-part="sheet-overlay"]').click(200, 400);
    cy.get(PANEL).should("not.exist");
    cy.get(OPEN).should("be.focused");

    openPart(1280);
    cy.get('[data-testid="sheet-cancel"]').click();
    cy.get(PANEL).should("not.exist");

    openPart(1280);
    cy.get(`${PANEL} [data-part="sheet-close"]`).should("have.attr", "aria-label", "Close").click();
    cy.get(PANEL).should("not.exist");
  });

  it('side="left" stands at the left', () => {
    cy.get('[data-testid="sheet-left-trigger"]').click();
    cy.get('[data-testid="sheet-left"]')
      .should("have.attr", "data-side", "left")
      .and(($p) => {
        const r = rect(first($p));
        expect(r.left).to.be.closeTo(0, 0.5);
        expect(r.width).to.eq(704);
      });
  });

  it("--udc-sheet-width sets the width", () => {
    cy.document().then((d) => d.documentElement.style.setProperty("--udc-sheet-width", "30rem"));
    openPart(1280);
    cy.get(PANEL).should(($p) => expect(rect(first($p)).width).to.eq(480));
  });

  it("in a right-to-left document the default side is the left (the logical end)", () => {
    cy.document().then((d) => d.documentElement.setAttribute("dir", "rtl"));
    cy.get(OPEN).click();
    cy.get(PANEL).should(($p) => {
      const r = rect(first($p));
      expect(r.left).to.be.closeTo(0, 0.5);
      expect(r.width).to.eq(704);
    });
  });

  it("slides in, about 200 ms; no motion under prefers-reduced-motion", () => {
    // Set both states: a headless Chromium on Linux may already report "reduce" (GTK's setting).
    cdp("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
    });
    cy.get(OPEN).click();
    cy.get(PANEL).should(($p) => {
      const s = getComputedStyle(first($p));
      expect(s.animationName).to.eq("udc-sheet-in");
      expect(s.animationDuration).to.eq("0.2s");
    });
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get(PANEL).should("not.exist");

    cdp("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    cy.get(OPEN).click();
    cy.get(PANEL).should(($p) => expect(getComputedStyle(first($p)).animationName).to.eq("none"));
    cy.get('[data-part="sheet-overlay"]').should(($o) =>
      expect(getComputedStyle(first($o)).animationName).to.eq("none"),
    );
  });

  it("the look: one screenshot at 1280 px", () => {
    openPart(1280);
    cy.get(PANEL).should(($p) => expect(getComputedStyle(first($p)).transform).to.eq("none"));
    cy.screenshot("sheet-1280", { capture: "viewport", overwrite: true });
  });
});

describe("Sheet at 390 px", () => {
  beforeEach(() => visit(390, 844));

  it("the whole width of a phone, the window's height", () => {
    openPart(390);
    cy.get(PANEL).should(($p) => {
      const r = rect(first($p));
      expect(r.left).to.be.closeTo(0, 0.5);
      expect(r.width).to.eq(390);
      expect(r.top).to.eq(0);
      expect(r.height).to.eq(844);
    });
    cy.get(`${PANEL} [data-part="sheet-footer"]`).should(($f) =>
      expect(rect(first($f)).bottom).to.eq(844),
    );
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get(PANEL).should("not.exist");
    cy.get(OPEN).should("be.focused");
  });

  it("the look: one screenshot at 390 px", () => {
    openPart(390);
    cy.get(PANEL).should(($p) => expect(getComputedStyle(first($p)).transform).to.eq("none"));
    cy.screenshot("sheet-390", { capture: "viewport", overwrite: true });
  });
});
