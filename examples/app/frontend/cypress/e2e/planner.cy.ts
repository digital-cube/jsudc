/*
 * The planner renderer (J8b, J8c) on `/planner`: the `work_orders` collection (generated around the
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
  opts: { release?: boolean; steps?: number } = {},
) {
  mouse("mouseMoved", from.x, from.y);
  mouse("mousePressed", from.x, from.y);
  const steps = opts.steps ?? 8;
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

/** A screenshot for the ticket at the size the headless window captures, then back. */
function shot(name: string) {
  const { viewportWidth, viewportHeight } = Cypress.config();
  cy.viewport(1280, 720);
  cy.wait(300);
  cy.screenshot(name, { capture: "viewport" });
  cy.viewport(viewportWidth, viewportHeight);
}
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
    // J8c's unplaced column folded to its strip: the grid as wide as J8b's (the drags below
    // need a week of room in view). The J8c block below draws it open.
    cy.visit("/planner", {
      onBeforeLoad: (w) => w.localStorage.setItem("udc:planner:unplaced-folded:work_orders", "1"),
    });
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
      // The orders with nobody yet are in the unplaced column (J8c), not a row of the grid.
      expect(rows).to.have.length(9);
    });
    // (Folded to its strip here: its count, 4 with nobody and 4 open with no day.)
    cy.get('[data-testid="planner-unplaced-count"]').should("have.text", "8");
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

  it("a row per technician the work orders hold, by name, the unassigned in the column; no team", () => {
    cy.get('[data-testid="planner-group-toggle"]').should("not.exist");
    cy.get('[data-testid="planner-row"]').then(($r) => {
      const rows = [...$r].map((r) => r.getAttribute("data-row"));
      expect(rows).to.not.include("Vesna Jović");
      // J8c: the orders with nobody are in the unplaced column.
      expect(rows).to.not.include("");
      expect(rows).to.deep.eq([...rows].sort((a, b) => (a as string).localeCompare(b as string)));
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

// --- J8c: the Day preset, the unplaced column, the keyboard ------------------------------------

const K = Cypress.Keyboard.Keys;
const UNPLACED = '[data-testid="planner-unplaced"]';
const focused = () => cy.focused();

/** The centre of an element, in the app's viewport px. */
function centreOf(el: Element) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** `el` lies inside the frame's visible box (under its sticky head, right of the row heads). */
function inView(doc: Document, el: Element) {
  const f = (
    doc.querySelector('[data-testid="planner-frame"]') as HTMLElement
  ).getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return (
    r.left >= f.left - 1 && r.right <= f.right + 1 && r.top >= f.top - 1 && r.bottom <= f.bottom + 1
  );
}

/** The AUT frame's accessibility tree, as the browser builds it (DevTools protocol). */
function axTree(): Cypress.Chainable<{ role: string; name: string }[]> {
  type Frame = { frame: { id: string; url: string }; childFrames?: Frame[] };
  const find = (f: Frame): string | null => {
    if (/\/planner/.test(f.frame.url)) return f.frame.id;
    for (const c of f.childFrames ?? []) {
      const hit = find(c);
      if (hit) return hit;
    }
    return null;
  };
  return cdp("Page.getFrameTree", {}).then((res) => {
    const id = find((res as { frameTree: Frame }).frameTree);
    return cdp("Accessibility.getFullAXTree", id ? { frameId: id } : {}).then((tree) =>
      (
        tree as {
          nodes: { role?: { value?: string }; name?: { value?: string }; ignored?: boolean }[];
        }
      ).nodes
        .filter((n) => !n.ignored)
        .map((n) => ({ role: String(n.role?.value ?? ""), name: String(n.name?.value ?? "") })),
    );
  });
}

describe("the planner (J8c) on /planner: the Day, the unplaced column, the keyboard", () => {
  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/planner", {
      onBeforeLoad: (w) => w.localStorage.removeItem("udc:planner:unplaced-folded:work_orders"),
    });
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
  });

  it("the Day preset: one day, cards side by side, its day in the URL across a reload", () => {
    cy.get('[data-testid="planner-preset-day"]').click();
    cy.get('[data-testid="planner"]')
      .should("have.attr", "data-preset", "day")
      .and("have.attr", "data-from", "2026-10-27");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);
    cy.get('[data-testid="planner-bar"]').should("not.exist");
    // The host's rows and teams are the Week's.
    cy.get('[data-testid="planner-row"]').should("have.length", 9);
    cy.get('[data-testid="planner-day-next"]').click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-10-28");
    cy.location("search").should("contain", "preset=day").and("contain", "date=2026-10-28");
    cy.reload();
    cy.get('[data-testid="planner"]')
      .should("have.attr", "data-preset", "day")
      .and("have.attr", "data-from", "2026-10-28");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 0);
    // The one day fits the frame: nothing to scroll sideways; the column is beside it.
    frame().should(($f) => {
      const el = $f[0] as HTMLElement;
      expect(el.scrollWidth).to.be.at.most(el.clientWidth + 1);
    });
    cy.get(UNPLACED).should("be.visible");
    // A row's cards are side by side: two cards of one row share a line (the same top).
    cy.document().then((doc) => {
      const rows = [...doc.querySelectorAll('[data-testid="planner-row"]')];
      const full = rows.find((r) => r.querySelectorAll('[data-testid="planner-card"]').length > 1);
      if (!full) return;
      const [a, b] = [...full.querySelectorAll('[data-testid="planner-card"]')];
      expect(
        Math.abs(
          (a as Element).getBoundingClientRect().top - (b as Element).getBoundingClientRect().top,
        ),
      ).to.be.lessThan(2);
    });
    cy.get('[data-testid="planner-day-today"]').click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-10-27");
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);
    shot("j8c-day-preset-light");
    cy.get('[data-testid="planner-preset-weeks"]').click();
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
  });

  it("a card of the unplaced column dragged onto a person's day, and back, with the real pointer", () => {
    cy.get(`${UNPLACED} [data-testid="planner-unplaced-count"]`).should("have.text", "8");
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get('[data-testid="theme-toggle"]').should("have.attr", "data-theme", "dark");
    shot("j8c-week-unplaced-dark");
    cy.get('[data-testid="theme-toggle"]').click();
    showRow("Vesna Jović");
    cy.get('[data-testid="planner-unplaced-undated"] [data-testid="planner-card"]')
      .first()
      .then(($c) => {
        const id = ($c[0] as HTMLElement).dataset.id as string;
        const from = centreOf($c[0] as Element);
        cy.get('[data-testid="planner-day"][data-day="2026-10-28"]').then(($d) => {
          const x = centreOf($d[0] as Element).x;
          // In one move: a path from the column crosses the strip's right edge, whose
          // auto-scroll would move the strip under the pointer (as it should).
          rowY("Vesna Jović").then((y) => drag(from, { x, y }, { steps: 1 }));
        });
        cy.get('[data-testid="planner-last-change"]').should(
          "contain.text",
          "move: — → Vesna Jović, 2026-10-28..2026-10-28",
        );
        const bar = `${rowSel("Vesna Jović")} [data-testid="planner-bar"][data-id="${id}"]`;
        cy.get(bar).should("have.attr", "data-first", "2026-10-28");
        cy.get(`${UNPLACED} [data-id="${id}"]`).should("not.exist");
        // And back: the bar onto the column takes Vesna off; the order keeps its day.
        cy.get(bar).then(($b) => {
          const r = ($b[0] as HTMLElement).getBoundingClientRect();
          const start = { x: r.left + Math.min(r.width / 2, 20), y: r.top + r.height / 2 };
          cy.get(UNPLACED).then(($u) => drag(start, centreOf($u[0] as Element)));
        });
        cy.get('[data-testid="planner-last-change"]').should(
          "contain.text",
          "move: Vesna Jović → —, 2026-10-28..2026-10-28",
        );
        cy.get(bar).should("not.exist");
        cy.get(
          `[data-testid="planner-unplaced-dated"] [data-testid="planner-card"][data-id="${id}"]`,
        ).should("exist");
      });
  });

  it("folds the column to a strip with its count; kept across a reload; the strip does not move", () => {
    scrollLeft().then((before) => {
      cy.get('[data-testid="planner-unplaced-toggle"]').click(NO_SCROLL);
      cy.get(UNPLACED).should("have.attr", "data-folded");
      cy.get(`${UNPLACED} [data-testid="planner-unplaced-count"]`).should("have.text", "8");
      cy.get('[data-testid="planner-unplaced-body"]').should("not.exist");
      scrollLeft().should("be.closeTo", before, 1);
    });
    cy.reload();
    cy.get(UNPLACED).should("have.attr", "data-folded");
    cy.get('[data-testid="planner-unplaced-toggle"]').click(NO_SCROLL);
    cy.get(UNPLACED).should("not.have.attr", "data-folded");
  });

  it("the keyboard alone: arrows to a bar, M, Move to…, Space on the buttons; focus kept in view", () => {
    // Into the grid: its one tab stop, after the corner's buttons.
    cy.get('[data-testid="planner-today"]').focus();
    cy.press(K.TAB);
    focused().should("have.attr", "data-nav-line", "row:Aleksa Marković");
    // Right until a bar of Aleksa's has the focus.
    const toBar = (n: number): void => {
      focused().then(($f) => {
        if (($f[0] as HTMLElement).dataset.testid === "planner-bar" || n === 0) return;
        cy.press(K.RIGHT);
        toBar(n - 1);
      });
    };
    toBar(20);
    focused().should("have.attr", "data-testid", "planner-bar");
    focused().then(($b) => {
      const id = ($b[0] as HTMLElement).dataset.id as string;
      const first = ($b[0] as HTMLElement).dataset.first as string;
      cy.press("m");
      cy.get('[data-testid="planner-move-to-dialog"]').should("be.visible");
      cy.get('[data-testid="planner-move-to-row"]').select("Vesna Jović");
      cy.get('[data-testid="planner-move-to-confirm"]').focus();
      cy.press(K.SPACE);
      cy.get('[data-testid="planner-move-to-dialog"]').should("not.exist");
      cy.get('[data-testid="planner-last-change"]').should(
        "contain.text",
        `move: Aleksa Marković → Vesna Jović, ${first}`,
      );
      cy.get(`${rowSel("Vesna Jović")} [data-testid="planner-bar"][data-id="${id}"]`).should(
        "exist",
      );
      // The focus followed it.
      focused().should("have.attr", "data-id", id).and("have.attr", "data-row", "Vesna Jović");
    });
    // End / Home along the strip: the strip scrolls so the focus stays in view.
    scrollLeft().then((before) => {
      cy.press(K.END);
      scrollLeft().should("be.greaterThan", before + 200);
      cy.document().then((doc) =>
        focused().should(($f) => expect(inView(doc, $f[0] as Element)).to.eq(true)),
      );
    });
    // Home: the window's first day. Reaching the strip's left end loads `load_weeks` more at the
    // left, and the focus keeps its day: its column is then the days added.
    cy.get('[data-testid="planner"]')
      .invoke("attr", "data-from")
      .then((from0) => {
        cy.press(K.HOME);
        cy.document().then((doc) =>
          focused().should(($f) => expect(inView(doc, $f[0] as Element)).to.eq(true)),
        );
        cy.get('[data-testid="planner"]').should(($p) =>
          expect($p.attr("data-from")).not.to.eq(from0),
        );
        cy.get('[data-testid="planner"]')
          .invoke("attr", "data-from")
          .then((from1) => {
            const added = Math.round(
              (Date.parse(`${from0}T00:00:00Z`) - Date.parse(`${from1}T00:00:00Z`)) / 86_400_000,
            );
            focused().should("have.attr", "data-nav-col", String(added));
            // PageDown: a week on.
            cy.press(K.PAGEDOWN);
            focused().should("have.attr", "data-nav-col", String(added + 7));
          });
      });
  });

  it("the grid's roles and names in the browser's accessibility tree", () => {
    axTree().then((nodes) => {
      const of = (role: string) => nodes.filter((n) => n.role === role);
      expect(of("grid").map((n) => n.name)).to.deep.eq(["Planner"]);
      expect(of("row").length).to.be.greaterThan(10);
      expect(of("rowheader").map((n) => n.name)).to.include("Vesna Jović");
      expect(of("columnheader").length).to.be.greaterThan(100);
      expect(of("columnheader").map((n) => n.name)).to.include("Tuesday, October 27, 2026");
      expect(of("gridcell").length).to.be.greaterThan(20);
      expect(of("button").some((n) => / from .* to .*/.test(n.name) || /, on /.test(n.name))).to.eq(
        true,
      );
      expect(of("region").map((n) => n.name)).to.include("Unassigned");
    });
  });
});

// --- the Day over a range of days (Vivex 1/5) ------------------------------------------------

describe("the planner's Day over a range of days on /planner", () => {
  const visitRange = (from: string, to: string) => {
    cy.visit(`/planner?preset=day&date=${from}&to=${to}`, {
      // The unplaced column folded: the grid's columns as wide as the page allows.
      onBeforeLoad: (w) => w.localStorage.setItem("udc:planner:unplaced-folded:work_orders", "1"),
    });
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);
  };
  const headDays = () =>
    cy
      .get('[data-testid="planner-day"]')
      .then(($d) => [...$d].map((d) => (d as HTMLElement).dataset.day));

  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    cy.clock(SEED_NOW, ["Date"]);
  });

  it("a column per day; a card dragged by one of its days to another person's day moves by that distance", () => {
    visitRange("2026-10-26", "2026-10-30");
    cy.get('[data-testid="planner"]').should("have.attr", "data-days", "5");
    headDays().should("deep.eq", [
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
    ]);
    cy.get('[data-testid="planner-day"][data-today]').should("have.attr", "data-day", "2026-10-27");
    // Five days fit the page (the token's 10rem at least each): they share its width, nothing
    // scrolls sideways.
    frame().should(($f) => {
      const el = $f[0] as HTMLElement;
      expect(el.scrollWidth).to.be.at.most(el.clientWidth + 1);
    });
    shot("day-range-5-light");
    // A card of an order over several days, not in the last column, in a row with a row below.
    cy.document().then((doc) => {
      const rows = [...doc.querySelectorAll<HTMLElement>('[data-testid="planner-row"]')];
      // Sideways, both ends of the drag in view, away from the edge auto-scroll's zones.
      const f = (
        doc.querySelector('[data-testid="planner-frame"]') as HTMLElement
      ).getBoundingClientRect();
      const inStrip = (x: number) => x > f.left + 192 + 40 && x < f.right - 60;
      for (let i = 0; i < rows.length - 1; i++) {
        const a = rows[i] as HTMLElement;
        const b = rows[i + 1] as HTMLElement;
        for (const card of a.querySelectorAll<HTMLElement>('[data-testid="planner-card"]')) {
          const col = Number(card.dataset.navCol);
          if (card.dataset.first === card.dataset.last || col >= 4) continue;
          if (card.dataset.draggable === undefined) continue;
          const id = card.dataset.id as string;
          if (b.querySelector(`[data-id="${id}"]`)) continue;
          const target = b.querySelector(
            `[data-testid="planner-day-cell"][data-nav-col="${col + 1}"]`,
          );
          if (!target || !inStrip(card.getBoundingClientRect().left + 24)) continue;
          if (!inStrip(centreOf(target).x)) continue;
          const who = a.dataset.row as string;
          const to = b.dataset.row as string;
          const first = card.dataset.first as string;
          const last = card.dataset.last as string;
          showRow(who);
          cy.get(
            `${rowSel(who)} [data-testid="planner-card"][data-id="${id}"][data-nav-col="${col}"]`,
          ).then(($c) => {
            const r = ($c[0] as HTMLElement).getBoundingClientRect();
            const start = { x: r.left + 24, y: r.top + r.height / 2 };
            cy.get(
              `${rowSel(to)} [data-testid="planner-day-cell"][data-nav-col="${col + 1}"]`,
            ).then(($t) => drag(start, centreOf($t[0] as Element)));
          });
          cy.get('[data-testid="planner-last-change"]').should(
            "contain.text",
            `move: ${who} → ${to}, ${plusDays(first, 1)}..${plusDays(last, 1)}`,
          );
          cy.get(
            `${rowSel(to)} [data-testid="planner-card"][data-id="${id}"][data-nav-col="${col + 1}"]`,
          ).should("exist");
          return;
        }
      }
      throw new Error("no order over several days to drag in the range");
    });
  });

  it("‹ › move by the range's length; Today goes back to one day; the URL keeps it across a reload", () => {
    visitRange("2026-10-26", "2026-10-30");
    cy.get('[data-testid="planner-day-label"]')
      .should("contain.text", "26")
      .and("contain.text", "30");
    cy.get('[data-testid="planner-day-next"]').click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-10-31");
    cy.location("search").should("contain", "date=2026-10-31").and("contain", "to=2026-11-04");
    cy.reload();
    cy.get('[data-testid="planner"]')
      .should("have.attr", "data-from", "2026-10-31")
      .and("have.attr", "data-days", "5");
    cy.get('[data-testid="planner-day-prev"]').click();
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-10-26");
    cy.get('[data-testid="planner-day-today"]').click();
    cy.get('[data-testid="planner"]')
      .should("have.attr", "data-days", "1")
      .and("have.attr", "data-from", "2026-10-27");
    cy.location("search").should("not.contain", "to=");
  });

  it("more than 31 days: cut to 31, the columns scroll sideways under fixed row heads; the keyboard follows", () => {
    visitRange("2026-10-01", "2026-12-31");
    cy.get('[data-testid="planner"]').should("have.attr", "data-days", "31");
    cy.get('[data-testid="planner-day"]').should("have.length", 31);
    cy.get('[data-testid="planner-day"]').last().should("have.attr", "data-day", "2026-10-31");
    frame().should(($f) => {
      const el = $f[0] as HTMLElement;
      expect(el.scrollWidth).to.be.greaterThan(el.clientWidth + 1000);
    });
    // A column is the token's 10rem at least.
    cy.get('[data-testid="planner-day"]')
      .first()
      .should(($d) =>
        expect(($d[0] as HTMLElement).getBoundingClientRect().width).to.be.at.least(159),
      );
    // The grid's one tab stop, then End: the last day of the row, scrolled into view.
    cy.get('[data-testid="planner-frame"] [data-nav-line^="row:"][tabindex="0"]').first().focus();
    cy.press(K.HOME);
    focused().should("have.attr", "data-nav-col", "0");
    cy.press(K.RIGHT);
    focused().should("have.attr", "data-nav-col", "1");
    scrollLeft().then((before) => {
      cy.press(K.END);
      focused().should("have.attr", "data-nav-col", "30");
      scrollLeft().should("be.greaterThan", before + 1000);
      cy.document().then((doc) =>
        focused().should(($f) => expect(inView(doc, $f[0] as Element)).to.eq(true)),
      );
    });
    // The row heads stay at the frame's left while the days scroll.
    cy.document().then((doc) => {
      const f = (
        doc.querySelector('[data-testid="planner-frame"]') as HTMLElement
      ).getBoundingClientRect();
      const head = doc.querySelector('[data-testid="scroll-frame-row-head"]') as HTMLElement;
      expect(Math.abs(head.getBoundingClientRect().left - f.left)).to.be.lessThan(16);
    });
    shot("day-range-31-scrolled");
    // PageDown: the next 31 days.
    cy.press(K.PAGEDOWN);
    cy.get('[data-testid="planner"]')
      .should("have.attr", "data-from", "2026-11-01")
      .and("have.attr", "data-days", "31");
    cy.location("search").should("contain", "to=2026-12-01");
  });
});

describe('hideEmptyRows on /planner: "Show free people" off', () => {
  const VESNA = "Vesna Jović";
  /** A work order of Vesna's (she has none in the seed) on `day`. */
  const vesnaOrder = (day: string) =>
    cy.udc("mutate", {
      collection: "work_orders",
      op: "insert",
      row: {
        title: "Vesna's boiler",
        customer_name: "Free person's order",
        scheduled_for: day,
        scheduled_to: day,
        technicians: [VESNA],
        status: "planned",
      },
    });
  const open = () => {
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/planner", {
      onBeforeLoad: (w) => w.localStorage.setItem("udc:planner:unplaced-folded:work_orders", "1"),
    });
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
    cy.get('[data-testid="planner-show-free"]').click(NO_SCROLL);
    cy.get('[data-testid="planner-show-free"]').should("have.attr", "data-state", "unchecked");
  };
  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
  });

  it("only the people with an order in the weeks shown; her team counts its rows drawn; Move to… offers her", () => {
    open();
    cy.get(rowSel(VESNA)).should("not.exist");
    cy.get('[data-testid="planner-row"]').should("have.length", 8);
    cy.get('[data-testid="planner-group-toggle"][data-group="service"]')
      .find('[data-testid="planner-group-count"]')
      // The count's noun is this collection's (`TBL_WORK_ORDERS.PLANNER_ROWS`), not "rows".
      .should("have.text", "2 technicians");
    // "Move to…" lists every person, the hidden one too.
    cy.get(`${rowSel("Aleksa Marković")} [data-testid="planner-bar"][data-draggable]`)
      .first()
      .focus();
    cy.press("m");
    cy.get('[data-testid="planner-move-to-dialog"]').should("be.visible");
    cy.get('[data-testid="planner-move-to-row"] option').then(($o) => {
      expect([...$o].map((o) => (o as HTMLOptionElement).value)).to.include(VESNA);
    });
    cy.get('[data-testid="planner-move-to-cancel"]').click();
    // On again: everyone, as before.
    cy.get('[data-testid="planner-show-free"]').click(NO_SCROLL);
    cy.get(rowSel(VESNA)).should("exist");
    cy.get('[data-testid="planner-row"]').should("have.length", 9);
  });

  it("an order of hers in the weeks the strip loads: her row appears, the strip keeps its days", () => {
    // Before the opening window (2026-09-21 …): in the four weeks loaded at the left end.
    vesnaOrder("2026-09-02");
    open();
    cy.get(rowSel(VESNA)).should("not.exist");
    frame().then(($f) => {
      ($f[0] as HTMLElement).scrollLeft = 0;
    });
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-08-24");
    cy.get(`${rowSel(VESNA)} [data-testid="planner-bar"]`).should("have.length", 1);
    // In its place: the last of her team, the last row.
    cy.get('[data-testid="planner-row"]').last().should("have.attr", "data-row", VESNA);
    // The first day on screen is still 2026-09-21.
    cy.document().should((doc) => {
      const w = colWidth(doc);
      const el = doc.querySelector('[data-testid="planner-frame"]') as HTMLElement;
      expect(el.scrollLeft).to.be.closeTo(28 * w, 2);
    });
  });

  it("picking up the only bar of a row keeps the row while dragging; it goes once the write settles", () => {
    vesnaOrder("2026-10-28");
    open();
    cy.intercept("POST", "**/udc/mutate").as("mutate");
    pickBar(VESNA, 0).then((bar) => {
      rowY("Stefan Jovanović").then((y) => {
        drag(bar.center, { x: bar.center.x, y }, { release: false });
        cy.get('[data-testid="planner"]').should("have.attr", "data-dragging");
        // Over Stefan's row with her only bar: her row is still there, the rows did not change.
        cy.get(rowSel(VESNA)).should("exist");
        cy.get('[data-testid="planner-row"]').should("have.length", 9);
        shot("planner-hide-empty-rows-dragging");
        mouse("mouseReleased", bar.center.x, y);
      });
      cy.wait("@mutate");
      cy.get('[data-testid="planner-last-change"]').should(
        "contain.text",
        `move: ${VESNA} → Stefan Jovanović`,
      );
      cy.get(rowSel(VESNA)).should("not.exist");
      cy.get(
        `${rowSel("Stefan Jovanović")} [data-testid="planner-bar"][data-id="${bar.id}"]`,
      ).should("exist");
    });
  });
});

// --- renderCardActions: the host's "Assign" under the unplaced column's cards ------------------

describe("renderCardActions on /planner: Assign under the unplaced column's cards", () => {
  const ASSIGN = '[data-testid="planner-assign"]';
  const cardSel = (id: string) => `${UNPLACED} [data-testid="planner-card"][data-id="${id}"]`;
  const assignSel = (id: string) =>
    `${UNPLACED} [data-testid="planner-card-actions"][data-id="${id}"] ${ASSIGN}`;

  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/planner", {
      onBeforeLoad: (w) => w.localStorage.removeItem("udc:planner:unplaced-folded:work_orders"),
    });
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
    cy.get(`${UNPLACED} [data-testid="planner-unplaced-count"]`).should("have.text", "8");
  });

  it("each unplaced card has its Assign in its frame, outside its button; the grid's bars none", () => {
    cy.get(`${UNPLACED} [data-testid="planner-card"]`).then(($cards) => {
      cy.get(`${UNPLACED} [data-testid="planner-card-actions"]`).should(
        "have.length",
        $cards.length,
      );
      for (const card of $cards.toArray()) {
        const frame = card.parentElement as HTMLElement;
        expect(frame.dataset.testid).to.eq("planner-card-frame");
        const actions = frame.querySelector('[data-testid="planner-card-actions"]') as HTMLElement;
        expect(card.contains(actions)).to.eq(false);
        expect(actions.getAttribute("role")).to.eq("group");
        // Under the card's content, inside the frame's box.
        const c = card.getBoundingClientRect();
        const a = actions.getBoundingClientRect();
        const f = frame.getBoundingClientRect();
        expect(a.top).to.be.at.least(c.bottom - 1);
        expect(a.bottom).to.be.at.most(f.bottom + 1);
        expect(a.left).to.be.at.least(f.left - 1);
      }
    });
    cy.get('[data-testid="planner-frame"] [data-testid="planner-card-actions"]').should(
      "not.exist",
    );
    cy.get(UNPLACED).scrollIntoView();
    shot("card-actions-unplaced-light");
  });

  it("a real press on Assign and a move drag nothing; its click opens the host's menu, not the order", () => {
    showRow("Vesna Jović");
    cy.get(`${UNPLACED} [data-testid="planner-unplaced-dated"] [data-testid="planner-card"]`)
      .first()
      .then(($c) => {
        const id = ($c[0] as HTMLElement).dataset.id as string;
        const title = ($c[0] as HTMLElement).getAttribute("aria-label")?.split(",")[0] ?? "";
        cy.get(assignSel(id)).then(($a) => {
          const from = centreOf($a[0] as Element);
          cy.get('[data-testid="planner-day"][data-day="2026-10-28"]').then(($d) => {
            const x = centreOf($d[0] as Element).x;
            rowY("Vesna Jović").then((y) => drag(from, { x, y }, { steps: 6 }));
          });
        });
        // No drag: nothing written, nothing dragged, the card where it was, the row empty.
        cy.get('[data-testid="planner"]').should("not.have.attr", "data-dragging");
        cy.get('[data-testid="planner-last-change"]').should("have.text", "");
        cy.get(cardSel(id)).should("exist").and("not.have.attr", "data-drag-source");
        cy.get(`${rowSel("Vesna Jović")} [data-testid="planner-bar"]`).should("not.exist");
        // Radix opens its menu on the press: the host's handler ran.
        cy.get('[data-testid="planner-assign-menu"]').should("be.visible");
        cy.press(K.ESC);
        cy.get('[data-testid="planner-assign-menu"]').should("not.exist");
        // A click: the host's menu opens; the order is not opened (onRowActivate) nor active.
        cy.get(assignSel(id)).then(($a) => {
          const at = centreOf($a[0] as Element);
          mouse("mouseMoved", at.x, at.y);
          mouse("mousePressed", at.x, at.y);
          mouse("mouseReleased", at.x, at.y);
        });
        cy.get('[data-testid="planner-assign-menu"]').should("be.visible");
        cy.get('[data-testid="planner-opened"]').should("have.text", "");
        cy.get(cardSel(id)).should("not.have.attr", "data-active");
        cy.get('[data-testid="planner-assign-to"]').contains("Vesna Jović").click();
        cy.get('[data-testid="planner-assigned"]').should(
          "have.text",
          `Assigned ${title} → Vesna Jović`,
        );
        cy.get(cardSel(id)).should("not.exist");
        cy.get(`${rowSel("Vesna Jović")} [data-testid="planner-bar"][data-id="${id}"]`).should(
          "exist",
        );
        cy.get('[data-testid="planner-opened"]').should("have.text", "");
        // The card itself still opens its order.
        cy.get(`${UNPLACED} [data-testid="planner-card"]`).first().click();
        cy.get('[data-testid="planner-opened"]').should("not.have.text", "");
      });
  });

  it("real Tab: the column's head, the card, its Assign, then out; Space and M on Assign are the host's", () => {
    cy.get(`${UNPLACED} [data-testid="planner-card"][tabindex="0"]`).then(($c) => {
      const id = ($c[0] as HTMLElement).dataset.id as string;
      // Only the column's tab stop has its Assign in the tab order.
      cy.get(`${UNPLACED} ${ASSIGN}`).then(($all) => {
        const inOrder = $all
          .toArray()
          .filter((b) => b.getAttribute("tabindex") !== "-1")
          .map(
            (b) => (b.closest('[data-testid="planner-card-actions"]') as HTMLElement).dataset.id,
          );
        expect(inOrder).to.deep.eq([id]);
      });
      // The app's frame takes the browser's focus as a person's click gives it (on the page's
      // heading, which does nothing), so each Tab below is the browser's own navigation.
      cy.get('[data-testid="planner-page"] h1').then(($h) => {
        const at = centreOf($h[0] as Element);
        mouse("mouseMoved", at.x, at.y);
        mouse("mousePressed", at.x, at.y);
        mouse("mouseReleased", at.x, at.y);
      });
      // The tab order, one stop each: the column's head, its card, that card's Assign, out of
      // the column (no other card's Assign on the way). Shift+Tab walks the same order back
      // (`cy.press` has no Shift; the Vitest spec presses it).
      cy.get('[data-testid="planner-unplaced-toggle"]').focus();
      cy.press(K.TAB);
      focused().should("match", cardSel(id));
      cy.press(K.TAB);
      focused().should("match", assignSel(id));
      cy.press(K.TAB);
      cy.document().should((doc) => {
        // The column is the page's last stop: the focus leaves the app's document.
        const inColumn = doc.hasFocus() && doc.activeElement?.closest(UNPLACED);
        expect(inColumn ?? false, "the focus is still in the column").to.eq(false);
      });
      // M on Assign is nothing of the planner's; Space is the host's menu, not the order.
      cy.get('[data-testid="planner-unplaced-toggle"]').focus();
      cy.press(K.TAB);
      cy.press(K.TAB);
      focused().should("match", assignSel(id));
      cy.press("m");
      cy.get('[role="dialog"]').should("not.exist");
      cy.press(K.SPACE);
      cy.get('[data-testid="planner-assign-menu"]').should("be.visible");
      cy.get('[data-testid="planner-opened"]').should("have.text", "");
      cy.get(cardSel(id)).should("not.have.attr", "data-active");
      cy.press(K.ESC);
      cy.get('[data-testid="planner-assign-menu"]').should("not.exist");
      focused().should("match", assignSel(id));
      // On the card, M is "Move to…".
      cy.get('[data-testid="planner-unplaced-toggle"]').focus();
      cy.press(K.TAB);
      focused().should("match", cardSel(id));
      cy.press("m");
      cy.get('[role="dialog"]').should("be.visible");
    });
  });
});

// --- The unplaced column: off for a render, on the start side, counted (TCKTWRXFT5) -----------

describe("the unplaced column on /planner: the host's switch, the start side, the count", () => {
  const COUNT = '[data-testid="row-count"]';
  const shown = (): Cypress.Chainable<number> =>
    cy.get(COUNT).should("have.attr", "data-shown").then(Number);

  /** The page, with `planner_options.unplaced.side` as the view would set it. */
  function open(side: "start" | "end") {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
    // The side is the view's (`view.yaml`, `end` here): the describe answer carries `start`.
    if (side === "start") {
      cy.intercept("POST", "/udc/describe", (req) => {
        if ((req.body as { collection?: string }).collection !== "work_orders") return;
        req.continue((res) => {
          const env = res.body as {
            payload?: { view?: { planner_options?: { unplaced?: Record<string, unknown> } } };
          };
          const unplaced = env.payload?.view?.planner_options?.unplaced;
          if (unplaced) unplaced.side = "start";
        });
      });
    }
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/planner", {
      onBeforeLoad: (w) => w.localStorage.removeItem("udc:planner:unplaced-folded:work_orders"),
    });
    cy.get('[data-testid="planner-bar"]').should("have.length.greaterThan", 20);
    cy.get(`${UNPLACED} [data-testid="planner-unplaced-count"]`).should("have.text", "8");
  }

  it("counts the column's undated orders; off, no column, no no-value row, 8 fewer counted", () => {
    open("end");
    cy.get('[data-testid="planner-layout"]').should("have.attr", "data-unplaced-side", "end");
    cy.get('[data-testid="planner-layout"] > :last-child').should("match", UNPLACED);
    // The toolbar counts what the planner shows: the window's orders and the 4 with no day.
    shown().then((on) => {
      cy.get('[data-testid="planner-unplaced-switch"]').click();
      cy.get(UNPLACED).should("not.exist");
      cy.get('[data-testid="planner-unplaced-toggle"]').should("not.exist");
      cy.get('[data-testid="planner-row"][data-row=""]').should("not.exist");
      cy.get('[data-testid="planner-row"]').should("have.length", 9);
      // The 4 in the window with nobody and the 4 with no day: drawn nowhere, not counted.
      shown().should("eq", on - 8);
      cy.get(COUNT).should("have.attr", "data-total", String(on - 8));
      cy.get('[data-testid="planner-unplaced-switch"]').click();
      cy.get(UNPLACED).should("exist");
      shown().should("eq", on);
    });
  });

  it("start: the layout's first child, its arrow left; a card to a person's day and back", () => {
    open("start");
    cy.get('[data-testid="planner-layout"]').should("have.attr", "data-unplaced-side", "start");
    cy.get('[data-testid="planner-layout"] > :first-child').should("match", UNPLACED);
    cy.get(UNPLACED).then(($u) => {
      const column = ($u[0] as HTMLElement).getBoundingClientRect();
      frame().should(($f) => {
        expect(column.right).to.be.at.most(($f[0] as HTMLElement).getBoundingClientRect().left);
      });
    });
    cy.get('[data-testid="planner-unplaced-toggle"] svg').should(
      "have.class",
      "lucide-chevron-left",
    );
    shot("unplaced-start-light");
    showRow("Vesna Jović");
    cy.get('[data-testid="planner-unplaced-undated"] [data-testid="planner-card"]')
      .first()
      .then(($c) => {
        const id = ($c[0] as HTMLElement).dataset.id as string;
        const from = centreOf($c[0] as Element);
        cy.get('[data-testid="planner-day"][data-day="2026-10-28"]').then(($d) => {
          const x = centreOf($d[0] as Element).x;
          // In one move: a path from the column crosses the row heads and the strip's left
          // edge, whose auto-scroll would move the strip under the pointer (as it should).
          rowY("Vesna Jović").then((y) => drag(from, { x, y }, { steps: 1 }));
        });
        cy.get('[data-testid="planner-last-change"]').should(
          "contain.text",
          "move: — → Vesna Jović, 2026-10-28..2026-10-28",
        );
        const bar = `${rowSel("Vesna Jović")} [data-testid="planner-bar"][data-id="${id}"]`;
        cy.get(bar).should("have.attr", "data-first", "2026-10-28");
        cy.get(`${UNPLACED} [data-id="${id}"]`).should("not.exist");
        // And back, leftwards: the bar onto the column takes Vesna off; the day is kept.
        cy.get(bar).then(($b) => {
          const r = ($b[0] as HTMLElement).getBoundingClientRect();
          const start = { x: r.left + Math.min(r.width / 2, 20), y: r.top + r.height / 2 };
          cy.get(UNPLACED).then(($u) => drag(start, centreOf($u[0] as Element)));
        });
        cy.get('[data-testid="planner-last-change"]').should(
          "contain.text",
          "move: Vesna Jović → —, 2026-10-28..2026-10-28",
        );
        cy.get(bar).should("not.exist");
        cy.get(
          `[data-testid="planner-unplaced-dated"] [data-testid="planner-card"][data-id="${id}"]`,
        ).should("exist");
      });
    // Folded, the strip stays on the start side, its arrow the way it unfolds.
    cy.get('[data-testid="planner-unplaced-toggle"]').click(NO_SCROLL);
    cy.get(UNPLACED).should("have.attr", "data-folded");
    cy.get('[data-testid="planner-layout"] > :first-child').should("match", UNPLACED);
    cy.get('[data-testid="planner-unplaced-toggle"] svg').should(
      "have.class",
      "lucide-chevron-right",
    );
  });
});

describe("focusRange on /planner: the page's Planned days in the Week", () => {
  // The window opens 2026-09-21 … 2027-01-10 (16 weeks); this range is 3 weeks after it.
  const FROM = "2027-02-01";
  const DAYS = ["2027-02-01", "2027-02-02", "2027-02-03"];
  beforeEach(() => {
    cy.reseed();
    localStorage.removeItem("udc:planner:folds:work_orders");
    cy.clock(SEED_NOW, ["Date"]);
  });

  it("a range 3 weeks after the window: the weeks are loaded, the strip scrolls there, its days are marked", () => {
    cy.visit(`/planner?planned=${FROM}..2027-02-03`, {
      onBeforeLoad: (w) => w.localStorage.setItem("udc:planner:unplaced-folded:work_orders", "1"),
    });
    // The window grew by whole weeks at its end to hold the range; its start stayed.
    cy.get('[data-testid="planner"]').should("have.attr", "data-from", "2026-09-21");
    cy.get('[data-testid="planner"]')
      .invoke("attr", "data-days")
      .then(Number)
      .should("be.gte", 140);
    cy.get('[data-testid="planner-day"][data-focus]').then(($d) => {
      expect([...$d].map((d) => (d as HTMLElement).dataset.day)).to.deep.eq(DAYS);
    });
    cy.get(`${rowSel("Aleksa Marković")} [data-testid="planner-focus-cell"][data-focus]`).then(
      ($c) => {
        expect([...$c].map((c) => (c as HTMLElement).dataset.day)).to.deep.eq(DAYS);
      },
    );
    // Its first day near the strip's start: one day before it at the left edge.
    cy.document().should((doc) => {
      const w = colWidth(doc);
      const el = doc.querySelector('[data-testid="planner-frame"]') as HTMLElement;
      const col = (Date.UTC(2027, 1, 1) - Date.UTC(2026, 8, 21)) / 86_400_000;
      expect(el.scrollLeft).to.be.closeTo((col - 1) * w, 2);
    });
    // On screen, with its name for a screen reader.
    cy.get(`[data-testid="planner-day"][data-day="${FROM}"]`)
      .should("be.visible")
      .and("have.attr", "aria-label")
      .and("match", /in the selected range$/);
    // A weekend of the range would keep its shade; a marked day is not today's line.
    cy.get('[data-testid="planner-day"][data-focus][data-today]').should("not.exist");
    shot("focus-range-light");
    cy.get('[data-testid="theme-toggle"]').click();
    cy.get('[data-testid="theme-toggle"]').should("have.attr", "data-theme", "dark");
    shot("focus-range-dark");
    cy.get('[data-testid="theme-toggle"]').click();
    // The person's own scroll afterwards is theirs: re-renders do not pull the strip back.
    frame().then(($f) => {
      ($f[0] as HTMLElement).scrollLeft -= 300;
    });
    cy.wait(300);
    scrollLeft().then((left) => {
      cy.get('[data-testid="planner-show-free"]').click();
      cy.get('[data-testid="planner-show-free"]').click();
      cy.wait(500);
      scrollLeft().should("be.closeTo", left, 2);
    });
  });
});
