import type { Row } from "@jsudc/core";

/*
 * M2 + M3 (TCKJ2X39EW) on the tickets board, its describe changed by an intercept:
 * - M2: `buckets.max_visible_tickets: 1` with `show_more: "all"` — one click on a column's (a
 *   lanes cell's) "Show {n} more" shows the rest, "Show fewer" returns to one card; the row is
 *   `data-part="show-more"` with `data-state`. A host's stylesheet (a <style> added to the page,
 *   the three rules of the README) hides it until the column (cell) is really hovered (the CDP
 *   mouse, as in kanban-lanes.cy.ts) or holds the focus, and while a card is dragged.
 * - M3: `lanes.hide_empty: "no-value"` leaves out an empty "No value" lane and keeps an empty
 *   lane of a real value (urgent, emptied by the test); a ticket without a priority brings the
 *   "No value" lane back.
 */

interface DescribeEnvelope {
  payload?: {
    view?: {
      kanban_options?: { buckets?: Record<string, unknown>; lanes?: Record<string, unknown> };
    };
  };
}

/** The tickets view with these `buckets` / `lanes` keys. */
function view(buckets: Record<string, unknown>, lanes: Record<string, unknown> = {}) {
  cy.intercept("POST", "/udc/describe", (req) => {
    if ((req.body as { collection?: string }).collection !== "tickets") return;
    req.continue((res) => {
      const k = (res.body as DescribeEnvelope).payload?.view?.kanban_options;
      if (!k) return;
      k.buckets = { ...k.buckets, ...buckets };
      k.lanes = { ...k.lanes, ...lanes };
    });
  });
}

function openBoard(height = 900) {
  cy.viewport(1440, height);
  cy.visit("/udc/tickets", {
    onBeforeLoad(win) {
      win.localStorage.setItem("udc-locale", "en");
    },
  });
  cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
  cy.get('[data-testid="kanban-card"]').should("have.length.at.least", 1);
}

function lanesBy(field: string) {
  cy.get('[data-testid="kanban-lanes-select"]').select(field);
  cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-lane-field", field);
}

/** A host's stylesheet: one <style> in the app's document. */
function hostCss(css: string) {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.setAttribute("data-host-css", "");
    style.textContent = css;
    doc.head.appendChild(style);
  });
}

/** The README's three rules (M2): the row only on hover / focus, never during a drag. */
const HOST_RULES = `
body [data-part="show-more"] { opacity: 0; }
body :is([data-part="kanban-column"], [data-part="kanban-cell"]):is(:hover, :focus-within) [data-part="show-more"] { opacity: 1; }
body [data-dragging] :is([data-part="kanban-column"], [data-part="kanban-cell"]) [data-part="show-more"] { opacity: 0; }
`;

/** The plain column with the most cards (at least 3), as its bucket id. */
function fullestColumn(): Cypress.Chainable<string> {
  return cy.get('[data-testid="kanban-column"]').then(($c) => {
    const best = [...$c].sort((a, b) => Number(b.dataset.count) - Number(a.dataset.count))[0];
    expect(Number(best?.dataset.count), "the fullest column's count").to.be.at.least(3);
    return best?.dataset.bucketId as string;
  });
}
const column = (id: string) => cy.get(`[data-testid="kanban-column"][data-bucket-id="${id}"]`);

/** A lanes cell with at least 3 cards, as `[bucket, lane]`. */
function fullCell(): Cypress.Chainable<[string, string]> {
  return cy.get('[data-testid="kanban-cell"]').then(($c) => {
    const best = [...$c].sort((a, b) => Number(b.dataset.count) - Number(a.dataset.count))[0];
    expect(Number(best?.dataset.count), "the fullest cell's count").to.be.at.least(3);
    return [best?.dataset.bucketId as string, best?.dataset.lane as string] as [string, string];
  });
}
const cell = (bucket: string, lane: string) =>
  cy.get(`[data-testid="kanban-cell"][data-bucket-id="${bucket}"][data-lane="${lane}"]`);

// --- the real mouse (CDP), as in kanban-lanes.cy.ts --------------------------------------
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
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    expect(frame, "the app's frame").to.exist;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    const down = type === "mousePressed" || (type === "mouseMoved" && held);
    cdp("Input.dispatchMouseEvent", {
      type,
      x: f.left + x * scale,
      y: f.top + y * scale,
      button: type === "mouseMoved" && !held ? "none" : "left",
      buttons: down ? 1 : 0,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "mouse",
    });
    if (type === "mousePressed") held = true;
    if (type === "mouseReleased") held = false;
  });
}
const mouseAway = () => mouse("mouseMoved", 2, 2);
/** The real mouse to the middle of `el`'s top 40 px (below a sticky head, inside the box). */
const mouseInto = (el: Cypress.Chainable<JQuery<HTMLElement>>) =>
  el.then(($e) => {
    const r = $e[0]?.getBoundingClientRect() as DOMRect;
    mouse("mouseMoved", r.left + r.width / 2, r.top + Math.min(r.height / 2, 120));
  });
const opacityOf = (el: Element) => getComputedStyle(el).opacity;

describe('kanban "Show more" all at once and "Show fewer" (M2)', () => {
  beforeEach(() => cy.reseed());
  afterEach(() => {
    if (held) mouse("mouseReleased", 2, 2);
  });

  it('plain board, "all": one click shows the rest, "Show fewer" returns to the first card; the row keeps its height', () => {
    view({ max_visible_tickets: 1, show_more: "all" });
    openBoard();
    fullestColumn().then((id) => {
      column(id).then(($c) => {
        const total = Number($c[0]?.dataset.count);
        column(id).find('[data-testid="kanban-card"]').should("have.length", 1);
        column(id)
          .find('[data-part="show-more"]')
          .should("have.attr", "data-state", "more")
          .invoke("outerHeight")
          .as("moreHeight");
        column(id)
          .find('[data-testid="kanban-show-more"]')
          .should("have.text", `Show ${total - 1} more`)
          .click();
        column(id).find('[data-testid="kanban-card"]').should("have.length", total);
        column(id).find('[data-testid="kanban-show-more"]').should("not.exist");
        column(id)
          .find('[data-part="show-more"]')
          .should("have.attr", "data-state", "fewer")
          .then(function ($r) {
            expect($r.outerHeight(), "the row's height").to.eq(this.moreHeight);
          });
        column(id).find('[data-testid="kanban-show-fewer"]').should("have.text", "Show fewer");
        column(id).find('[data-testid="kanban-show-fewer"]').click();
        column(id).find('[data-testid="kanban-card"]').should("have.length", 1);
        column(id).find('[data-part="show-more"]').should("have.attr", "data-state", "more");
        column(id).find('[data-testid="kanban-show-fewer"]').should("not.exist");
      });
    });
  });

  it('lanes board, "all": a cell shows the rest in one click and goes back; the row stays under the pointer', () => {
    view({ max_visible_tickets: 1, show_more: "all" });
    openBoard(600);
    lanesBy("priority");
    fullCell().then(([bucket, lane]) => {
      cell(bucket, lane).then(($c) => {
        const total = Number($c[0]?.dataset.count);
        cell(bucket, lane).find('[data-testid="kanban-card"]').should("have.length", 1);
        cell(bucket, lane).find('[data-testid="kanban-show-more"]').click();
        cell(bucket, lane).find('[data-testid="kanban-card"]').should("have.length", total);
        cell(bucket, lane)
          .find('[data-part="show-more"]')
          .should("have.attr", "data-state", "fewer");
      });
      // Scroll the board so the row sits low in the box: there is room to keep it in place.
      cell(bucket, lane)
        .find('[data-part="show-more"]')
        .then(($r) => {
          $r[0]?.scrollIntoView({ block: "end", behavior: "instant" });
        });
      cy.wait(100);
      cell(bucket, lane)
        .find('[data-part="show-more"]')
        .then(($r) => {
          const before = ($r[0] as HTMLElement).getBoundingClientRect().top;
          cy.get('[data-testid="kanban-scroll"]').then(($s) => {
            const scroller = $s[0] as HTMLElement;
            const scrolledBefore = scroller.scrollTop;
            expect(scrolledBefore, "the board is scrolled down").to.be.greaterThan(0);
            // No scroll of Cypress's own before the click: the pointer stays where the row was.
            cy.wrap($r).find('[data-testid="kanban-show-fewer"]').click({ scrollBehavior: false });
            cell(bucket, lane).find('[data-testid="kanban-card"]').should("have.length", 1);
            cell(bucket, lane)
              .find('[data-part="show-more"]')
              .should("have.attr", "data-state", "more")
              .should(($n) => {
                const after = ($n[0] as HTMLElement).getBoundingClientRect().top;
                // The board scrolled back by as much as the cell shrank (not clamped at 0), so
                // the row is where it was: under the pointer.
                expect(scroller.scrollTop, "scrolled back").to.be.lessThan(scrolledBefore);
                expect(scroller.scrollTop, "not clamped at the top").to.be.greaterThan(0);
                expect(Math.abs(after - before), "the row moved by").to.be.lessThan(2);
              });
          });
        });
    });
  });

  it("the host's rules: the row shows only while its column is really hovered or holds the focus", () => {
    view({ max_visible_tickets: 1, show_more: "all" });
    openBoard();
    hostCss(HOST_RULES);
    mouseAway();
    const rows = () => cy.get('[data-part="show-more"]');
    rows().should(($r) => {
      expect($r.length, "rows").to.be.at.least(1);
      expect([...$r].map(opacityOf), "every row at rest").to.deep.eq([...$r].map(() => "0"));
    });
    fullestColumn().then((id) => {
      mouseInto(column(id));
      column(id)
        .find('[data-part="show-more"]')
        .should(($r) => expect(opacityOf($r[0] as Element)).to.eq("1"));
      // Only that column's row.
      cy.get(
        `[data-testid="kanban-column"]:not([data-bucket-id="${id}"]) [data-part="show-more"]`,
      ).should(($r) => expect([...$r].map(opacityOf)).to.deep.eq([...$r].map(() => "0")));
      mouseAway();
      column(id)
        .find('[data-part="show-more"]')
        .should(($r) => expect(opacityOf($r[0] as Element)).to.eq("0"));
      // The keyboard focus in the row shows it; the button stays in the tab order.
      column(id).find('[data-testid="kanban-show-more"]').focus();
      column(id)
        .find('[data-part="show-more"]')
        .should(($r) => expect(opacityOf($r[0] as Element)).to.eq("1"));
      column(id).find('[data-testid="kanban-show-more"]').blur();
    });
  });

  it("the host's rules: no row shows in the column a dragged card is over, hovered and focused", () => {
    view({ max_visible_tickets: 1, show_more: "all" });
    openBoard();
    hostCss(HOST_RULES);
    mouseAway();
    fullestColumn().then((id) => {
      // A real drag from another column's card into the fullest column.
      cy.get(
        `[data-testid="kanban-column"]:not([data-bucket-id="${id}"]) [data-testid="kanban-card"]`,
      )
        .first()
        .then(($card) => {
          const r = $card[0]?.getBoundingClientRect() as DOMRect;
          const x = r.left + r.width / 2;
          const y = r.top + r.height / 2;
          mouse("mouseMoved", x, y);
          mouse("mousePressed", x, y);
          mouse("mouseMoved", x + 10, y + 10);
          mouse("mouseMoved", x + 20, y + 20);
        });
      cy.get('[data-testid="kanban"]').should("have.attr", "data-dragging", "card");
      mouseInto(column(id));
      cy.wait(200);
      // The column holds the focus as well as the pointer: only the drag rule hides the row.
      column(id)
        .find('[data-testid="kanban-show-more"]')
        .then(($b) => ($b[0] as HTMLElement).focus());
      column(id).should(
        ($c) =>
          expect(($c[0] as Element).matches(":is(:hover, :focus-within)"), "hovered or focused").to
            .be.true,
      );
      cy.get('[data-part="show-more"]').should(($r) => {
        expect([...$r].map(opacityOf), "every row during the drag").to.deep.eq(
          [...$r].map(() => "0"),
        );
      });
      // Escape cancels the drag: the marker goes, the hovered column's row shows again.
      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get('[data-testid="kanban"]').should("not.have.attr", "data-dragging");
      column(id).then(($c) => {
        const r = $c[0]?.getBoundingClientRect() as DOMRect;
        mouse("mouseReleased", r.left + r.width / 2, r.top + Math.min(r.height / 2, 120));
      });
      mouseInto(column(id));
      column(id)
        .find('[data-part="show-more"]')
        .should(($r) => expect(opacityOf($r[0] as Element)).to.eq("1"));
    });
  });
});

describe('kanban lanes: hide_empty "no-value" (M3)', () => {
  beforeEach(() => cy.reseed());

  /** The first board's tickets: no ticket without a priority, none urgent (urgent → high). */
  function noUrgentNoBlank(): Cypress.Chainable<Row[]> {
    return cy
      .udc("list", { collection: "boards", sort: [{ field: "order" }] })
      .then(({ rows }) =>
        cy.udc("list", {
          collection: "tickets",
          filter: { field: "board_id", op: "eq", value: (rows[0] as Row).__meta.id },
          page: { limit: 200 },
        }),
      )
      .then(({ rows }) => {
        for (const t of rows) {
          const p = t.priority;
          if (p === "urgent" || p === null || p === undefined || p === "") {
            cy.udc("mutate", {
              collection: "tickets",
              op: "update",
              id: t.__meta.id,
              expected_version: t.__meta.version,
              row: { priority: "high" },
            });
          }
        }
        return cy.wrap(rows as Row[]);
      });
  }
  const laneKeys = () =>
    cy.get('[data-testid="kanban-lane"]').then(($l) => [...$l].map((l) => l.dataset.lane));

  it("leaves out the empty No value lane and keeps the empty urgent lane; a ticket without a priority brings it back", () => {
    noUrgentNoBlank().then((tickets) => {
      view({}, { hide_empty: "no-value" });
      openBoard();
      lanesBy("priority");
      cy.get('[data-testid="kanban-lane"]').should(($l) => {
        expect([...$l].map((l) => l.dataset.lane)).to.deep.eq(["low", "normal", "high", "urgent"]);
      });
      // The urgent lane is drawn although no card is in it: its cells are drop targets.
      cy.get('[data-testid="kanban-cell"][data-lane="urgent"]').should(($c) => {
        expect($c.length).to.eq(5);
        expect([...$c].map((c) => c.dataset.count)).to.deep.eq(["0", "0", "0", "0", "0"]);
      });
      cy.get('[data-testid="kanban-cell"][data-lane=""]').should("not.exist");

      // A ticket without a priority: the No value lane is drawn again, last.
      cy.udc("list", {
        collection: "tickets",
        filter: { field: "id", op: "eq", value: (tickets[0] as Row).__meta.id },
      }).then(({ rows }) => {
        const row = rows[0] as Row;
        cy.udc("mutate", {
          collection: "tickets",
          op: "update",
          id: row.__meta.id,
          expected_version: row.__meta.version,
          row: { priority: null },
        });
      });
      openBoard();
      lanesBy("priority");
      laneKeys().should("deep.eq", ["low", "normal", "high", "urgent", ""]);
    });
  });

  it("true, for contrast, leaves out the empty urgent lane as well", () => {
    noUrgentNoBlank().then(() => {
      view({}, { hide_empty: true });
      openBoard();
      lanesBy("priority");
      cy.get('[data-testid="kanban-lane"]').should(($l) => {
        expect([...$l].map((l) => l.dataset.lane)).to.deep.eq(["low", "normal", "high"]);
      });
    });
  });
});
