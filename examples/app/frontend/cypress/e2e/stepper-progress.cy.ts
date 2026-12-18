/*
 * M13 (TCK3EKHK2U): `Stepper` and `Progress` from `@jsudc/react/ui` on `/ui-kit` (src/uiKit.tsx,
 * "Stepper: the parts import" and "Progress: the import's bar"). The stepper moves through its
 * three steps by the page's Next and back by a done step (click and Space), only the current
 * label stays in a narrow column, the Diagnostic stands vertical with an error step. The bar at
 * 0 / 40 / 100 and indeterminate, its ARIA, the stripe still under reduced motion, and a
 * right-to-left box filling from the right. One screenshot at 1280 px and one at 390 px.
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

const IMPORT = '[data-testid="stepper-import"]';
const NARROW = '[data-testid="stepper-narrow"]';
const BAR = '[data-testid="progress-import"]';
const RTL = '[data-testid="progress-rtl"]';
const rect = (el: Element) => el.getBoundingClientRect();
const first = ($el: JQuery<HTMLElement>): HTMLElement => $el[0] as HTMLElement;
const fill = (bar: Element) => bar.querySelector('[data-part="progress-fill"]') as HTMLElement;

function visit(width: number, height: number) {
  cy.viewport(width, height);
  cy.visit("/ui-kit");
  cy.get('[data-testid="ui-kit-page"]').should("be.visible");
  cy.get('[data-testid="stepper-section"]').scrollIntoView();
}

/** The `data-state` of each step of a stepper, in order. */
function states(stepper: string, expected: string[]) {
  cy.get(`${stepper} > li`).should(($li) => {
    expect([...$li].map((li) => li.getAttribute("data-state"))).to.deep.eq(expected);
  });
}

/** Whether each step's text (label and description) takes room on the screen. */
function labelsShown(stepper: string, expected: boolean[]) {
  cy.get(`${stepper} > li [data-part="stepper-text"]`).should(($t) => {
    expect([...$t].map((t) => rect(t).width > 1)).to.deep.eq(expected);
  });
}

/** The fill's share of the track, once its 200 ms transition has settled. */
function filled(bar: string, share: number) {
  cy.get(bar).should(($b) => {
    const track = rect(first($b));
    expect(rect(fill(first($b))).width / track.width).to.be.closeTo(share, 0.005);
  });
}

describe("Stepper at 1280 px", () => {
  beforeEach(() => visit(1280, 720));

  it("an ordered list named by its aria-label, the first step current", () => {
    cy.get(IMPORT)
      .should("match", "ol")
      .and("have.attr", "aria-label", "Import of parts")
      .and("have.attr", "data-orientation", "horizontal");
    states(IMPORT, ["current", "upcoming", "upcoming"]);
    cy.get(`${IMPORT} > li`).eq(0).should("have.attr", "aria-current", "step");
    cy.get(`${IMPORT} [data-part="stepper-marker"]`).then(($m) => {
      expect([...$m].map((m) => m.textContent)).to.deep.eq(["1", "2", "3"]);
    });
    cy.get(`${IMPORT} button`).should("not.exist");
    labelsShown(IMPORT, [true, true, true]);
  });

  it("moves through the three steps: done steps get a check and become a way back", () => {
    cy.get('[data-testid="stepper-next"]').click();
    states(IMPORT, ["done", "current", "upcoming"]);
    cy.get(`${IMPORT} > li`).eq(1).should("have.attr", "aria-current", "step");
    cy.get(`${IMPORT} > li`).eq(0).find('[data-part="stepper-marker"] svg').should("exist");
    cy.get('[data-testid="stepper-next"]').click();
    states(IMPORT, ["done", "done", "current"]);
    cy.get('[data-testid="stepper-next"]').should("be.disabled");
    cy.get(`${IMPORT} button`).should("have.length", 2);
    // The connector after a done step takes the done colour, the primary.
    cy.get(`${IMPORT} > li`)
      .eq(0)
      .find('[data-part="stepper-connector"]')
      .then(($c) => {
        const marker = first($c).closest("li")?.querySelector('[data-part="stepper-marker"]');
        expect(getComputedStyle(first($c)).backgroundColor).to.eq(
          getComputedStyle(marker as Element).backgroundColor,
        );
      });
    // Back by a click on a done step.
    cy.get(`${IMPORT} > li`).eq(1).find("button").click();
    states(IMPORT, ["done", "current", "upcoming"]);
    cy.get('[data-testid="stepper-state"]').should("have.text", "columns");
  });

  it("keyboard: a done step takes the focus and Space goes back to it", () => {
    cy.get('[data-testid="stepper-next"]').click();
    cy.get('[data-testid="stepper-next"]').click();
    cy.get(`${IMPORT} > li`).eq(0).find("button").focus();
    cy.focused().should("contain.text", "Choose the file");
    cy.press(Cypress.Keyboard.Keys.SPACE);
    states(IMPORT, ["current", "upcoming", "upcoming"]);
    cy.get('[data-testid="stepper-state"]').should("have.text", "file");
  });

  it("a 320 px column keeps only the current label; the numbers stay", () => {
    states(NARROW, ["current", "upcoming", "upcoming"]);
    labelsShown(NARROW, [true, false, false]);
    cy.get('[data-testid="stepper-next"]').click();
    labelsShown(NARROW, [false, true, false]);
    // The current label takes the room the hidden ones left: "Match the columns" on one line.
    cy.get(`${NARROW} > li[data-state="current"] [data-part="stepper-label"]`).should(($l) => {
      expect(rect(first($l)).height).to.be.lessThan(20);
    });
    cy.get(`${NARROW} [data-part="stepper-marker"]`).each(($m) => {
      expect(rect(first($m)).width).to.be.greaterThan(20);
    });
    // Hidden from the eye, still read: the label is in the done step's button name.
    cy.get(`${NARROW} > li`).eq(0).find("button").should("contain.text", "Choose the file");
    // The wide row keeps them all.
    labelsShown(IMPORT, [true, true, true]);
  });

  it("the Diagnostic: vertical, an error step marked, no buttons without onStepSelect", () => {
    const D = '[data-testid="stepper-diagnostic"]';
    cy.get(D).should("have.attr", "data-orientation", "vertical");
    states(D, ["done", "done", "current", "upcoming"]);
    cy.get(`${D} > li`).eq(1).should("have.attr", "data-error", "");
    cy.get(`${D} > li`).then(($li) => {
      const tops = [...$li].map((li) => rect(li).top);
      expect(tops).to.deep.eq([...tops].sort((a, b) => a - b));
      expect(new Set([...$li].map((li) => Math.round(rect(li).left))).size).to.eq(1);
    });
    cy.get(`${D} button`).should("not.exist");
  });
});

describe("Progress at 1280 px", () => {
  beforeEach(() => {
    visit(1280, 720);
    cy.get('[data-testid="progress-section"]').scrollIntoView();
  });
  afterEach(() => cdp("Emulation.setEmulatedMedia", { features: [] }));

  it("0 / 40 / 100: a 4 px progressbar with its value, filled to its share", () => {
    cy.get(BAR).should(($b) => {
      expect(rect(first($b)).height).to.eq(4);
    });
    cy.get(BAR).should("have.attr", "role", "progressbar").and("have.attr", "aria-labelledby");
    for (const [v, state] of [
      [0, "loading"],
      [40, "loading"],
      [100, "complete"],
    ] as const) {
      cy.get(`[data-testid="progress-set-${v}"]`).click();
      cy.get(BAR)
        .should("have.attr", "aria-valuenow", String(v))
        .and("have.attr", "aria-valuemin", "0")
        .and("have.attr", "aria-valuemax", "100")
        .and("have.attr", "data-state", state);
      filled(BAR, v / 100);
    }
  });

  it("named by the line above it", () => {
    cy.get(BAR).then(($b) => {
      cy.get(`#${CSS.escape($b.attr("aria-labelledby") as string)}`).should(
        "have.text",
        "Imported 40 %",
      );
    });
  });

  it("indeterminate: no value, a stripe running along the track", () => {
    cy.get('[data-testid="progress-set-indeterminate"]').click();
    // A negated one-argument `have.attr` leaves no element to chain on: one callback instead.
    cy.get(BAR).should(($b) => {
      expect($b).to.have.attr("data-state", "indeterminate");
      for (const a of ["aria-valuenow", "aria-valuemin", "aria-valuemax"]) {
        expect($b, a).not.to.have.attr(a);
      }
    });
    cy.get(BAR).should(($b) => {
      const f = fill(first($b));
      expect(getComputedStyle(f).animationName).to.eq("udc-progress-run");
      expect(rect(f).width / rect(first($b)).width).to.be.closeTo(0.4, 0.005);
    });
    // It moves: two looks 300 ms apart differ.
    cy.get(BAR).then(($b) => {
      const at = rect(fill(first($b))).left;
      cy.wait(300).then(() => expect(rect(fill(first($b))).left).not.to.eq(at));
    });
  });

  it("under prefers-reduced-motion the stripe stands still over the whole track", () => {
    cdp("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    cy.get('[data-testid="progress-set-indeterminate"]').click();
    cy.get(BAR).should(($b) => {
      const f = fill(first($b));
      expect(getComputedStyle(f).animationName).to.eq("none");
      expect(rect(f).width).to.be.closeTo(rect(first($b)).width, 0.5);
    });
  });

  it("a right-to-left box fills from the right", () => {
    filled(RTL, 0.4);
    cy.get(RTL).should(($b) => {
      const track = rect(first($b));
      const f = rect(fill(first($b)));
      expect(f.right).to.be.closeTo(track.right, 0.5);
      expect(f.left).to.be.greaterThan(track.left + 1);
    });
    cy.get(BAR).should(($b) => {
      expect(rect(fill(first($b))).left).to.be.closeTo(rect(first($b)).left, 0.5);
    });
  });

  it("the look: one screenshot at 1280 px", () => {
    cy.get('[data-testid="stepper-next"]').click();
    states(IMPORT, ["done", "current", "upcoming"]);
    filled(BAR, 0.4);
    cy.get('[data-testid="stepper-section"]').scrollIntoView({ offset: { top: -16, left: 0 } });
    cy.screenshot("stepper-progress-1280", { capture: "viewport", overwrite: true });
    cy.get('[data-testid="progress-section"]').scrollIntoView({ offset: { top: -16, left: 0 } });
    cy.screenshot("progress-1280", { capture: "viewport", overwrite: true });
  });
});

describe("Stepper and Progress at 390 px", () => {
  beforeEach(() => visit(390, 844));

  it("the row keeps only the current label; the bar spans its box", () => {
    labelsShown(IMPORT, [true, false, false]);
    cy.get('[data-testid="stepper-next"]').click();
    labelsShown(IMPORT, [false, true, false]);
    cy.get(IMPORT).should(($s) => {
      expect(rect(first($s)).right).to.be.at.most(390);
    });
    cy.get(BAR).should(($b) => {
      expect(rect(first($b)).width).to.be.greaterThan(250);
      expect(rect(first($b)).right).to.be.at.most(390);
    });
  });

  it("the look: one screenshot at 390 px", () => {
    cy.get('[data-testid="stepper-next"]').click();
    states(IMPORT, ["done", "current", "upcoming"]);
    filled(BAR, 0.4);
    cy.get('[data-testid="stepper-section"]').scrollIntoView({ offset: { top: -16, left: 0 } });
    cy.screenshot("stepper-progress-390", { capture: "viewport", overwrite: true });
    cy.get('[data-testid="progress-section"]').scrollIntoView({ offset: { top: -16, left: 0 } });
    cy.screenshot("progress-390", { capture: "viewport", overwrite: true });
  });
});
