/*
 * M5 + M6 (TCKHXQ3DN5).
 *
 * M5: the default kit's `Segmented`, here the "Pages · Infinite" toggle, carries
 * `data-part="segmented"` / `"segmented-item"` and reads `--udc-segmented-*` tokens. With none
 * set it draws 0.20.0's look (the computed values below are 0.20.0's utilities: h-8, bg-muted,
 * rounded-md, h-7 items, the picked one bg-surface / shadow-sm / font-medium); the screenshots
 * `segmented-default-above` / `segmented-default-toolbar` are compared with 0.20.0's in the
 * ticket's report. Restyled through the tokens only (a <style> that sets variables, nothing else)
 * it draws the Vivex CRM design: a bordered group, the picked option on `--selected`, weight 600.
 * `/udc/companies` has the toggle above the view, `/layout/companies` in the toolbar.
 *
 * M6: companies' `name` is a required field: its header shows the `*` by default, and none with
 * the view's `required_markers: false` (set on the describe response).
 */

// A module: its helpers (`css`, `h`, `q`) are its own, not globals shared with brand.cy.ts.
export {};

const TOGGLE = '[data-testid="paging-toggle"]';
const PICKED = '[data-testid="paging-infinite"]'; // companies: pagination infinite
const OTHER = '[data-testid="paging-pages"]';

/** The design, in the variables a host sets, scoped to the paging toggle. */
const DESIGN = `[data-testid="paging-toggle"] {
  --udc-segmented-bg: var(--surface);
  --udc-segmented-border-width: 1px;
  --udc-segmented-on-bg: var(--selected);
  --udc-segmented-on-weight: 600;
  --udc-segmented-on-shadow: none;
}`;

/** What `value` (`var(--border)`) computes to as a colour, here and now. */
function colourOf(doc: Document, value: string): string {
  const probe = doc.createElement("div");
  probe.style.color = value;
  doc.body.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}

const css = (el: Element) => getComputedStyle(el);
const h = (el: Element) => el.getBoundingClientRect().height;
const q = (doc: Document, sel: string) => doc.querySelector(sel) as HTMLElement;

/**
 * `/layout` puts the toggle at the toolbar's right end, past x = 1280 at 1440 px: outside the
 * headless window, where an element screenshot captures nothing. 1200 px keeps it inside.
 */
function open(path: string) {
  if (path.startsWith("/layout")) cy.viewport(1200, 900);
  cy.visit(path);
  cy.get('[data-testid="row"]', { timeout: 15_000 }).should("have.length.at.least", 1);
  cy.get(TOGGLE).should("be.visible");
  cy.get(PICKED).should("have.attr", "data-state", "on");
}

function design() {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.dataset.test = "segmented-design";
    style.textContent = DESIGN;
    doc.head.appendChild(style);
  });
}

/** 0.20.0's toggle: 32 px, `--muted`, no border, 6 px corners; the picked option `--surface`. */
function assertDefault(height: number) {
  // Retried: the options' colours are in a 150 ms transition after the first paint.
  cy.document().should((doc) => {
    const root = q(doc, TOGGLE);
    const picked = q(doc, PICKED);
    const other = q(doc, OTHER);
    expect(h(root), "group height").to.be.closeTo(height, 0.5);
    expect(css(root).backgroundColor, "group ground").to.eq(colourOf(doc, "var(--muted)"));
    expect(css(root).borderTopWidth, "no border").to.eq("0px");
    expect(css(root).borderTopLeftRadius, "rounded-md").to.eq("6px");
    expect(h(picked), "item height").to.be.closeTo(height - 4, 0.5);
    expect(css(picked).backgroundColor, "picked ground").to.eq(colourOf(doc, "var(--surface)"));
    expect(css(picked).color, "picked text").to.eq(colourOf(doc, "var(--foreground)"));
    expect(css(picked).fontWeight, "picked weight").to.eq("500");
    expect(css(picked).boxShadow, "shadow-sm").to.contain("rgba(0, 0, 0, 0.1) 0px 1px 3px 0px");
    expect(css(other).color, "other text").to.eq(colourOf(doc, "var(--muted-foreground)"));
    expect(css(other).fontWeight, "other weight").to.eq("500");
    expect(css(picked).paddingLeft, "px-2.5").to.eq("10px");
  });
}

/** The design: a 1 px `--border` line around a `--surface` group, the pick on `--selected`. */
function assertDesign(groupHeight: number, itemHeight: number) {
  cy.document().should((doc) => {
    const root = q(doc, TOGGLE);
    const picked = q(doc, PICKED);
    const other = q(doc, OTHER);
    const s = css(root);
    expect(s.borderTopWidth, "border width").to.eq("1px");
    expect(s.borderTopStyle, "border style").to.eq("solid");
    expect(s.borderTopColor, "border colour").to.eq(colourOf(doc, "var(--border)"));
    expect(s.backgroundColor, "group ground").to.eq(colourOf(doc, "var(--surface)"));
    expect(h(root), "group height").to.be.closeTo(groupHeight, 0.5);
    expect(h(picked), "item height").to.be.closeTo(itemHeight, 0.5);
    expect(css(picked).backgroundColor, "picked ground").to.eq(colourOf(doc, "var(--selected)"));
    expect(css(picked).fontWeight, "picked weight").to.eq("600");
    expect(css(picked).boxShadow, "no shadow").to.eq("none");
    expect(css(other).fontWeight, "other weight").to.eq("500");
    expect(css(other).backgroundColor, "other ground").to.eq("rgba(0, 0, 0, 0)");
    // The items stay inside the border.
    const r = root.getBoundingClientRect();
    for (const item of [picked, other]) {
      const b = item.getBoundingClientRect();
      expect(b.top, "item inside").to.be.at.least(r.top + 1);
      expect(b.bottom, "item inside").to.be.at.most(r.bottom - 1);
    }
  });
}

describe("M5: the paging toggle's hooks and tokens", () => {
  it("has the stable hooks: data-part on the group and its options, Radix's data-state", () => {
    open("/udc/companies");
    cy.get(TOGGLE).should("have.attr", "data-part", "segmented");
    cy.get(`${TOGGLE} [data-part="segmented-item"]`).should("have.length", 2);
    cy.get(PICKED).should("have.attr", "data-part", "segmented-item");
    cy.get(OTHER).should("have.attr", "data-state", "off").click();
    cy.get(OTHER).should("have.attr", "data-state", "on");
    cy.get(PICKED).should("have.attr", "data-state", "off");
  });

  it("with no token set it draws 0.20.0's look, above the view and in the toolbar", () => {
    open("/udc/companies");
    assertDefault(32);
    cy.get(TOGGLE).screenshot("segmented-default-above");
    open("/layout/companies");
    cy.get(`[data-testid="toolbar"] ${TOGGLE}`).should("be.visible");
    assertDefault(32);
    cy.get(TOGGLE).screenshot("segmented-default-toolbar");
    cy.get('[data-testid="toolbar"]').screenshot("segmented-default-toolbar-whole");
  });

  it("restyled through the tokens only: border, the picked ground, weight 600", () => {
    open("/udc/companies");
    design();
    // Above the view the group grows by the border: 28 px options + 4 px inset + 2 px.
    assertDesign(34, 28);
    // Only the paging toggle: the renderer tabs beside it keep the default look.
    cy.document().should((doc) => {
      const tabs = q(doc, '[data-testid="tab-switch"]');
      expect(css(tabs).borderTopWidth).to.eq("0px");
      expect(css(tabs).backgroundColor).to.eq(colourOf(doc, "var(--muted)"));
    });
  });

  it("in the toolbar the bordered toggle stays as high as the search box", () => {
    open("/layout/companies");
    design();
    assertDesign(32, 26);
    cy.document().should((doc) => {
      expect(h(q(doc, '[data-testid="search-input"]')), "search height").to.be.closeTo(32, 0.5);
    });
    cy.get('[data-testid="toolbar"]').screenshot("segmented-restyled-toolbar");
    cy.get(TOGGLE).screenshot("segmented-restyled-toggle");
  });

  it("the dark theme reads the same tokens", () => {
    open("/udc/companies");
    cy.document().then((doc) => doc.documentElement.classList.add("dark"));
    design();
    assertDesign(34, 28);
  });
});

interface DescribeEnvelope {
  payload?: { view?: { required_markers?: boolean } };
}

describe("M6: required_markers", () => {
  it("by default a required field's header shows the *", () => {
    open("/udc/companies");
    cy.get('[data-testid="th-name"] [data-testid="required-marker"]').should("exist");
  });

  it("required_markers: false on the view leaves it out of the table's head", () => {
    cy.intercept("POST", "/udc/describe", (req) => {
      if ((req.body as { collection?: string }).collection !== "companies") return;
      req.continue((res) => {
        const view = (res.body as DescribeEnvelope).payload?.view;
        if (view) view.required_markers = false;
      });
    });
    open("/udc/companies");
    cy.get('[data-testid="th-name"]').should("be.visible");
    cy.get('[data-testid="udc-table"] thead [data-testid="required-marker"]').should("not.exist");
  });
});
