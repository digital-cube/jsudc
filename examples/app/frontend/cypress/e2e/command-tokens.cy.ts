/*
 * M11 (TCKD5T5WNY): `Command` from `@jsudc/react/ui` on `/ui-kit` (src/uiKit.tsx).
 *
 * "Command: several ticks" is the default: with no token set it measures 0.20.0's utilities
 * (h-8 items, p-1 list, px-2.5 search row, py-1 groups, no gutter, the thin bar, the mark first).
 * "Command: the CRM look" is the Vivex CRM design through the tokens only (`.crm-command` in
 * index.css): a 14 px search row, groups inset 6 px, 32 px items, a stable gutter on a mouse; the
 * check mark at the row's end, Home / End left to the text (not prevented, so the caret moves;
 * Ctrl+Home / Ctrl+End move the list), and the status line under the items.
 */

// A module: its helpers are its own, not globals shared with the other specs.
export {};

/**
 * Whether the app lets the browser act on `key` in the search row: a real keydown on the input,
 * through React's handler, and whether it came back prevented. (CDP key events in the headless
 * runner reach the page but run no editing command, so the caret itself is moved by
 * `cy.type("{home}")`, which moves it only when the keydown was not prevented.)
 */
function prevented(selector: string, key: "Home" | "End", ctrlKey = false) {
  return cy.get(selector).then(($i) => {
    const e = new KeyboardEvent("keydown", { key, ctrlKey, bubbles: true, cancelable: true });
    first($i).dispatchEvent(e);
    return e.defaultPrevented;
  });
}

const DEF = '[data-testid="cmd-section"]';
const CRM = '[data-testid="crm-cmd"]';
const CRM_INPUT = '[data-testid="crm-cmd-input"]';
const CRM_LIST = '[data-testid="crm-cmd-list"]';
const STATUS = '[data-testid="crm-cmd-status"]';

/** The first element of a jQuery set (there is always one where this is used). */
const first = ($el: JQuery<HTMLElement>, i = 0): HTMLElement => $el[i] as HTMLElement;
const css = (el: Element) => getComputedStyle(el);
const rect = (el: Element) => el.getBoundingClientRect();

/** The text of the option the search row points at. */
function activeText() {
  return cy.get(CRM_INPUT).then(($i) => {
    const id = $i.attr("aria-activedescendant");
    return id ? (first($i).ownerDocument.getElementById(id)?.textContent ?? null) : null;
  });
}

function open() {
  cy.viewport(1200, 900);
  cy.visit("/ui-kit");
  cy.get('[data-testid="ui-kit-page"]').should("be.visible");
  cy.get(STATUS).should("have.text", "The first 20 of 140");
}

describe("Command M11: the default is 0.20.0's", () => {
  beforeEach(open);

  it("measures: 32 px items, 4 px list, 10 px search row, 4 px 0 groups, no gutter, thin bar", () => {
    cy.get(`${DEF} [data-slot="command"]`).should("have.attr", "data-check-position", "start");
    cy.get(`${DEF} [data-slot="command-input"]`).should(($r) => {
      expect(css(first($r)).paddingLeft).to.eq("10px");
      expect(css(first($r)).paddingRight).to.eq("10px");
    });
    cy.get('[data-testid="cmd-list"]').should(($l) => {
      const s = css(first($l));
      expect(s.paddingTop, "list padding").to.eq("4px");
      expect(s.paddingLeft).to.eq("4px");
      expect(s.scrollbarGutter).to.eq("auto");
      expect(s.scrollbarWidth).to.eq("thin");
    });
    cy.get('[data-testid="cmd-list"] [role="group"]').should(($g) => {
      // The first group keeps no top padding.
      expect(css(first($g)).paddingTop).to.eq("0px");
      expect(css(first($g, 1)).paddingTop).to.eq("4px");
      expect(css(first($g, 1)).paddingBottom).to.eq("4px");
      expect(css(first($g, 1)).paddingLeft).to.eq("0px");
    });
    cy.get('[data-testid="cmd-item-Apple"]').should(($o) => {
      expect(rect(first($o)).height).to.eq(32);
      // The mark before the label.
      const mark = first($o).querySelector('[data-part="command-check"]') as Element;
      expect(rect(mark).left - rect(first($o)).left).to.eq(8);
    });
  });
});

describe("Command M11: the CRM look through the tokens", () => {
  beforeEach(open);

  it("measures the design: 14 px search row, 4 px 0 4 px 6 px groups, 32 px items, a stable gutter", () => {
    cy.get(`${CRM} [data-slot="command-input"]`).should(($r) => {
      expect(css(first($r)).paddingLeft).to.eq("14px");
      expect(css(first($r)).paddingRight).to.eq("14px");
    });
    cy.get(CRM_LIST).should(($l) => {
      const s = css(first($l));
      expect(s.padding).to.eq("4px");
      expect(s.scrollbarGutter).to.eq("stable");
      expect(s.scrollbarWidth).to.eq("thin");
    });
    cy.get(`${CRM_LIST} [role="group"]`).should(($g) => {
      expect(css(first($g, 1)).padding).to.eq("4px 0px 4px 6px");
      expect(css(first($g)).paddingTop).to.eq("0px");
      expect(css(first($g)).paddingLeft).to.eq("6px");
    });
    cy.get('[data-testid="crm-cmd-item-c2"]').should(($o) => {
      expect(rect(first($o)).height).to.eq(32);
    });
    // The gutter: the bar's room, kept whether the list scrolls or not.
    cy.get(CRM_LIST).then(($l) => {
      const l = first($l) as HTMLElement;
      const scrolling = l.offsetWidth - l.clientWidth;
      expect(l.scrollHeight, "20 items overflow the list").to.be.greaterThan(l.clientHeight);
      expect(scrolling, "the gutter while it scrolls").to.be.greaterThan(0);
      cy.get(CRM_INPUT).type("Hooli Labs 5");
      cy.get(STATUS).should("have.text", "1 found");
      cy.get(`${CRM_LIST} [role="option"]`).should("have.length", 1);
      cy.get(CRM_LIST).should(($n) => {
        const n = first($n) as HTMLElement;
        expect(n.scrollHeight, "one item does not overflow").to.eq(n.clientHeight);
        expect(n.offsetWidth - n.clientWidth, "the same gutter, kept").to.eq(scrolling);
      });
      cy.get('[data-testid="cmd-list"]').then(($d) => {
        const d = first($d) as HTMLElement;
        cy.writeFile("cypress/screenshots/command-measures.json", {
          crmGutterPx: scrolling,
          defaultListOverflows: d.scrollHeight > d.clientHeight,
          defaultGutterPx: d.offsetWidth - d.clientWidth,
        });
      });
    });
  });

  it("a token set later wins: --udc-command-item-height 40px", () => {
    cy.document().then((doc) => {
      const style = doc.createElement("style");
      style.textContent = ".crm-command { --udc-command-item-height: 40px; }";
      doc.head.appendChild(style);
    });
    cy.get('[data-testid="crm-cmd-item-c2"]').should(($o) => {
      expect(rect(first($o)).height).to.eq(40);
    });
    // The default list is not under .crm-command.
    cy.get('[data-testid="cmd-item-Apple"]').should(($o) => {
      expect(rect(first($o)).height).to.eq(32);
    });
  });

  it("the check mark at the row's end; an unchosen item keeps its box, the labels line up", () => {
    cy.get(CRM).should("have.attr", "data-check-position", "end");
    cy.get('[data-testid="crm-cmd-state"]').should("have.text", "c3");
    cy.get('[data-testid="crm-cmd-item-c3"]').should(($o) => {
      const o = first($o);
      const mark = o.querySelector('[data-part="command-check"]') as Element;
      expect(css(mark).visibility).to.eq("visible");
      // px-2: the mark's right edge 8 px inside the row's.
      expect(Math.round(rect(o).right - rect(mark).right)).to.eq(8);
      expect(o.lastElementChild).to.eq(mark);
    });
    cy.get('[data-testid="crm-cmd-item-c4"]').should(($o) => {
      const o = first($o);
      const mark = o.querySelector('[data-part="command-check"]') as Element;
      expect(css(mark).visibility).to.eq("hidden");
      expect(rect(mark).width).to.eq(16);
      expect(Math.round(rect(o).right - rect(mark).right)).to.eq(8);
    });
    // The label starts at the row's padding in both: nothing before it.
    for (const id of ["c3", "c4"]) {
      cy.get(`[data-testid="crm-cmd-item-${id}"]`).should(($o) => {
        const range = first($o).ownerDocument.createRange();
        range.selectNodeContents(first($o).firstChild as Node);
        expect(Math.round(range.getBoundingClientRect().left - rect(first($o)).left)).to.eq(8);
      });
    }
    cy.get('[data-testid="crm-cmd-item-c4"]').click();
    cy.get('[data-testid="crm-cmd-state"]').should("have.text", "c4");
    cy.get('[data-testid="crm-cmd-item-c4"] [data-part="command-check"]').should(
      "have.css",
      "visibility",
      "visible",
    );
  });

  it('homeEnd="input": Home / End move the caret; Ctrl+Home / Ctrl+End the active item', () => {
    cy.get(CRM_INPUT).click().type("Acme");
    cy.get(STATUS).should("have.text", "20 found");
    activeText().should("eq", "Acme Labs 1");
    // Left to the browser in "input"; prevented (the list's) with Ctrl, and in the default Command.
    prevented(CRM_INPUT, "Home").should("eq", false);
    prevented(CRM_INPUT, "End").should("eq", false);
    activeText().should("eq", "Acme Labs 1");
    prevented(CRM_INPUT, "End", true).should("eq", true);
    cy.get(`${CRM_LIST} [role="option"]`).last().should("have.attr", "data-active", "true");
    prevented('[data-testid="cmd-input"]', "Home").should("eq", true);
    // The caret moves, the active item stays.
    cy.get(CRM_INPUT).type("{ctrl}{home}{downArrow}");
    activeText().should("eq", "Acme Partners 64");
    cy.get(CRM_INPUT).type("{home}");
    cy.get(CRM_INPUT).should(($i) => {
      expect((first($i) as HTMLInputElement).selectionStart).to.eq(0);
    });
    activeText().should("eq", "Acme Partners 64");
    cy.get(CRM_INPUT).type("{end}");
    cy.get(CRM_INPUT).should(($i) => {
      expect((first($i) as HTMLInputElement).selectionStart).to.eq(4);
    });
    activeText().should("eq", "Acme Partners 64");
    cy.get(CRM_INPUT).type("{ctrl}{end}");
    cy.get(`${CRM_LIST} [role="option"]`)
      .last()
      .should("have.attr", "data-active", "true")
      .then(($last) => activeText().should("eq", $last.text()));
    cy.get(CRM_INPUT).type("{ctrl}{home}");
    cy.get(`${CRM_LIST} [role="option"]`).first().should("have.attr", "data-active", "true");
    cy.get(CRM_INPUT).type("{meta}{end}");
    cy.get(`${CRM_LIST} [role="option"]`).last().should("have.attr", "data-active", "true");
    cy.get(CRM_INPUT).should("have.value", "Acme").and("be.focused");
  });

  it("the status line: polite, under the list, outside the keys", () => {
    cy.get(STATUS)
      .should("have.attr", "role", "status")
      .and("have.attr", "aria-live", "polite")
      .and("have.attr", "data-part", "command-status")
      .and("not.have.attr", "tabindex");
    cy.get(CRM_LIST).then(($l) => {
      cy.get(STATUS).should(($s) => {
        expect(first($l).contains(first($s))).to.eq(false);
        expect(rect(first($s)).top).to.be.at.least(rect(first($l)).bottom - 0.5);
        expect(css(first($s)).paddingLeft).to.eq("14px");
      });
    });
    cy.get(CRM_INPUT).type("Stark");
    cy.get(STATUS).should("have.text", "Searching…");
    cy.get(STATUS).should("have.text", "20 found");
    cy.get(CRM_INPUT).type("{ctrl}{end}{downArrow}");
    cy.get(`${CRM_LIST} [role="option"]`).last().should("have.attr", "data-active", "true");
    cy.get(STATUS).click();
    cy.get(CRM_INPUT).should("be.focused");
  });

  it("the look: one screenshot of the CRM Command, on open", () => {
    cy.get('[data-testid="crm-cmd-item-c3"]').should("have.attr", "data-active", "true");
    // The sections scroll in the page's own box, which an element shot does not follow: bring the
    // section into the window and clip a viewport shot to it.
    cy.get('[data-testid="crm-cmd-section"]').scrollIntoView();
    cy.get('[data-testid="crm-cmd-section"]').then(($s) => {
      const r = rect(first($s));
      expect(r.top, "inside the window").to.be.at.least(0);
      expect(r.bottom).to.be.at.most(900);
      cy.screenshot("command-crm-look", {
        capture: "viewport",
        overwrite: true,
        clip: { x: r.left, y: r.top, width: r.width, height: r.height },
      });
    });
  });
});
