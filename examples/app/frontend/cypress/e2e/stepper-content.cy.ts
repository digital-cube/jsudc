/*
 * P16 (TCK3QQ6353): a vertical `Stepper` whose step holds its content (`StepperStep.content`), on
 * `/ui-kit` (src/uiKit.tsx, "Stepper: a step that holds its content"): three steps, the current
 * one ("Match the columns") holding a paragraph, a button and a FileDropzone. The content's left
 * edge is the label's, its top 8px under the label, it runs to the step's end; the rail reaches
 * the next marker past it; the button inside is clickable and focusable and is not the step's
 * trigger; a done step still goes back by `onStepSelect`. The Diagnostic stepper (no content)
 * measures as in 0.23.0. One screenshot at 1280 px.
 */

// A module: its helpers are its own, not globals shared with the other specs.
export {};

const S = '[data-testid="stepper-content"]';
const D = '[data-testid="stepper-diagnostic"]';
const rect = (el: Element) => el.getBoundingClientRect();
const part = (li: Element, name: string) =>
  li.querySelector(`[data-part="${name}"]`) as HTMLElement;

function visit() {
  cy.viewport(1280, 900);
  cy.visit("/ui-kit");
  cy.get('[data-testid="ui-kit-page"]').should("be.visible");
  cy.get('[data-testid="stepper-content-section"]').scrollIntoView();
}

describe("Stepper: a step that holds its content", () => {
  beforeEach(visit);

  it("the content sits in the <li>, outside the trigger, under the label, beside the marker", () => {
    cy.get(`${S} > li`).should(($li) => {
      expect([...$li].map((li) => li.getAttribute("data-state"))).to.deep.eq([
        "done",
        "current",
        "upcoming",
      ]);
    });
    cy.get(`${S} > li`)
      .eq(1)
      .should(($li) => {
        const li = $li[0] as HTMLElement;
        const content = li.querySelector(':scope > [data-part="stepper-content"]') as HTMLElement;
        expect(content, "content is a child of the <li>").to.exist;
        const trigger = part(li, "stepper-trigger");
        expect(trigger.contains(content)).to.eq(false);
        const label = rect(part(li, "stepper-label"));
        const c = rect(content);
        // its left edge the label's, its top 8px under the label
        expect(c.left).to.be.closeTo(label.left, 0.5);
        expect(c.top - label.bottom).to.be.closeTo(8, 0.5);
        // as wide as the room beside the marker: to the step's end
        expect(c.right).to.be.closeTo(rect(li).right, 0.5);
        // the design's label: 14px, 600 for the current step
        const cs = getComputedStyle(part(li, "stepper-label"));
        expect(cs.fontSize).to.eq("14px");
        expect(cs.fontWeight).to.eq("600");
      });
    // the drop zone fills the content's width
    cy.get('[data-testid="stepper-content-dropzone"]').should(($z) => {
      const content = ($z[0] as HTMLElement).closest('[data-part="stepper-content"]') as Element;
      expect(rect($z[0] as Element).width).to.be.closeTo(rect(content).width, 0.5);
    });
    // a done step's label 600 through the token, an upcoming one 500
    cy.get(`${S} > li`).then(($li) => {
      const w = [...$li].map((li) => getComputedStyle(part(li, "stepper-label")).fontWeight);
      expect(w).to.deep.eq(["600", "600", "500"]);
    });
  });

  it("the rail runs past the content and reaches the next marker", () => {
    cy.get(`${S} > li`).should(($li) => {
      const [a, b, c] = [...$li] as [HTMLElement, HTMLElement, HTMLElement];
      for (const [li, next] of [
        [a, b],
        [b, c],
      ] as const) {
        const rail = rect(part(li, "stepper-connector"));
        const marker = rect(part(li, "stepper-marker"));
        const nextMarker = rect(part(next, "stepper-marker"));
        expect(rail.top - marker.bottom, "rail under its marker").to.be.closeTo(4, 0.5);
        expect(nextMarker.top - rail.bottom, "rail to the next marker").to.be.closeTo(4, 0.5);
        // the rail at the marker's middle
        expect(rail.left + rail.width / 2).to.be.closeTo(marker.left + marker.width / 2, 0.5);
      }
      // the current step's content: the rail runs past it, 20px (the step's gap) under it
      const content = rect(b.querySelector('[data-part="stepper-content"]') as Element);
      const rail = rect(part(b, "stepper-connector"));
      expect(rail.bottom).to.be.greaterThan(content.bottom);
      expect(rect(part(c, "stepper-marker")).top - content.bottom).to.be.closeTo(20, 0.5);
      expect(a.querySelector('[data-part="stepper-content"]')).to.eq(null);
      expect(c.querySelector('[data-part="stepper-connector"]')).to.eq(null);
    });
  });

  it("the button inside is clickable and focusable, and is not the step's trigger", () => {
    cy.get(`${S} > li`).eq(1).find('[data-part="stepper-trigger"]').should("match", "div");
    cy.get('[data-testid="stepper-content-auto"]').click();
    cy.get('[data-testid="stepper-content-matched"]').should("have.text", "1");
    cy.get('[data-testid="stepper-content-state"]').should("have.text", "columns");
    // Tab from the done step's trigger reaches the content's button next
    cy.get(`${S} > li`).eq(0).find('button[data-part="stepper-trigger"]').focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.attr", "data-testid", "stepper-content-auto");
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get('[data-testid="stepper-content-matched"]').should("have.text", "2");
  });

  it("a done step still goes back by onStepSelect; its content beside it is outside the button", () => {
    cy.get(`${S} > li`).eq(0).find('button[data-part="stepper-trigger"]').click();
    cy.get('[data-testid="stepper-content-state"]').should("have.text", "file");
    cy.get(`${S} > li`).eq(0).should("have.attr", "aria-current", "step");
    // the first step's own content now; the second step holds none and draws none
    cy.get(`${S} > li`).eq(0).find('[data-part="stepper-content"]').should("contain", "parts.xlsx");
    cy.get(`${S} > li`).eq(1).find('[data-part="stepper-content"]').should("not.exist");
    cy.get('[data-testid="stepper-content-next"]').click();
    cy.get('[data-testid="stepper-content-next"]').click();
    cy.get('[data-testid="stepper-content-state"]').should("have.text", "check");
    cy.get(`${S} > li`)
      .eq(1)
      .find('button[data-part="stepper-trigger"]')
      .should(($b) => {
        const li = ($b[0] as HTMLElement).closest("li") as HTMLElement;
        expect(li.querySelector('[data-part="stepper-content"]')).to.eq(null);
      })
      .click();
    cy.get('[data-testid="stepper-content-state"]').should("have.text", "columns");
    cy.get('[data-testid="stepper-content-dropzone"]').should("be.visible");
  });

  it("without content a vertical stepper measures as in 0.23.0", () => {
    cy.get(D).scrollIntoView();
    cy.get(`${D} > li`).should(($li) => {
      const li = [...$li] as HTMLElement[];
      expect(li.map((l) => l.querySelector('[data-part="stepper-content"]'))).to.deep.eq([
        null,
        null,
        null,
        null,
      ]);
      // 0.23.0: label 13px (16.25px line), 500 / 600 current; a description of 12px under it;
      // the marker 24px; 20px under every step but the last; the rail 4px off both markers
      const h = li.map((l) => rect(l).height);
      const withDescription = (24 - 16.25) / 2 + 16.25 + 2 + 15 + 20;
      expect(h[0]).to.be.closeTo(withDescription, 0.5);
      expect(h[1]).to.be.closeTo(withDescription, 0.5);
      expect(h[2]).to.be.closeTo(24 + 20, 0.5);
      expect(h[3]).to.be.closeTo(24, 0.5);
      for (const l of li) {
        const cs = getComputedStyle(part(l, "stepper-label"));
        expect(cs.fontSize).to.eq("13px");
        expect(rect(part(l, "stepper-marker")).height).to.be.closeTo(24, 0.1);
        expect(
          rect(part(l, "stepper-text")).left - rect(part(l, "stepper-marker")).right,
        ).to.be.closeTo(8, 0.5);
      }
      expect(li.map((l) => getComputedStyle(part(l, "stepper-label")).fontWeight)).to.deep.eq([
        "500",
        "500",
        "600",
        "500",
      ]);
      for (let i = 0; i < 3; i++) {
        const l = li[i] as HTMLElement;
        const rail = rect(part(l, "stepper-connector"));
        expect(rail.top - rect(part(l, "stepper-marker")).bottom).to.be.closeTo(4, 0.5);
        expect(
          rect(part(li[i + 1] as HTMLElement, "stepper-marker")).top - rail.bottom,
        ).to.be.closeTo(4, 0.5);
      }
    });
  });

  it("the look: one screenshot at 1280 px", () => {
    cy.get('[data-testid="stepper-content-section"]').scrollIntoView();
    cy.get('[data-testid="stepper-content-dropzone"]').should("be.visible");
    cy.get('[data-testid="stepper-content-section"]').screenshot("stepper-content-1280", {
      overwrite: true,
    });
  });
});
