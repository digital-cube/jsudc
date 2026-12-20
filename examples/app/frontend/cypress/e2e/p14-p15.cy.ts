/*
 * P14 + P15 (TCKXU2XXFQ), vivex-crm-app on 0.23.0:
 *
 * - P14: `--udc-kanban-lane-count-indent`, a lane's count under its name (unset: 2.125rem, 34 px;
 *   the design's 22 px). `--udc-menu-min-width` / `--udc-menu-radius` on the kit's dropdown menu
 *   (unset: 12rem, `var(--radius)`; an item's corners three quarters of the menu's). The
 *   menu is portalled to <body>, so a token on the board does NOT reach it; the card menu's
 *   panel carries `udc-kanban-card-menu` and the host's `kanban.cardMenuClassName`
 *   (`/udc/tickets?menuClass=…`) to scope them to it, the column menu beside it keeping its own.
 * - P15: `--udc-file-dropzone-border-width` (unset 1.5px), `--udc-file-dropzone-gap` (0.25rem),
 *   `--udc-file-dropzone-font-size` (13px), on the ui kit page's zone.
 *
 * Variables are set the way a host sets them: a <style> of the test's own.
 */

// A module: its helpers are its own, not globals shared with another spec.
export {};

const { Keys } = Cypress.Keyboard;

const css = (el: Element) => getComputedStyle(el);
const px = (v: string) => Number.parseFloat(v);

function setTokens(rules: string) {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.dataset.test = "p14-p15";
    style.textContent = rules;
    doc.head.appendChild(style);
  });
}

/** What `value` computes to as a border radius inside `parent`, here and now. */
function radiusOf(parent: Element, value: string): string {
  const probe = parent.ownerDocument.createElement("div");
  probe.style.borderTopLeftRadius = value;
  parent.appendChild(probe);
  const r = css(probe).borderTopLeftRadius;
  probe.remove();
  return r;
}

function openBoard(query: string) {
  // 1200 px: an element screenshot captures nothing past x = 1280 in the headless window.
  cy.viewport(1200, 900);
  cy.visit(`/udc/tickets${query}`);
  cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
  cy.get('[data-testid="kanban-card"]').should("have.length.at.least", 1);
}

function lanesByPriority() {
  cy.get('[data-testid="kanban-lanes-select"]').select("priority");
  cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-lane-field", "priority");
}

/** The first card of the plain board: focus it, Tab to its trigger, Space opens its menu. */
function openCardMenu() {
  cy.get('[data-testid="kanban-card"]').first().focus();
  cy.press(Keys.TAB);
  cy.focused().should("have.attr", "data-part", "card-menu-trigger");
  cy.press(Keys.SPACE);
  cy.get('[data-testid="kanban-card-menu-content"]').should("be.visible");
}

function closeMenu() {
  cy.press(Keys.ESC);
  cy.get('[role="menu"]').should("not.exist");
}

function openColumnMenu() {
  cy.get('[data-testid="kanban-column-menu"]').first().click();
  cy.get('[role="menu"]').should("be.visible");
}

interface MenuLook {
  width: number;
  minWidth: string;
  radius: string;
  itemRadius: string;
  /** What the 0.23.0 classes (`rounded-lg` / `rounded-md`) compute to in that panel. */
  lg: string;
  md: string;
}

function menuLook(sel: string): Cypress.Chainable<MenuLook> {
  return cy.get(sel).then(($m) => {
    const m = $m[0] as HTMLElement;
    const item = m.querySelector('[role="menuitem"]') as HTMLElement;
    return {
      // The layout width: the panel zooms in from 95 %, a transform the rect would include.
      width: m.offsetWidth,
      minWidth: css(m).minWidth,
      radius: css(m).borderTopLeftRadius,
      itemRadius: css(item).borderTopLeftRadius,
      lg: radiusOf(m, "var(--radius)"),
      md: radiusOf(m, "calc(var(--radius) * 0.75)"),
    };
  });
}

/** The x of a lane count's first glyph, from its lane head's left edge. */
function countIndents(): Cypress.Chainable<number[]> {
  return cy.get('[data-testid="kanban-lane-count"]').then(($c) =>
    [...$c].map((el) => {
      const range = el.ownerDocument.createRange();
      range.selectNodeContents(el);
      const head = el.closest('[data-testid="kanban-lane-header"]') as HTMLElement;
      return range.getBoundingClientRect().left - head.getBoundingClientRect().left;
    }),
  );
}

describe("P14: --udc-kanban-lane-count-indent", () => {
  beforeEach(() => cy.reseed());

  it("unset: 34 px (2.125rem); set on the board: 22 px, the count's first glyph 12 px further left", () => {
    openBoard("");
    lanesByPriority();
    cy.get('[data-testid="kanban-lane-count"]').should("have.length.at.least", 2);
    cy.get('[data-testid="kanban-lane-count"]').each(($c) => {
      expect(css($c[0] as HTMLElement).paddingLeft).to.eq("34px");
    });
    countIndents().then((before) => {
      setTokens(".udc-kanban { --udc-kanban-lane-count-indent: 22px; }");
      cy.get('[data-testid="kanban-lane-count"]').each(($c) => {
        expect(css($c[0] as HTMLElement).paddingLeft).to.eq("22px");
      });
      countIndents().then((after) => {
        after.forEach((x, i) => {
          expect(x).to.be.closeTo((before[i] as number) - 12, 0.5);
        });
      });
      cy.get('[data-testid="kanban-lane-header"]')
        .first()
        .screenshot("p14-lane-count-22", { overwrite: true } as never);
    });
  });
});

describe("P14: --udc-menu-min-width and --udc-menu-radius", () => {
  beforeEach(() => cy.reseed());

  it("unset: the card menu and the column menu are 0.23.0's — 192 px, rounded-lg, items rounded-md", () => {
    openBoard("?menu=1");
    openCardMenu();
    menuLook('[data-testid="kanban-card-menu-content"]').then((m) => {
      expect(m.width).to.eq(192);
      expect(m.radius).to.eq(m.lg);
      expect(m.itemRadius).to.eq(m.md);
    });
    cy.get('[data-testid="kanban-card-menu-content"]').should("have.class", "udc-kanban-card-menu");
    closeMenu();
    openColumnMenu();
    menuLook('[role="menu"]').then((m) => {
      expect(m.width).to.eq(192);
      expect(m.radius).to.eq(m.lg);
      expect(m.itemRadius).to.eq(m.md);
    });
  });

  it("on the card menu's class: 128 px, 8 px corners (items 6 px); the column menu keeps 192 px", () => {
    openBoard("?menu=1");
    setTokens(".udc-kanban-card-menu { --udc-menu-min-width: 8rem; --udc-menu-radius: 8px; }");
    openCardMenu();
    menuLook('[data-testid="kanban-card-menu-content"]').then((m) => {
      expect(m.width).to.eq(128);
      expect(m.radius).to.eq("8px");
      expect(m.itemRadius).to.eq("6px");
    });
    cy.get('[data-testid="kanban-card-menu-content"]').screenshot("p14-card-menu-128", {
      overwrite: true,
    } as never);
    closeMenu();
    openColumnMenu();
    menuLook('[role="menu"]').then((m) => {
      expect(m.width).to.eq(192);
      expect(m.radius).to.eq(m.lg);
      expect(m.itemRadius).to.eq(m.md);
    });
  });

  it("on the host's cardMenuClassName: the same, scoped to that class", () => {
    openBoard("?menu=1&menuClass=crm-card-menu");
    setTokens(".crm-card-menu { --udc-menu-min-width: 8rem; --udc-menu-radius: 8px; }");
    openCardMenu();
    cy.get('[data-testid="kanban-card-menu-content"]')
      .should("have.class", "crm-card-menu")
      .and("have.class", "udc-kanban-card-menu");
    menuLook('[data-testid="kanban-card-menu-content"]').then((m) => {
      expect(m.width).to.eq(128);
      expect(m.radius).to.eq("8px");
    });
    closeMenu();
    openColumnMenu();
    menuLook('[role="menu"]').then((m) => expect(m.width).to.eq(192));
  });

  it("on the board (an ancestor of the trigger): does not reach the portalled menu", () => {
    openBoard("?menu=1");
    setTokens(".udc-kanban { --udc-menu-min-width: 8rem; --udc-menu-radius: 8px; }");
    openCardMenu();
    menuLook('[data-testid="kanban-card-menu-content"]').then((m) => {
      expect(m.width).to.eq(192);
      expect(m.radius).to.eq(m.lg);
    });
  });

  it("on :root: every menu, the column menu included", () => {
    openBoard("?menu=1");
    setTokens(":root { --udc-menu-min-width: 8rem; --udc-menu-radius: 8px; }");
    openColumnMenu();
    menuLook('[role="menu"]').then((m) => {
      // A floor: "Collapse column" makes this one wider than 128 px, narrower than 192.
      expect(m.minWidth).to.eq("128px");
      expect(m.width).to.be.within(128, 191);
      expect(m.radius).to.eq("8px");
      expect(m.itemRadius).to.eq("6px");
    });
  });
});

const ZONE = '[data-testid="dropzone-parts"]';
const TRIGGER = `${ZONE} [data-part="file-dropzone-trigger"]`;

interface ZoneLook {
  height: number;
  border: number;
  gap: string;
  fontSize: string;
  promptSize: string;
  hintSize: string;
}

function zoneLook(): Cypress.Chainable<ZoneLook> {
  return cy.get(TRIGGER).then(($t) => {
    const t = $t[0] as HTMLElement;
    const part = (p: string) => t.querySelector(`[data-part="${p}"]`) as HTMLElement;
    return {
      height: t.getBoundingClientRect().height,
      border: px(css(t).borderTopWidth),
      gap: css(t).rowGap,
      fontSize: css(t).fontSize,
      promptSize: css(part("file-dropzone-prompt")).fontSize,
      hintSize: css(part("file-dropzone-hint")).fontSize,
    };
  });
}

describe("P15: FileDropzone border width, gap, font size", () => {
  beforeEach(() => {
    cy.viewport(1200, 900);
    cy.visit("/ui-kit");
    cy.get(TRIGGER, { timeout: 15_000 }).scrollIntoView();
  });

  it("unset: 0.23.0's 1.5px dashed frame, 4 px gap, 13 px text (the hint 12 px)", () => {
    // The width the rule falls back to: the same box as an explicit 1.5px (Chrome draws 1.5px
    // as one device pixel below DPR 2, so the computed width alone does not tell).
    zoneLook().then((base) => {
      setTokens(`${ZONE} { --udc-file-dropzone-border-width: 1.5px; }`);
      zoneLook().then((z) => {
        expect(z.height).to.eq(base.height);
        expect(z.border).to.eq(base.border);
      });
      cy.document().then((doc) => doc.querySelector('style[data-test="p14-p15"]')?.remove());
    });
    zoneLook().then((z) => {
      expect(z.gap).to.eq("4px");
      expect(z.fontSize).to.eq("13px");
      expect(z.promptSize).to.eq("13px");
      expect(z.hintSize).to.eq("12px");
    });
  });

  it("a 1px border makes the zone lower by twice the difference; a 3px one taller; gap and size follow", () => {
    zoneLook().then((base) => {
      setTokens(`${ZONE} { --udc-file-dropzone-border-width: 1px; }`);
      zoneLook().then((z) => {
        expect(z.border).to.eq(1);
        expect(z.height).to.be.closeTo(base.height - 2 * (base.border - 1), 0.01);
        cy.log(`default ${base.height}px (border ${base.border}px) → 1px: ${z.height}px`);
      });
      setTokens(`${ZONE} { --udc-file-dropzone-border-width: 3px; }`);
      zoneLook().then((z) => {
        expect(z.border).to.eq(3);
        expect(z.height).to.be.closeTo(base.height + 2 * (3 - base.border), 0.01);
      });
      setTokens(
        `${ZONE} { --udc-file-dropzone-border-width: 1px; --udc-file-dropzone-gap: 10px; --udc-file-dropzone-font-size: 15px; }`,
      );
      zoneLook().then((z) => {
        expect(z.gap).to.eq("10px");
        expect(z.fontSize).to.eq("15px");
        expect(z.promptSize).to.eq("15px");
        expect(z.hintSize).to.eq("12px");
      });
      cy.get(ZONE).screenshot("p15-dropzone-tokens", { overwrite: true } as never);
    });
  });
});
