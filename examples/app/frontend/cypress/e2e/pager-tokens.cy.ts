/*
 * O3 + O5 (TCKEN53K5Q): the pager's and the footer bar's tokens (`--udc-pager-*`,
 * `--udc-footer-*`), the blank cell's dash (`--udc-cell-empty-color`) and the Segmented's gaps.
 *
 * With no token set every measure is 0.22.0's (the utilities they replaced: min-h-11 px-3 py-1,
 * muted text, the ghost button's muted Previous / Next with 16 px chevrons 4 px from the word,
 * gap-0.5 between the pages, the outline button's line, shadow-xs and rounded-md on the current
 * page, Infinite's inline line h-12 / the pinned one min-h-11 px-3, the dash muted at 50%, the
 * toggle's gap-0.5 / gap-1.5). Restyled through the tokens only (a <style> that sets variables,
 * nothing else) it draws the Vivex CRM design: foreground text, 12 px chevrons 6 px from the
 * word, pages 4 px apart, the current page with a light line, `0 1px 2px` and 8 px corners, a
 * 45 px bar with padding 8 / 12; Infinite's line 41 px with 12 px padding, foreground.
 *
 * `/pager/companies` is the plain view in pages mode with Vivex's `chrome.pager` (current page
 * outlined, worded Previous / Next); `/footer-fit/companies` is Vivex's list in infinite mode.
 */

// A module: its helpers are its own, not globals shared with another spec.
export {};

const PAGER = '[data-testid="pager"]';
const BAR = '[data-testid="infinite-footer"]';
const ROWS = '[data-testid="row"]';

/** The design, in the variables a host sets. */
const DESIGN = `.udc-data-view {
  --udc-footer-height: 45px;
  --udc-footer-padding: 8px 12px;
  --udc-footer-fg: var(--foreground);
  --udc-pager-fg: var(--foreground);
  --udc-pager-nav-fg: var(--foreground);
  --udc-pager-icon-size: 12px;
  --udc-pager-nav-gap: 6px;
  --udc-pager-gap: 4px;
  --udc-pager-radius: 8px;
  --udc-pager-current-border: oklch(0.928 0.006 264.531);
  --udc-pager-current-shadow: 0 1px 2px 0 #0000000d;
  --udc-cell-empty-color: #6a7282;
  --udc-segmented-gap: 4px;
  --udc-segmented-item-gap: 8px;
}
.udc-data-view [data-part="infinite-footer"] {
  --udc-footer-height: 41px;
  --udc-footer-padding: 12px;
}`;

/** What `value` (`var(--border)`, `color-mix(…)`) computes to as a colour, here and now. */
function colourOf(doc: Document, value: string): string {
  const probe = doc.createElement("div");
  probe.style.color = value;
  doc.body.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}

/** What `value` (`calc(var(--radius) * 0.75)`) computes to as a radius, here and now. */
function radiusOf(doc: Document, value: string): string {
  const probe = doc.createElement("div");
  probe.style.borderTopLeftRadius = value;
  doc.body.appendChild(probe);
  const r = getComputedStyle(probe).borderTopLeftRadius;
  probe.remove();
  return r;
}

const css = (el: Element) => getComputedStyle(el);
const box = (el: Element) => el.getBoundingClientRect();
const q = (doc: Document, sel: string) => doc.querySelector(sel) as HTMLElement;

function design() {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.dataset.test = "pager-design";
    style.textContent = DESIGN;
    doc.head.appendChild(style);
  });
}

/** `/pager/companies`, the first row's plain fields (all but `name`) blanked on the wire. */
function openPager() {
  cy.intercept("POST", "/udc/list", (req) => {
    if ((req.body as { collection?: string }).collection !== "companies") return;
    req.continue((res) => {
      const rows = (res.body as { payload?: { rows?: Record<string, unknown>[] } }).payload?.rows;
      const first = rows?.[0];
      if (!first) return;
      // Every plain value but the name: `__meta` (the row's id and version) and objects stay.
      for (const [k, v] of Object.entries(first)) {
        if (k === "name" || k.startsWith("__") || (v !== null && typeof v === "object")) continue;
        first[k] = null;
      }
    });
  });
  // 1200 px: an element screenshot captures nothing past x = 1280 in the headless window.
  cy.viewport(1200, 900);
  cy.visit("/pager/companies");
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.at.least", 1);
  cy.get(PAGER).should("be.visible").and("not.have.attr", "data-compact");
}

/** Every blank dash of the first row. */
const dashes = (doc: Document) =>
  Array.from(q(doc, ROWS).querySelectorAll("td span")).filter(
    (s) => s.textContent === "—" && s.children.length === 0,
  ) as HTMLElement[];

interface PagerLook {
  height: number;
  padding: [string, string];
  text: string;
  nav: string;
  chevron: number;
  navGap: number;
  pagesGap: number;
  border: string;
  shadow: RegExp;
  radius: string;
  dash: string;
}

/** The pager, Previous / Next, the current page and the blank dash, as `look` says. */
function assertPager(look: (doc: Document) => PagerLook) {
  // Retried: a button's colour is in a 150 ms transition after the first paint.
  cy.document().should((doc) => {
    const want = look(doc);
    const nav = q(doc, PAGER);
    const range = q(doc, `${PAGER} [data-part="pager-range"]`);
    const pages = q(doc, `${PAGER} [data-part="pager-pages"]`);
    const next = q(doc, '[data-testid="pager-next"]');
    const prev = q(doc, '[data-testid="pager-prev"]');
    const current = q(doc, '[aria-current="page"]');
    expect(box(nav).height, "bar height").to.be.closeTo(want.height, 0.5);
    expect(css(nav).paddingTop, "bar padding-top").to.eq(want.padding[0]);
    expect(css(nav).paddingBottom, "bar padding-bottom").to.eq(want.padding[0]);
    expect(css(nav).paddingLeft, "bar padding-left").to.eq(want.padding[1]);
    expect(css(nav).paddingRight, "bar padding-right").to.eq(want.padding[1]);
    expect(range.textContent, "range").to.match(/of 200/);
    expect(css(range).color, "range text").to.eq(want.text);
    for (const b of [prev, next]) {
      expect(css(b).color, `${b.dataset.testid} colour`).to.eq(want.nav);
      const svg = b.querySelector("svg") as SVGElement;
      const word = b.querySelector('[data-part="pager-nav-label"]') as HTMLElement;
      expect(box(svg).width, "chevron width").to.be.closeTo(want.chevron, 0.1);
      expect(box(svg).height, "chevron height").to.be.closeTo(want.chevron, 0.1);
      // The chevron's colour is the button's (currentColor).
      expect(css(svg).color, "chevron colour").to.eq(want.nav);
      const gap = b === prev ? box(word).left - box(svg).right : box(svg).left - box(word).right;
      expect(gap, "chevron ↔ word").to.be.closeTo(want.navGap, 0.5);
    }
    // Between two page buttons (1 and 2), and the row's gap itself.
    const one = q(doc, '[data-testid="pager-page-1"]');
    const two = q(doc, '[data-testid="pager-page-2"]');
    expect(box(two).left - box(one).right, "page ↔ page").to.be.closeTo(want.pagesGap, 0.5);
    expect(css(pages).columnGap, "pages gap").to.eq(`${want.pagesGap}px`);
    expect(current, "page 1 is current").to.eq(one);
    expect(css(current).borderTopWidth, "current: 1px line").to.eq("1px");
    expect(css(current).borderTopColor, "current: line colour").to.eq(want.border);
    expect(css(current).boxShadow, "current: shadow").to.match(want.shadow);
    expect(css(current).borderTopLeftRadius, "current: radius").to.eq(want.radius);
    expect(css(two).borderTopLeftRadius, "another page: radius").to.eq(want.radius);
    const blank = dashes(doc);
    expect(blank.length, "blank cells in row 1").to.be.at.least(1);
    for (const d of blank) expect(css(d).color, "the dash").to.eq(want.dash);
  });
}

/** `0 1px 2px 0` in black at 5%, alone or after Tailwind's transparent ring layers. */
const SHADOW_XS = /rgba\(0, 0, 0, 0\.05\) 0px 1px 2px 0px$/;

describe("Pager tokens (O3) and the blank dash (O5)", () => {
  it("unset: 0.22.0's pager and dash", () => {
    openPager();
    assertPager((doc) => ({
      height: 44,
      padding: ["4px", "12px"],
      text: colourOf(doc, "var(--muted-foreground)"),
      nav: colourOf(doc, "var(--muted-foreground)"),
      chevron: 16,
      navGap: 4,
      pagesGap: 2,
      border: colourOf(doc, "color-mix(in oklab, var(--border-strong) 80%, transparent)"),
      shadow: SHADOW_XS,
      radius: radiusOf(doc, "calc(var(--radius) * 0.75)"),
      dash: colourOf(doc, "color-mix(in oklab, var(--muted-foreground) 50%, transparent)"),
    }));
    cy.get(PAGER).screenshot("pager-tokens-default", { overwrite: true });
  });

  it("set: the design's measures", () => {
    openPager();
    design();
    assertPager((doc) => ({
      height: 45,
      padding: ["8px", "12px"],
      text: colourOf(doc, "var(--foreground)"),
      nav: colourOf(doc, "var(--foreground)"),
      chevron: 12,
      navGap: 6,
      pagesGap: 4,
      border: colourOf(doc, "oklch(0.928 0.006 264.531)"),
      shadow: SHADOW_XS,
      radius: "8px",
      dash: colourOf(doc, "#6a7282"),
    }));
    cy.get(PAGER).screenshot("pager-tokens-design", { overwrite: true });
  });

  it("set, on a narrow box: the compact pager takes the padding and keeps its 8 px row gap", () => {
    cy.viewport(1440, 900);
    cy.visit("/pager/companies?pane=390");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length.at.least", 1);
    cy.get(PAGER).should("have.attr", "data-compact");
    design();
    cy.document().should((doc) => {
      const nav = q(doc, PAGER);
      expect(css(nav).paddingTop).to.eq("8px");
      expect(css(nav).paddingLeft).to.eq("12px");
      expect(css(nav).rowGap, "compact row gap").to.eq("8px");
      const range = q(doc, `${PAGER} [data-part="pager-range"]`);
      const pages = q(doc, `${PAGER} [data-part="pager-pages"]`);
      expect(box(pages).top - box(range).bottom, "range ↔ pages").to.be.closeTo(8, 0.5);
      expect(css(range).color).to.eq(colourOf(doc, "var(--foreground)"));
    });
  });
});

describe("Footer tokens on Infinite's line (O3) and the toggle's gaps", () => {
  function openInfinite(query: string) {
    cy.viewport(1440, 900);
    cy.visit(`/footer-fit/companies?rows=23${query}`);
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 23);
    cy.get(BAR).should("contain.text", "23");
  }

  /** The line: its height, padding (top, left) and text colour. */
  function assertLine(height: number, padding: [string, string], fg: string) {
    cy.document().should((doc) => {
      const bar = q(doc, BAR);
      expect(box(bar).height, "line height").to.be.closeTo(height, 0.5);
      expect(css(bar).paddingTop, "line padding-top").to.eq(padding[0]);
      expect(css(bar).paddingLeft, "line padding-left").to.eq(padding[1]);
      expect(css(bar).color, "line text").to.eq(colourOf(doc, fg));
    });
  }

  /** The paging toggle: between its options, and between an option's icon and label. */
  function assertToggle(gap: number, itemGap: number) {
    cy.document().should((doc) => {
      const root = q(doc, '[data-testid="paging-toggle"]');
      const items = Array.from(root.querySelectorAll('[data-part="segmented-item"]'));
      const [a, b] = items as [HTMLElement, HTMLElement];
      expect(box(b).left - box(a).right, "option ↔ option").to.be.closeTo(gap, 0.5);
      for (const item of items) {
        const svg = item.querySelector("svg");
        expect(css(item).columnGap, "icon ↔ label").to.eq(`${itemGap}px`);
        if (svg) {
          const label = Array.from(item.childNodes).find((n) => n !== svg && n.textContent);
          if (label) {
            const range = doc.createRange();
            range.selectNodeContents(label);
            expect(range.getBoundingClientRect().left - box(svg).right).to.be.closeTo(itemGap, 0.5);
          }
        }
      }
    });
  }

  it("inline, unset: h-12, no padding, muted; the toggle's gap-0.5 / gap-1.5", () => {
    openInfinite("");
    cy.get(BAR).should("have.attr", "data-placement", "inline");
    assertLine(48, ["0px", "0px"], "var(--muted-foreground)");
    assertToggle(2, 6);
  });

  it("inline, set: 41 px, padding 12 px, foreground; the toggle's gaps", () => {
    openInfinite("");
    design();
    assertLine(41, ["12px", "12px"], "var(--foreground)");
    assertToggle(4, 8);
  });

  it("pinned (O2), unset then set: the pager's bar, then the design's line", () => {
    openInfinite("&footer=pinned");
    cy.get(BAR).should("have.attr", "data-placement", "pinned");
    assertLine(44, ["0px", "12px"], "var(--muted-foreground)");
    design();
    assertLine(41, ["12px", "12px"], "var(--foreground)");
    // The picture: footer-fit's box at 85 % (`shot=1`), so it fits the 720 px headless window.
    cy.viewport(1200, 720);
    cy.visit("/footer-fit/companies?rows=23&footer=pinned&shot=1");
    cy.get(ROWS, { timeout: 15_000 }).should("have.length", 23);
    design();
    cy.get(BAR).should("contain.text", "23").screenshot("infinite-footer-tokens-design", {
      overwrite: true,
    });
  });
});
