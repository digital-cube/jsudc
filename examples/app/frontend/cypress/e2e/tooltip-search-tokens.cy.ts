/*
 * N7 + N9: the tooltip's tokens (`--udc-tooltip-*`) and the search box's icon tokens
 * (`--udc-search-icon-size`, `--udc-search-icon-inset`). The tokens are put on :root by a
 * <style> of the test's own, as a host's stylesheet would; without them the tooltip and the
 * search box measure as in 0.21.0. Computed styles in Chromium, light and dark. The tooltips
 * are those of a shell toolbar icon button (the theme toggle) and of the pager's Next (pages
 * mode).
 */

const THEME = '[data-testid="theme-toggle"]';
const NEXT = '[data-testid="pager-next"]';
const TIP = '[data-part="tooltip"]';
const SEARCH = '[data-testid="search-input"]';

const css = (el: Element) => getComputedStyle(el);
const px = (v: string) => Number.parseFloat(v);

/** What `value` (`var(--border)`, `transparent`) computes to as a colour, here and now. */
function colourOf(doc: Document, value: string): string {
  const probe = doc.createElement("div");
  probe.style.color = value;
  doc.body.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}

/** A host stylesheet on the page: `rules` after the library's sheets. */
function hostCss(rules: string) {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.setAttribute("data-test", "host-tokens");
    style.textContent = rules;
    doc.head.appendChild(style);
  });
}

const PANEL_TOKENS = `:root {
  --udc-tooltip-bg: var(--surface-raised); --udc-tooltip-fg: var(--foreground);
  --udc-tooltip-border: var(--border); --udc-tooltip-padding: 0.375rem 0.75rem; }`;

const ICON_TOKENS = `:root {
  --udc-search-icon-size: 0.75rem; --udc-search-icon-inset: 0.5rem; --udc-search-inset: 1.625rem; }`;

interface TipLook {
  bg: string;
  fg: string;
  /** The outline's colour: the line, `transparent` (computed) while unset. */
  line: string;
  py: number;
  px: number;
}

/** Opens `trigger`'s tooltip by focus and checks its look, box and distance from the trigger. */
function assertTip(trigger: string, look: (doc: Document) => TipLook) {
  cy.get(trigger).focus();
  cy.get(TIP).should("be.visible");
  cy.document().should((doc) => {
    const want = look(doc);
    const tip = doc.querySelector(TIP) as HTMLElement;
    const s = css(tip);
    expect(tip.classList.contains("udc-scope"), "scope class").to.eq(true);
    expect(s.backgroundColor, "ground").to.eq(want.bg);
    expect(s.color, "text").to.eq(want.fg);
    expect(s.outlineStyle, "line style").to.eq("solid");
    expect(s.outlineWidth, "line width").to.eq("1px");
    expect(s.outlineOffset, "line inside the box").to.eq("-1px");
    expect(s.outlineColor, "line colour").to.eq(want.line);
    expect([s.paddingTop, s.paddingBottom], "padding y").to.deep.eq([
      `${want.py}px`,
      `${want.py}px`,
    ]);
    expect([s.paddingLeft, s.paddingRight], "padding x").to.deep.eq([
      `${want.px}px`,
      `${want.px}px`,
    ]);
    expect(s.borderTopWidth, "no border").to.eq("0px");
    expect(s.fontSize, "text size").to.eq("12px");
    expect(s.lineHeight, "line height").to.eq("16px");
    expect(s.fontWeight, "weight").to.eq("500");
    const radius = px(css(doc.documentElement).getPropertyValue("--radius")) * 16 * 0.75;
    expect(px(s.borderTopLeftRadius), "radius").to.be.closeTo(radius, 0.01);
    expect(s.boxShadow, "shadow-md").to.eq(
      "rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.1) 0px 2px 4px -2px",
    );
    // The box: one line of text and the padding, the line drawn inside it.
    const box = tip.getBoundingClientRect();
    expect(box.height, "height").to.be.closeTo(16 + 2 * want.py, 0.5);
    // 6 px from the trigger, on whichever side Radix placed it.
    const t = (doc.querySelector(trigger) as HTMLElement).getBoundingClientRect();
    const side = tip.getAttribute("data-side");
    const gap = side === "top" ? t.top - box.bottom : box.top - t.bottom;
    expect(gap, `offset (${side})`).to.be.closeTo(6, 0.5);
  });
  cy.get(trigger).blur();
  cy.get(TIP).should("not.exist");
}

/** 0.21.0's chip: `--foreground` on `--background`, 4 px × 8 px, no line. */
const chip = (doc: Document): TipLook => ({
  bg: colourOf(doc, "var(--foreground)"),
  fg: colourOf(doc, "var(--background)"),
  line: "rgba(0, 0, 0, 0)",
  py: 4,
  px: 8,
});

/** The design's panel: `--surface-raised`, `--foreground`, a `--border` line, 6 px × 12 px. */
const panel = (doc: Document): TipLook => ({
  bg: colourOf(doc, "var(--surface-raised)"),
  fg: colourOf(doc, "var(--foreground)"),
  line: colourOf(doc, "var(--border)"),
  py: 6,
  px: 12,
});

/** The magnifier `size` px square, `inset` px from the box's left edge, text at `text` px. */
function assertSearchIcon(size: number, inset: number, text: number) {
  cy.document().should((doc) => {
    const input = doc.querySelector(SEARCH) as HTMLInputElement;
    const wrapper = input.parentElement as HTMLElement;
    const icon = wrapper.querySelector('[data-part="toolbar-search-icon"]') as SVGElement;
    const w = wrapper.getBoundingClientRect();
    const i = icon.getBoundingClientRect();
    expect([i.width, i.height], "icon size").to.deep.eq([size, size]);
    expect(i.left - w.left, "icon inset").to.be.closeTo(inset, 0.01);
    // Centred in the box's height.
    expect(i.top + i.height / 2 - (w.top + w.height / 2), "icon centred").to.be.closeTo(0, 0.5);
    expect(css(input).paddingLeft, "text inset").to.eq(`${text}px`);
  });
}

/** The clear button: 20 px square, 6 px from the box's right edge, as in 0.21.0. */
function assertClearButton() {
  cy.get(SEARCH).type("a");
  cy.get('[data-part="toolbar-search"] button').should(($b) => {
    const b = ($b[0] as HTMLElement).getBoundingClientRect();
    const w = (($b[0] as HTMLElement).parentElement as HTMLElement).getBoundingClientRect();
    expect([b.width, b.height], "clear size").to.deep.eq([20, 20]);
    expect(w.right - b.right, "clear inset").to.be.closeTo(6, 0.01);
  });
  cy.get(SEARCH).clear();
}

/** A screenshot of `trigger` with its tooltip open, a margin around both. */
function shootTip(trigger: string, name: string) {
  cy.get(trigger).focus();
  cy.get(TIP).should("be.visible");
  cy.document().then((doc) => {
    const a = (doc.querySelector(trigger) as HTMLElement).getBoundingClientRect();
    const b = (doc.querySelector(TIP) as HTMLElement).getBoundingClientRect();
    const x = Math.max(0, Math.min(a.left, b.left) - 80);
    const y = Math.max(0, Math.min(a.top, b.top) - 24);
    const right = Math.min(1200, Math.max(a.right, b.right) + 40);
    const bottom = Math.min(700, Math.max(a.bottom, b.bottom) + 24);
    cy.screenshot(name, {
      capture: "viewport",
      clip: { x, y, width: right - x, height: bottom - y },
      overwrite: true,
    });
  });
  cy.get(trigger).blur();
  cy.get(TIP).should("not.exist");
}

function toDark() {
  cy.get(THEME).click();
  cy.get("html").should("have.class", "dark");
  cy.get(THEME).blur();
  cy.get(TIP).should("not.exist");
}

describe("the tooltip's tokens (N7)", () => {
  beforeEach(() => cy.viewport(1200, 900));

  it("without them: 0.21.0's chip, 6 px from the trigger, light and dark", () => {
    cy.openCompanies("?mode=pages");
    assertTip(THEME, chip);
    assertTip(NEXT, chip);
    toDark();
    assertTip(THEME, chip);
    assertTip(NEXT, chip);
  });

  it("with the design's tokens on :root: a bordered panel, 6 px × 12 px, light and dark", () => {
    cy.openCompanies("?mode=pages");
    hostCss(PANEL_TOKENS);
    assertTip(THEME, panel);
    assertTip(NEXT, panel);
    toDark();
    assertTip(THEME, panel);
    assertTip(NEXT, panel);
    // The pictures, dark: the pager's Next and the theme toggle with their tooltips. 700 px
    // high: a headless screenshot captures nothing below the window's 720 px.
    cy.viewport(1200, 700);
    shootTip(NEXT, "tooltip-panel-dark-pager");
    shootTip(THEME, "tooltip-panel-dark-toolbar");
  });
});

describe("the search icon's tokens (N9)", () => {
  beforeEach(() => cy.viewport(1200, 900));

  it("without them: 16 px at 10 px, the text at 32 px, the clear button in place", () => {
    cy.openCompanies();
    assertSearchIcon(16, 10, 32);
    assertClearButton();
    toDark();
    assertSearchIcon(16, 10, 32);
  });

  it("with the design's tokens: 12 px at 8 px, the text at 26 px, the clear button in place", () => {
    cy.openCompanies();
    hostCss(ICON_TOKENS);
    assertSearchIcon(12, 8, 26);
    assertClearButton();
    cy.get(SEARCH).blur();
    cy.get('[data-part="toolbar-search"]').then(($w) => {
      const r = ($w[0] as HTMLElement).getBoundingClientRect();
      cy.screenshot("search-icon-tokens", {
        capture: "viewport",
        clip: {
          x: Math.max(0, r.left - 16),
          y: Math.max(0, r.top - 12),
          width: r.width + 32,
          height: r.height + 24,
        },
        overwrite: true,
      });
    });
    toDark();
    assertSearchIcon(12, 8, 26);
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
