/*
 * J3: the table header and cell tokens, the sort icon at rest and the column dividers.
 * `/header/<collection>` is the plain view inside a wrapper that sets the tokens to Vivex CRM's
 * design (`.table-header-design` in src/index.css) with `sortIndicator="always"` and
 * `columnDividers`; `/udc/<collection>` sets none and keeps the look of 0.15.0. Computed styles
 * in Chromium at 1440 px (cypress.config.ts), light and dark. Hover and the drag use the
 * browser's own mouse through the DevTools protocol, as column-resize.cy.ts does.
 */

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
const cdp = (command: string, params: Record<string, unknown>) =>
  cy.wrap(
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
    { log: false },
  );

let held = false;
/** The real mouse at (`x`, `y`) of the app's viewport, the left button held while dragging. */
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    expect(frame, "the app's frame").to.exist;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    const down = type === "mousePressed" || (type === "mouseMoved" && held);
    cdp("Input.dispatchMouseEvent", {
      type,
      x: f.left + x * scale,
      y: f.top + y * scale,
      button: type === "mouseMoved" && !held ? "none" : "left",
      buttons: down ? 1 : 0,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "mouse",
    });
    if (type === "mousePressed") held = true;
    if (type === "mouseReleased") held = false;
  });
}

/** What `value` (`var(--border)`, an oklch()) computes to as a colour, here and now. */
function colourOf(doc: Document, value: string, where: Element = doc.body): string {
  const probe = doc.createElement("div");
  probe.style.color = value;
  where.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}

const css = (el: Element, pseudo?: string) => getComputedStyle(el, pseudo);
const px = (v: string) => Number.parseFloat(v);
const th = (field: string) => cy.get(`[data-testid="th-${field}"]`);
const handle = (field: string) => cy.get(`[data-testid="col-resize-${field}"]`);

function open(path: string) {
  cy.visit(path);
  cy.get('[data-testid="row"]', { timeout: 15_000 }).should("have.length.at.least", 1);
}

function toDark() {
  cy.get('[data-testid="theme-toggle"]').click();
  cy.get("html").should("have.class", "dark");
}

/** The header row's view columns, in order. */
const viewHeaders = (doc: Document) =>
  [...doc.querySelectorAll<HTMLElement>('thead th[data-testid^="th-"]')].filter(
    (el) => el.dataset.testid !== "th-select" && el.dataset.testid !== "th-actions",
  );

/**
 * The header as the design draws it. `ground` is the header's colour in this theme. Retried:
 * after the theme switch the colours are still in their transitions.
 */
function assertDesign(ground: (doc: Document, wrapper: Element) => string) {
  cy.document().should((doc) => {
    const wrapper = doc.querySelector('[data-testid="table-header-design"]') as Element;
    const bg = ground(doc, wrapper);
    const line = colourOf(doc, "var(--border)", wrapper);
    const all = [...doc.querySelectorAll<HTMLElement>("thead th")];
    expect(all.length, "header cells").to.be.greaterThan(4);
    const row = doc.querySelector("thead tr") as HTMLElement;
    expect(row.getBoundingClientRect().height, "header row height").to.be.closeTo(40, 0.5);
    for (const cell of all) {
      if (cell.getBoundingClientRect().width === 0) continue; // the hover actions' 0 px cell
      const s = css(cell);
      expect(s.backgroundColor, `${cell.dataset.testid ?? "filler"} ground`).to.eq(bg);
      expect(s.borderBottomWidth, "no border line").to.eq("0px");
      expect(s.boxShadow, "the inset line").to.eq(`${line} 0px -1px 0px 0px inset`);
    }
    const headers = viewHeaders(doc);
    for (const h of headers) {
      const s = css(h);
      expect(s.fontSize, "header text").to.eq("12px");
      expect(s.fontWeight, "header weight").to.eq("600");
      expect(s.color, "header colour").to.eq(colourOf(doc, "var(--muted-foreground)", wrapper));
      const label = h.querySelector("button, div") as HTMLElement;
      expect(css(label).paddingLeft, "header padding").to.eq("16px");
      expect(css(label).paddingRight).to.eq("16px");
    }
    const cell = doc.querySelector('[data-testid="row"] td.udc-cell') as HTMLElement;
    expect(css(cell).paddingLeft, "cell padding").to.eq("16px");
    expect(css(cell).paddingRight).to.eq("16px");

    // Dividers: every view column but the last; on a resizable column it is the handle's line.
    const divided = headers.filter((h) => h.hasAttribute("data-divider"));
    expect(divided.length, "dividers").to.eq(headers.length - 1);
    expect(headers[headers.length - 1]?.hasAttribute("data-divider"), "last column").to.eq(false);
    for (const h of divided) {
      const resize = h.querySelector<HTMLElement>('[role="separator"]');
      const line = resize
        ? css(resize, "::after")
        : css(h.querySelector(".udc-col-divider") as Element);
      expect(line.width, "divider width").to.eq("1px");
      expect(line.height, "divider height").to.eq("16px");
      expect(line.opacity, "divider opacity").to.eq("1");
      expect(line.backgroundColor, "divider colour").to.eq(colourOf(doc, "var(--input)", wrapper));
      const r = (
        resize ?? (h.querySelector(".udc-col-divider") as Element)
      ).getBoundingClientRect();
      expect(r.right, "at the right edge").to.be.closeTo(h.getBoundingClientRect().right, 0.5);
    }
  });
}

/** The header of 0.15.0: 36 px, 500, `--muted`, a 1 px `--border` border, 12 px padding. */
function assertToday() {
  cy.document().should((doc) => {
    const row = doc.querySelector("thead tr") as HTMLElement;
    expect(row.getBoundingClientRect().height, "header row height").to.be.closeTo(36, 0.5);
    const muted = colourOf(doc, "var(--muted)");
    const border = colourOf(doc, "var(--border)");
    for (const cell of doc.querySelectorAll<HTMLElement>("thead th")) {
      if (cell.getBoundingClientRect().width === 0) continue;
      const s = css(cell);
      expect(s.backgroundColor, `${cell.dataset.testid ?? "filler"} ground`).to.eq(muted);
      expect(s.borderBottomWidth).to.eq("1px");
      expect(s.borderBottomColor).to.eq(border);
      expect(s.boxShadow).to.eq("none");
    }
    for (const h of viewHeaders(doc)) {
      expect(css(h).fontWeight, "header weight").to.eq("500");
      expect(css(h).fontSize).to.eq("12px");
      expect(css(h).color).to.eq(colourOf(doc, "var(--muted-foreground)"));
      expect(css(h.querySelector("button, div") as Element).paddingLeft).to.eq("12px");
      expect(h.hasAttribute("data-divider")).to.eq(false);
      const resize = h.querySelector('[role="separator"]');
      if (resize) expect(css(resize, "::after").opacity, "handle line at rest").to.eq("0");
      const icon = h.querySelector('[data-testid^="sort-icon-"]');
      if (icon && !h.hasAttribute("aria-sort")) expect(css(icon).opacity).to.eq("0");
    }
    const cell = doc.querySelector('[data-testid="row"] td.udc-cell') as HTMLElement;
    expect(css(cell).paddingLeft, "cell padding").to.eq("12px");
  });
}

const designGround = (doc: Document, wrapper: Element) =>
  colourOf(doc, "oklch(0.976 0.0025 256)", wrapper);
const darkGround = (doc: Document, wrapper: Element) =>
  colourOf(doc, "var(--udc-table-header-bg)", wrapper);

describe("the table header's tokens and options (J3)", () => {
  before(() => cy.reseed());
  afterEach(() => {
    if (held) mouse("mouseReleased", 0, 0);
    // The real pointer stays where a test left it: off the table, or the next test's header is
    // hovered (its ↕ at 0.6, a handle's line primary).
    mouse("mouseMoved", 1, 1);
  });

  it("is linked from the examples page", () => {
    cy.visit("/examples");
    cy.get('[data-testid="examples-link-header-companies"]').click();
    cy.location("pathname").should("eq", "/header/companies");
    cy.get('[data-testid="udc-table"]', { timeout: 15_000 }).should("be.visible");
  });

  it("with the tokens: the design's header, cells and dividers, light and dark; rows unchanged", () => {
    open("/udc/companies");
    cy.get('[data-testid="row"]')
      .first()
      .then(($r) => {
        const before = ($r[0] as HTMLElement).getBoundingClientRect().height;
        open("/header/companies");
        cy.get('[data-testid="row"]')
          .first()
          .should(($n) =>
            expect(($n[0] as HTMLElement).getBoundingClientRect().height, "body row").to.eq(before),
          );
      });
    // Pinned columns (pib, name), the schema-edit `+` and the filler are header cells too.
    th("name").should("have.css", "position", "sticky");
    cy.get('[data-testid="col-add-end"]').should("exist");
    assertDesign(designGround);
    // The schema-edit menu's fade wears the header ground.
    cy.document().should((doc) => {
      const menu = doc.querySelector('[data-testid="col-menu-city"]') as Element;
      expect(css(menu).backgroundColor, "menu ground").to.eq(
        css(doc.querySelector('[data-testid="th-city"]') as Element).backgroundColor,
      );
      expect(css(menu).boxShadow, "menu fade").to.contain(css(menu).backgroundColor);
    });
    toDark();
    assertDesign(darkGround);
    cy.document().should((doc) => {
      const wrapper = doc.querySelector('[data-testid="table-header-design"]') as Element;
      expect(darkGround(doc, wrapper)).not.to.eq(colourOf(doc, "var(--muted)"));
    });
  });

  it("the ↕ shows at rest at 0.4, the sorted column's arrow in --link, aria-sort as before", () => {
    open("/header/companies");
    cy.get('[data-testid="sort-icon-city"]').should(($i) => {
      expect(css($i[0] as Element).opacity).to.eq("0.4");
      expect(($i[0] as Element).getBoundingClientRect().width, "14 px").to.be.closeTo(14, 0.5);
      expect($i).to.have.attr("aria-hidden", "true");
    });
    th("city").should("not.have.attr", "aria-sort");
    cy.get('[data-testid="sort-city"]').click();
    th("city").should("have.attr", "aria-sort", "ascending");
    cy.document().should((doc) => {
      const wrapper = doc.querySelector('[data-testid="table-header-design"]') as Element;
      const arrow = doc.querySelector('[data-testid="sort-icon-city"]') as Element;
      expect(css(arrow).color, "arrow").to.eq(colourOf(doc, "var(--link)", wrapper));
      expect(css(arrow).opacity).to.eq("1");
      const label = doc.querySelector('[data-testid="sort-city"]') as Element;
      expect(css(label).color, "label").to.eq(colourOf(doc, "var(--foreground)"));
    });
    // The keyboard sorts as before: the header button, Space.
    cy.get('[data-testid="sort-employees"]').focus();
    cy.press(Cypress.Keyboard.Keys.SPACE);
    th("employees").should("have.attr", "aria-sort", "ascending");
  });

  it("the select column takes the ground as well (mail, with selection)", () => {
    open("/header/mail_messages");
    th("select").should("exist");
    cy.document().should((doc) => {
      const wrapper = doc.querySelector('[data-testid="table-header-design"]') as Element;
      const s = css(doc.querySelector('[data-testid="th-select"]') as Element);
      expect(s.backgroundColor).to.eq(designGround(doc, wrapper));
      expect(s.height).to.eq("40px");
      expect(
        (doc.querySelector('[data-testid="th-select"]') as Element).hasAttribute("data-divider"),
      ).to.eq(false);
    });
  });

  it("the sticky header keeps its ground when the rows scroll under it", () => {
    open("/header/companies");
    cy.get('[data-testid="table-scroll"]').scrollTo(0, 400);
    cy.document().should((doc) => {
      const scroll = doc.querySelector('[data-testid="table-scroll"]') as HTMLElement;
      const head = doc.querySelector("thead") as HTMLElement;
      expect(scroll.scrollTop).to.be.greaterThan(100);
      expect(head.getBoundingClientRect().top).to.be.closeTo(scroll.getBoundingClientRect().top, 1);
      const wrapper = doc.querySelector('[data-testid="table-header-design"]') as Element;
      expect(css(doc.querySelector('[data-testid="th-pib"]') as Element).backgroundColor).to.eq(
        designGround(doc, wrapper),
      );
    });
  });

  it("dividers: a plain line on a column without a handle; hover makes the handle's line primary", () => {
    open("/header/boards");
    th("key").find('[role="separator"]').should("not.exist");
    th("key").find(".udc-col-divider").should("exist");
    handle("name")
      .scrollIntoView()
      .then(($h) => {
        const r = ($h[0] as HTMLElement).getBoundingClientRect();
        mouse("mouseMoved", r.left + r.width / 2, r.top + r.height / 2);
      });
    handle("name").should(($h) => {
      const after = css($h[0] as Element, "::after");
      const doc = ($h[0] as Element).ownerDocument;
      expect(after.backgroundColor, "primary").to.eq(colourOf(doc, "var(--primary)"));
      expect(px(after.height), "full height").to.be.closeTo(
        ($h[0] as Element).getBoundingClientRect().height,
        0.5,
      );
      expect(after.width).to.eq("2px");
    });
  });

  it("a drag still resizes the column with dividers on, and the keyboard still does", () => {
    open("/header/boards");
    th("description").should("be.visible");
    th("description")
      .invoke("outerWidth")
      .then((w0) => {
        const start = Number(w0);
        handle("description")
          .scrollIntoView()
          .then(($h) => {
            const r = ($h[0] as HTMLElement).getBoundingClientRect();
            const x = r.left + r.width / 2;
            const y = r.top + r.height / 2;
            mouse("mouseMoved", x, y);
            mouse("mousePressed", x, y);
            mouse("mouseMoved", x + 40, y);
            mouse("mouseMoved", x + 80, y);
            handle("description").should("have.attr", "data-dragging", "true");
            mouse("mouseReleased", x + 80, y);
          });
        th("description").should(($th) =>
          expect(($th[0] as HTMLElement).getBoundingClientRect().width).to.be.closeTo(
            start + 80,
            2,
          ),
        );
        th("description").should("have.attr", "data-resized", "true");
        handle("description").dblclick();
        th("description").should("not.have.attr", "data-resized");
        handle("description").focus();
        cy.press(Cypress.Keyboard.Keys.RIGHT);
        th("description").should(($th) =>
          expect(($th[0] as HTMLElement).getBoundingClientRect().width).to.be.closeTo(
            start + 16,
            1,
          ),
        );
        handle("description").dblclick();
      });
  });

  it("without the tokens and options: the header of 0.15.0, light and dark", () => {
    open("/udc/companies");
    assertToday();
    toDark();
    assertToday();
  });
});

export {};
