/*
 * M10 (2/2) on `/planner?heads=host` (TCK6Q65QUP): the design's day heads ("T 27" with a pill on
 * today in the Week, "Tuesday 27/10 · N work orders" in the Day), its week heads ("Week 44"),
 * "No work orders" in an empty day cell (gone under a drag's drop preview), a team's head with
 * chips beside the library's fold button, and the bar's tokens (28px in a 34px line, a 1px
 * border, 6px corners), the Week's own weekend shade, the team head's ground — measured, and a
 * screenshot each of the Week and the Day. Without `heads=host` the page is M10 1/2's.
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

let held = false;

/** A real mouse event at (`x`, `y`) of the app's viewport (planner.cy.ts's helper). */
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
  toPage(x, y).then((p) => {
    const pressing = type === "mousePressed" || (type === "mouseMoved" && held);
    cdp("Input.dispatchMouseEvent", {
      type,
      x: p.x,
      y: p.y,
      button: type === "mouseMoved" && !held ? "none" : "left",
      buttons: pressing ? 1 : 0,
      clickCount: type === "mousePressed" || type === "mouseReleased" ? 1 : 0,
      pointerType: "mouse",
    });
    if (type === "mousePressed") held = true;
    if (type === "mouseReleased") held = false;
  });
}

const centre = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

const css = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop).trim();
const TRANSPARENT = "rgba(0, 0, 0, 0)";
/** What the run measured, logged for the ticket's report. */
const measured: Record<string, unknown> = {};

const dayHead = (day: string) => `[data-testid="planner-day"][data-day="${day}"]`;
const VESNA = '[data-testid="planner-row"][data-row="Vesna Jović"]';

beforeEach(() => {
  cy.reseed();
  localStorage.removeItem("udc:planner:folds:work_orders");
  localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
  cy.clock(SEED_NOW, ["Date"]);
  cy.viewport(1280, 720);
});

// The values measured, for the ticket's report (`.thilo/` is the checkout's, git-excluded).
after(() => {
  cy.writeFile("../../../.thilo/e2e-m10b-measured.json", measured);
});

describe("the Week with the design's heads and bar tokens", () => {
  it("day heads, week heads, the bars, the weekend shade, a team's head", () => {
    cy.visit("/planner?heads=host");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);

    // B: today's head is the host's "T 27" in a pill; the cell, its name and its button stay.
    cy.get(dayHead("2026-10-27")).should(($h) => {
      const h = $h[0] as HTMLElement;
      expect(h.dataset.today).to.eq("true");
      expect(h.getAttribute("aria-label")).to.eq("Tuesday, October 27, 2026");
      expect(h.getAttribute("aria-current")).to.eq("date");
      const open = h.querySelector('[data-testid="planner-day-open"]') as HTMLElement;
      expect(open, "onDayOpen's button").to.exist;
      const pill = open.querySelector('[data-testid="host-day-head"]') as HTMLElement;
      expect(pill.textContent).to.eq("T 27");
      expect(css(pill, "background-color")).not.to.eq(TRANSPARENT);
      expect(h.querySelector(".udc-planner-weekday")).to.eq(null);
      measured.todayPill = {
        text: pill.textContent,
        bg: css(pill, "background-color"),
        radius: css(pill, "border-radius"),
      };
    });
    cy.get(dayHead("2026-10-31")).should(($h) => {
      const h = $h[0] as HTMLElement;
      expect(h.dataset.weekend).to.eq("true");
      const content = h.querySelector('[data-testid="host-day-head"]') as HTMLElement;
      expect(content.textContent).to.eq("S 31");
      expect(css(content, "background-color")).to.eq(TRANSPARENT);
    });
    cy.get('[data-testid="planner-week"][data-week="2026-W44"]').should(($w) => {
      expect($w.attr("aria-label")).to.eq("Week 44");
      expect($w.find('[data-testid="host-week-head"]').text()).to.eq("Week 44");
    });

    // G: a bar 28px tall in a 34px line, centred; a 1px border, the 3px edge kept, 6px corners.
    cy.get('[data-testid="planner-bar"]')
      .first()
      .should(($b) => {
        const bar = $b[0] as HTMLElement;
        const cell = bar.closest(".udc-planner-bar-cell") as HTMLElement;
        const b = bar.getBoundingClientRect();
        const c = cell.getBoundingClientRect();
        expect(b.height).to.be.closeTo(28, 0.5);
        expect(c.height).to.be.closeTo(34, 0.5);
        expect(b.top - c.top).to.be.closeTo(3, 0.5);
        expect(css(bar, "border-top-width")).to.eq("1px");
        expect(css(bar, "border-bottom-width")).to.eq("1px");
        expect(css(bar, "border-right-width")).to.eq("1px");
        expect(css(bar, "border-left-width")).to.eq("3px");
        expect(css(bar, "border-top-left-radius")).to.eq("6px");
        expect(css(bar, "border-left-color")).not.to.eq(css(bar, "border-top-color"));
        measured.bar = {
          height: b.height,
          line: c.height,
          offsetTop: b.top - c.top,
          border: css(bar, "border-top"),
          edge: css(bar, "border-left"),
          radius: css(bar, "border-top-left-radius"),
        };
      });

    // G: the Week's weekend shade is the page's `--udc-planner-week-shade`.
    cy.get('[data-testid="planner-frame"]').should(($f) => {
      const shade = css($f[0] as HTMLElement, "--udc-planner-shade-color");
      expect(shade).to.contain("0.94 0.012 250");
      measured.weekShade = shade;
    });
    cy.get('[data-testid="planner-shade"]')
      .first()
      .should(($s) => {
        measured.weekShadeDrawn = css($s[0] as HTMLElement, "background-color");
        expect(measured.weekShadeDrawn).not.to.eq(TRANSPARENT);
      });

    // F: a team's head — the host's chips beside the library's fold button, on its own ground.
    cy.get('[data-testid="planner-group-toggle"][data-group="north"]').should(($t) => {
      const t = $t[0] as HTMLElement;
      expect(t.textContent).to.eq("");
      expect(t.getAttribute("aria-expanded")).to.eq("true");
      expect(t.getAttribute("aria-label")).to.eq("Collapse Team North");
      const label = t.closest(".udc-scroll-frame-panel-label") as HTMLElement;
      const host = label.querySelector('[data-testid="host-group-head"]') as HTMLElement;
      expect(host.textContent).to.match(/^Team North3 people\d+ orders$/);
      expect(t.contains(host)).to.eq(false);
      expect(css(label, "background-color")).not.to.eq(TRANSPARENT);
      expect(css(label, "border-bottom-left-radius")).to.eq("0px");
      expect(css(label, "border-top-left-radius")).not.to.eq("0px");
      measured.groupHead = {
        text: host.textContent,
        bg: css(label, "background-color"),
        radius: css(label, "border-top-left-radius"),
      };
    });
    cy.wait(400);
    cy.screenshot("m10b-week", { capture: "viewport" });

    // The fold is still the library's: a click on the chevron folds, the chips stay.
    cy.get('[data-testid="planner-group-toggle"][data-group="north"]').click();
    cy.get('[data-testid="planner-group-toggle"][data-group="north"]').should(
      "have.attr",
      "aria-expanded",
      "false",
    );
    cy.get('[data-testid="host-group-head"]').first().should("contain.text", "3 people");
    cy.get('[data-testid="planner-group-toggle"][data-group="north"]')
      .closest(".udc-scroll-frame-panel-label")
      .should(($l) => {
        expect(css($l[0] as HTMLElement, "border-bottom-left-radius")).not.to.eq("0px");
      });
  });
});

describe("the Day with the design's head and an empty cell's text", () => {
  it("the head's count, 'No work orders' in Vesna's cell, gone under the drop preview", () => {
    cy.visit("/planner?heads=host&preset=day&date=2026-10-27");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);

    // B: "Tuesday 27/10" and the number of the grid's work orders that day.
    cy.get('[data-testid="planner-row"] [data-testid="planner-card"]').then(($cards) => {
      const ids = new Set($cards.toArray().map((c) => (c as HTMLElement).dataset.id));
      cy.get(dayHead("2026-10-27")).should(($h) => {
        const h = $h[0] as HTMLElement;
        expect(h.getAttribute("aria-label")).to.eq("Tuesday, October 27, 2026");
        expect(h.dataset.today).to.eq("true");
        expect(h.querySelector('[data-testid="host-day-head"]')?.textContent).to.eq(
          `Tuesday 27/10${ids.size} work orders`,
        );
        measured.dayHead = { text: h.textContent, cards: ids.size };
      });
    });

    // C: Vesna has no order; her cell says so, visually only; a cell with cards does not.
    cy.get(`${VESNA} [data-testid="planner-day-cell"]`).should(($c) => {
      const cell = $c[0] as HTMLElement;
      const text = cell.querySelector('[data-testid="planner-empty-cell"]') as HTMLElement;
      expect(text.textContent).to.eq("No work orders");
      expect(text.getAttribute("aria-hidden")).to.eq("true");
      expect(cell.getAttribute("aria-label")).to.eq("Vesna Jović, Tuesday, October 27, 2026");
      measured.emptyCell = { text: text.textContent, color: css(text, "color") };
    });
    cy.get('[data-testid="planner-row"]').each(($row) => {
      const cards = $row.find('[data-testid="planner-card"]').length;
      const empty = $row.find('[data-testid="planner-empty-cell"]').length;
      expect(cards > 0 && empty > 0, `${$row.attr("data-row")}: a card and the text`).to.eq(false);
    });
    cy.get(`${VESNA} [data-testid="planner-day-cell"]`).scrollIntoView();
    cy.wait(400);
    cy.screenshot("m10b-day", { capture: "viewport" });

    // A card held over Vesna's cell: the drop preview is drawn there and the text goes. A
    // draggable card on screen with her cell (the frame scrolled to it).
    cy.get('[data-testid="planner-frame"]').then(($frame) => {
      const box = ($frame[0] as HTMLElement).getBoundingClientRect();
      cy.get('[data-testid="planner-row"] [data-testid="planner-card"][data-draggable]')
        .filter((_i, el) => {
          const r = el.getBoundingClientRect();
          return r.top > box.top + 60 && r.bottom < box.bottom - 4;
        })
        .last()
        .as("card");
    });
    cy.get("@card")
      .should("have.length", 1)
      .then(($card) => {
        const from = centre($card[0] as HTMLElement);
        cy.get(`${VESNA} [data-testid="planner-day-cell"]`).then(($cell) => {
          const to = centre($cell[0] as HTMLElement);
          mouse("mouseMoved", from.x, from.y);
          mouse("mousePressed", from.x, from.y);
          for (let i = 1; i <= 8; i++) {
            mouse(
              "mouseMoved",
              from.x + ((to.x - from.x) * i) / 8,
              from.y + ((to.y - from.y) * i) / 8,
            );
            cy.wait(20, { log: false });
          }
          cy.get(`${VESNA} [data-testid="planner-card-preview"]`).should("exist");
          cy.get(`${VESNA} [data-testid="planner-empty-cell"]`).should("not.exist");
          // Back where it came from, and let go: nothing moves, the text is back.
          for (let i = 7; i >= 0; i--) {
            mouse(
              "mouseMoved",
              from.x + ((to.x - from.x) * i) / 8,
              from.y + ((to.y - from.y) * i) / 8,
            );
            cy.wait(20, { log: false });
          }
          mouse("mouseReleased", from.x, from.y);
          cy.get(`${VESNA} [data-testid="planner-empty-cell"]`).should(
            "have.text",
            "No work orders",
          );
        });
      });
  });

  it("a Day range: a head per day with its own count, the weekend's shade the shared one", () => {
    cy.visit("/planner?heads=host&preset=day&date=2026-10-30&to=2026-11-01");
    cy.get('[data-testid="planner-day"]').should("have.length", 3);
    cy.get(dayHead("2026-10-31")).should(($h) => {
      expect($h.attr("data-weekend")).to.eq("true");
      expect($h.find('[data-testid="host-day-head"]').text()).to.match(
        /^Saturday 31\/10\d+ work orders?$/,
      );
    });
    // The Day keeps `--udc-planner-shade` (the library's), not the Week's.
    cy.get('[data-testid="planner-frame"]').should(($f) => {
      const shade = css($f[0] as HTMLElement, "--udc-planner-shade-color");
      expect(shade).not.to.contain("0.94 0.012 250");
      measured.dayShade = shade;
    });
    cy.get(`${VESNA} [data-testid="planner-empty-cell"]`).should("have.length", 3);
  });
});

describe("without heads=host: M10 1/2's planner", () => {
  it("the library's heads and bars", () => {
    cy.visit("/planner");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
    cy.get(`${dayHead("2026-10-27")} .udc-planner-weekday`).should("have.text", "Tue");
    cy.get('[data-testid="planner-week"][data-week="2026-W44"]').should("have.text", "W44");
    cy.get('[data-testid="host-group-head"]').should("not.exist");
    cy.get('[data-testid="planner-bar"]')
      .first()
      .should(($b) => {
        const bar = $b[0] as HTMLElement;
        const cell = bar.closest(".udc-planner-bar-cell") as HTMLElement;
        // A 2.25rem line less the cell's 0.1875rem above and below; no border but the edge.
        expect(bar.getBoundingClientRect().height).to.be.closeTo(30, 0.5);
        expect(cell.getBoundingClientRect().height).to.be.closeTo(36, 0.5);
        expect(css(bar, "border-top-width")).to.eq("0px");
        expect(css(bar, "border-left-width")).to.eq("3px");
      });
    cy.visit("/planner?preset=day&date=2026-10-27");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);
    cy.get('[data-testid="planner-empty-cell"]').should("not.exist");
  });
});
