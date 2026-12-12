import type { Row } from "@jsudc/core";
import { decodeParam, type FilterNode } from "../support/e2e";

/*
 * J7 (TCKCNPD7TT): jsudc's date editors are the kit's DatePicker / DateRangePicker, not the
 * browser's <input type="date">. A pick in an inline cell, the keyboard-only path, the filter
 * builder's date and its `between` range, and the chart's custom window.
 */

const Keys = Cypress.Keyboard.Keys;
const firstRow = () => cy.get('[data-testid="row"]').first();

function serverFirstRow() {
  return cy
    .udc("list", { collection: "companies", page: { limit: 1 } })
    .then((res) => res.rows[0] as Row);
}

/** `2002-07-14` + `n` days, as ISO. */
function plusDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** `2002-07-14` → `14.07.2002`: the companies table's `date_format:DD.MM.YYYY`. */
const dotted = (iso: string) => iso.split("-").reverse().join(".");

/** Step the open calendar `panel` (a selector) to `iso`'s month, then click the day. */
function clickDay(panel: string, iso: string, depth = 0): void {
  if (depth > 400) throw new Error(`could not reach ${iso}`);
  const target = iso.slice(0, 7);
  cy.get(`${panel} [data-month]`).then(($m) => {
    const months = [...$m].map((e) => e.getAttribute("data-month") ?? "");
    if (months.includes(target)) {
      cy.get(`${panel} [data-month="${target}"] button[data-date="${iso}"]`).click();
      return;
    }
    const first = months[0] ?? "";
    const diff =
      (Number(target.slice(0, 4)) - Number(first.slice(0, 4))) * 12 +
      (Number(target.slice(5, 7)) - Number(first.slice(5, 7)));
    const step =
      Math.abs(diff) >= 12
        ? diff < 0
          ? "date-prev-year"
          : "date-next-year"
        : diff < 0
          ? "date-prev-month"
          : "date-next-month";
    cy.get(`${panel} [data-testid="${step}"]`).click();
    clickDay(panel, iso, depth + 1);
  });
}

describe("date picker: the table's inline date editor", () => {
  beforeEach(() => cy.reseed());

  it("a pick in the calendar saves the civil date and shows it in the column's pattern", () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    cy.openCompanies();
    serverFirstRow().then((row) => {
      const founded = String(row.founded);
      const next = plusDays(founded, 6);
      // Centred: scrolled to the start it would sit under the pinned name column.
      firstRow().find('[data-testid="cell-founded"]').dblclick({ scrollBehavior: "center" });
      // No native date input any more: the kit's picker, its calendar already out.
      cy.get('[data-testid="cell-editor"] input[type="date"]').should("not.exist");
      cy.get('[data-testid="cell-date"]').should("contain.text", dotted(founded));
      cy.get('[data-testid="cell-date-calendar"] [role="grid"]').should("be.visible");
      cy.focused().should("have.attr", "data-date", founded);
      clickDay('[data-testid="cell-date-calendar"]', next);
      cy.wait("@mutate")
        .its("request.body")
        .should("deep.include", { op: "update", id: row.__meta.id, row: { founded: next } });
      cy.get('[data-testid="cell-editor"]').should("not.exist");
      firstRow().find('[data-testid="cell-founded"]').should("have.text", dotted(next));
      cy.udc("read", { collection: "companies", id: row.__meta.id })
        .its("row.founded")
        .should("eq", next);
    });
  });

  it("keyboard only: Enter opens the editor, arrows and PageDown move, Space picks, Esc cancels", () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    cy.openCompanies();
    serverFirstRow().then((row) => {
      const founded = String(row.founded);
      firstRow().find('[data-testid="cell-founded"]').focus();
      cy.press(Keys.ENTER);
      cy.focused().should("have.attr", "data-date", founded);
      // Two days on, a week down, a month on: the grid follows the focus.
      cy.press(Keys.RIGHT);
      cy.press(Keys.RIGHT);
      cy.press(Keys.DOWN);
      cy.press(Keys.PAGEDOWN);
      const [y, m, d] = plusDays(founded, 9).split("-").map(Number) as [number, number, number];
      const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const target = new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
      cy.focused().should("have.attr", "data-date", target);
      cy.get('[data-testid="cell-date-calendar"] h2').should("have.attr", "aria-live", "polite");
      cy.press(Keys.SPACE);
      cy.wait("@mutate").its("request.body.row").should("deep.eq", { founded: target });
      cy.get('[data-testid="cell-editor"]').should("not.exist");
      firstRow().find('[data-testid="cell-founded"]').should("have.text", dotted(target));

      // Esc in the calendar cancels the edit at once.
      firstRow().find('[data-testid="cell-founded"]').focus();
      cy.press(Keys.ENTER);
      cy.focused().should("have.attr", "data-date", target);
      cy.press(Keys.RIGHT);
      cy.press(Keys.ESC);
      cy.get('[data-testid="cell-editor"]').should("not.exist");
      firstRow().find('[data-testid="cell-founded"]').should("have.text", dotted(target));
      cy.get("@mutate.all").should("have.length", 1);
    });
  });
});

describe("date picker: the filter builder", () => {
  beforeEach(() => cy.reseed());

  function addFoundedCondition(op: string) {
    cy.openCompanies();
    cy.get('[data-testid="fb-open"]').click();
    cy.get('[data-testid="fb-add"]').click();
    cy.get('[data-testid="fb-field-0"]').click();
    cy.contains('[role="option"]', "Founded").click();
    cy.get('[data-testid="fb-op-0"]').click();
    cy.contains('[role="option"]', op).click();
  }

  it("a single date: founded is before a day picked in the calendar", () => {
    const expected: FilterNode = { and: [{ field: "founded", op: "lt", value: "2005-03-15" }] };
    addFoundedCondition("is before");
    cy.get('[data-testid="fb-value-0"]').should("contain.text", "Pick a day").click();
    clickDay('[data-testid="fb-value-0-calendar"]', "2005-03-15");
    cy.get('[data-testid="fb-value-0"]').should("contain.text", "Mar 15, 2005");
    cy.get('[data-testid="fb-apply"]').click();
    cy.location("search").should((s) => expect(decodeParam(s, "f")).to.deep.eq(expected));
    // Retried until the filtered rows are on screen.
    cy.get('[data-testid="cell-founded"]').should(($cells) => {
      expect($cells.length).to.be.greaterThan(0);
      for (const c of $cells) {
        const [d, m, y] = (c.textContent ?? "").split(".");
        const iso = `${y}-${m}-${d}`;
        expect(iso < "2005-03-15", `${iso} before 2005-03-15`).to.eq(true);
      }
    });
  });

  it("between: a range, two months side by side, the second click completes it", () => {
    const expected: FilterNode = {
      and: [{ field: "founded", op: "between", value: ["2004-01-20", "2004-02-10"] }],
    };
    addFoundedCondition("between");
    cy.get('[data-testid="fb-value-0"]').should("contain.text", "Pick a range").click();
    cy.get('[data-testid="fb-value-0-calendar"] [role="grid"]').should("have.length", 2);
    clickDay('[data-testid="fb-value-0-calendar"]', "2004-01-20");
    cy.get('[data-testid="fb-value-0-calendar"]').should("be.visible");
    clickDay('[data-testid="fb-value-0-calendar"]', "2004-02-10");
    cy.get('[data-testid="fb-value-0-calendar"]').should("not.exist");
    cy.get('[data-testid="fb-value-0"]').should("contain.text", "Jan 20, 2004 – Feb 10, 2004");
    cy.get('[data-testid="fb-apply"]').click();
    cy.location("search").should((s) => expect(decodeParam(s, "f")).to.deep.eq(expected));
  });
});

describe("date picker: the chart's custom window", () => {
  it("the from day comes from the picker, its time from the time field", () => {
    cy.clock(Date.UTC(2026, 9, 27, 11), ["Date"]);
    cy.visit("/udc/metrics", {
      onBeforeLoad(win) {
        win.localStorage.setItem("udc-tz", "Europe/Belgrade");
      },
    });
    cy.get('[data-testid="chart"]', { timeout: 15_000 }).should("exist");
    cy.get('[data-testid="chart-win-custom"]').click();
    cy.get('input[type="datetime-local"]').should("not.exist");
    cy.get('[data-testid="chart-from"]').click();
    clickDay('[data-testid="chart-from-calendar"]', "2026-10-26");
    cy.get('[data-testid="chart-from-time"]').clear().type("08:00");
    cy.location("search").should((s) =>
      expect(new URLSearchParams(s).get("from")).to.eq("2026-10-26T08:00"),
    );
  });
});
