/*
 * J2: the toolbar's density tokens. `/density/companies` is `/layout/companies` (the toolbar
 * outside the frame, the paging toggle in it) inside a wrapper that sets the tokens to Vivex
 * CRM's design (`.toolbar-density` in src/index.css); `/layout/companies` sets none and keeps
 * the look of 0.15.0. Computed styles in Chromium at 1440 px (cypress.config.ts), light and
 * dark.
 */

const SEARCH = '[data-testid="search-input"]';

/** What `value` (`var(--border)`, `transparent`) computes to as a colour, here and now. */
function colourOf(doc: Document, value: string): string {
  const probe = doc.createElement("div");
  probe.style.color = value;
  doc.body.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}

const css = (el: Element) => getComputedStyle(el);
const px = (v: string) => Number.parseFloat(v);

function open(path: string) {
  cy.visit(path);
  cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
  cy.get('[data-testid="row-count"]').should("have.attr", "data-total", "200");
}

/** No shadow is drawn: none at all, or only transparent / zero-size layers. */
function noVisibleShadow(shadow: string) {
  if (shadow === "none") return;
  for (const layer of shadow.split(/,(?![^(]*\))/)) {
    expect(layer.trim(), "shadow layer").to.match(/^rgba\(0, 0, 0, 0\)|^transparent/);
  }
}

/**
 * The toolbar as Vivex's design draws it. Retried (`should`): after the theme switch the
 * input's border colour is still in its transition for 150 ms.
 */
function assertDense() {
  cy.document().should((doc) => {
    const input = doc.querySelector(SEARCH) as HTMLInputElement;
    const wrapper = input.parentElement as HTMLElement;
    const s = css(input);
    expect(input.getBoundingClientRect().height, "search height").to.be.closeTo(28, 0.5);
    expect(s.fontSize, "search text").to.eq("12px");
    expect(s.lineHeight, "search line").to.eq("16px");
    expect(s.backgroundColor, "search ground").to.eq("rgba(0, 0, 0, 0)");
    expect(s.borderTopColor, "search line colour").to.eq(colourOf(doc, "var(--border)"));
    expect(s.borderTopLeftRadius, "search radius").to.eq("8px");
    expect(s.paddingLeft, "text inset").to.eq("30px");
    noVisibleShadow(s.boxShadow);
    noVisibleShadow(css(wrapper).boxShadow);
    // The text starts after the icon.
    const icon = wrapper.querySelector("svg") as SVGElement;
    expect(icon.getBoundingClientRect().right).to.be.lessThan(
      input.getBoundingClientRect().left + px(s.paddingLeft),
    );
    expect(wrapper.getBoundingClientRect().width, "search width").to.be.closeTo(288, 0.5);

    const controls = [
      doc.querySelector('[data-testid="fb-open"]') as HTMLElement,
      ...doc.querySelectorAll<HTMLElement>(".udc-filter-chip"),
    ];
    expect(controls.length, "Filter button and chips").to.be.greaterThan(3);
    for (const el of controls) {
      expect(el.getBoundingClientRect().height, "control height").to.be.closeTo(28, 0.5);
      expect(css(el).fontSize, "control text").to.eq("12px");
    }

    const count = doc.querySelector('[data-testid="row-count"]') as HTMLElement;
    expect(css(count).color, "count colour").to.eq(colourOf(doc, "var(--muted-foreground)"));
    expect(css(count).fontSize, "count text").to.eq("12px");

    // The paging toggle in the toolbar follows the control height and the type.
    const toggle = doc.querySelector('[data-testid="paging-toggle"]') as HTMLElement;
    expect(toggle.getBoundingClientRect().height, "toggle height").to.be.closeTo(28, 0.5);
    const seg = doc.querySelector('[data-testid="paging-pages"]') as HTMLElement;
    expect(seg.getBoundingClientRect().height, "segment height").to.be.closeTo(24, 0.5);
    expect(css(seg).fontSize, "segment text").to.eq("12px");
  });
}

/** The toolbar as 0.15.0 drew it: 32 px / 13 px search, `--surface`, `--input`, a shadow. */
function assertToday() {
  cy.document().should((doc) => {
    const input = doc.querySelector(SEARCH) as HTMLInputElement;
    const wrapper = input.parentElement as HTMLElement;
    const s = css(input);
    const radius = px(css(doc.documentElement).getPropertyValue("--radius")) * 16 * 0.75;
    expect(input.getBoundingClientRect().height, "search height").to.be.closeTo(32, 0.5);
    expect(s.fontSize, "search text").to.eq("13px");
    expect(s.lineHeight, "search line").to.eq("19.5px");
    expect(s.backgroundColor, "search ground").to.eq(colourOf(doc, "var(--surface)"));
    expect(s.borderTopColor, "search line colour").to.eq(colourOf(doc, "var(--input)"));
    expect(px(s.borderTopLeftRadius), "search radius").to.be.closeTo(radius, 0.01);
    expect(s.paddingLeft, "text inset").to.eq("32px");
    // shadow-xs, drawn by the wrapper, which is exactly the input's box.
    expect(css(wrapper).boxShadow).to.eq("rgba(0, 0, 0, 0.05) 0px 1px 2px 0px");
    expect(px(css(wrapper).borderTopLeftRadius)).to.be.closeTo(radius, 0.01);
    const w = wrapper.getBoundingClientRect();
    const i = input.getBoundingClientRect();
    expect([w.top, w.height, w.width]).to.deep.eq([i.top, i.height, i.width]);
    expect(w.width, "search width").to.be.closeTo(288, 0.5);

    for (const el of [
      doc.querySelector('[data-testid="fb-open"]') as HTMLElement,
      ...doc.querySelectorAll<HTMLElement>(".udc-filter-chip"),
    ]) {
      expect(el.getBoundingClientRect().height, "control height").to.be.closeTo(28, 0.5);
      expect(css(el).fontSize, "control text").to.eq("12px");
      expect(css(el).lineHeight, "control line").to.eq("16px");
    }

    const count = doc.querySelector('[data-testid="row-count"]') as HTMLElement;
    expect(css(count).color).to.eq(colourOf(doc, "var(--muted-foreground)"));
    expect(css(count).fontSize).to.eq("12px");

    const toggle = doc.querySelector('[data-testid="paging-toggle"]') as HTMLElement;
    expect(toggle.getBoundingClientRect().height, "toggle height").to.be.closeTo(32, 0.5);
    const seg = doc.querySelector('[data-testid="paging-pages"]') as HTMLElement;
    expect(seg.getBoundingClientRect().height, "segment height").to.be.closeTo(28, 0.5);
    expect(css(seg).fontSize).to.eq("12px");

    // The gaps between the toolbar's groups: 8 px.
    expect(css(doc.querySelector('[data-testid="toolbar"]') as Element).columnGap).to.eq("8px");
  });
}

/** Focus keeps its ring (`--ring`), whatever the search's shadow token says. */
function assertFocusRing() {
  cy.get(SEARCH).focus();
  cy.get(SEARCH).should(($i) => {
    const shadow = css($i[0] as Element).boxShadow;
    expect(shadow, "focus ring").to.match(/0px 0px 0px 3px/);
  });
  cy.get(SEARCH).blur();
}

describe("the toolbar's density tokens (J2)", () => {
  it("is linked from the examples page", () => {
    cy.visit("/examples");
    cy.get('[data-testid="examples-link-density-companies"]').click();
    cy.location("pathname").should("eq", "/density/companies");
    cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
  });

  it("with the tokens set: 28 px controls, 12 px text, a quiet search box, a muted count", () => {
    open("/density/companies");
    assertDense();
    assertFocusRing();
    // Dark: the same sizes, the colours from the dark tokens.
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get("html").should("have.class", "dark");
    assertDense();
    assertFocusRing();
  });

  it("without them: the toolbar of 0.15.0", () => {
    open("/layout/companies");
    assertToday();
    assertFocusRing();
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get("html").should("have.class", "dark");
    assertToday();
  });

  it("without them, inside the frame (the default chrome): the same", () => {
    cy.openCompanies();
    cy.document().then((doc) => {
      const input = doc.querySelector(SEARCH) as HTMLInputElement;
      expect(input.getBoundingClientRect().height).to.be.closeTo(32, 0.5);
      expect(css(input).fontSize).to.eq("13px");
      expect(css(input).paddingLeft).to.eq("32px");
      expect(css(input.parentElement as Element).boxShadow).to.eq(
        "rgba(0, 0, 0, 0.05) 0px 1px 2px 0px",
      );
    });
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
