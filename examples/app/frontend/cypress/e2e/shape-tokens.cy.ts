/*
 * P4 + P5 + P6 (TCKRDTQYYF): the kit's shapes and the table's select column.
 *
 * `/ui-kit`'s shapes section (src/uiKit.tsx, `.design-shapes` in index.css) draws a `size="lg"`
 * outline Button, a Checkbox, a DatePicker and a DateRangePicker twice: unset, where every
 * measure is 0.23.0's (checked against a probe drawn with 0.23.0's own definitions), and under
 * a design's `--udc-button-radius` / `--udc-button-border`, `--udc-checkbox-radius` and
 * `--udc-field-*` (36 px / 12 px / 8 px, `--border`, the field's shadow), with the `calendar`
 * icon passed as `icon`.
 *
 * `/select-control/mail_messages` (src/selectControl.tsx): the select column unset (40 px, the
 * browser's checkbox) and with `?control=kit&width=32px&radius=3px` (32 px, the kit's
 * Checkbox): the pinned columns after it stand at its drawn width, a shift-click selects a
 * range, the header box shows the mixed state.
 */

export {};

const rect = (el: Element) => el.getBoundingClientRect();
const css = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop);
const px = (el: Element, prop: string) => Number.parseFloat(css(el, prop));
const first = ($el: JQuery<HTMLElement>): HTMLElement => $el[0] as HTMLElement;

/**
 * A div styled with `style` in the app's document, measured and removed: the value a 0.23.0
 * class resolved to (`rounded-md` is `calc(var(--radius) * 0.75)`, `border-border-strong/80`
 * `color-mix(in oklab, var(--border-strong) 80%, transparent)`).
 */
function probe(style: string, prop: string): Cypress.Chainable<string> {
  return cy.document().then((d) => {
    const el = d.createElement("div");
    el.setAttribute("style", `border: 1px solid transparent; ${style}`);
    // Inside the page: the theme's variables are on :root, so any place reads them.
    d.body.append(el);
    const v = getComputedStyle(el).getPropertyValue(prop);
    el.remove();
    return v;
  });
}

describe("the shapes on /ui-kit", () => {
  const V023 = {} as Record<"md" | "sm" | "strong80" | "border", string>;

  beforeEach(() => {
    cy.viewport(1200, 900);
    cy.visit("/ui-kit");
    cy.get('[data-testid="ui-kit-page"]').should("be.visible");
    cy.get('[data-testid="shape-section"]').scrollIntoView();
    probe("border-radius: calc(var(--radius) * 0.75)", "border-top-left-radius").then((v) => {
      V023.md = v;
    });
    probe("border-radius: calc(var(--radius) * 0.5)", "border-top-left-radius").then((v) => {
      V023.sm = v;
    });
    probe(
      "border-color: color-mix(in oklab, var(--border-strong) 80%, transparent)",
      "border-top-color",
    ).then((v) => {
      V023.strong80 = v;
    });
    probe("border-color: var(--border)", "border-top-color").then((v) => {
      V023.border = v;
    });
  });

  it("unset: 0.23.0's Button, Checkbox and pickers", () => {
    cy.get('[data-testid="shape-button-kit"]').should(($b) => {
      const b = first($b);
      expect(rect(b).height, "lg").to.eq(36);
      expect(css(b, "border-top-left-radius"), "rounded-md").to.eq(V023.md);
      expect(css(b, "border-bottom-right-radius")).to.eq(V023.md);
      expect(css(b, "border-top-color"), "border-strong at 80%").to.eq(V023.strong80);
      expect(px(b, "border-top-width")).to.eq(1);
    });
    cy.get('[data-testid="shape-checkbox-kit"]').should(($c) => {
      const c = first($c);
      expect([rect(c).width, rect(c).height], "16 px").to.deep.eq([16, 16]);
      expect(css(c, "border-top-left-radius"), "rounded-sm").to.eq(V023.sm);
    });
    cy.get('[data-testid="shape-date-kit"]').should(($t) => {
      const t = first($t);
      const shell = t.closest("[data-date-picker]") as HTMLElement;
      expect([rect(shell).width, rect(shell).height], "240 × 32").to.deep.eq([240, 32]);
      expect(rect(t).height).to.eq(32);
      expect(css(t, "font-size")).to.eq("13px");
      expect(css(t, "border-top-left-radius")).to.eq(V023.md);
      expect(css(t, "border-top-color")).to.eq(V023.strong80);
      // shadow-xs after Tailwind's four empty ring / inset layers, as 0.23.0 composed it.
      expect(css(t, "box-shadow"), "shadow-xs").to.eq(
        `${"rgba(0, 0, 0, 0) 0px 0px 0px 0px, ".repeat(4)}rgba(0, 0, 0, 0.05) 0px 1px 2px 0px`,
      );
      expect(px(t, "padding-left"), "px-2.5").to.eq(10);
      // Clearable with a value: room on the right for the ×.
      expect(px(t, "padding-right"), "pr-8").to.eq(32);
      const icon = t.querySelector("svg") as SVGElement;
      expect(icon.classList.contains("lucide-calendar-days"), "CalendarDays").to.eq(true);
      expect(rect(icon).width).to.eq(16);
    });
    cy.get('[data-testid="shape-range-kit"]').should(($t) => {
      const shell = first($t).closest("[data-date-picker]") as HTMLElement;
      expect([rect(shell).width, rect(shell).height], "280 × 32").to.deep.eq([280, 32]);
    });
  });

  it("a design's tokens: 8 px buttons on --border, 3 px checkboxes, 36 / 12 / 8 px pickers with its icon", () => {
    cy.get('[data-testid="shape-button-design"]').should(($b) => {
      const b = first($b);
      expect(rect(b).height).to.eq(36);
      expect(css(b, "border-top-left-radius")).to.eq("8px");
      expect(css(b, "border-top-color"), "--border").to.eq(V023.border);
    });
    cy.get('[data-testid="shape-checkbox-design"]').should(($c) => {
      const c = first($c);
      expect([rect(c).width, rect(c).height]).to.deep.eq([16, 16]);
      expect(css(c, "border-top-left-radius")).to.eq("3px");
    });
    for (const id of ["shape-date-design", "shape-range-design"]) {
      cy.get(`[data-testid="${id}"]`).should(($t) => {
        const t = first($t);
        const shell = t.closest("[data-date-picker]") as HTMLElement;
        expect(rect(shell).height, "36 px").to.eq(36);
        expect(rect(t).height).to.eq(36);
        expect(css(t, "font-size")).to.eq("12px");
        expect(css(t, "border-top-left-radius")).to.eq("8px");
        expect(css(t, "border-top-color")).to.eq(V023.border);
        expect(css(t, "box-shadow"), "the field's shadow").to.contain("0px 1px 3px 0px");
        expect(px(t, "padding-left")).to.eq(12);
        // The ×'s room is kept over the token's padding, and the × sits inside, centred.
        expect(px(t, "padding-right")).to.eq(32);
        const clear = shell.querySelector('[data-testid$="-clear"]') as HTMLElement;
        const r = rect(clear);
        expect(r.right).to.be.at.most(rect(t).right - 4);
        expect(r.top + r.height / 2).to.be.closeTo(rect(t).top + rect(t).height / 2, 0.5);
        // The text stops before the ×.
        const text = t.querySelector(":scope > span:last-child") as HTMLElement;
        expect(rect(text).right).to.be.at.most(r.left);
        // The icon passed as `icon`, not CalendarDays.
        expect(t.querySelector("svg.lucide-calendar-days")).to.eq(null);
        const icon = t.querySelector('[data-part="date-picker-icon"] svg') as SVGElement;
        expect(icon.classList.contains("lucide-calendar"), "calendar").to.eq(true);
        expect(rect(icon).width).to.eq(16);
      });
    }
    // The pickers still open and pick at 36 px.
    cy.get('[data-testid="shape-date-design"]').click();
    cy.get('[data-testid="shape-date-design-calendar"]').should("be.visible");
    cy.get('[data-testid="shape-date-design-calendar"] button[data-date="2026-12-15"]').click();
    cy.get('[data-testid="shape-date-design"]').should("contain.text", "15");
  });
});

describe("the select column on /select-control/mail_messages", () => {
  const TABLE = '[data-testid="udc-table"]';
  const ROWS = `${TABLE} tbody tr[data-row-id]`;
  const th = (field: string) => `${TABLE} [data-testid="th-${field}"]`;

  function open(query = "") {
    cy.viewport(1200, 800);
    cy.visit(`/select-control/mail_messages${query}`);
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 5);
  }

  /** The pinned header cells' distance from the table's left edge, px. */
  function offsets(): Cypress.Chainable<number[]> {
    return cy.get(TABLE).then(($t) => {
      const left = rect(first($t)).left;
      return ["select", "seen", "sender_name"].map((f) => {
        const el = first($t).querySelector(`[data-testid="th-${f}"]`) as HTMLElement;
        return Math.round((rect(el).left - left) * 2) / 2;
      });
    });
  }

  it("unset: 40 px and the browser's checkbox, as in 0.23.0", () => {
    open();
    cy.get(th("select")).should(($h) => expect(rect(first($h)).width).to.eq(40));
    cy.get(`${ROWS} [data-testid="select-row"]`).first().should("match", 'input[type="checkbox"]');
    offsets().should("deep.eq", [0, 40, 40 + 78]);
  });

  it("?control=kit&width=32px: the kit's Checkbox in 32 px, the pinned columns after it, a shift-click range, the mixed header", () => {
    open("?control=kit&width=32px&radius=3px");
    cy.get(th("select")).should(($h) => expect(rect(first($h)).width).to.eq(32));
    offsets().should("deep.eq", [0, 32, 32 + 78]);
    cy.get(`${ROWS} [data-testid="select-row"]`)
      .first()
      .should(($b) => {
        const b = first($b);
        expect(b.tagName).to.eq("BUTTON");
        expect(b).to.have.attr("role", "checkbox");
        expect(b).to.have.attr("aria-label");
        expect([rect(b).width, rect(b).height]).to.deep.eq([16, 16]);
        expect(css(b, "border-top-left-radius")).to.eq("3px");
        // Centred in its 32 px cell.
        const cell = b.closest("td") as HTMLElement;
        expect(rect(b).left - rect(cell).left).to.be.closeTo(8, 0.5);
      });

    // Rows 1 and 4 with shift: 1–4 selected, the rest not, the header mixed.
    cy.get(ROWS).eq(0).find('[data-testid="select-row"]').click();
    cy.get(ROWS).eq(3).find('[data-testid="select-row"]').click({ shiftKey: true });
    cy.get(`${ROWS} [data-testid="select-row"]`).should(($b) => {
      const sel = [...$b].slice(0, 6).map((b) => b.getAttribute("aria-checked"));
      expect(sel).to.deep.eq(["true", "true", "true", "true", "false", "false"]);
    });
    cy.get(ROWS).eq(3).should("have.attr", "data-selected", "true");
    cy.get(`${ROWS} [data-testid="select-row"]`).eq(2).should("have.attr", "aria-checked", "true");
    cy.get('[data-testid="select-page"]')
      .should("have.attr", "aria-checked", "mixed")
      .and("have.attr", "data-state", "indeterminate");
    cy.get('[data-testid="bulk-count"]').should("contain.text", "4");

    // Scrolled sideways in a narrow window, the pinned columns keep their offsets after the
    // 32 px column.
    cy.viewport(560, 800);
    cy.get(TABLE)
      .parents()
      .should(($p) => {
        const scrollers = [...$p].filter(
          (el) => el.scrollWidth > el.clientWidth && css(el, "overflow-x") !== "visible",
        );
        expect(scrollers, "a sideways scroller").to.have.length.greaterThan(0);
      })
      .then(($p) => {
        const s = [...$p].find(
          (el) => el.scrollWidth > el.clientWidth && css(el, "overflow-x") !== "visible",
        ) as HTMLElement;
        s.scrollLeft = 300;
        cy.wrap(Cypress.$(s)).should(($el) => {
          const left = rect(first($el)).left;
          const seen = first($el).querySelector('[data-testid="th-seen"]') as HTMLElement;
          const sender = first($el).querySelector('[data-testid="th-sender_name"]') as HTMLElement;
          expect(first($el).scrollLeft).to.be.greaterThan(0);
          expect(rect(seen).left - left).to.be.closeTo(32, 0.5);
          expect(rect(sender).left - left).to.be.closeTo(110, 0.5);
        });
      });
  });
});
