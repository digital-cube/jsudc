/*
 * The scroll frame (J8a, `@jsudc/react/planner`) on `/scroll-frame`: a head of three lines,
 * three panels and 40 rows of static content. The wheel, the drag and the edge auto-scroll use
 * the browser's REAL pointer through the DevTools protocol (Cypress's `trigger` moves nothing
 * and scrolls nothing), so what is measured is what a person's mouse does.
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

/** A real mouse event at (`x`, `y`) of the app's viewport (the AUT frame is offset and scaled). */
function mouse(
  type: "mouseMoved" | "mousePressed" | "mouseReleased" | "mouseWheel",
  x: number,
  y: number,
  wheel: { deltaX?: number; deltaY?: number } = {},
) {
  cy.window({ log: false }).then((win) => {
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    const pressing = type === "mousePressed" || (type === "mouseMoved" && held);
    cdp("Input.dispatchMouseEvent", {
      type,
      x: f.left + x * scale,
      y: f.top + y * scale,
      button: type === "mouseWheel" || (type === "mouseMoved" && !held) ? "none" : "left",
      buttons: pressing ? 1 : 0,
      clickCount: type === "mousePressed" || type === "mouseReleased" ? 1 : 0,
      pointerType: "mouse",
      ...(type === "mouseWheel" ? { deltaX: wheel.deltaX ?? 0, deltaY: wheel.deltaY ?? 0 } : {}),
    });
    if (type === "mousePressed") held = true;
    if (type === "mouseReleased") held = false;
  });
}

const frame = () => cy.get('[data-testid="scroll-frame"]');
// A query (`invoke` retries with its assertion): a wheel scrolls smoothly, over several frames.
const scrollLeft = (): Cypress.Chainable<number> => frame().invoke("prop", "scrollLeft");

/**
 * Where each part's columns start, in viewport px: the head's day line and every panel's
 * first row body. On one sideways position they are all the same number, measured in one go.
 */
function columnOrigins(doc: Document): number[] {
  const days = doc.querySelector('[data-testid="demo-head-days"]') as HTMLElement;
  const bodies = [...doc.querySelectorAll('[data-testid="scroll-frame-panel"]')]
    .map((p) => p.querySelector('[data-testid="scroll-frame-row-body"]'))
    .filter((b): b is HTMLElement => b !== null);
  return [days, ...bodies].map((el) => el.getBoundingClientRect().left);
}

function expectOnePosition() {
  cy.document().should((doc) => {
    const origins = columnOrigins(doc);
    expect(origins.length, "the head and three panels").to.eq(4);
    for (const o of origins)
      expect(o, "every part on the head's offset").to.be.closeTo(origins[0] as number, 0.5);
  });
}

function expectNoPageSideScroll() {
  cy.document().should((doc) => {
    expect(doc.documentElement.scrollWidth, "no sideways page scroll").to.be.at.most(
      doc.documentElement.clientWidth,
    );
    expect(doc.scrollingElement?.scrollLeft ?? 0).to.eq(0);
  });
}

/** A point on an empty part of a row (no bar, no button under it), in viewport px. */
function emptyPoint(): Cypress.Chainable<{ x: number; y: number }> {
  return cy.document().then((doc) => {
    const f = (
      doc.querySelector('[data-testid="scroll-frame"]') as HTMLElement
    ).getBoundingClientRect();
    const bodies = [
      ...doc.querySelectorAll('[data-testid="scroll-frame-row-body"]'),
    ] as HTMLElement[];
    for (const body of bodies) {
      const r = body.getBoundingClientRect();
      if (r.top < f.top + 140 || r.bottom > f.bottom - 20) continue;
      for (let x = f.right - 60; x > f.left + 400; x -= 24) {
        const y = r.top + r.height / 2;
        if (doc.elementFromPoint(x, y) === body) return { x, y };
      }
    }
    throw new Error("no empty cell on screen");
  });
}

describe("the scroll frame (J8a)", () => {
  beforeEach(() => {
    cy.visit("/scroll-frame");
    cy.get('[data-testid="scroll-frame-panel"]').should("have.length", 3);
    cy.get('[data-testid="scroll-frame-row"]').should("have.length", 40);
  });

  it("a fresh load opens at initialColumn, every part on one offset, the page still", () => {
    cy.get('[data-testid="scroll-frame-demo"]')
      .invoke("attr", "data-initial-column")
      .then((initial) => {
        frame().should(($f) => {
          const el = $f[0] as HTMLElement;
          const col = el.querySelector('[data-testid="scroll-frame-row-body"]') as HTMLElement;
          const w = col.getBoundingClientRect().width / 112;
          expect(el.scrollLeft).to.be.closeTo(Math.max(0, Number(initial)) * w, 1);
        });
      });
    expectOnePosition();
    expectNoPageSideScroll();
    cy.get('[data-testid="demo-position"]').should("not.have.attr", "data-column", "0");
  });

  it("a sideways wheel over a panel, then over the head, moves everything together", () => {
    scrollLeft().then((start) => {
      // Over the third panel's first row (scrolled down to it; the strip stays where it was).
      cy.get('[data-testid="scroll-frame-panel"]')
        .eq(2)
        .find('[data-testid="scroll-frame-row"]')
        .first()
        .then(($row) => {
          const fEl = $row.closest('[data-testid="scroll-frame"]')[0] as HTMLElement;
          fEl.scrollTop +=
            ($row[0] as HTMLElement).getBoundingClientRect().top -
            fEl.getBoundingClientRect().top -
            200;
          expect(fEl.scrollLeft).to.eq(start);
        });
      cy.get('[data-testid="scroll-frame-panel"]')
        .eq(2)
        .find('[data-testid="scroll-frame-row"]')
        .first()
        .then(($row) => {
          const f = (
            $row.closest('[data-testid="scroll-frame"]')[0] as HTMLElement
          ).getBoundingClientRect();
          const r = ($row[0] as HTMLElement).getBoundingClientRect();
          const x = f.left + 600;
          const y = r.top + r.height / 2;
          cy.document().then((doc) => {
            const hit = doc.elementFromPoint(x, y) as HTMLElement;
            expect(
              hit.closest('[data-testid="scroll-frame-panel"]'),
              "the wheel is over a panel",
            ).to.eq($row.closest('[data-testid="scroll-frame-panel"]')[0]);
          });
          mouse("mouseMoved", x, y);
          mouse("mouseWheel", x, y, { deltaX: 240 });
        });
      scrollLeft().should("be.greaterThan", start);
      expectOnePosition();
      scrollLeft().then((afterPanel) => {
        cy.get('[data-testid="demo-head-weeks"]').then(($h) => {
          const f = (
            $h.closest('[data-testid="scroll-frame"]')[0] as HTMLElement
          ).getBoundingClientRect();
          const r = ($h[0] as HTMLElement).getBoundingClientRect();
          mouse("mouseMoved", f.left + 600, r.top + r.height / 2);
          mouse("mouseWheel", f.left + 600, r.top + r.height / 2, { deltaX: 240 });
        });
        scrollLeft().should("be.greaterThan", afterPanel);
        expectOnePosition();
        expectNoPageSideScroll();
      });
    });
  });

  it("the head stays on top, row heads and a span's label at the left", () => {
    frame().then(($f) => {
      const el = $f[0] as HTMLElement;
      el.scrollTop = 600;
      el.scrollLeft += 500;
    });
    cy.wait(50);
    cy.document().should((doc) => {
      const f = (
        doc.querySelector('[data-testid="scroll-frame"]') as HTMLElement
      ).getBoundingClientRect();
      const head = (
        doc.querySelector('[data-testid="scroll-frame-head"]') as HTMLElement
      ).getBoundingClientRect();
      expect(head.top, "the head on top").to.be.closeTo(f.top, 1);
      const rowHeads = [...doc.querySelectorAll('[data-testid="scroll-frame-row-head"]')]
        .map((h) => h.getBoundingClientRect())
        .filter((r) => r.bottom > head.bottom && r.top < f.bottom);
      expect(rowHeads.length).to.be.greaterThan(3);
      for (const r of rowHeads) expect(r.left, "a row head at the left").to.be.closeTo(f.left, 1);
      // The month and week labels in view: each visible span's label starts at the row heads'
      // right edge (or at its own cell when that is further right).
      const rowHeadRight = (rowHeads[0] as DOMRect).right;
      const labels = [...doc.querySelectorAll('[data-testid="scroll-frame-sticky-label"]')]
        .map((l) => ({
          l: l.getBoundingClientRect(),
          cell: (l.parentElement as HTMLElement).getBoundingClientRect(),
        }))
        .filter(({ cell }) => cell.left < rowHeadRight && cell.right > rowHeadRight + 80);
      expect(labels.length, "a month (and maybe a week) passing the row heads").to.be.at.least(1);
      for (const { l } of labels) expect(l.left).to.be.closeTo(rowHeadRight, 3);
    });
  });

  it("a mouse drag of an empty cell 300 px to the left moves the strip by more than 200 px", () => {
    scrollLeft().then((start) => {
      emptyPoint().then(({ x, y }) => {
        mouse("mouseMoved", x, y);
        mouse("mousePressed", x, y);
        for (let dx = 30; dx <= 300; dx += 30) mouse("mouseMoved", x - dx, y);
        mouse("mouseReleased", x - 300, y);
      });
      scrollLeft().should("be.greaterThan", start + 200);
      expectOnePosition();
    });
  });

  it("a click on an empty cell is a click, not a pan", () => {
    scrollLeft().then((start) => {
      emptyPoint().then(({ x, y }) => {
        mouse("mouseMoved", x, y);
        mouse("mousePressed", x, y);
        mouse("mouseReleased", x, y);
      });
      cy.get('[data-testid="demo-clicked"]').should("contain.text", "·");
      scrollLeft().should("eq", start);
    });
  });

  it("the edge auto-scroll: a drag held near the right edge scrolls the strip, release stops it", () => {
    cy.get('[data-testid="demo-drag-chip"]').then(($c) => {
      const f = (
        $c.closest('[data-testid="scroll-frame"]')[0] as HTMLElement
      ).getBoundingClientRect();
      const r = ($c[0] as HTMLElement).getBoundingClientRect();
      const x = r.left + 20;
      const y = r.top + r.height / 2;
      cy.document().then((doc) => {
        expect(
          doc.elementFromPoint(x, y)?.closest('[data-testid="demo-drag-chip"]'),
          "the chip is on top",
        ).to.exist;
      });
      scrollLeft().then((start) => {
        mouse("mouseMoved", x, y);
        mouse("mousePressed", x, y);
        mouse("mouseMoved", x + 40, y);
        mouse("mouseMoved", f.right - 30, y);
        cy.wait(700);
        scrollLeft().should("be.greaterThan", start + 100);
        mouse("mouseReleased", f.right - 30, y);
        scrollLeft().then((stopped) => {
          cy.wait(300);
          scrollLeft().should("be.closeTo", stopped, 1);
        });
        expectOnePosition();
      });
    });
  });

  it("folding and unfolding a panel (a real click) keeps the position and the one offset", () => {
    const clickFold = () =>
      cy
        .get('[data-testid="demo-fold"]')
        .first()
        .then(($b) => {
          const r = ($b[0] as HTMLElement).getBoundingClientRect();
          mouse("mouseMoved", r.left + r.width / 2, r.top + r.height / 2);
          mouse("mousePressed", r.left + r.width / 2, r.top + r.height / 2);
          mouse("mouseReleased", r.left + r.width / 2, r.top + r.height / 2);
        });
    frame().then(($f) => {
      ($f[0] as HTMLElement).scrollLeft += 333;
    });
    scrollLeft().then((before) => {
      clickFold();
      cy.get('[data-testid="scroll-frame-panel"]').first().should("have.attr", "data-folded");
      scrollLeft().should("eq", before);
      clickFold();
      cy.get('[data-testid="scroll-frame-row"]').should("have.length", 40);
      scrollLeft().should("eq", before);
      expectOnePosition();
    });
  });

  it("floating panels: a transparent gap, the panel's ground and border kept in view", () => {
    frame().then(($f) => {
      ($f[0] as HTMLElement).scrollLeft += 700;
    });
    cy.document().should((doc) => {
      const fEl = doc.querySelector('[data-testid="scroll-frame"]') as HTMLElement;
      const f = fEl.getBoundingClientRect();
      const visibleRight = f.left + fEl.clientWidth;
      const panels = [
        ...doc.querySelectorAll('[data-testid="scroll-frame-panel"]'),
      ] as HTMLElement[];
      for (const p of panels) {
        for (const cls of [".udc-scroll-frame-ground", ".udc-scroll-frame-border"]) {
          const r = (p.querySelector(cls) as HTMLElement).getBoundingClientRect();
          expect(r.left, `${cls} at the frame's left`).to.be.closeTo(f.left, 1);
          expect(r.right, `${cls} at the frame's visible right`).to.be.closeTo(visibleRight, 1);
        }
        const radius = getComputedStyle(
          p.querySelector(".udc-scroll-frame-border") as HTMLElement,
        ).borderTopRightRadius;
        expect(parseFloat(radius), "rounded corners").to.be.greaterThan(0);
      }
      // The gap between the first two panels: nothing of a panel is drawn there.
      const a = (panels[0] as HTMLElement).getBoundingClientRect();
      const b = (panels[1] as HTMLElement).getBoundingClientRect();
      expect(b.top - a.bottom, "a gap").to.be.greaterThan(4);
      const y = (a.bottom + b.top) / 2;
      if (y > f.top && y < f.bottom) {
        const hit = doc.elementFromPoint(f.left + 500, y) as HTMLElement;
        expect(hit.closest('[data-testid="scroll-frame-panel"]'), "the gap is no panel's").to.eq(
          null,
        );
        expect(getComputedStyle(hit).backgroundColor).to.match(/rgba\(0, 0, 0, 0\)|transparent/);
      }
    });
  });

  it("one horizontal scrollbar: the frame's own, none per panel", () => {
    cy.document().should((doc) => {
      const fEl = doc.querySelector('[data-testid="scroll-frame"]') as HTMLElement;
      expect(fEl.scrollWidth).to.be.greaterThan(fEl.clientWidth);
      expect(
        fEl.offsetHeight - fEl.clientHeight,
        "a horizontal scrollbar is drawn",
      ).to.be.greaterThan(0);
      const scrollers = [...fEl.querySelectorAll("*")].filter((el) => {
        const o = getComputedStyle(el).overflowX;
        return (o === "auto" || o === "scroll") && el.scrollWidth > el.clientWidth;
      });
      expect(scrollers, "nothing inside scrolls sideways on its own").to.have.length(0);
    });
  });

  it("light and dark: a screenshot of each", () => {
    cy.get('[data-testid="scroll-frame-demo"]').screenshot("scroll-frame-light", {
      overwrite: true,
    });
    cy.visit("/scroll-frame", {
      onBeforeLoad(win) {
        win.localStorage.setItem("udc-theme", "dark");
      },
    });
    cy.get("html").should("have.class", "dark");
    cy.get('[data-testid="scroll-frame-row"]').should("have.length", 40);
    cy.get('[data-testid="scroll-frame-demo"]').screenshot("scroll-frame-dark", {
      overwrite: true,
    });
  });
});
