/*
 * L10 (TCK7YHRNQT): `Calendar` from `@jsudc/react/ui`, the date pickers' month grid inline. On
 * `/ui-kit` (src/uiKit.tsx) a "Warranty until" filter chip opens a popover with a list of values;
 * "Custom dates" draws a range `Calendar` with one month, Monday first, under the list in the
 * same popover, with a Clear button in its footer. A range is picked and cleared there.
 */

const PANEL = '[data-testid="cal-panel"]';
const GRID = '[data-testid="cal-grid"]';

/** The month the calendar shows (`YYYY-MM`): it opens on today, so the spec reads it. */
function shownMonth(): Cypress.Chainable<string> {
  return cy
    .get(`${GRID} [data-month]`)
    .should("have.length", 1)
    .invoke("attr", "data-month")
    .then((m) => String(m));
}

const day = (iso: string) => cy.get(`${GRID} button[data-date="${iso}"]:not([data-outside])`);

describe("Calendar inline: a range in a filter chip's popover", () => {
  beforeEach(() => {
    cy.visit("/ui-kit");
    cy.get('[data-testid="cal-section"]').scrollIntoView().should("be.visible");
    cy.get('[data-testid="cal-chip"]').click();
    cy.get(PANEL).should("be.visible");
    cy.get('[data-testid="cal-choice-custom"]').click();
    cy.get(GRID).should("be.visible");
  });

  it("is the grid inside the chip's panel: one month, Monday first, today ringed", () => {
    // Under the list of values, in the same popover: no trigger, no second popover.
    cy.get(`${PANEL} ${GRID}`).should("have.attr", "data-calendar", "range");
    cy.get(`${GRID} [data-month]`).should("have.length", 1);
    cy.get(`${GRID} [role="grid"] thead th`).first().should("have.attr", "abbr", "Monday");
    cy.get(`${GRID} button[data-today]`).should("have.length", 1);
    cy.get(`${GRID} [aria-haspopup]`).should("not.exist");
    cy.get(`${GRID} [data-calendar-footer] [data-testid="cal-clear"]`).should("be.disabled");
    // The month buttons step it, inside the panel.
    shownMonth().then((m) => {
      cy.get(`${GRID} [data-testid="date-next-month"]`).click();
      shownMonth().should("not.eq", m);
      cy.get(`${GRID} [data-testid="date-prev-month"]`).click();
      shownMonth().should("eq", m);
    });
    cy.get(PANEL).should("be.visible");
  });

  it("picks a range with two clicks and clears it with the footer's button", () => {
    shownMonth().then((m) => {
      const from = `${m}-10`;
      const to = `${m}-14`;
      day(from).click();
      cy.get('[data-testid="cal-state"]').should("have.text", `${from} → …`);
      day(from).should("have.attr", "data-range-start");
      day(to).click();
      cy.get('[data-testid="cal-state"]').should("have.text", `${from} → ${to}`);
      day(from).should("have.attr", "data-range-start");
      day(`${m}-12`).should("have.attr", "data-range-middle");
      day(to).should("have.attr", "data-range-end");
      day(`${m}-12`).parent().should("have.attr", "aria-selected", "true");
      // An inline calendar does not close the popover around it; the chip shows the range.
      cy.get(PANEL).should("be.visible");
      cy.get('[data-testid="cal-chip-value"]').should("contain.text", "–");

      cy.get('[data-testid="cal-clear"]').should("be.enabled").click();
      cy.get('[data-testid="cal-state"]').should("have.text", "none");
      cy.get(`${GRID} [data-range-start], ${GRID} [data-range-middle]`).should("not.exist");
      cy.get('[data-testid="cal-clear"]').should("be.disabled");
      cy.get('[data-testid="cal-chip-value"]').should("have.text", "Custom dates");
    });
  });

  it("a screenshot: the chip, its list and the picked range", () => {
    // The section at the top of the page: the chip and the whole panel under it, footer included.
    cy.get('[data-testid="cal-chip"]').click();
    cy.get(PANEL).should("not.exist");
    // The page scrolls in its own box; at its bottom the room under the section is on screen.
    cy.get('[data-testid="ui-kit-page"]').scrollTo("bottom", { ensureScrollable: false });
    cy.get('[data-testid="cal-chip"]').click();
    cy.get(GRID).should("be.visible");
    shownMonth().then((m) => {
      day(`${m}-08`).click();
      day(`${m}-12`).click();
      cy.get('[data-testid="cal-state"]').should("have.text", `${m}-08 → ${m}-12`);
      cy.get(`${GRID} [data-calendar-footer]`).should("be.visible");
      cy.get('[data-testid="cal-chip"]').should("be.visible");
      cy.screenshot("calendar-inline-range", { capture: "viewport" });
    });
  });

  it("a click before the start restarts the range there", () => {
    shownMonth().then((m) => {
      day(`${m}-15`).click();
      day(`${m}-05`).click();
      cy.get('[data-testid="cal-state"]').should("have.text", `${m}-05 → …`);
      day(`${m}-07`).click();
      cy.get('[data-testid="cal-state"]').should("have.text", `${m}-05 → ${m}-07`);
    });
  });

  it("the keyboard picks a range too", () => {
    cy.get(`${GRID} button[data-date][tabindex="0"]`).focus();
    cy.focused()
      .invoke("attr", "data-date")
      .then((start) => {
        cy.press(Cypress.Keyboard.Keys.SPACE);
        cy.get('[data-testid="cal-state"]').should("have.text", `${start} → …`);
        cy.focused().trigger("keydown", { key: "ArrowDown" });
        cy.focused().should("not.have.attr", "data-date", String(start));
        cy.focused()
          .invoke("attr", "data-date")
          .then((end) => {
            cy.press(Cypress.Keyboard.Keys.SPACE);
            cy.get('[data-testid="cal-state"]').should("have.text", `${start} → ${end}`);
          });
      });
  });
});
