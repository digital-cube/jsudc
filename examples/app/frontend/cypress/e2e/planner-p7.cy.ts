/*
 * P7 + P13 (TCKUYC2MJ5) on `/planner?design=p7` (O7's page with the rest of Vivex's design): the
 * "Unassigned" head's fold button out of the flow (`unplacedFoldButton: "end-overlay"`), 10px
 * from the head's top (`--udc-planner-unplaced-fold-top`) — the host's content the head's full
 * width, the button shown or not; a 272px card whose lines under the title are 246px
 * (`--udc-planner-card-padding`, the ⋯ on the title's line only: `cardMenuRoom: "title-line"`);
 * the Day's cells with 8px padding and gap (`--udc-planner-day-cell-padding` / `-gap`); a line
 * under a team's band and a 16px chevron (`--udc-planner-group-head-border`,
 * `--udc-planner-group-toggle-icon-size`). Without them (`/planner`, `?design=o7`) 0.23.0's
 * measures. `:hover` needs the real pointer: CDP (planner-o7.cy.ts's helpers).
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);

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

/** The AUT frame's offset and scale: CDP's coordinates are the runner page's. */
function toPage(x: number, y: number): Cypress.Chainable<{ x: number; y: number }> {
  return cy.window({ log: false }).then(() => {
    const frame = window.top?.document.querySelector("iframe.aut-iframe") as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    return { x: f.left + x * scale, y: f.top + y * scale };
  });
}

/** The real pointer moved to (`x`, `y`) of the app's viewport. */
function hover(x: number, y: number) {
  toPage(x, y).then((p) =>
    cdp("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: p.x,
      y: p.y,
      button: "none",
      buttons: 0,
      pointerType: "mouse",
    }),
  );
}
/** The pointer away from everything that reveals on hover (the page's title). */
const rest = () => hover(4, 4);

const rect = (el: Element) => el.getBoundingClientRect();
const css = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop).trim();
const px = (el: Element, prop: string) => Number.parseFloat(css(el, prop));
/** What the run measured, for the ticket's report. */
const measured: Record<string, unknown> = {};

const UNPLACED = '[data-testid="planner-unplaced"]';
const HEAD = `${UNPLACED} [data-testid="planner-unplaced-head"]`;
const TOGGLE = '[data-testid="planner-unplaced-toggle"]';
const HOST = '[data-testid="planner-unplaced-head-host"]';

function shot(name: string) {
  cy.wait(250);
  cy.screenshot(name, { capture: "viewport" });
}

function open(query: string) {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit(`/planner${query}`, {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      w.localStorage.removeItem("udc:planner:folds:work_orders");
      w.localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
    },
  });
  // The Week draws bars, the Day cards.
  if (query.includes("preset=day")) {
    cy.get('[data-testid="planner"]').should("have.attr", "data-preset", "day");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 0);
  } else cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
}

/** The host's content runs the head's width less its 10px padding on either side. */
function headContentFull(key: string) {
  cy.get(HEAD).should(($h) => {
    const head = $h[0] as HTMLElement;
    const host = head.querySelector(HOST) as HTMLElement;
    const toggle = head.querySelector(TOGGLE) as HTMLElement;
    const inner = host.clientWidth - px(host, "padding-left") - px(host, "padding-right");
    expect(rect(head).height).to.be.closeTo(60, 0.5);
    expect(px(host, "padding-left")).to.be.closeTo(10, 0.1);
    expect(px(host, "padding-right")).to.be.closeTo(10, 0.1);
    expect(inner).to.be.closeTo(head.clientWidth - 20, 0.5);
    // The button: 24 × 24, 10px from the head's top and its end, over the content.
    expect(rect(toggle).width).to.be.closeTo(24, 0.5);
    expect(rect(toggle).top - rect(head).top).to.be.closeTo(10, 0.5);
    expect(rect(head).right - rect(toggle).right).to.be.closeTo(10, 0.5);
    expect(css(toggle, "position")).to.eq("absolute");
    // The sentence on one line, whole.
    const sentence = [...head.querySelectorAll<HTMLElement>("span")].find(
      (s) => s.textContent === "Drag onto a technician to assign",
    ) as HTMLElement;
    expect(sentence.scrollWidth).to.be.at.most(sentence.clientWidth);
    measured[key] = {
      head: [head.clientWidth, rect(head).height],
      content: inner,
      buttonTop: rect(toggle).top - rect(head).top,
      opacity: css(toggle, "opacity"),
    };
  });
}

beforeEach(() => {
  cy.reseed();
});

after(() => {
  cy.writeFile("../../../.thilo/e2e-p7-measured.json", measured);
});

describe("P7: the Unassigned head's fold button out of the flow", () => {
  beforeEach(() => cy.viewport(1280, 720));

  it("the host's content the head's full width; the button 10px from the top, over it", () => {
    open("?design=p7");
    rest();
    cy.get(UNPLACED).should("have.attr", "data-fold-overlay");
    cy.get(TOGGLE).should("have.css", "opacity", "0");
    headContentFull("headRest");
    // Shown on hover: the content keeps its width, the button stands over its end.
    cy.get(HEAD).then(($h) => {
      const r = rect($h[0] as Element);
      hover(r.left + 40, r.top + r.height / 2);
    });
    cy.get(TOGGLE).should("have.css", "opacity", "1");
    headContentFull("headHover");
    // Focus shows it too, and it folds: the strip as before (the button first, in the flow).
    rest();
    cy.get(TOGGLE).should("have.css", "opacity", "0");
    cy.get(TOGGLE).focus();
    cy.get(TOGGLE).should("have.css", "opacity", "1");
    headContentFull("headFocus");
    // (The screenshot is the focus's: a screenshot redraws the app away from the CDP pointer.)
    shot("p7-unassigned-focus");
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get(UNPLACED).should("have.attr", "data-folded");
    cy.get(UNPLACED).should("not.have.attr", "data-fold-overlay");
    cy.get(HEAD).should(($h) => {
      const head = $h[0] as HTMLElement;
      expect(head.firstElementChild?.getAttribute("data-testid")).to.eq("planner-unplaced-toggle");
      expect(css(head.firstElementChild as Element, "position")).to.eq("static");
    });
    cy.get(TOGGLE).should("have.css", "opacity", "1");
    cy.get(TOGGLE).click();
    cy.get(UNPLACED).should("not.have.attr", "data-folded");
    cy.get(UNPLACED).should("have.attr", "data-fold-overlay");
  });

  it("end-on-hover (?design=o7) keeps 0.23.0's room for the button", () => {
    open("?design=o7");
    rest();
    cy.get(UNPLACED).should("not.have.attr", "data-fold-overlay");
    cy.get(HEAD).should(($h) => {
      const head = $h[0] as HTMLElement;
      const host = head.querySelector(HOST) as HTMLElement;
      const toggle = head.querySelector(TOGGLE) as HTMLElement;
      expect(css(toggle, "position")).to.eq("static");
      // Centred in the 60px head; the content beside it (24 + 10 + its 6px padding less).
      expect(rect(toggle).top - rect(head).top).to.be.closeTo(18, 0.5);
      expect(host.clientWidth).to.be.closeTo(head.clientWidth - 34, 0.5);
      measured.headO7 = { head: head.clientWidth, content: host.clientWidth };
    });
  });

  it("the narrow layout: full width above the grid, the button over the content's end", () => {
    cy.viewport(390, 844);
    open("?design=p7");
    cy.get('[data-testid="planner"]').should("have.attr", "data-narrow");
    rest();
    cy.get(HEAD).should(($h) => {
      const head = $h[0] as HTMLElement;
      const host = head.querySelector(HOST) as HTMLElement;
      const toggle = head.querySelector(TOGGLE) as HTMLElement;
      const inner = host.clientWidth - px(host, "padding-left") - px(host, "padding-right");
      expect(inner).to.be.closeTo(head.clientWidth - 20, 0.5);
      expect(rect(toggle).top - rect(head).top).to.be.closeTo(10, 0.5);
      expect(rect(head).right - rect(toggle).right).to.be.closeTo(10, 0.5);
    });
    cy.get(TOGGLE).focus();
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get(UNPLACED).should("have.attr", "data-folded");
    cy.get(UNPLACED).should(($u) => expect(rect($u[0] as Element).height).to.be.lessThan(80));
  });
});

describe("P13: the card's padding and the ⋯ on its title's line", () => {
  beforeEach(() => cy.viewport(1280, 720));

  it("a 272px card's second line is 246px; the ⋯ above it", () => {
    open("?design=p7");
    cy.get('[data-testid="planner"]').should("have.attr", "data-card-menu", "title-line");
    // The page's 290px column leaves 272px cards beside a scrollbar that takes no room; where the
    // list's scrollbar takes room (headless Chrome's classic one), the column is that much wider.
    cy.get(`${UNPLACED} [data-testid="planner-unplaced-body"]`).then(($b) => {
      const body = $b[0] as HTMLElement;
      const bar = body.offsetWidth - body.clientWidth - px(body, "border-left-width") * 2;
      const page = body.closest('[data-testid="planner-page"]') as HTMLElement;
      page.style.setProperty("--udc-planner-unplaced-width", `${290 + bar}px`);
      measured.scrollbar = bar;
    });
    cy.get(`${UNPLACED} [data-testid="card-second-line"]`)
      .first()
      .should(($l) => {
        const line = $l[0] as HTMLElement;
        const wrap = line.closest(".udc-planner-card-wrap") as HTMLElement;
        const frame = wrap.querySelector('[data-testid="planner-card-frame"]') as HTMLElement;
        const title = wrap.querySelector(".udc-planner-card-title-line") as HTMLElement;
        const menu = wrap.querySelector(".udc-planner-card-menu") as HTMLElement;
        expect(rect(frame).width).to.be.closeTo(272, 0.5);
        expect(rect(line).width).to.be.closeTo(246, 0.5);
        // The title keeps the ⋯'s room (24px), the ⋯ stands on its line, above the second.
        expect(px(title, "padding-right")).to.be.closeTo(24, 0.1);
        expect(rect(title).right).to.be.closeTo(rect(line).right, 0.5);
        expect(rect(menu).bottom).to.be.at.most(rect(line).top + 0.5);
        expect(rect(menu).left).to.be.at.least(rect(title).right - 24 - 0.5);
        measured.card = {
          card: rect(frame).width,
          secondLine: rect(line).width,
          menuTop: rect(menu).top - rect(frame).top,
          padding: css(wrap.querySelector('[data-testid="planner-card"]') as Element, "padding"),
        };
      });
    cy.get(`${UNPLACED} [data-testid="planner-card-actions"]`).should("be.visible");
    // The focused card shows its ⋯ (focus-within), for the screenshot.
    cy.get(`${UNPLACED} [data-testid="planner-card"]`).first().focus();
    shot("p13-unassigned-cards");
  });

  it("the team's band: a line under it, a 16px chevron", () => {
    open("?design=p7");
    cy.get('[data-testid="planner-group-toggle"]')
      .first()
      .should(($t) => {
        const chevron = ($t[0] as HTMLElement).querySelector(
          ".udc-planner-group-chevron",
        ) as Element;
        expect(rect(chevron).width).to.be.closeTo(16, 0.1);
        expect(rect(chevron).height).to.be.closeTo(16, 0.1);
        const label = ($t[0] as HTMLElement).closest(".udc-scroll-frame-panel-label") as Element;
        expect(css(label, "border-bottom-style")).to.eq("solid");
        expect(px(label, "border-bottom-width")).to.be.closeTo(1, 0.1);
        measured.groupHead = {
          chevron: rect(chevron).width,
          line: css(label, "border-bottom"),
          band: rect(label).height,
        };
      });
    cy.get('[data-testid="planner-frame"]').scrollIntoView({ offset: { top: -60, left: 0 } });
    shot("p13-group-head");
  });

  it("the Day: 8px around and between a cell's cards, which fit", () => {
    open("?design=p7&preset=day");
    cy.get('[data-testid="planner"]').should("have.attr", "data-preset", "day");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 0);
    cy.get(".udc-planner-day-cards").should(($cells) => {
      const cells = [...$cells].filter((c) => c.querySelectorAll(".udc-planner-card-wrap").length);
      expect(cells.length).to.be.greaterThan(0);
      for (const cell of cells) {
        expect(css(cell, "padding")).to.eq("8px");
        expect(css(cell, "row-gap")).to.eq("8px");
        expect(css(cell, "column-gap")).to.eq("8px");
        const cards = [...cell.querySelectorAll<HTMLElement>(":scope > .udc-planner-card-wrap")];
        const first = rect(cards[0] as Element);
        expect(first.left - rect(cell).left).to.be.closeTo(8, 0.5);
        expect(first.top - rect(cell).top).to.be.closeTo(8, 0.5);
        for (const card of cards) {
          expect(rect(card).right).to.be.at.most(rect(cell).right - 8 + 0.5);
        }
      }
      const two = cells.find(
        (c) => c.querySelectorAll(":scope > .udc-planner-card-wrap").length > 1,
      );
      if (two) {
        const [a, b] = [...two.querySelectorAll(":scope > .udc-planner-card-wrap")] as Element[];
        const gap =
          rect(b as Element).top > rect(a as Element).bottom - 1
            ? rect(b as Element).top - rect(a as Element).bottom
            : rect(b as Element).left - rect(a as Element).right;
        expect(gap).to.be.closeTo(8, 0.5);
        measured.dayGap = gap;
      }
      measured.dayCell = { padding: css(cells[0] as Element, "padding"), cells: cells.length };
    });
    shot("p13-day-cells");
  });
});

describe("without them: 0.23.0's measures", () => {
  beforeEach(() => cy.viewport(1280, 720));

  it("the card, the Day cell and the team's band as before", () => {
    open("");
    cy.get('[data-testid="planner"]').should("not.have.attr", "data-card-menu");
    cy.get(UNPLACED).should("not.have.attr", "data-fold-overlay");
    cy.get(`${UNPLACED} [data-testid="planner-card"]`)
      .first()
      .should(($c) => {
        expect(css($c[0] as Element, "padding")).to.eq("4px 28px 4px 8px");
        const menu = ($c[0] as HTMLElement)
          .closest(".udc-planner-card-wrap")
          ?.querySelector(".udc-planner-card-menu") as Element | null;
        if (menu) expect(css(menu, "translate")).to.not.eq("none");
      });
    cy.get('[data-testid="planner-group-toggle"]')
      .first()
      .should(($t) => {
        const chevron = ($t[0] as HTMLElement).querySelector(
          ".udc-planner-group-chevron",
        ) as Element;
        expect(rect(chevron).width).to.be.closeTo(14, 0.1);
        const label = ($t[0] as HTMLElement).closest(".udc-scroll-frame-panel-label") as Element;
        expect(css(label, "border-bottom-style")).to.eq("none");
      });
    open("?preset=day");
    cy.get('[data-testid="planner"]').should("have.attr", "data-preset", "day");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 0);
    cy.get(".udc-planner-day-cards")
      .first()
      .should(($c) => {
        expect(css($c[0] as Element, "padding")).to.eq("6px 8px");
        expect(css($c[0] as Element, "row-gap")).to.eq("6px");
      });
  });
});
