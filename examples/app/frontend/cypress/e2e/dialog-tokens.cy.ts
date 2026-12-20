/*
 * O4 (TCK3YK7KTE): the kit's Dialog, fields, Button `lg` and Label through the `--udc-dialog-*`,
 * `--udc-field-*`, `--udc-button-font-size` and `--udc-label-*` tokens, on `/ui-kit`'s "New user"
 * dialog (src/uiKit.tsx, `.design-dialog` in index.css). Without the tokens the dialog measures
 * as in 0.22.0 (and so does the schema editor's field form); with the design's values it
 * measures as the design's dialog.css / input.css.
 */

// A module: its helpers are its own, not globals shared with the other specs.
export {};

const PANEL = '[data-testid="new-user-dialog"]';
const rect = (el: Element) => el.getBoundingClientRect();
const css = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop);
const part = (p: HTMLElement, name: string) =>
  p.querySelector(`[data-part="${name}"]`) as HTMLElement;
const px = (el: Element, prop: string) => Number.parseFloat(css(el, prop));

function open(look: "kit" | "design") {
  cy.viewport(1280, 900);
  cy.visit("/ui-kit");
  cy.get('[data-testid="new-user-section"]').scrollIntoView();
  cy.get(`[data-testid="new-user-open-${look}"]`).click();
  cy.get(PANEL).should("have.attr", "data-look", look);
  // The open animation (140 ms) scales the panel: measure after it.
  cy.get(PANEL).should(($p) => expect(($p[0] as HTMLElement).getAnimations()).to.have.length(0));
}

/** The panel and its parts, once the panel stands still. */
function measure(fn: (p: HTMLElement) => void) {
  cy.get(PANEL).should(($p) => fn($p[0] as HTMLElement));
}

/** The computed colour of `value` (a var() of the page), through a probe element. */
function colourOf(value: string): Cypress.Chainable<string> {
  return cy.document().then((doc) => {
    const probe = doc.createElement("span");
    probe.style.color = value;
    doc.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
}

describe("the New user dialog without tokens: the kit as in 0.22.0", () => {
  beforeEach(() => open("kit"));

  it("the panel, header, title, description, close, body and footer", () => {
    measure((p) => {
      const r = rect(p);
      expect(r.width, "width: max-w-md").to.eq(448);
      expect(css(p, "border-radius")).to.eq("12px");
      expect(css(p, "box-shadow")).to.contain("oklab(0 0 0 / 0.15) 0px 25px 50px -12px");
      const head = part(p, "dialog-header");
      expect(
        ["padding-top", "padding-right", "padding-bottom", "padding-left"].map((k) => css(head, k)),
      ).to.deep.eq(["16px", "20px", "12px", "20px"]);
      const title = part(p, "dialog-title");
      expect([css(title, "font-size"), css(title, "font-weight")]).to.deep.eq(["15px", "600"]);
      expect(css(part(p, "dialog-description"), "font-size")).to.eq("13px");
      // The close icon: 20 px under the top, 18 px from the end, inside the 1 px border.
      const icon = rect(part(p, "dialog-close").querySelector("svg") as SVGElement);
      expect(icon.width).to.eq(16);
      expect(icon.top - r.top - 1).to.eq(20);
      expect(r.right - 1 - icon.right).to.eq(18);
      const body = part(p, "dialog-body");
      expect([css(body, "padding-left"), css(body, "padding-bottom")]).to.deep.eq(["20px", "16px"]);
      const foot = part(p, "dialog-footer");
      expect(css(foot, "border-top")).to.match(/^1px solid /);
      expect(css(foot, "background-color")).to.match(/^oklab\(.* \/ 0\.5\)$/);
      expect(
        ["padding-top", "padding-right", "padding-bottom"].map((k) => css(foot, k)),
      ).to.deep.eq(["12px", "20px", "12px"]);
      expect(css(foot, "border-bottom-left-radius")).to.eq("12px");
    });
    cy.get('[data-part="dialog-overlay"]').should(
      "have.css",
      "background-color",
      "oklab(0 0 0 / 0.35)",
    );
  });

  it("the fields 32 px / 13 px, the lg buttons 36 px / 13 px, the labels 12 / 500", () => {
    measure((p) => {
      for (const id of ["new-user-name", "new-user-role"]) {
        const f = p.querySelector(`[data-testid="${id}"]`) as HTMLElement;
        expect(rect(f).height, id).to.eq(32);
        expect(css(f, "font-size")).to.eq("13px");
        expect(css(f, "border-radius")).to.eq("6px");
        expect(css(f, "padding-left")).to.eq("10px");
        expect(css(f, "padding-top")).to.eq("0px");
        expect(css(f, "box-shadow")).to.contain("rgba(0, 0, 0, 0.05) 0px 1px 2px 0px");
      }
      const submit = p.querySelector('[data-testid="new-user-submit"]') as HTMLElement;
      expect(rect(submit).height).to.eq(36);
      expect([css(submit, "font-size"), css(submit, "font-weight")]).to.deep.eq(["13px", "500"]);
      expect([css(submit, "padding-top"), css(submit, "padding-left")]).to.deep.eq(["8px", "16px"]);
      const label = part(p, "label");
      expect([css(label, "font-size"), css(label, "font-weight")]).to.deep.eq(["12px", "500"]);
    });
  });
});

describe("the New user dialog with the design's tokens", () => {
  beforeEach(() => open("design"));

  it("512 px, radius 10, padding 24, gap 16, --shadow-lg, the scrim at 45%", () => {
    measure((p) => {
      const r = rect(p);
      expect(r.width, "width").to.eq(512);
      expect(css(p, "border-radius")).to.eq("10px");
      expect(css(p, "box-shadow")).to.eq(
        "rgba(0, 0, 0, 0.1) 0px 10px 15px -3px, rgba(0, 0, 0, 0.1) 0px 4px 6px -4px",
      );
      const head = part(p, "dialog-header");
      const title = part(p, "dialog-title");
      const body = part(p, "dialog-body");
      const foot = part(p, "dialog-footer");
      // Padding 24 inside the 1 px border: above the title, at its start, under the footer.
      expect(rect(title).top - r.top - 1, "top").to.eq(24);
      expect(rect(title).left - r.left - 1, "start").to.eq(24);
      const name = p.querySelector('[data-testid="new-user-name"]') as HTMLElement;
      expect(rect(name).left - r.left - 1, "the fields' start").to.eq(24);
      const submit = p.querySelector('[data-testid="new-user-submit"]') as HTMLElement;
      expect(r.right - 1 - rect(submit).right, "the buttons' end").to.eq(24);
      expect(r.bottom - 1 - rect(submit).bottom, "under the footer").to.eq(24);
      // Gap 16: between header and body, body and footer.
      expect(
        rect(body).top - rect(head).bottom + px(head, "padding-bottom"),
        "under the header",
      ).to.eq(16);
      expect(
        rect(submit).top - (rect(body).bottom - px(body, "padding-bottom")),
        "above the footer",
      ).to.eq(16);
      // A plain footer.
      expect(css(foot, "background-color")).to.eq("rgba(0, 0, 0, 0)");
      expect(css(foot, "border-top-width")).to.eq("0px");
    });
    cy.get('[data-part="dialog-overlay"]').should(
      "have.css",
      "background-color",
      "rgba(0, 0, 0, 0.45)",
    );
  });

  it("title 18 / 600, a 12 px muted description, the close icon 17 px from the corner", () => {
    colourOf("var(--muted-foreground)").then((muted) =>
      measure((p) => {
        const title = part(p, "dialog-title");
        expect([css(title, "font-size"), css(title, "font-weight")]).to.deep.eq(["18px", "600"]);
        const desc = part(p, "dialog-description");
        expect(css(desc, "font-size")).to.eq("12px");
        expect(css(desc, "color")).to.eq(muted);
        const r = rect(p);
        const icon = rect(part(p, "dialog-close").querySelector("svg") as SVGElement);
        expect(icon.width).to.eq(16);
        expect(icon.top - r.top, "from the top").to.eq(17);
        expect(r.right - icon.right, "from the end").to.eq(17);
      }),
    );
  });

  it("the fields 36 px, 12 px, radius 8, #e5e7eb with --shadow-sm, padding 8 / 12; the labels 12 / 500, * red", () => {
    colourOf("var(--sem-danger)").then((danger) =>
      measure((p) => {
        for (const id of ["new-user-name", "new-user-email", "new-user-role"]) {
          const f = p.querySelector(`[data-testid="${id}"]`) as HTMLElement;
          expect(rect(f).height, id).to.eq(36);
          expect(css(f, "font-size"), id).to.eq("12px");
          expect(css(f, "border-radius"), id).to.eq("8px");
          expect(css(f, "border-top-color"), id).to.eq("rgb(229, 231, 235)");
          expect(css(f, "box-shadow"), id).to.contain(
            "rgba(0, 0, 0, 0.1) 0px 1px 3px 0px, rgba(0, 0, 0, 0.1) 0px 1px 2px -1px",
          );
          expect([css(f, "padding-top"), css(f, "padding-left")], id).to.deep.eq(["8px", "12px"]);
        }
        const label = part(p, "label");
        expect([css(label, "font-size"), css(label, "font-weight")]).to.deep.eq(["12px", "500"]);
        expect(css(part(label, "label-required"), "color")).to.eq(danger);
        expect(css(label, "color")).not.to.eq(danger);
      }),
    );
  });

  it("two lg buttons 36 px at 12 / 500, padding 8 / 16; the boolean is the kit's 16 px Checkbox", () => {
    measure((p) => {
      for (const id of ["new-user-cancel", "new-user-submit"]) {
        const b = p.querySelector(`[data-testid="${id}"]`) as HTMLElement;
        expect(rect(b).height, id).to.eq(36);
        expect([css(b, "font-size"), css(b, "font-weight")], id).to.deep.eq(["12px", "500"]);
        expect([css(b, "padding-top"), css(b, "padding-left")], id).to.deep.eq(["8px", "16px"]);
      }
      const box = p.querySelector('[data-testid="new-user-invite"]') as HTMLElement;
      expect(box.tagName).to.eq("BUTTON");
      expect(box).to.have.attr("role", "checkbox");
      expect([rect(box).width, rect(box).height]).to.deep.eq([16, 16]);
    });
  });

  it("fills and saves: the checkbox toggles, the form submits", () => {
    cy.get('[data-testid="new-user-name"]').type("Ada Lovelace");
    cy.get('[data-testid="new-user-email"]').type("ada@example.com");
    cy.get('[data-testid="new-user-role"]').select("Admin");
    cy.get('[data-testid="new-user-invite"]').should("have.attr", "data-state", "checked").click();
    cy.get('[data-testid="new-user-invite"]').should("have.attr", "data-state", "unchecked");
    cy.get('[data-testid="new-user-submit"]').click();
    cy.get(PANEL).should("not.exist");
    cy.get('[data-testid="new-user-state"]').should(
      "have.text",
      "Ada Lovelace <ada@example.com> Admin",
    );
  });
});

describe("screenshots", () => {
  for (const look of ["kit", "design"] as const) {
    it(`the ${look} look`, () => {
      open(look);
      cy.wait(200);
      cy.screenshot(`new-user-${look}`, { capture: "viewport" });
    });
  }
});

describe("the schema editor's field form without tokens: as in 0.22.0", () => {
  beforeEach(() => cy.reseed());

  it("448 px, its header, body, footer, fields and labels measure as before", () => {
    cy.viewport(1280, 900);
    cy.openCompanies();
    cy.get('[data-testid="col-menu-name"]').click();
    cy.get('[data-testid="col-menu-add-after"]').click();
    cy.get('[data-testid="field-form"]').should(($p) => {
      const p = $p[0] as HTMLElement;
      const r = rect(p);
      // The values of 0.22.0, measured on its build (TCK3YK7KTE's baseline).
      expect([r.width, r.height]).to.deep.eq([448, 497]);
      const at = (el: Element) => {
        const e = rect(el);
        return [e.left - r.left, e.top - r.top, e.width, e.height];
      };
      expect(at(part(p, "dialog-header"))).to.deep.eq([1, 1, 446, 74]);
      expect(at(part(p, "dialog-title"))).to.deep.eq([21, 17, 376, 22.5]);
      expect(at(part(p, "dialog-description"))).to.deep.eq([21, 43.5, 376, 19.5]);
      expect(at(part(p, "dialog-close"))).to.deep.eq([409, 17, 24, 24]);
      expect(at(part(p, "dialog-body"))).to.deep.eq([1, 75, 446, 364]);
      expect(at(part(p, "dialog-footer"))).to.deep.eq([1, 439, 446, 57]);
      expect(at(part(p, "label"))).to.deep.eq([21, 75, 197, 16]);
      expect(at(p.querySelector('[data-testid="field-name"]') as Element)).to.deep.eq([
        21, 97, 197, 32,
      ]);
      expect(at(p.querySelector('[data-testid="field-type"]') as Element)).to.deep.eq([
        230, 97, 197, 32,
      ]);
      const label = part(p, "label");
      expect([css(label, "font-size"), css(label, "font-weight")]).to.deep.eq(["12px", "500"]);
    });
  });
});
