/*
 * L3 + L4 + L5 (TCKY7KQ6DX): the planner's box as a host styles it — through `barProps` /
 * `cardProps` and CSS variables, never `!important` nor a private selector. `/planner` carries
 * every order's priority as `data-priority` on its bar and its cards; `?look=priority` turns on
 * the page's stylesheet (`index.css`, Vivex's design): edge and fill by priority over the status
 * tone, 0 2px 0 5px padding, a 2px gap, the Day's cells and day heads on a grey. Without it a bar
 * per tone is 0.19.0's. And `label_days: 0` (the describe changed by an intercept): a bar ending
 * on day N and one starting on N+1 share a line, side by side.
 */

// A module (its helpers are its own, not globals shared with the other specs).
export {};

const SEED_NOW = Date.UTC(2026, 9, 27, 10);
const BAR = '[data-testid="planner-bar"]';
const GREY = "oklch(0.967 0.003 264)";

/** `/planner` with its query, the clock on the seed day, the unplaced column folded. */
function open(query = "") {
  cy.clock(SEED_NOW, ["Date"]);
  cy.visit(`/planner${query}`, {
    onBeforeLoad: (w) => {
      w.localStorage.setItem("udc-locale", "en");
      w.localStorage.setItem("udc:planner:unplaced-folded:work_orders", "1");
    },
  });
}

/** What `css` (a colour) computes to in the app's document, as `getComputedStyle` gives it. */
function colourOf(doc: Document, css: string): string {
  const probe = doc.createElement("div");
  probe.style.color = css;
  doc.body.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}

const style = (el: Element) => getComputedStyle(el);
const contentOf = (bar: Element) => bar.querySelector(".udc-planner-bar-content") as Element;

/** 0.19.0's colours of a bar per `data-tone`: [edge and text, fill]. */
const TONES_0190: Record<string, [string, string]> = {
  "": ["var(--sem-accent)", "var(--sem-accent-bg)"],
  // No rule of its own: the bar's accent.
  accent: ["var(--sem-accent)", "var(--sem-accent-bg)"],
  success: ["var(--sem-success)", "var(--sem-success-bg)"],
  warning: ["var(--sem-warning)", "var(--sem-warning-bg)"],
  danger: ["var(--sem-danger)", "var(--sem-danger-bg)"],
  info: ["var(--sem-info)", "var(--sem-info-bg)"],
  default: ["var(--foreground)", "var(--muted)"],
  muted: ["var(--muted-foreground)", "var(--muted)"],
};

describe("L3: a bar's box, as a host styles it", () => {
  beforeEach(() => cy.reseed());

  it("with none of it set: a bar per tone draws 0.19.0's edge, fill, text, padding and gap", () => {
    open();
    cy.get(BAR).should("have.length.greaterThan", 20);
    cy.document().then((doc) => {
      const bars = [...doc.querySelectorAll<HTMLElement>(BAR)];
      const tones = new Set<string>();
      for (const bar of bars) {
        const tone = bar.dataset.tone ?? "";
        const want = TONES_0190[tone];
        if (!want) continue;
        tones.add(tone);
        const s = style(bar);
        expect(s.borderLeftColor, `${tone} edge`).to.eq(colourOf(doc, want[0]));
        expect(s.borderLeftWidth, `${tone} edge width`).to.eq("3px");
        expect(s.color, `${tone} text`).to.eq(colourOf(doc, want[0]));
        expect(s.backgroundColor, `${tone} fill`).to.eq(colourOf(doc, want[1]));
        expect(s.padding, `${tone} padding`).to.eq("0px 8px");
        expect(style(contentOf(bar)).columnGap, `${tone} gap`).to.eq("4px");
      }
      // The work orders' statuses: planned (info), in progress (accent), done (success), late.
      expect([...tones].sort()).to.include.members(["danger", "info", "success"]);
      // Every bar carries the page's barProps attribute, none overrode the planner's own.
      expect(bars.every((b) => b.dataset.priority !== undefined)).to.eq(true);
      expect(bars.every((b) => b.dataset.testid === "planner-bar")).to.eq(true);
    });
  });

  it("a host rule on barProps' data-priority sets edge, fill, text and padding over any data-tone", () => {
    open("?look=priority");
    cy.get('[data-testid="planner-page"]').should("have.attr", "data-look", "priority");
    cy.get(BAR).should("have.length.greaterThan", 20);
    cy.document().then((doc) => {
      const want: Record<string, [string, string]> = {
        high: ["var(--sem-danger)", "var(--sem-danger-bg)"],
        normal: ["var(--sem-warning)", "var(--sem-warning-bg)"],
        low: ["var(--sem-info)", "var(--sem-info-bg)"],
        none: ["var(--border)", "var(--surface)"],
      };
      const seen = new Set<string>();
      const toneOver = new Set<string>();
      for (const bar of doc.querySelectorAll<HTMLElement>(BAR)) {
        const p = bar.dataset.priority as string;
        const w = want[p];
        expect(w, `priority ${p}`).to.not.eq(undefined);
        if (!w) continue;
        seen.add(p);
        if (bar.dataset.tone) toneOver.add(`${p}/${bar.dataset.tone}`);
        const s = style(bar);
        expect(s.borderLeftColor, `${p} edge over ${bar.dataset.tone}`).to.eq(colourOf(doc, w[0]));
        expect(s.backgroundColor, `${p} fill over ${bar.dataset.tone}`).to.eq(colourOf(doc, w[1]));
        expect(s.color, `${p} text`).to.eq(
          colourOf(doc, p === "none" ? "var(--muted-foreground)" : "var(--foreground)"),
        );
        expect(s.padding).to.eq("0px 2px 0px 5px");
        expect(style(contentOf(bar)).columnGap).to.eq("2px");
      }
      expect([...seen].sort()).to.deep.eq(["high", "low", "none", "normal"]);
      // A priority over more than one status tone: the tone does not decide the colours.
      expect(toneOver.size).to.be.greaterThan(3);
      // A done order: the plain surface, whatever its success tone.
      const done = doc.querySelector<HTMLElement>(`${BAR}[data-priority="none"]`) as HTMLElement;
      expect(done.dataset.tone).to.eq("success");
    });
    // The page's switch takes the look away: the tone again.
    cy.get('[data-testid="planner-priority-look"]').click();
    cy.get('[data-testid="planner-page"]').should("not.have.attr", "data-look");
    cy.get(`${BAR}[data-priority="high"][data-tone="info"]`)
      .first()
      .should(($b) => {
        const doc = $b[0]?.ownerDocument as Document;
        expect(style($b[0] as Element).borderLeftColor).to.eq(colourOf(doc, "var(--sem-info)"));
        expect(style($b[0] as Element).padding).to.eq("0px 8px");
      });
  });

  it("the Day's and the unplaced column's cards carry cardProps' attribute and follow the rule", () => {
    cy.clock(SEED_NOW, ["Date"]);
    cy.visit("/planner?look=priority&preset=day&date=2026-10-27", {
      onBeforeLoad: (w) => {
        w.localStorage.setItem("udc-locale", "en");
        w.localStorage.removeItem("udc:planner:unplaced-folded:work_orders");
      },
    });
    cy.get('[data-testid="planner-card"]').should("have.length.greaterThan", 3);
    cy.get('[data-testid="planner-unplaced"] [data-testid="planner-card-frame"]').should(
      "have.length.greaterThan",
      0,
    );
    cy.document().then((doc) => {
      const edge: Record<string, string> = {
        high: colourOf(doc, "var(--sem-danger)"),
        normal: colourOf(doc, "var(--sem-warning)"),
        low: colourOf(doc, "var(--sem-info)"),
        none: colourOf(doc, "var(--border)"),
      };
      const grid = doc.querySelectorAll<HTMLElement>(
        '[data-testid="planner-frame"] [data-testid="planner-card"]',
      );
      for (const card of grid) {
        const p = card.dataset.priority as string;
        expect(edge[p], `card priority ${p}`).to.not.eq(undefined);
        expect(style(card).borderLeftColor).to.eq(edge[p]);
        // A card keeps its own padding.
        expect(style(card).paddingLeft).to.eq("8px");
      }
      // The unplaced cards have the host's Assign: the attribute is on their frame, their box.
      const frames = doc.querySelectorAll<HTMLElement>(
        '[data-testid="planner-unplaced"] [data-testid="planner-card-frame"]',
      );
      for (const f of frames) {
        const p = f.dataset.priority as string;
        expect(edge[p], `frame priority ${p}`).to.not.eq(undefined);
        expect(style(f).borderLeftColor).to.eq(edge[p]);
      }
    });
  });
});

describe("L4: the Day's grounds", () => {
  beforeEach(() => cy.reseed());

  const CELL = '[data-testid="planner-day-cell"]';
  const HEAD = '[data-testid="planner-days"] [data-testid="planner-day"]';

  /** The grounds of the day cells and heads, the corner and the row heads. */
  function grounds(doc: Document) {
    const bg = (el: Element) => style(el).backgroundColor;
    const img = (el: Element) => style(el).backgroundImage;
    const all = (sel: string) => [...doc.querySelectorAll<HTMLElement>(sel)];
    return {
      cells: all(CELL).map((el) => ({
        weekend: el.dataset.weekend !== undefined,
        bg: bg(el),
        img: img(el),
      })),
      heads: all(HEAD).map((el) => ({
        weekend: el.dataset.weekend !== undefined,
        bg: bg(el),
        img: img(el),
      })),
      corner: bg(doc.querySelector('[data-testid="scroll-frame-corner"]') as Element),
      rowHeads: all('[data-testid="scroll-frame-row-head"]').map(bg),
    };
  }

  it("a range of days: every cell and day head on the grey, weekends shaded over it; corner and people white", () => {
    // Thursday 29 October to Sunday 1 November: two work days, then a weekend.
    open("?look=priority&preset=day&date=2026-10-29&to=2026-11-01");
    cy.get(HEAD).should("have.length", 4);
    cy.get(CELL).should("have.length.greaterThan", 8);
    cy.document().then((doc) => {
      const grey = colourOf(doc, GREY);
      const g = grounds(doc);
      for (const c of [...g.cells, ...g.heads]) {
        expect(c.bg).to.eq(grey);
        if (c.weekend) expect(c.img).to.match(/linear-gradient/);
        else expect(c.img).to.eq("none");
      }
      expect(g.cells.filter((c) => c.weekend).length).to.be.greaterThan(2);
      expect(g.heads.filter((c) => c.weekend)).to.have.length(2);
      expect(g.corner).to.not.eq(grey);
      expect(g.corner).to.not.eq("rgba(0, 0, 0, 0)");
      expect(g.rowHeads.length).to.be.greaterThan(4);
      for (const r of g.rowHeads) expect(r).to.not.eq(grey);
    });
    cy.get('[data-testid="planner-frame"]').then(($f) => $f[0]?.scrollIntoView({ block: "start" }));
    cy.wait(300);
    cy.screenshot("planner-day-priority-look", { capture: "viewport" });
  });

  it("one day, a Saturday: its cells and its head on the grey with the weekend's shade over it", () => {
    open("?look=priority&preset=day&date=2026-10-31");
    cy.get(HEAD).should("have.length", 1).and("have.attr", "data-weekend");
    cy.get(CELL).should("have.length.greaterThan", 4);
    cy.document().then((doc) => {
      const grey = colourOf(doc, GREY);
      const g = grounds(doc);
      for (const c of [...g.cells, ...g.heads]) {
        expect(c.weekend).to.eq(true);
        expect(c.bg).to.eq(grey);
        expect(c.img).to.match(/linear-gradient/);
      }
    });
  });

  it("none of it set: the cells and heads have no ground of their own (0.19.0)", () => {
    open("?preset=day&date=2026-10-30&to=2026-11-02");
    cy.get(HEAD).should("have.length", 4);
    cy.document().then((doc) => {
      const g = grounds(doc);
      for (const c of [...g.cells, ...g.heads]) {
        expect(c.bg).to.eq("rgba(0, 0, 0, 0)");
        if (!c.weekend) expect(c.img).to.eq("none");
      }
    });
  });
});

describe("L5: label_days: 0", () => {
  const VESNA = "Vesna Jović";

  interface DescribeEnvelope {
    payload?: { view?: { planner_options?: Record<string, unknown> } };
  }

  beforeEach(() => {
    cy.reseed();
    // Vesna has no order: two of them become hers, Wed–Thu and Fri–Sat of the seed week.
    cy.udc("list", {
      collection: "work_orders",
      page: { limit: 2 },
      filter: { field: "status", op: "eq", value: "planned" },
    }).then((page: { rows: Array<{ __meta: { id: string; version: number } }> }) => {
      const [a, b] = page.rows;
      if (!a || !b) throw new Error("two planned work orders expected");
      cy.udc("mutate", {
        collection: "work_orders",
        op: "update",
        id: a.__meta.id,
        row: {
          technicians: [VESNA],
          scheduled_for: "2026-10-28",
          scheduled_to: "2026-10-29",
          customer_name: "A very long customer name that runs on",
        },
        expected_version: a.__meta.version,
      });
      cy.udc("mutate", {
        collection: "work_orders",
        op: "update",
        id: b.__meta.id,
        row: {
          technicians: [VESNA],
          scheduled_for: "2026-10-30",
          scheduled_to: "2026-10-31",
          customer_name: "Second",
        },
        expected_version: b.__meta.version,
      });
    });
    cy.intercept("POST", "/udc/describe", (req) => {
      if ((req.body as { collection?: string }).collection !== "work_orders") return;
      req.continue((res) => {
        const opts = (res.body as DescribeEnvelope).payload?.view?.planner_options;
        if (opts) opts.label_days = 0;
      });
    });
  });

  it("a bar ending on day N and one starting on N+1 share a line, side by side; the title is clipped", () => {
    open("?look=priority");
    cy.get('[data-testid="planner-frame"]').should("have.attr", "data-label-days", "0");
    const row = `[data-testid="planner-row"][data-row="${VESNA}"]`;
    cy.get(`${row} ${BAR}`).should("have.length", 2);
    cy.get(row).should("have.attr", "data-lines", "1");
    cy.get(`${row} ${BAR}`).then(($bars) => {
      const [a, b] = [...$bars].sort(
        (x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left,
      ) as HTMLElement[];
      if (!a || !b) throw new Error("two bars");
      expect(a.dataset.last).to.eq("2026-10-29");
      expect(b.dataset.first).to.eq("2026-10-30");
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      expect(Math.abs(ra.top - rb.top), "one line").to.be.lessThan(1);
      expect(ra.right, "no overlap").to.be.at.most(rb.left);
      expect(rb.left - ra.right, "a day apart, no more").to.be.lessThan(8);
      // The long title stays inside its bar: nothing of it is drawn over the next one.
      const content = a.querySelector(".udc-planner-bar-content") as HTMLElement;
      expect(getComputedStyle(content).overflow).to.eq("hidden");
      expect(content.getBoundingClientRect().right).to.be.at.most(ra.right + 0.5);
    });
    // For the ticket: the planner at the top of the page, Vesna's row a few rows down.
    cy.get('[data-testid="planner-frame"]').then(($f) => {
      const el = $f[0] as HTMLElement;
      el.scrollIntoView({ block: "start" });
      const head = (
        el.querySelector('[data-testid="scroll-frame-head"]') as HTMLElement
      ).getBoundingClientRect();
      const r = (el.querySelector(row) as HTMLElement).getBoundingClientRect();
      el.scrollTop += r.top - head.bottom - 150;
    });
    cy.wait(300);
    cy.screenshot("planner-week-priority-look-label-days-0", { capture: "viewport" });
  });
});
