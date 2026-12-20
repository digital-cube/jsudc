/*
 * P2 / P3 / P12 (TCK9T9HH2F): the kit's Dialog and Sheet on a phone and the tokens of their
 * parts, on `/ui-kit`'s "New user" dialog (src/uiKit.tsx, `.design-dialog` in index.css) and the
 * part panel. `--udc-dialog-inset` and the radius at 0px in a media query give a 390 px phone the
 * whole width with square corners; `DialogFooter stack="narrow"` stacks the buttons there, the
 * primary on top; `--udc-dialog-title-line-height` / `--udc-dialog-header-gap` set the title's
 * line and the room under it; `--udc-sheet-width-narrow`, the sheet header's and body's tokens
 * and the shared `--udc-close-*` tokens. With no token set every measure is 0.23.0's.
 */

// A module: its helpers are its own, not globals shared with the other specs.
export {};

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
/** A DevTools protocol command, sent when the queue reaches it (not when the test is read). */
const cdp = (command: string, params: Record<string, unknown>) =>
  cy.wrap(null, { log: false }).then(() =>
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
  );

const DIALOG = '[data-testid="new-user-dialog"]';
const SHEET = '[data-testid="sheet-part"]';
const rect = (el: Element) => el.getBoundingClientRect();
const css = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop);
const px = (el: Element, prop: string) => Number.parseFloat(css(el, prop));
const part = (p: HTMLElement, name: string) =>
  p.querySelector(`[data-part="${name}"]`) as HTMLElement;
const byId = (p: HTMLElement, id: string) =>
  p.querySelector(`[data-testid="${id}"]`) as HTMLElement;
const first = ($el: JQuery<HTMLElement>): HTMLElement => $el[0] as HTMLElement;

/** A stylesheet of the host's, added to the page (e.g. a `@media` rule on `:root`). */
function hostCss(text: string) {
  cy.document().then((d) => {
    const s = d.createElement("style");
    s.textContent = text;
    d.head.append(s);
  });
}

/** Tokens on `<html>`, as a host's `:root` rule. */
function rootTokens(tokens: Record<string, string>) {
  cy.document().then((d) => {
    for (const [k, v] of Object.entries(tokens)) d.documentElement.style.setProperty(k, v);
  });
}

function visit(width: number, height: number, section: string) {
  cy.viewport(width, height);
  cy.visit("/ui-kit");
  cy.get('[data-testid="ui-kit-page"]').should("be.visible");
  cy.get(`[data-testid="${section}"]`).scrollIntoView();
}

function openDialog(look: "kit" | "design") {
  cy.get(`[data-testid="new-user-open-${look}"]`).click();
  cy.get(DIALOG).should("have.attr", "data-look", look);
  // The open animation (140 ms) scales the panel: measure after it.
  cy.get(DIALOG).should(($p) => expect(first($p).getAnimations()).to.have.length(0));
}

/** The panel once it stands still. */
const dialog = (fn: (p: HTMLElement) => void) => cy.get(DIALOG).should(($p) => fn(first($p)));

/** Open the part's panel and wait until it has slid in. */
function openSheet() {
  cy.get('[data-testid="sheet-open-p4711"]').click();
  cy.get(SHEET).should(($p) => {
    expect(rect(first($p)).right).to.be.closeTo(390, 0.5);
    expect(getComputedStyle(first($p)).transform).to.eq("none");
  });
}
const sheet = (fn: (p: HTMLElement) => void) => cy.get(SHEET).should(($p) => fn(first($p)));

/** The real pointer over an element of the app (CSS :hover needs it; `trigger` does not move it). */
function hover(selector: string) {
  cy.get(selector).then(($el) => {
    const r = rect(first($el));
    const frame = window.top?.document.querySelector("iframe.aut-iframe") as HTMLIFrameElement;
    expect(frame, "the app's frame").to.exist;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    cdp("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: f.left + (r.left + r.width / 2) * scale,
      y: f.top + (r.top + r.height / 2) * scale,
      button: "none",
      buttons: 0,
      pointerType: "mouse",
    });
  });
}

/** The vivex design's sheet, as a host would write it on :root. */
const SHEET_DESIGN = {
  "--udc-sheet-width-narrow": "75%",
  "--udc-sheet-header-padding": "24px 24px 16px",
  "--udc-sheet-header-border": "none",
  "--udc-sheet-body-padding": "0 24px 24px",
  "--udc-sheet-title-size": "18px",
  "--udc-sheet-title-line-height": "1",
  "--udc-sheet-close-inset": "16px",
  "--udc-close-size": "16px",
  "--udc-close-padding": "0px",
  "--udc-close-opacity": "0.7",
  "--udc-close-hover-bg": "transparent",
};

describe("Dialog at 390 × 844 with no token set: 0.23.0", () => {
  beforeEach(() => {
    visit(390, 844, "new-user-section");
    openDialog("kit");
  });

  it("358 px with 16 px margins, 12 px corners, the footer one row, title 22.5 px line, 4 px to the description", () => {
    dialog((p) => {
      const r = rect(p);
      expect(r.width, "width").to.eq(358);
      expect(r.left, "margin").to.eq(16);
      expect(css(p, "border-radius")).to.eq("12px");
      const cancel = byId(p, "new-user-cancel");
      const submit = byId(p, "new-user-submit");
      expect(rect(cancel).top, "one row").to.eq(rect(submit).top);
      expect(rect(cancel).right).to.be.lessThan(rect(submit).left);
      const foot = part(p, "dialog-footer");
      expect(foot).not.to.have.attr("data-stack");
      const title = part(p, "dialog-title");
      expect(rect(title).height, "title's line").to.eq(22.5);
      expect(rect(part(p, "dialog-description")).top - rect(title).bottom, "gap").to.eq(4);
      // The × as before: 24 px, its 16 px icon, at full opacity.
      const close = part(p, "dialog-close");
      expect([rect(close).width, rect(close).height]).to.deep.eq([24, 24]);
      expect(rect(close.querySelector("svg") as SVGElement).width).to.eq(16);
      expect(css(close, "opacity")).to.eq("1");
    });
  });
});

describe("Dialog: --udc-dialog-inset and --udc-dialog-radius at 0px in a media query", () => {
  const PHONE =
    "@media (max-width: 40rem) { :root { --udc-dialog-inset: 0px; --udc-dialog-radius: 0px; } }";

  it("at 390 × 844 the panel is 390 px wide with square corners", () => {
    visit(390, 844, "new-user-section");
    hostCss(PHONE);
    openDialog("kit");
    dialog((p) => {
      const r = rect(p);
      expect([r.left, r.width]).to.deep.eq([0, 390]);
      expect(css(p, "border-radius")).to.eq("0px");
      expect(css(part(p, "dialog-footer"), "border-bottom-left-radius")).to.eq("0px");
    });
  });

  it("at 1280 the same rule leaves 0.23.0's 448 px and 12 px", () => {
    visit(1280, 900, "new-user-section");
    hostCss(PHONE);
    openDialog("kit");
    dialog((p) => {
      expect(rect(p).width).to.eq(448);
      expect(css(p, "border-radius")).to.eq("12px");
    });
  });
});

describe("Dialog: the design on a phone (.design-dialog)", () => {
  beforeEach(() => {
    visit(390, 844, "new-user-section");
    openDialog("design");
  });

  it("the screen's whole width, square corners (the rule on the panel's own class)", () => {
    dialog((p) => {
      const r = rect(p);
      expect([r.left, r.width]).to.deep.eq([0, 390]);
      expect(css(p, "border-radius")).to.eq("0px");
    });
  });

  it("the footer stacked: the primary on top, each button the footer's width", () => {
    dialog((p) => {
      const foot = part(p, "dialog-footer");
      expect(foot).to.have.attr("data-stack", "narrow");
      const cancel = rect(byId(p, "new-user-cancel"));
      const submit = rect(byId(p, "new-user-submit"));
      expect(submit.bottom, "the primary on top").to.be.at.most(cancel.top);
      expect(cancel.top - submit.bottom, "8 px apart").to.eq(8);
      const inner = rect(foot).width - px(foot, "padding-left") - px(foot, "padding-right");
      expect(submit.width, "the primary's width").to.eq(inner);
      expect(cancel.width, "Cancel's width").to.eq(inner);
      expect(submit.left).to.eq(cancel.left);
    });
  });

  it("the title on an 18 px line, the description 6 px under it", () => {
    dialog((p) => {
      const title = part(p, "dialog-title");
      expect(css(title, "font-size")).to.eq("18px");
      expect(css(title, "line-height")).to.eq("18px");
      expect(rect(title).height).to.eq(18);
      expect(rect(part(p, "dialog-description")).top - rect(title).bottom).to.eq(6);
    });
  });

  it("the look: one screenshot at 390 px", () => {
    cy.screenshot("dialog-design-390", { capture: "viewport", overwrite: true });
  });
});

describe("Dialog: the design at 1280 keeps one row (stack narrow)", () => {
  it("512 px, 10 px corners, the buttons side by side", () => {
    visit(1280, 900, "new-user-section");
    openDialog("design");
    dialog((p) => {
      expect(rect(p).width).to.eq(512);
      expect(css(p, "border-radius")).to.eq("10px");
      const cancel = rect(byId(p, "new-user-cancel"));
      const submit = rect(byId(p, "new-user-submit"));
      expect(cancel.top).to.eq(submit.top);
      expect(cancel.right).to.be.lessThan(submit.left);
    });
  });
});

describe("Sheet at 390 × 844 with no token set: 0.23.0", () => {
  beforeEach(() => {
    visit(390, 844, "sheet-section");
    openSheet();
  });

  it("the whole width, the header's line and insets, the body's, the title 15 px, the × 24 px 14 px from the corner", () => {
    sheet((p) => {
      const r = rect(p);
      expect(r.width).to.eq(390);
      const head = part(p, "sheet-header");
      expect(css(head, "border-bottom-width")).to.eq("1px");
      expect(css(head, "border-bottom-style")).to.eq("solid");
      expect(
        ["padding-top", "padding-right", "padding-bottom", "padding-left"].map((k) => css(head, k)),
      ).to.deep.eq(["16px", "48px", "16px", "20px"]);
      const body = part(p, "sheet-body");
      expect(
        ["padding-top", "padding-right", "padding-bottom", "padding-left"].map((k) => css(body, k)),
      ).to.deep.eq(["16px", "20px", "16px", "20px"]);
      const title = part(p, "sheet-title");
      expect(css(title, "font-size")).to.eq("15px");
      expect(rect(title).height).to.eq(22.5);
      expect(rect(part(p, "sheet-description")).top - rect(title).bottom).to.eq(4);
      const close = part(p, "sheet-close");
      const c = rect(close);
      expect([c.width, c.height]).to.deep.eq([24, 24]);
      expect([c.top - r.top, r.right - c.right]).to.deep.eq([14, 14]);
      expect(rect(close.querySelector("svg") as SVGElement).width).to.eq(16);
      expect(css(close, "opacity")).to.eq("1");
    });
  });
});

describe("Sheet at 390 × 844 with the design's tokens", () => {
  beforeEach(() => visit(390, 844, "sheet-section"));

  it("--udc-sheet-width alone keeps the whole width on a phone; -narrow: 75% makes it 75%", () => {
    rootTokens({ "--udc-sheet-width": "30rem" });
    openSheet();
    sheet((p) => expect(rect(p).width).to.eq(390));
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get(SHEET).should("not.exist");
    rootTokens({ "--udc-sheet-width-narrow": "75%" });
    openSheet();
    sheet((p) => {
      const r = rect(p);
      expect(r.width).to.eq(292.5);
      expect(r.left).to.eq(97.5);
    });
  });

  it("the header: no line, 24 px insets, the title 18 px on an 18 px line, 16 px to the body", () => {
    rootTokens(SHEET_DESIGN);
    openSheet();
    sheet((p) => {
      const r = rect(p);
      const head = part(p, "sheet-header");
      expect(css(head, "border-bottom-style")).to.eq("none");
      expect(css(head, "border-bottom-width")).to.eq("0px");
      const title = part(p, "sheet-title");
      expect(css(title, "font-size")).to.eq("18px");
      expect(rect(title).height, "the title's line").to.eq(18);
      // 24 px from the top, from the start (inside the 1 px inner edge) and to the end.
      expect(rect(title).top - r.top, "top").to.eq(24);
      expect(rect(title).left - r.left - 1, "start").to.eq(24);
      expect(px(head, "padding-right"), "end").to.eq(24);
      const body = part(p, "sheet-body");
      const label = body.firstElementChild as HTMLElement;
      expect(rect(label).top - rect(part(p, "sheet-description")).bottom, "header to body").to.eq(
        16,
      );
      expect(rect(label).left - r.left - 1, "the body's start").to.eq(24);
    });
  });

  it("the ×: a bare 16 px icon 16 px from the corner at 70 %, 100 % on hover", () => {
    rootTokens(SHEET_DESIGN);
    openSheet();
    sheet((p) => {
      const r = rect(p);
      const close = part(p, "sheet-close");
      const c = rect(close);
      expect([c.width, c.height], "the button is the icon").to.deep.eq([16, 16]);
      const icon = rect(close.querySelector("svg") as SVGElement);
      expect([icon.width, icon.top - r.top, r.right - icon.right]).to.deep.eq([16, 16, 16]);
      expect(css(close, "opacity")).to.eq("0.7");
    });
    hover(`${SHEET} [data-part="sheet-close"]`);
    cy.get(`${SHEET} [data-part="sheet-close"]`).should(($c) => {
      expect(css(first($c), "opacity")).to.eq("1");
      // No ground behind it on hover.
      expect(css(first($c), "background-color")).to.eq("rgba(0, 0, 0, 0)");
    });
  });

  it("the look: one screenshot at 390 px", () => {
    rootTokens(SHEET_DESIGN);
    openSheet();
    cy.screenshot("sheet-design-390", { capture: "viewport", overwrite: true });
  });
});
