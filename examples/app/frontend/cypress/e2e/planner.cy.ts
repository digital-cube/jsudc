/*
 * The planner renderer (J8b) on `/planner`: the `work_orders` collection (generated around the
 * seed day, 2026-10-27, a Tuesday) with the host's roster (`rows`, Vesna without a work order)
 * and teams (`groups`), and on `/udc/work_orders` with rows from the field. The drags use the
 * browser's REAL pointer through the DevTools protocol (Cypress's `trigger` moves nothing and
 * scrolls nothing), so what is measured is what a person's mouse does. The browser's clock is
 * pinned to the seed day (Date only: timers run).
 */

export {};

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
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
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
      button: type === "mouseMoved" && !held ? "none" : "left",
      buttons: pressing ? 1 : 0,
      clickCount: type === "mousePressed" || type === "mouseReleased" ? 1 : 0,
      pointerType: "mouse",
    });
    if (type === "mousePressed") held = true;
    if (type === "mouseReleased") held = false;
  });
}

/** Press at `from`, move to `to` in steps, release (or not: `release: false`). */
function drag(
  from: { x: number; y: number },
  to: { x: number; y: number },
  opts: { release?: boolean } = {},
) {
  mouse("mouseMoved", from.x, from.y);
  mouse("mousePressed", from.x, from.y);
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    mouse(
      "mouseMoved",
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    );
  }
  if (opts.release !== false) mouse("mouseReleased", to.x, to.y);
}

const SEED_NOW = Date.UTC(2026, 9, 27, 10);
const NO_SCROLL = { scrollBehavior: false } as const;
const frame = () => cy.get('[data-testid="planner-frame"]');
const scrollLeft = (): Cypress.Chainable<number> => frame().invoke("prop", "scrollLeft");
const rowSel = (who: string) => `[data-testid="planner-row"][data-row="${who}"]`;

/** One day column's width in px, from the strip itself. */
function colWidth(doc: Document): number {
  const body = doc.querySelector('[data-testid="scroll-frame-row-body"]') as HTMLElement;
  const days = Number(
    (doc.querySelector('[data-testid="planner"]') as HTMLElement).getAttribute("data-days"),
  );
  return body.getBoundingClientRect().width / days;
}

/** `YYYY-MM-DD` plus `n` days. */
function plusDays(day: string, n: number): string {
  const t = new Date(`${day}T12:00:00Z`).getTime() + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

interface Picked {
  id: string;
  first: string;
  center: { x: number; y: number };
}

/**
 * A draggable bar of `who`'s row that lies wholly in view, with room for `shift` days on the
 * same side, away from the edge auto-scroll's zones.
 */
function pickBar(who: string, shift: number): Cypress.Chainable<Picked> {
  showRow(who);
  return cy.document().then((doc) => {
    const f = (
      doc.querySelector('[data-testid="planner-frame"]') as HTMLElement
    ).getBoundingClientRect();
    const head = (
      doc.querySelector('[data-testid="scroll-frame-head"]') as HTMLElement
    ).getBoundingClientRect();
    const w = colWidth(doc);
    const left = f.left + 192 + 60;
    const right = f.right - 80;
    const bars = [
      ...doc.querySelectorAll<HTMLElement>(`${rowSel(who)} [data-testid="planner-bar"]`),
    ];
    for (const bar of bars) {
      if (bar.dataset.draggable === undefined) continue;
      const r = bar.getBoundingClientRect();
      const x = r.left + Math.min(r.width / 2, w / 2);
      const y = r.top + r.height / 2;
      if (r.left < left || r.right > right || r.top < head.bottom + 4 || r.bottom > f.bottom - 8)
        continue;
      if (x + shift * w < left || x + shift * w > right) continue;
      // Nothing on top of it (the sticky row heads, the head).
      if (doc.elementFromPoint(x, y)?.closest('[data-testid="planner-bar"]') !== bar) continue;
      return { id: bar.dataset.id as string, first: bar.dataset.first as string, center: { x, y } };
    }
    throw new Error(`no draggable bar of ${who} in view`);
  });
}

/** Scroll the frame down (not sideways) until `who`'s row is just under the head. */
function showRow(who: string) {
  cy.get(rowSel(who)).then(($r) => {
    const el = $r.closest('[data-testid="planner-frame"]')[0] as HTMLElement;
    const head = (
      el.querySelector('[data-testid="scroll-frame-head"]') as HTMLElement
    ).getBoundingClientRect();
    const r = ($r[0] as HTMLElement).getBoundingClientRect();
    el.scrollTop += r.top - head.bottom - 8;
  });
  cy.wait(50);
}

/** The vertical middle of `who`'s first line, in viewport px. */
function rowY(who: string): Cypress.Chainable<number> {
  return cy.get(`${rowSel(who)} [data-testid="scroll-frame-row-body"]`).then(($b) => {
    const r = ($b[0] as HTMLElement).getBoundingClientRect();
    return r.top + Math.min(r.height / 2, 18);
  });
}

describe("the planner renderer (J8b) on /planner", () => {
  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/planner");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
  });

  it("loads the host's rows in its teams, the empty one too, today two days in", () => {
    cy.get('[data-testid="planner-group-toggle"]').then(($t) => {
      expect([...$t].map((t) => t.getAttribute("data-group"))).to.deep.eq([
        "north",
        "south",
        "service",
      ]);
    });
    cy.get('[data-testid="planner-row"]').then(($r) => {
      const rows = [...$r].map((r) => r.getAttribute("data-row"));
      expect(rows.slice(0, 9)).to.deep.eq([
        "Aleksa Marković",
        "Bojana Ilić",
        "Dejan Stojanović",
        "Jelena Pavlović",
        "Marko Nikolić",
        "Nikola Đorđević",
        "Sanja Kostić",
        "Stefan Jovanović",
        "Vesna Jović",
      ]);
      // The orders with nobody yet: the no-value row, last.
      expect(rows[9]).to.eq("");
    });
    cy.get(`${rowSel("Vesna Jović")} [data-testid="planner-bar"]`).should("not.exist");
    cy.get('[data-testid="planner-day"][data-today]').should("have.attr", "data-day", "2026-10-27");
    // The strip opens 5 weeks before today's week (2026-09-21), today two days in.
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-09-21");
    cy.document().then((doc) => {
      const w = colWidth(doc);
      scrollLeft().should("be.closeTo", 34 * w, 2);
    });
    // The toolbar counts work orders, not drawn bars (an order of two technicians is one).
    cy.get('[data-testid="row-count"]').invoke("text").should("match", /\d/);
    cy.get('[data-testid="planner-day"][data-day="2026-11-11"]').should("have.attr", "data-off");
    cy.get('[data-testid="bar-late"]').should("exist");
  });

  it("folds a team and every team from the corner; the strip does not move", () => {
    frame().then(($f) => {
      ($f[0] as HTMLElement).scrollLeft += 300;
    });
    scrollLeft().then((before) => {
      // Cypress's click scrolls its target into view first; a person's click does not.
      cy.get('[data-testid="planner-group-toggle"][data-group="north"]').click(NO_SCROLL);
      cy.get(rowSel("Aleksa Marković")).should("not.exist");
      cy.get(rowSel("Jelena Pavlović")).should("exist");
      scrollLeft().should("be.closeTo", before, 1);
      cy.get('[data-testid="planner-fold-all"]').click(NO_SCROLL);
      cy.get(rowSel("Jelena Pavlović")).should("not.exist");
      cy.get('[data-testid="planner-fold-all"]').click(NO_SCROLL);
      cy.get(rowSel("Aleksa Marković")).should("exist");
      scrollLeft().should("be.closeTo", before, 1);
    });
  });

  it("drags a bar to another person and a week later with the real pointer", () => {
    pickBar("Aleksa Marković", 7).then((bar) => {
      cy.document().then((doc) => {
        const w = colWidth(doc);
        rowY("Bojana Ilić").then((y) => {
          drag(bar.center, { x: bar.center.x + 7 * w, y });
        });
      });
      const day = plusDays(bar.first, 7);
      cy.get('[data-testid="planner-last-change"]').should(
        "contain.text",
        `move: Aleksa Marković → Bojana Ilić, ${day}`,
      );
      cy.get(`${rowSel("Bojana Ilić")} [data-testid="planner-bar"][data-id="${bar.id}"]`).should(
        "have.attr",
        "data-first",
        day,
      );
      // Written: a fresh load draws it there.
      cy.visit("/planner");
      cy.get(`${rowSel("Bojana Ilić")} [data-testid="planner-bar"][data-id="${bar.id}"]`).should(
        "have.attr",
        "data-first",
        day,
      );
    });
  });

  it('a drop answered "handled" sends nothing of the planner\'s, lists the window again, keeps the position', () => {
    cy.intercept("POST", "**/udc/mutate").as("mutate");
    cy.get('[data-testid="planner-writes-host"]').click();
    frame().then(($f) => {
      ($f[0] as HTMLElement).scrollLeft += 120;
    });
    scrollLeft().then((before) => {
      pickBar("Dejan Stojanović", -7).then((bar) => {
        cy.intercept("POST", "**/udc/list").as("list");
        cy.document().then((doc) => {
          const w = colWidth(doc);
          drag(bar.center, { x: bar.center.x - 7 * w, y: bar.center.y });
        });
        cy.wait("@mutate");
        cy.wait("@list");
        const day = plusDays(bar.first, -7);
        cy.get(
          `${rowSel("Dejan Stojanović")} [data-testid="planner-bar"][data-id="${bar.id}"]`,
        ).should("have.attr", "data-first", day);
        // One write: the host's. The planner sent none of its own.
        cy.get("@mutate.all").should("have.length", 1);
        scrollLeft().should("be.closeTo", before, 1);
      });
    });
  });

  it("refuses a drop on a weekend (canDrop): nothing is written", () => {
    cy.intercept("POST", "**/udc/mutate").as("mutate");
    pickBar("Marko Nikolić", 7).then((bar) => {
      const dow = new Date(`${bar.first}T12:00:00Z`).getUTCDay();
      // Days to the next Saturday.
      const shift = (6 - dow + 7) % 7 || 7;
      cy.document().then((doc) => {
        const w = colWidth(doc);
        drag(bar.center, { x: bar.center.x + shift * w, y: bar.center.y }, { release: false });
        cy.get(`${rowSel("Marko Nikolić")}`).should("have.attr", "data-refused");
        mouse("mouseReleased", bar.center.x + shift * w, bar.center.y);
      });
      cy.wait(300);
      cy.get("@mutate.all").should("have.length", 0);
      cy.get(`[data-testid="planner-bar"][data-id="${bar.id}"]`)
        .first()
        .should("have.attr", "data-first", bar.first);
    });
  });

  it("a bar dragged to the edge scrolls the strip; Escape drops nothing", () => {
    cy.intercept("POST", "**/udc/mutate").as("mutate");
    pickBar("Sanja Kostić", 0).then((bar) => {
      scrollLeft().then((before) => {
        frame().then(($f) => {
          const f = ($f[0] as HTMLElement).getBoundingClientRect();
          drag(bar.center, { x: f.right - 12, y: bar.center.y }, { release: false });
        });
        scrollLeft().should("be.greaterThan", before + 100);
        cy.get("body").type("{esc}");
        mouse("mouseReleased", 10, 10);
        cy.wait(300);
        cy.get("@mutate.all").should("have.length", 0);
      });
    });
  });

  it("a click on a day is onDayOpen", () => {
    cy.get(
      '[data-testid="planner-day"][data-day="2026-10-29"] [data-testid="planner-day-open"]',
    ).click();
    cy.get('[data-testid="planner-opened-day"]').should("have.text", "Opened 2026-10-29");
  });

  it("a search that finds nothing leaves every host row drawn, the strip where it was", () => {
    scrollLeft().then((before) => {
      cy.get('[data-testid="search-input"]').type("no such customer");
      cy.get('[data-testid="planner-bar"]').should("not.exist");
      cy.get('[data-testid="planner-row"]').should("have.length", 9);
      cy.get('[data-testid="row-count"]').should("contain.text", "0");
      scrollLeft().should("be.closeTo", before, 1);
    });
  });

  it("loads more weeks at either end without moving what is on screen", () => {
    // The right end: four more weeks after.
    frame().then(($f) => {
      const el = $f[0] as HTMLElement;
      el.scrollLeft = el.scrollWidth;
    });
    cy.get('[data-testid="planner"]').should("have.attr", "data-days", "140");
    // The left end: four more weeks before; the first day on screen stays 2026-09-21.
    frame().then(($f) => {
      ($f[0] as HTMLElement).scrollLeft = 0;
    });
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-08-24");
    cy.document().should((doc) => {
      const w = colWidth(doc);
      const el = doc.querySelector('[data-testid="planner-frame"]') as HTMLElement;
      expect(el.scrollLeft).to.be.closeTo(28 * w, 2);
    });
  });
});

describe("the planner renderer on /udc/work_orders: rows from the field", () => {
  beforeEach(() => {
    cy.reseed();
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/udc/work_orders");
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
  });

  it("a row per technician the work orders hold, by name, the unassigned last; no team", () => {
    cy.get('[data-testid="planner-group-toggle"]').should("not.exist");
    cy.get('[data-testid="planner-row"]').then(($r) => {
      const rows = [...$r].map((r) => r.getAttribute("data-row"));
      expect(rows).to.not.include("Vesna Jović");
      expect(rows.at(-1)).to.eq("");
      expect(rows.slice(0, -1)).to.deep.eq(
        [...rows.slice(0, -1)].sort((a, b) => (a as string).localeCompare(b as string)),
      );
    });
    // An order of two technicians is drawn in both rows.
    cy.document().then((doc) => {
      const ids = [...doc.querySelectorAll<HTMLElement>('[data-testid="planner-bar"]')].map(
        (b) => b.dataset.id,
      );
      expect(new Set(ids).size).to.be.lessThan(ids.length);
    });
  });
});
