/*
 * M10 (1/2) on `/planner`: the planner at 1280px with no new option set (its screenshots compared
 * with 0.20.0's), at 390px (the unplaced column stacked above the grid, narrow row heads, a
 * touch drag from the column to a day), the built-in toolbar hidden with the page's own toolbar
 * driving the planner, one unplaced list, and the arrows putting the DOM focus on a bar.
 */

export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);

/** The page at 1280 × 720 as it opens, a screenshot each of the Week and the Day. */
describe("the planner at 1280px with no new option (0.20.0's look)", () => {
  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
    cy.clock(SEED_NOW, ["Date"]);
    cy.viewport(1280, 720);
  });

  it("the Week and the Day, the unplaced column open", () => {
    cy.visit("/planner");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
    cy.wait(400);
    cy.screenshot("m10-1280-week", { capture: "viewport" });
    cy.visit("/planner?preset=day&date=2026-10-27");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);
    cy.wait(400);
    cy.screenshot("m10-1280-day", { capture: "viewport" });
  });
});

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

/**
 * A finger's pointer events (`pointerType: "touch"`) at (`x`, `y`). Cypress's Electron turns the
 * DevTools protocol's touch into a `touchstart` and a click, with no pointer event at all, so a
 * finger is these: the planner's hold, drag and drop over the real layout. The browser's own
 * scrolling under a swipe is not exercised.
 */
function touchPointer(type: "pointerdown" | "pointermove" | "pointerup", x: number, y: number) {
  const init = {
    pointerId: 9,
    pointerType: "touch",
    isPrimary: true,
    button: 0,
    clientX: x,
    clientY: y,
  };
  if (type === "pointerdown") {
    cy.document().then((doc) => {
      const el = doc.elementFromPoint(x, y) as HTMLElement;
      el.dispatchEvent(
        new PointerEvent(type, {
          ...init,
          buttons: 1,
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      );
    });
    return;
  }
  cy.document().then((doc) =>
    doc.dispatchEvent(
      new PointerEvent(type, {
        ...init,
        buttons: type === "pointermove" ? 1 : 0,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
}

/** From `from` to `to` in steps: `move` at each. */
function steps(
  from: { x: number; y: number },
  to: { x: number; y: number },
  move: (x: number, y: number) => void,
  n = 8,
) {
  for (let i = 1; i <= n; i++) {
    move(from.x + ((to.x - from.x) * i) / n, from.y + ((to.y - from.y) * i) / n);
    cy.wait(20, { log: false });
  }
}

const centre = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
const K = Cypress.Keyboard.Keys;
const rect = (sel: string): Cypress.Chainable<DOMRect> =>
  cy.get(sel).then(($e) => ($e[0] as HTMLElement).getBoundingClientRect());

describe("A: the planner at 390px (a phone)", () => {
  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
    cy.clock(SEED_NOW, ["Date"]);
    cy.viewport(390, 844);
  });

  it("the column stacked above the grid, full width, 12rem at most; row heads 6rem; folds to one line", () => {
    cy.visit("/planner");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 5);
    cy.get('[data-testid="planner"]').should("have.attr", "data-narrow");
    rect('[data-testid="planner-layout"]').then((layout) => {
      rect('[data-testid="planner-unplaced"]').then((col) => {
        rect('[data-testid="planner-frame"]').then((grid) => {
          // Above the grid, as wide as it.
          expect(col.bottom).to.be.at.most(grid.top + 1);
          expect(Math.abs(col.width - grid.width)).to.be.lessThan(2);
          expect(col.width).to.be.greaterThan(layout.width - 20);
          // 12rem at most, its list scrolling inside.
          expect(col.height).to.be.at.most(192 + 1);
        });
      });
    });
    cy.get('[data-testid="planner-unplaced-body"]').should(($b) => {
      const b = $b[0] as HTMLElement;
      expect(b.scrollHeight).to.be.greaterThan(b.clientHeight);
    });
    cy.get('[data-testid="scroll-frame-row-head"]')
      .first()
      .should(($h) =>
        expect(($h[0] as HTMLElement).getBoundingClientRect().width).to.be.closeTo(96, 1),
      );
    // The corner's Today: the icon, named.
    cy.get('[data-testid="planner-today"]').should("have.attr", "aria-label", "Today");
    cy.wait(300);
    // The page scrolls on a phone: the planner at the top of the screen.
    cy.get('[data-testid="planner-layout"]').scrollIntoView();
    cy.wait(200);
    cy.screenshot("m10-390-week", { capture: "viewport" });
    // Folded: one line, the grid under it.
    cy.get('[data-testid="planner-unplaced-toggle"]').click();
    cy.get('[data-testid="planner-unplaced"]').should("have.attr", "data-folded");
    rect('[data-testid="planner-unplaced"]').then((col) => {
      expect(col.height).to.be.lessThan(48);
      rect('[data-testid="planner-frame"]').then((grid) =>
        expect(grid.top).to.be.at.least(col.bottom),
      );
    });
    cy.get('[data-testid="planner-unplaced-count"]').should("have.text", "8");
    cy.wait(200);
    // The page scrolls on a phone: the planner at the top of the screen.
    cy.get('[data-testid="planner-layout"]').scrollIntoView();
    cy.wait(200);
    cy.screenshot("m10-390-week-folded", { capture: "viewport" });
    cy.get('[data-testid="planner-unplaced-toggle"]').click();
    cy.visit("/planner?preset=day&date=2026-10-27");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);
    cy.wait(300);
    // The page scrolls on a phone: the planner at the top of the screen.
    cy.get('[data-testid="planner-layout"]').scrollIntoView();
    cy.wait(200);
    cy.screenshot("m10-390-day", { capture: "viewport" });
  });

  /**
   * The first scheduled card of the stacked column, and Aleksa's row on Monday the 26th: the
   * middle of the strip at 390px, away from the edges where the drag auto-scrolls it.
   */
  function pickCardAndDay(): Cypress.Chainable<{
    id: string;
    from: { x: number; y: number };
    to: { x: number; y: number };
  }> {
    cy.get('[data-testid="planner-layout"]').scrollIntoView();
    cy.get('[data-testid="planner-frame"]').should(($f) =>
      expect(($f[0] as HTMLElement).getBoundingClientRect().height).to.be.greaterThan(250),
    );
    return cy
      .get('[data-testid="planner-unplaced-dated"] [data-testid="planner-card"]')
      .first()
      .then(($card) =>
        cy.document().then((doc) => {
          const day = doc.querySelector(
            '[data-testid="planner-day"][data-day="2026-10-26"]',
          ) as HTMLElement;
          const row = doc.querySelector(
            '[data-testid="planner-row"][data-row="Aleksa Marković"] [data-testid="scroll-frame-row-body"]',
          ) as HTMLElement;
          return {
            id: ($card[0] as HTMLElement).dataset.id as string,
            from: centre($card[0] as Element),
            to: { x: centre(day).x, y: row.getBoundingClientRect().top + 18 },
          };
        }),
      );
  }

  const written = (id: string) => {
    cy.get('[data-testid="planner-last-change"]').should(
      "contain.text",
      "move: — → Aleksa Marković, 2026-10-26",
    );
    cy.get(
      `[data-testid="planner-row"][data-row="Aleksa Marković"] [data-testid="planner-bar"][data-id="${id}"]`,
    ).should("have.attr", "data-first", "2026-10-26");
  };

  it("the real mouse: a card of the stacked column dragged onto a person's day", () => {
    cy.visit("/planner");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 5);
    pickCardAndDay().then(({ id, from, to }) => {
      mouse("mouseMoved", from.x, from.y);
      mouse("mousePressed", from.x, from.y);
      steps(from, to, (x, y) => mouse("mouseMoved", x, y));
      cy.get('[data-testid="planner-bar-preview"]').should("exist");
      mouse("mouseReleased", to.x, to.y);
      written(id);
      cy.get('[data-testid="planner-opened"]').should("have.text", "");
    });
  });

  it("a finger held still on a card is picked up, then dropped on a person's day; the lift is no tap", () => {
    cy.visit("/planner");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 5);
    pickCardAndDay().then(({ id, from, to }) => {
      touchPointer("pointerdown", from.x, from.y);
      // Held still: picked up before the finger moves.
      cy.get('[data-testid="planner"]').should("have.attr", "data-dragging");
      steps(from, to, (x, y) => touchPointer("pointermove", x, y));
      cy.get('[data-testid="planner-bar-preview"]').should("exist");
      touchPointer("pointerup", to.x, to.y);
      written(id);
      cy.get('[data-testid="planner-opened"]').should("have.text", "");
    });
  });

  it("a finger that moves before the hold picks nothing up (a swipe is the browser's scroll)", () => {
    cy.visit("/planner");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 5);
    pickCardAndDay().then(({ from }) => {
      touchPointer("pointerdown", from.x, from.y);
      touchPointer("pointermove", from.x, from.y - 30);
      cy.wait(500);
      cy.get('[data-testid="planner"]').should("not.have.attr", "data-dragging");
      touchPointer("pointerup", from.x, from.y - 30);
      cy.get('[data-testid="planner-last-change"]').should("have.text", "");
    });
  });
});

describe("D, E, H: the page's own toolbar, one list, the focus on a bar (/planner?layout=host)", () => {
  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
    cy.clock(SEED_NOW, ["Date"]);
    cy.viewport(1280, 720);
    cy.visit("/planner?layout=host");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
  });

  it("no built-in toolbar; the page's drives the preset, Today and ‹ › and shows the label", () => {
    cy.get('[data-testid="planner-toolbar"]').should("not.exist");
    cy.get('[data-testid="host-label"]').should("have.text", "Weeks");
    // The Week: ‹ › scroll the strip by a week, Today back.
    cy.get('[data-testid="planner-frame"]')
      .invoke("prop", "scrollLeft")
      .then((x0) => {
        cy.get('[data-testid="host-next"]').click();
        cy.get('[data-testid="planner-frame"]')
          .invoke("prop", "scrollLeft")
          .should("be.closeTo", (x0 as number) + 7 * 56, 6);
        cy.get('[data-testid="host-today"]').click();
        cy.get('[data-testid="planner-frame"]')
          .invoke("prop", "scrollLeft")
          .should("be.closeTo", x0 as number, 6);
      });
    // The Day.
    cy.get('[data-testid="host-preset-day"]').click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-preset", "day");
    cy.location("search").should("contain", "preset=day");
    cy.get('[data-testid="host-label"]').should("have.text", "Tuesday, October 27, 2026");
    cy.get('[data-testid="host-next"]').click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-10-28");
    cy.get('[data-testid="host-label"]').should("have.text", "Wednesday, October 28, 2026");
    cy.get('[data-testid="host-prev"]').click().click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-10-26");
    cy.get('[data-testid="host-today"]').click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-10-27");
    cy.get('[data-testid="host-preset-weeks"]').click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-preset", "weeks");
  });

  it("the unplaced column: one list under the page's head, the fold button the library's", () => {
    cy.get('[data-testid="planner-unplaced-list"] [data-testid="planner-card"]').should(
      "have.length",
      8,
    );
    cy.get('[data-testid="planner-unplaced-dated"]').should("not.exist");
    cy.get('[data-testid="planner-unplaced-undated"]').should("not.exist");
    cy.get('[data-testid="planner-unplaced"] h3').should("not.exist");
    cy.get('[data-testid="host-unplaced-head"]')
      .should("contain.text", "To plan")
      .and("contain.text", "8");
    cy.get('[data-testid="host-avatar"]').should("have.length.greaterThan", 3);
    cy.wait(300);
    cy.screenshot("m10-1280-host-layout", { capture: "viewport" });
    cy.get('[data-testid="planner-unplaced-toggle"]')
      .should("have.attr", "aria-expanded", "true")
      .click();
    cy.get('[data-testid="planner-unplaced"]').should("have.attr", "data-folded");
    cy.get('[data-testid="host-unplaced-head"]').should("contain.text", "8");
    cy.get('[data-testid="planner-unplaced-toggle"]').click();
    // Narrow: no avatar in the row heads (ctx.narrow).
    cy.viewport(390, 844);
    cy.get('[data-testid="planner"]').should("have.attr", "data-narrow");
    cy.get('[data-testid="host-avatar"]').should("not.exist");
    cy.get('[data-testid="host-row-head"]').should("have.length.greaterThan", 3);
    cy.wait(300);
    // The page scrolls on a phone: the planner at the top of the screen.
    cy.get('[data-testid="planner-layout"]').scrollIntoView();
    cy.wait(200);
    cy.screenshot("m10-390-host-layout", { capture: "viewport" });
  });

  it("the arrows put the DOM focus on a bar, then on a Day card: :focus-visible, the host's onFocus", () => {
    cy.get('[data-testid="planner-today"]').focus();
    cy.press(K.TAB);
    cy.focused().should("have.attr", "data-nav-line", "row:Aleksa Marković");
    const toBar = (n: number): void => {
      cy.focused().then(($f) => {
        if (($f[0] as HTMLElement).dataset.testid === "planner-bar" || n === 0) return;
        cy.press(K.RIGHT);
        toBar(n - 1);
      });
    };
    toBar(20);
    cy.focused()
      .should("have.attr", "data-testid", "planner-bar")
      .and(($b) => expect(($b[0] as HTMLElement).matches(":focus-visible")).to.eq(true))
      .then(($b) => {
        const title = ($b[0] as HTMLElement).textContent?.replace(/late$/, "") ?? "";
        cy.get('[data-testid="host-preview"]').should("contain.text", `Preview: ${title.trim()}`);
      });
    cy.wait(200);
    cy.screenshot("m10-1280-keyboard-bar", { capture: "viewport" });
    // Off the bar: the preview goes (onBlur), then the next bar brings it back.
    cy.press(K.DOWN);
    cy.focused().then(($f) => {
      if (($f[0] as HTMLElement).dataset.testid !== "planner-bar") {
        cy.get('[data-testid="host-preview"]').should("have.text", "");
      }
    });
    // The Day: the arrows onto a card.
    cy.get('[data-testid="host-preset-day"]').click();
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);
    cy.get('[data-testid="host-today"]').focus();
    cy.get('[data-testid="planner-frame"] [tabindex="0"][data-nav-line]').first().focus();
    const toCard = (n: number): void => {
      cy.focused().then(($f) => {
        if (($f[0] as HTMLElement).dataset.testid === "planner-card" || n === 0) return;
        cy.press(K.DOWN);
        toCard(n - 1);
      });
    };
    toCard(12);
    cy.focused()
      .should("have.attr", "data-testid", "planner-card")
      .and(($c) => expect(($c[0] as HTMLElement).matches(":focus-visible")).to.eq(true));
    cy.get('[data-testid="host-preview"]').should("contain.text", "Preview: ");
    cy.press(K.RIGHT);
    cy.focused().should("have.attr", "data-testid", "planner-card");
  });
});
