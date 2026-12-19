/*
 * N8: the floating panels' tokens — `--udc-float-border`, `--udc-float-hover`,
 * `--udc-float-selected`, `--udc-menu-shadow`, `--udc-popover-shadow`. The tokens are put on
 * :root and .dark by a <style> of the test's own, as a host's stylesheet would. Without them
 * every panel measures as in 0.21.0 (BASELINE, recorded on 0.21's build); with them, the panel's
 * edge, its separators and inner lines, the highlighted item, the hover and selected fills
 * inside it and its shadow follow them, while a table row and an inline `Command` keep the
 * page's. Computed styles in Chromium, light and dark.
 *
 * Panels: a kanban card's dropdown menu (a separator) and its "Move to" sub menu (the open sub
 * trigger), the columns menu, the filter builder and a select inside it, the hover card, a
 * `Command` in a `Popover`.
 *
 * `--expose FLOAT_RECORD=<file>` writes what the no-token run measured instead of comparing it:
 * how BASELINE was taken.
 */

const { Keys } = Cypress.Keyboard;

const THEME = '[data-testid="theme-toggle"]';

/** What one panel computes: its edge, a line inside it, the highlighted item, its shadow. */
interface Look {
  border: string;
  shadow: string;
  /** A separator's fill or an inner line's colour; "" when the panel has none. */
  line: string;
  /** The highlighted (keyboard) / active item's ground; "" when none is measured. */
  highlight: string;
  /** What `bg-hover` / `bg-selected` paint inside the panel. */
  hover: string;
  selected: string;
}
type Looks = Record<string, Look>;

const css = (el: Element) => getComputedStyle(el);

/** What `value` computes to as a background inside `parent`, here and now. */
function paint(parent: Element, value: string): string {
  const probe = parent.ownerDocument.createElement("div");
  probe.style.backgroundColor = value;
  parent.appendChild(probe);
  const c = css(probe).backgroundColor;
  probe.remove();
  return c;
}

const one = (doc: Document, sel: string) => {
  const el = doc.querySelector(sel);
  expect(el, sel).to.exist;
  return el as HTMLElement;
};

function look(panel: HTMLElement, line: string, highlight: string): Look {
  const inside = (panel.firstElementChild ?? panel) as HTMLElement;
  return {
    border: css(panel).borderTopColor,
    shadow: css(panel).boxShadow,
    line,
    highlight,
    hover: paint(inside, "var(--hover)"),
    selected: paint(inside, "var(--selected)"),
  };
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

/** The page in `dark` or light, through the shell's toggle. */
function theme(dark: boolean) {
  cy.get("html").then(($h) => {
    if ($h.hasClass("dark") !== dark) {
      cy.get(THEME).click();
      cy.get(THEME).blur();
    }
  });
  cy.get("html").should(dark ? "have.class" : "not.have.class", "dark");
}

/** Clearly different values, so a panel that follows them cannot pass by accident. */
const TEST_TOKENS = {
  light: {
    border: "rgb(255, 0, 0)",
    hover: "rgb(40, 90, 230)",
    selected: "rgb(0, 170, 60)",
    menu: "rgb(255, 0, 255) 0px 0px 0px 3px",
    popover: "rgb(0, 190, 190) 0px 0px 0px 5px",
  },
  dark: {
    border: "rgb(200, 30, 30)",
    hover: "rgb(30, 60, 170)",
    selected: "rgb(0, 120, 40)",
    menu: "rgb(180, 0, 180) 0px 0px 0px 4px",
    popover: "rgb(0, 140, 140) 0px 0px 0px 6px",
  },
};
const tokenRules = (v: typeof TEST_TOKENS.light) =>
  `--udc-float-border: ${v.border}; --udc-float-hover: ${v.hover}; --udc-float-selected: ${v.selected}; ` +
  `--udc-menu-shadow: ${v.menu}; --udc-popover-shadow: ${v.popover};`;
const TEST_CSS = `:root { ${tokenRules(TEST_TOKENS.light)} } .dark { ${tokenRules(TEST_TOKENS.dark)} }`;

/** vivex-crm-app's design: lines and hover a step up (gray-700 in dark), its popover shadow. */
const DESIGN_CSS = `:root {
  --udc-float-border: #e5e7eb; --udc-float-hover: #f3f4f6;
  --udc-menu-shadow: 0 8px 20px -6px rgb(0 0 0 / 18%), 0 0 16px -4px rgb(0 0 0 / 12%);
  --udc-popover-shadow: 0 8px 20px -6px rgb(0 0 0 / 18%), 0 0 16px -4px rgb(0 0 0 / 12%); }
.dark { --surface-raised: #1f2937; --udc-float-border: #374151; --udc-float-hover: #374151;
  --udc-menu-shadow: 0 8px 20px -6px rgb(0 0 0 / 48%), 0 0 16px -4px rgb(0 0 0 / 32%);
  --udc-popover-shadow: 0 8px 20px -6px rgb(0 0 0 / 48%), 0 0 16px -4px rgb(0 0 0 / 32%); }`;

// --- the panels -------------------------------------------------------------------------------

const MENU = '[data-testid="kanban-card-menu-content"]';
const SUB = '[data-testid="ticket-menu-move-columns"]';

function openBoard() {
  cy.visit("/udc/tickets?menu=1");
  cy.get('[data-testid="kanban-card"]', { timeout: 15_000 }).should("have.length.at.least", 1);
}

/** The first card's menu by keyboard (its first item highlighted), then "Move to" by →. */
function measureMenus(into: Looks) {
  cy.get('[data-testid="kanban-card"]').first().focus();
  cy.press(Keys.TAB);
  cy.focused().should("have.attr", "data-part", "card-menu-trigger");
  cy.press(Keys.SPACE);
  cy.get(`${MENU} [data-highlighted]`).should("exist");
  cy.document().then((doc) => {
    const menu = one(doc, MENU);
    into.menu = look(
      menu,
      css(one(doc, `${MENU} [role="separator"]`)).backgroundColor,
      css(one(doc, `${MENU} [data-highlighted]`)).backgroundColor,
    );
  });
  cy.get('[data-testid="ticket-menu-move"]').focus();
  cy.press(Keys.RIGHT);
  // The sub menu takes the focus; ArrowDown highlights an item in it.
  cy.get(SUB).should("be.visible");
  cy.press(Keys.DOWN);
  cy.get(`${SUB} [data-highlighted]`).should("exist");
  cy.get('[data-testid="ticket-menu-move"]').should("have.attr", "data-state", "open");
  cy.document().then((doc) => {
    into.sub = look(
      one(doc, SUB),
      // The open sub trigger's ground, in the place of a line.
      css(one(doc, '[data-testid="ticket-menu-move"]')).backgroundColor,
      css(one(doc, `${SUB} [data-highlighted]`)).backgroundColor,
    );
  });
  cy.get("body").type("{esc}{esc}");
  cy.get(MENU).should("not.exist");
}

function measureCompanies(into: Looks) {
  cy.get('[data-testid="columns-menu"]').click();
  cy.get('[data-testid="columns-menu-panel"]').should("be.visible");
  cy.document().then((doc) => {
    const panel = one(doc, '[data-testid="columns-menu-panel"]');
    const footer = one(doc, '[data-testid="columns-menu-show-all"]').parentElement as HTMLElement;
    into.columns = look(panel, css(footer).borderTopColor, "");
    // A table row under the open panel: the page's tokens.
    const row = one(doc, '[data-testid="row"]');
    into.row = {
      border: paint(row, "var(--border)"),
      shadow: "",
      line: "",
      highlight: "",
      hover: paint(row, "var(--hover)"),
      selected: paint(row, "var(--selected)"),
    };
  });
  cy.get("body").type("{esc}");
  cy.get('[data-testid="columns-menu-panel"]').should("not.exist");

  cy.get('[data-testid="fb-open"]').click();
  cy.get('[data-testid="fb-panel"]').should("be.visible");
  cy.get('[data-testid="fb-add"]').click();
  cy.get('[data-testid="fb-row-0"]').should("exist");
  cy.document().then((doc) => {
    const panel = one(doc, '[data-testid="fb-panel"]');
    // The line under the panel's head.
    const head = one(doc, '[data-testid="fb-panel"] .udc-fb-pad[class~="udc:border-b"]');
    into.filter = look(panel, css(head).borderBottomColor, "");
  });
  cy.get('[data-testid="fb-field-0"]').click();
  cy.get('[role="listbox"] [data-highlighted]').should("exist");
  cy.document().then((doc) => {
    const list = one(doc, '[role="listbox"]').closest(".udc-scope") as HTMLElement;
    into.select = look(
      list,
      "",
      css(one(doc, '[role="listbox"] [data-highlighted]')).backgroundColor,
    );
  });
  cy.get("body").type("{esc}");
  cy.get('[role="listbox"]').should("not.exist");
}

function measureUiKit(into: Looks) {
  cy.get('[data-testid="hc-trigger"]').focus();
  cy.press(Keys.TAB);
  cy.get('[data-testid="hc-card-plain"]').should("be.visible");
  cy.document().then((doc) => {
    into.hovercard = look(one(doc, '[data-testid="hc-card-plain"]'), "", "");
  });
  cy.focused().type("{esc}");
  cy.get('[data-testid="hc-card-plain"]').should("not.exist");

  cy.get('[data-testid="combo-owner"]').click();
  cy.focused().type("{downArrow}");
  cy.get('[data-testid="combo-owner-panel"] [data-active]').should("exist");
  cy.document().then((doc) => {
    const panel = one(doc, '[data-testid="combo-owner-panel"]');
    into.combo = look(
      panel,
      css(one(doc, '[data-testid="combo-owner-panel"] [data-slot="command-input"]'))
        .borderBottomColor,
      css(one(doc, '[data-testid="combo-owner-panel"] [data-active]')).backgroundColor,
    );
  });
  cy.focused().type("{esc}");
  cy.get('[data-testid="combo-owner-panel"]').should("not.exist");

  // `Command` inline, on the page: the page's tokens.
  cy.get('[data-testid="cmd-input"]').type("{downArrow}");
  cy.get('[data-testid="cmd-section"] [data-active]').should("exist");
  cy.document().then((doc) => {
    const root = one(doc, '[data-testid="cmd-section"] [data-slot="command"]');
    into.inline = {
      border: "",
      shadow: "",
      line: css(one(doc, '[data-testid="cmd-section"] [data-slot="command-input"]'))
        .borderBottomColor,
      highlight: css(one(doc, '[data-testid="cmd-section"] [data-active]')).backgroundColor,
      hover: paint(root, "var(--hover)"),
      selected: paint(root, "var(--selected)"),
    };
  });
  cy.get('[data-testid="cmd-input"]').blur();
}

/** Every panel, light then dark: `{ light: Looks, dark: Looks }`. */
function measureAll(css?: string): Cypress.Chainable<{ light: Looks; dark: Looks }> {
  const out = { light: {} as Looks, dark: {} as Looks };
  for (const mode of ["light", "dark"] as const) {
    const into = out[mode];
    const dark = mode === "dark";
    openBoard();
    if (css) hostCss(css);
    theme(dark);
    measureMenus(into);
    cy.openCompanies();
    if (css) hostCss(css);
    theme(dark);
    measureCompanies(into);
    cy.visit("/ui-kit");
    cy.get('[data-testid="ui-kit-page"]').should("be.visible");
    if (css) hostCss(css);
    theme(dark);
    measureUiKit(into);
  }
  return cy.wrap(out);
}

/** The page's own value of a token, in this theme. */
function pageColours(
  dark: boolean,
): Cypress.Chainable<{ border: string; hover: string; selected: string }> {
  return cy.document().then((doc) => {
    doc.documentElement.classList.toggle("dark", dark);
    return {
      border: paint(doc.body, "var(--border)"),
      hover: paint(doc.body, "var(--hover)"),
      selected: paint(doc.body, "var(--selected)"),
    };
  });
}

// --- 0.21.0, measured on its build (--expose FLOAT_RECORD) -------------------------------------

/** Tailwind's empty inset / ring slots in 0.21's `box-shadow`: nothing paints them. */
const EMPTY = "rgba(0, 0, 0, 0) 0px 0px 0px 0px";
/** `box-shadow` without the empty slots: what paints. */
const painted = (shadow: string) =>
  shadow
    .split(/,\s*(?![^()]*\))/)
    .filter((layer) => layer.trim() !== EMPTY)
    .join(", ");

/** 0.21.0, recorded on its build: every panel draws the page's tokens and shadow-lg. */
function recorded(border: string, hover: string, selected: string, alpha: string): Looks {
  const shadow = `${[EMPTY, EMPTY, EMPTY, EMPTY].join(", ")}, oklab(0 0 0 / ${alpha}) 0px 10px 15px -3px, oklab(0 0 0 / ${alpha}) 0px 4px 6px -4px`;
  const panel = (line: string, highlight: string): Look => ({
    border,
    shadow,
    line,
    highlight,
    hover,
    selected,
  });
  return {
    menu: panel(border, hover),
    sub: panel(hover, hover),
    columns: panel(border, ""),
    row: { border, shadow: "", line: "", highlight: "", hover, selected },
    filter: panel(border, ""),
    select: panel("", hover),
    hovercard: panel("", ""),
    combo: panel(border, hover),
    inline: { border: "", shadow: "", line: border, highlight: hover, hover, selected },
  };
}
const BASELINE: { light: Looks; dark: Looks } | null = {
  light: recorded(
    "oklch(0.915 0.006 260)",
    "oklch(0.97 0.008 268)",
    "oklch(0.95 0.025 268)",
    "0.05",
  ),
  dark: recorded("oklch(0.285 0.016 265)", "oklch(0.225 0.016 266)", "oklch(0.26 0.04 268)", "0.4"),
};

/** Recording 0.21.0's look: only the first test runs. */
const recording = Boolean(Cypress.expose("FLOAT_RECORD"));
const itMeasured = recording ? it.skip : it;

describe("the floating panels' tokens (N8)", () => {
  beforeEach(() => cy.viewport(1200, 900));

  it("without them: every panel computes what it did in 0.21.0, light and dark", () => {
    measureAll().then((got) => {
      const file = Cypress.expose("FLOAT_RECORD") as string | undefined;
      if (file) {
        cy.writeFile(file, got);
        return;
      }
      expect(BASELINE, "a recorded baseline").to.not.eq(null);
      for (const mode of ["light", "dark"] as const) {
        for (const [name, want] of Object.entries(
          (BASELINE as { light: Looks; dark: Looks })[mode],
        )) {
          const g = got[mode][name] as Look;
          expect({ ...g, shadow: painted(g.shadow) }, `${mode} ${name}`).to.deep.eq({
            ...want,
            shadow: painted(want.shadow),
          });
        }
      }
    });
  });

  itMeasured(
    "with them on :root and .dark: the panels follow, a table row and an inline Command do not",
    () => {
      measureAll(TEST_CSS).then((got) => {
        for (const mode of ["light", "dark"] as const) {
          const t = TEST_TOKENS[mode];
          const g = got[mode];
          const at = (name: string) => g[name] as Look;
          for (const name of ["menu", "sub", "columns", "filter", "select", "hovercard", "combo"]) {
            expect(at(name).border, `${mode} ${name} edge`).to.eq(t.border);
            expect(at(name).hover, `${mode} ${name} hover inside`).to.eq(t.hover);
            expect(at(name).selected, `${mode} ${name} selected inside`).to.eq(t.selected);
          }
          expect(at("menu").line, `${mode} menu separator`).to.eq(t.border);
          expect(at("columns").line, `${mode} columns menu line`).to.eq(t.border);
          expect(at("filter").line, `${mode} filter builder line`).to.eq(t.border);
          expect(at("combo").line, `${mode} command search row line`).to.eq(t.border);
          expect(at("sub").line, `${mode} open sub trigger`).to.eq(t.hover);
          for (const name of ["menu", "sub", "select", "combo"]) {
            expect(at(name).highlight, `${mode} ${name} highlighted`).to.eq(t.hover);
          }
          for (const name of ["menu", "sub"]) {
            expect(at(name).shadow, `${mode} ${name} shadow`).to.eq(t.menu);
          }
          for (const name of ["columns", "filter", "select", "hovercard", "combo"]) {
            expect(at(name).shadow, `${mode} ${name} shadow`).to.eq(t.popover);
          }
        }
        // Outside a panel, the page's tokens: a table row, a `Command` on the page.
        for (const mode of ["light", "dark"] as const) {
          pageColours(mode === "dark").then((page) => {
            const g = got[mode];
            expect(g.row?.border, `${mode} row border`).to.eq(page.border);
            expect(g.row?.hover, `${mode} row hover`).to.eq(page.hover);
            expect(g.row?.selected, `${mode} row selected`).to.eq(page.selected);
            expect(g.inline?.line, `${mode} inline command line`).to.eq(page.border);
            expect(g.inline?.highlight, `${mode} inline command active`).to.eq(page.hover);
            expect(g.inline?.hover, `${mode} inline command hover`).to.eq(page.hover);
          });
        }
      });
    },
  );

  itMeasured(
    "the pictures: the card menu and its sub menu in dark, without the tokens, with the test's, with the design's",
    () => {
      cy.viewport(1200, 700);
      for (const [name, rules] of [
        ["float-menu-dark-none", ""],
        ["float-menu-dark-test-tokens", TEST_CSS],
        ["float-menu-dark-design-tokens", DESIGN_CSS],
      ] as const) {
        openBoard();
        if (rules) hostCss(rules);
        theme(true);
        cy.get('[data-testid="kanban-card"]').first().focus();
        cy.press(Keys.TAB);
        cy.press(Keys.SPACE);
        cy.get('[data-testid="ticket-menu-move"]').focus();
        cy.press(Keys.RIGHT);
        cy.get(SUB).should("be.visible");
        cy.press(Keys.DOWN);
        cy.get(`${SUB} [data-highlighted]`).should("exist");
        cy.document().then((doc) => {
          const a = one(doc, MENU).getBoundingClientRect();
          const b = one(doc, SUB).getBoundingClientRect();
          const x = Math.max(0, Math.min(a.left, b.left) - 32);
          const y = Math.max(0, Math.min(a.top, b.top) - 32);
          const right = Math.min(1200, Math.max(a.right, b.right) + 32);
          const bottom = Math.min(700, Math.max(a.bottom, b.bottom) + 32);
          cy.screenshot(name, {
            capture: "viewport",
            clip: { x, y, width: right - x, height: bottom - y },
            overwrite: true,
          });
        });
      }
    },
  );
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
