import type { Row } from "@jsudc/core";

/*
 * The tickets board's lanes mode (0.14.0), seeded: the first board ("Product roadmap") has
 * 5 buckets and 20 tickets in every priority, some with two assignees, some with none.
 * `kanban_options.lanes.fields: [priority, assignees]` with no `field`: the board opens as
 * the plain kanban (kanban.cy.ts) and the "Lanes:" select switches. The example's host
 * hands the board a `beforeMove` that asks before a ticket enters the last column (Done).
 * Drags use pointer events (dnd-kit's PointerSensor), as in kanban.cy.ts.
 */

const PRIORITIES = ["low", "normal", "high", "urgent"];

interface Seeded {
  board: Row;
  /** The first board's buckets, by order. */
  buckets: Row[];
  /** The first board's tickets. */
  tickets: Row[];
}

function seeded(): Cypress.Chainable<Seeded> {
  return cy
    .udc("list", { collection: "boards", sort: [{ field: "order" }] })
    .then(({ rows: boards }) => {
      const board = boards[0] as Row;
      return cy
        .udc("list", {
          collection: "buckets",
          filter: { field: "board_id", op: "eq", value: board.__meta.id },
          sort: [{ field: "order" }],
        })
        .then(({ rows: buckets }) =>
          cy
            .udc("list", {
              collection: "tickets",
              filter: { field: "board_id", op: "eq", value: board.__meta.id },
              sort: [{ field: "order" }],
              page: { limit: 200 },
            })
            .then(({ rows: tickets }) => ({ board, buckets, tickets })),
        );
    });
}

const idOf = (buckets: Row[], name: string) =>
  (buckets.find((b) => b.name === name) as Row).__meta.id;

function openBoard(query = "") {
  cy.visit(`/udc/tickets${query}`);
  cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
  cy.get('[data-testid="kanban-card"]').should("have.length.at.least", 1);
}

/** "Lanes:" → `field` (`""` for None); waits for the board it draws. */
function lanesBy(field: string) {
  cy.get('[data-testid="kanban-lanes-select"]').select(field);
  if (field) {
    cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-lane-field", field);
  } else {
    cy.get('[data-testid="kanban-lanes"]').should("not.exist");
    cy.get('[data-testid="kanban-column"]').should("have.length", 5);
  }
}

const cell = (bucketId: string, lane: string) =>
  cy.get(`[data-testid="kanban-cell"][data-bucket-id="${bucketId}"][data-lane="${lane}"]`);
/**
 * Bring a cell to the middle of the board's scroll box, so a drop at its middle is far from the
 * box's edges, where dnd-kit scrolls the board under a resting pointer (and the drop lands in
 * the lane that scrolled in).
 */
const centre = (bucketId: string, lane: string) => {
  cell(bucketId, lane).then(($c) => {
    // Instant, whatever the page's scroll-behavior: the drag measures right after.
    $c[0]?.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  });
  cy.wait(100);
};
const cardsIn = (bucketId: string, lane: string) =>
  cell(bucketId, lane).find('[data-testid="kanban-card"]');
const cardEl = (id: string, lane: string) =>
  cy.get(`[data-testid="kanban-card"][data-card-id="${id}"][data-lane="${lane}"]`);

const pointer = (x: number, y: number) => ({
  eventConstructor: "PointerEvent",
  button: 0,
  buttons: 1,
  isPrimary: true,
  pointerId: 1,
  pointerType: "mouse",
  clientX: x,
  clientY: y,
  force: true,
});

/**
 * Drag `source` and release it `dy` px from the top of `target`, or at its middle (dnd-kit
 * pointer sensor). Near the board's edges dnd-kit scrolls the board while the pointer rests.
 */
function drag(
  source: Cypress.Chainable<JQuery<HTMLElement>>,
  target: () => Cypress.Chainable<JQuery<HTMLElement>>,
  dy: number | "middle" = 12,
  /** Checks run while the card is held over the target, before it is released. */
  during?: () => void,
) {
  source.then(($s) => {
    const r = $s[0]?.getBoundingClientRect() as DOMRect;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    cy.wrap($s).trigger("pointerdown", pointer(x, y));
    cy.document().trigger("pointermove", pointer(x + 8, y + 8));
    cy.wait(50);
    target().then(($t) => {
      const t = $t[0]?.getBoundingClientRect() as DOMRect;
      const tx = t.left + t.width / 2;
      const ty = t.top + (dy === "middle" ? t.height / 2 : dy);
      cy.document().trigger("pointermove", pointer(tx, ty - 20));
      cy.wait(50);
      cy.document().trigger("pointermove", pointer(tx, ty));
      cy.wait(150);
      during?.();
      cy.document().trigger("pointerup", pointer(tx, ty));
    });
  });
}

/** Tab (a real key press) until the element with this test id has the focus. */
function tabTo(testId: string, left = 8) {
  cy.focused().then(($f) => {
    if ($f.attr("data-testid") === testId) return;
    expect(left, `a tab stop reaches ${testId}`).to.be.greaterThan(0);
    cy.press(Cypress.Keyboard.Keys.TAB);
    tabTo(testId, left - 1);
  });
}

/**
 * K3: a host's one-time pulse on a card that has just landed — a stylesheet animating
 * `[data-landed]` — and the card ids it started on, in order (`pulses()`). A remounted card, or
 * the attribute set twice, would start it again. Call it after the page is loaded.
 */
function watchLandedPulse() {
  cy.document().then((doc) => {
    const style = doc.createElement("style");
    style.textContent =
      "@keyframes k3-pulse { from { outline: 3px solid rgb(59 130 246) } to { outline: 3px solid transparent } }" +
      ' [data-testid="kanban-card"][data-landed] { animation: k3-pulse 400ms ease-out 1; }';
    doc.head.appendChild(style);
    const starts: string[] = [];
    (doc.defaultView as unknown as { __landedPulses: string[] }).__landedPulses = starts;
    doc.addEventListener("animationstart", (e) => {
      if (e.animationName === "k3-pulse") {
        starts.push((e.target as HTMLElement).getAttribute("data-card-id") ?? "");
      }
    });
  });
}
const pulses = () => cy.window().its("__landedPulses");
const landedCards = () => cy.get('[data-testid="kanban-card"][data-landed]');

/**
 * K3: `card` carries `data-landed` (a bare attribute), alone on the board; about 1.5 s later it
 * has lost it, on the same element all along (not remounted), and the pulse ran once on it.
 */
function landsOnce(card: () => Cypress.Chainable<JQuery<HTMLElement>>, id: string) {
  // `.should("have.attr", …)` yields the attribute's value, not the element: query it again.
  card().should("have.attr", "data-landed", "");
  card().then(($el) => {
    const node = $el[0] as HTMLElement;
    const seen = Date.now();
    expect(node.hasAttribute("data-landed"), "landed when taken").to.eq(true);
    landedCards().should("have.length", 1);
    card().should("not.have.attr", "data-landed");
    card().then(($after) => {
      expect($after[0], "the same element").to.eq(node);
      expect(node.isConnected, "still in the page").to.eq(true);
      expect(Date.now() - seen).to.be.within(300, 3000);
    });
    pulses().should("deep.eq", [id]);
  });
}

describe("kanban lanes", () => {
  beforeEach(() => cy.reseed());

  it("Lanes: Priority draws the enum's lanes, no value last; the counts add up to the plain board's", () => {
    seeded().then(({ buckets, tickets }) => {
      openBoard();
      // The plain board first: no lanes until a person picks a field.
      cy.get('[data-testid="kanban-lanes"]').should("not.exist");
      cy.get('[data-testid="kanban-lanes-select"]')
        .find("option")
        .then(($o) => {
          expect([...$o].map((o) => o.value)).to.deep.eq(["", "priority", "assignees"]);
        });
      const plain: Record<string, number> = {};
      for (const b of buckets) {
        cy.get(`[data-testid="kanban-column"][data-bucket-name="${b.name}"]`)
          .invoke("attr", "data-count")
          .then((n) => {
            plain[b.__meta.id] = Number(n);
          });
      }

      lanesBy("priority");
      cy.get('[data-testid="kanban-lane"]').should(($l) => {
        expect([...$l].map((l) => l.getAttribute("data-lane"))).to.deep.eq([...PRIORITIES, ""]);
      });
      cy.get('[data-testid="kanban-lane-label"]').last().should("have.text", "No value");
      cy.get('[data-testid="kanban-column-header"]').should("have.length", 5);
      cy.then(() => {
        let total = 0;
        for (const b of buckets) {
          const id = b.__meta.id;
          const want = plain[id] as number;
          expect(want, `${b.name} on the plain board`).to.eq(
            tickets.filter((t) => t.bucket_id === id).length,
          );
          total += want;
          cy.get(`[data-testid="kanban-column-header"][data-bucket-id="${id}"]`).should(
            "have.attr",
            "data-count",
            String(want),
          );
          cy.get(`[data-testid="kanban-cell"][data-bucket-id="${id}"]`).then(($c) => {
            const sum = [...$c].reduce((s, c) => s + Number(c.getAttribute("data-count")), 0);
            expect(sum, `${b.name}: its cells`).to.eq(want);
          });
        }
        cy.get('[data-testid="kanban-lane-count"]').then(($c) => {
          const sum = [...$c].reduce((s, c) => s + Number(c.getAttribute("data-count")), 0);
          expect(sum, "the lanes").to.eq(total);
        });
        for (const p of PRIORITIES) {
          cy.get(
            `[data-testid="kanban-lane"][data-lane="${p}"] [data-testid="kanban-lane-count"]`,
          ).should(
            "have.attr",
            "data-count",
            String(tickets.filter((t) => t.priority === p).length),
          );
        }
      });
    });
  });

  it("a drag across a column and a lane sends ONE update: bucket, priority and order; reload keeps it", () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    seeded().then(({ buckets }) => {
      const backlog = idOf(buckets, "Backlog");
      const ready = idOf(buckets, "Ready");
      openBoard();
      lanesBy("priority");
      cardsIn(backlog, "normal")
        .first()
        .invoke("attr", "data-card-id")
        .then((id) => {
          drag(cardsIn(backlog, "normal").first(), () => cell(ready, "high"));
          cy.wait("@mutate").then(({ request }) => {
            expect(request.body).to.include({ collection: "tickets", op: "update", id });
            expect(Object.keys(request.body.row).sort()).to.deep.eq([
              "bucket_id",
              "order",
              "priority",
            ]);
            expect(request.body.row).to.include({ bucket_id: ready, priority: "high" });
            expect(request.body.row.order).to.be.a("number");
          });
          cy.wait(300);
          cy.get("@mutate.all").should("have.length", 1);
          cardsIn(ready, "high").filter(`[data-card-id="${id}"]`).should("have.length", 1);
          cy.udc("read", { collection: "tickets", id: id as string }).then(({ row }) => {
            expect(row).to.include({ bucket_id: ready, priority: "high" });
          });
          cy.reload();
          cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
          lanesBy("priority");
          cardsIn(ready, "high").filter(`[data-card-id="${id}"]`).should("have.length", 1);
          cardsIn(backlog, "normal").filter(`[data-card-id="${id}"]`).should("not.exist");
        });
    });
  });

  it("the example's beforeMove asks before Done: cancel sends nothing, confirm sends one update", () => {
    cy.viewport(1600, 1000);
    cy.intercept("POST", "/udc/mutate").as("mutate");
    seeded().then(({ buckets }) => {
      const review = idOf(buckets, "Review");
      const done = idOf(buckets, "Done");
      openBoard();
      lanesBy("priority");
      cardsIn(review, "normal")
        .first()
        .invoke("attr", "data-card-id")
        .then((id) => {
          centre(done, "normal");
          drag(cardsIn(review, "normal").first(), () => cell(done, "normal"), "middle");
          cy.get('[data-testid="tickets-done-confirm"]')
            .should("be.visible")
            .and("contain.text", "Move to Done?");
          cy.get('[data-testid="tickets-done-cancel"]').click();
          cy.get('[data-testid="tickets-done-confirm"]').should("not.exist");
          cardsIn(review, "normal").filter(`[data-card-id="${id}"]`).should("have.length", 1);
          cardsIn(done, "normal").should("not.exist");
          cy.wait(300);
          cy.get("@mutate.all").should("have.length", 0);
          // K3: a move beforeMove cancelled does not land.
          landedCards().should("not.exist");

          centre(done, "normal");
          drag(cardsIn(review, "normal").first(), () => cell(done, "normal"), "middle");
          cy.get('[data-testid="tickets-done-ok"]').click();
          cy.wait("@mutate")
            .its("request.body")
            .should("deep.include", { op: "update", id })
            .its("row")
            .should("include", { bucket_id: done })
            // The same lane: the priority is not written.
            .and("not.have.property", "priority");
          cy.wait(300);
          cy.get("@mutate.all").should("have.length", 1);
          cardsIn(done, "normal").filter(`[data-card-id="${id}"]`).should("have.length", 1);
          // K3: confirmed, it lands.
          cardsIn(done, "normal")
            .filter(`[data-card-id="${id}"]`)
            .should("have.attr", "data-landed", "");
          cy.udc("read", { collection: "tickets", id: id as string })
            .its("row.bucket_id")
            .should("eq", done);
        });
    });
  });

  it("Lanes: Assignee draws a two-assignee ticket in both lanes; a drag replaces that assignee only", () => {
    cy.viewport(1440, 1400);
    cy.intercept("POST", "/udc/mutate").as("mutate");
    seeded().then(({ buckets, tickets }) => {
      const backlog = idOf(buckets, "Backlog");
      const two = tickets.find(
        (t) => t.bucket_id === backlog && (t.assignees as string[] | null)?.length === 2,
      ) as Row;
      const [a, b] = two.assignees as [string, string];
      const id = two.__meta.id;
      openBoard();
      lanesBy("assignees");
      watchLandedPulse();
      cy.get(`[data-testid="kanban-card"][data-card-id="${id}"]`).should(($c) => {
        expect([...$c].map((c) => c.getAttribute("data-lane")).sort()).to.deep.eq([a, b].sort());
      });
      // The target: a lane next to a's that is neither b's nor the no-value lane.
      cy.get('[data-testid="kanban-lane"]').then(($l) => {
        const keys = [...$l].map((l) => l.getAttribute("data-lane") as string);
        const at = keys.indexOf(a);
        const c = [...keys.slice(at + 1), ...keys.slice(0, at).reverse()].find(
          (k) => k !== b && k !== "",
        ) as string;
        cardEl(id, a).scrollIntoView();
        drag(cardEl(id, a), () => cell(backlog, c));
        cy.wait("@mutate").then(({ request }) => {
          expect(request.body).to.include({ op: "update", id });
          // a replaced in place by c; b untouched; the same bucket is not sent.
          expect(request.body.row.assignees).to.deep.eq([c, b]);
          expect(request.body.row).not.to.have.property("bucket_id");
        });
        cy.get(`[data-testid="kanban-card"][data-card-id="${id}"]`).should(($c) => {
          expect([...$c].map((x) => x.getAttribute("data-lane")).sort()).to.deep.eq([b, c].sort());
        });
        // K3: only the copy in the lane it landed in carries data-landed, once, then not.
        cardEl(id, b).should("not.have.attr", "data-landed");
        landsOnce(() => cardEl(id, c), id);
        cy.udc("read", { collection: "tickets", id })
          .its("row.assignees")
          .should("deep.eq", [c, b]);
      });
    });
  });

  it("switching Priority → Assignee → None → Priority keeps the scroll and lists no cards again", () => {
    cy.viewport(1000, 700);
    let lists = 0;
    cy.intercept("POST", "/udc/list", (req) => {
      if (req.body?.collection === "tickets") lists += 1;
    });
    openBoard();
    lanesBy("priority");
    cy.get('[data-testid="kanban-scroll"]').then(($s) => {
      const el = $s[0] as HTMLElement & { __lanesMark?: boolean };
      expect(el.scrollWidth, "the board is wider than the window").to.be.greaterThan(
        el.clientWidth + 200,
      );
      el.__lanesMark = true;
      el.scrollLeft = 160;
    });
    cy.wait(300);
    cy.then(() => {
      const before = lists;
      const kept = () =>
        cy.get('[data-testid="kanban-scroll"]').should(($s) => {
          const el = $s[0] as HTMLElement & { __lanesMark?: boolean };
          expect(el.__lanesMark, "the same scroll container").to.eq(true);
          expect(el.scrollLeft).to.eq(160);
        });
      lanesBy("assignees");
      kept();
      lanesBy("");
      kept();
      lanesBy("priority");
      kept();
      cy.wait(300);
      cy.then(() => expect(lists, "tickets list requests during the switches").to.eq(before));
    });
  });

  it("a folded lane and a folded column stay folded after a reload", () => {
    seeded().then(({ buckets }) => {
      const ready = idOf(buckets, "Ready");
      openBoard();
      lanesBy("priority");
      cy.get('[data-testid="kanban-lane"][data-lane="high"] [data-testid="kanban-lane-fold"]')
        .should("have.attr", "aria-expanded", "true")
        .click();
      cy.get(
        `[data-testid="kanban-column-header"][data-bucket-id="${ready}"] [data-testid="kanban-column-fold"]`,
      ).click({ force: true });
      cy.get('[data-testid="kanban-lane"][data-lane="high"]').should("have.attr", "data-folded");
      cy.get(`[data-testid="kanban-column-header"][data-bucket-id="${ready}"]`).should(
        "have.attr",
        "data-folded",
      );

      cy.reload();
      cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
      lanesBy("priority");
      cy.get('[data-testid="kanban-lane"][data-lane="high"]').should("have.attr", "data-folded");
      cy.get(
        '[data-testid="kanban-lane"][data-lane="high"] [data-testid="kanban-lane-fold"]',
      ).should("have.attr", "aria-expanded", "false");
      cy.get(`[data-testid="kanban-column-header"][data-bucket-id="${ready}"]`).should(
        "have.attr",
        "data-folded",
      );
      cell(ready, "normal").should("have.attr", "data-folded");
      cy.get('[data-testid="kanban-lane"][data-lane="normal"]').should(
        "not.have.attr",
        "data-folded",
      );
    });
  });

  it("K2: the column menu on the lanes board moves a column right and collapses one; reload keeps both", () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    seeded().then(({ buckets }) => {
      const names = buckets.map((b) => b.name as string);
      const head = (id: string) => `[data-testid="kanban-column-header"][data-bucket-id="${id}"]`;
      const headNames = () =>
        cy
          .get('[data-testid="kanban-lanes"] [data-testid="kanban-column-header"]')
          .then(($h) => [...$h].map((h) => h.getAttribute("data-bucket-name")));
      const firstId = (buckets[0] as Row).__meta.id;
      const ready = idOf(buckets, "Ready");
      openBoard();
      lanesBy("priority");

      cy.get(`${head(firstId)} [data-testid="kanban-column-menu"]`).click();
      cy.get('[data-testid="kanban-move-left"]').should("have.attr", "data-disabled");
      cy.get('[data-testid="kanban-move-right"]').click();
      cy.wait("@mutate");
      const moved = [names[1], names[0], ...names.slice(2)];
      headNames().should("deep.eq", moved);

      cy.get(`${head(ready)} [data-testid="kanban-column-menu"]`).click();
      cy.get('[data-testid="kanban-menu-fold"]').click();
      cy.get(head(ready)).should("have.attr", "data-folded");

      cy.reload();
      cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 5);
      lanesBy("priority");
      headNames().should("deep.eq", moved);
      cy.get(head(ready)).should("have.attr", "data-folded");
    });
  });

  it('"Move to…" with the keyboard only moves a card to another bucket and lane', () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    seeded().then(({ buckets }) => {
      const backlog = idOf(buckets, "Backlog");
      const ready = idOf(buckets, "Ready");
      openBoard();
      lanesBy("priority");
      cardsIn(backlog, "normal")
        .first()
        .invoke("attr", "data-card-id")
        .then((id) => {
          cardsIn(backlog, "normal").first().focus();
          cy.press("m");
          cy.get('[data-testid="kanban-move-to-dialog"]').should("be.visible");
          // Backlog → Ready (the next column), normal → high (the next lane), top of the cell.
          tabTo("kanban-move-to-bucket");
          cy.press(Cypress.Keyboard.Keys.DOWN);
          cy.get('[data-testid="kanban-move-to-bucket"]').should("have.value", ready);
          tabTo("kanban-move-to-lane");
          cy.press(Cypress.Keyboard.Keys.DOWN);
          cy.get('[data-testid="kanban-move-to-lane"]').should("have.value", "high");
          tabTo("kanban-move-to-confirm");
          // Space activates the focused button (a real key press; Enter from cy.press carries
          // no text, so Chromium does not click the button with it).
          cy.press(Cypress.Keyboard.Keys.SPACE);
          cy.get('[data-testid="kanban-move-to-dialog"]').should("not.exist");
          cy.wait("@mutate").then(({ request }) => {
            expect(request.body).to.include({ op: "update", id });
            expect(request.body.row).to.include({ bucket_id: ready, priority: "high" });
          });
          cardsIn(ready, "high").first().should("have.attr", "data-card-id", id);
          // K3: "Move to…" lands it too.
          cardsIn(ready, "high").first().should("have.attr", "data-landed", "");
          // The focus returns to the card.
          cy.focused().should("have.attr", "data-card-id", id);
        });
    });
  });

  it("at 360px wide one lane is shown under a lane picker, and the page does not scroll sideways", () => {
    cy.viewport(360, 740);
    cy.visit("/udc/tickets");
    cy.get('[data-testid="kanban-card"]', { timeout: 15_000 }).should("have.length.at.least", 1);
    lanesBy("priority");
    cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-layout", "phone");
    cy.get('[data-testid="kanban-lane-picker"]').should("be.visible").select("high");
    cy.get('[data-testid="kanban-lane"]')
      .should("have.length", 1)
      .and("have.attr", "data-lane", "high");
    cy.document().should((doc) => {
      expect(doc.documentElement.scrollWidth, "no sideways page scroll").to.be.at.most(
        doc.documentElement.clientWidth,
      );
    });
  });
});

/*
 * "+ Add ticket" in a lanes cell under `buckets.add_ticket_visibility` (TCK59FPQC5): not set, the
 * lanes board draws a cell's row only while the pointer or the focus is in that cell. CSS
 * `:hover` follows the browser's own pointer, which Cypress's synthetic events do not move, so
 * these cases move it through the DevTools protocol (Chrome-family browsers: Electron, Chrome).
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

/**
 * The real mouse to (`x`, `y`) of the app's viewport (the AUT frame, which the runner may
 * offset and scale), optionally with the left button held (a real drag).
 */
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    // The app's frame in the runner's page (`frameElement` is null from the spec's side).
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    expect(frame, "the app's frame").to.exist;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    const held = type === "mousePressed" || (type === "mouseMoved" && dragging);
    cdp("Input.dispatchMouseEvent", {
      type,
      x: f.left + x * scale,
      y: f.top + y * scale,
      button: type === "mouseMoved" && !dragging ? "none" : "left",
      buttons: held ? 1 : 0,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "mouse",
    });
    if (type === "mousePressed") dragging = true;
    if (type === "mouseReleased") dragging = false;
  });
}
let dragging = false;

/** The top of the board's visible area: the bottom of its sticky column heads. */
const visibleTop = () =>
  cy
    .get('[data-testid="kanban-lanes-header"]', { log: false })
    .then(($h) => ($h[0] as HTMLElement).getBoundingClientRect().bottom);

/**
 * The real mouse into `el`: its middle, or `dy` px below the top of its visible part (the
 * sticky column heads cover what scrolled under them).
 */
const mouseTo = (el: Cypress.Chainable<JQuery<HTMLElement>>, dy?: number) =>
  visibleTop().then((top) =>
    el.then(($e) => {
      const r = $e[0]?.getBoundingClientRect() as DOMRect;
      const y = dy === undefined ? r.top + r.height / 2 : Math.max(r.top, top) + dy;
      mouse("mouseMoved", r.left + r.width / 2, y);
    }),
  );
/** Scroll `el` to the middle of the board's scroll box (instantly) and yield it again. */
const onScreen = (el: () => Cypress.Chainable<JQuery<HTMLElement>>) => {
  el().then(($e) => {
    $e[0]?.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  });
  cy.wait(100);
  return el();
};
/** The real mouse off the board, over the page's header. */
const mouseAway = () => mouse("mouseMoved", 2, 2);

const addRow = (bucketId: string, lane: string) =>
  cell(bucketId, lane).find('[data-add-visibility="hover"]');
/** The visible "+ Add ticket" rows (`opacity` not 0, a fade included), as `bucket|lane`. */
const shownIn = ($r: JQuery<HTMLElement>) =>
  [...$r]
    .filter((r) => getComputedStyle(r).opacity !== "0")
    .map((r) => {
      const c = r.closest('[data-testid="kanban-cell"]') as HTMLElement;
      return `${c.dataset.bucketId}|${c.dataset.lane}`;
    });
/** Exactly these cells' rows are visible (retried: a row may still be fading). */
const expectShown = (want: string[]) =>
  cy.get('[data-testid="kanban-cell"] [data-add-visibility]').should(($r) => {
    expect(shownIn($r), "the cells whose + Add ticket shows").to.deep.eq(want);
  });
const rects = (sel: string) =>
  cy.get(sel).then(($e) =>
    [...$e].map((e) => {
      const r = e.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height].map(Math.round).join(",");
    }),
  );

describe("kanban lanes: while the host decides (J11, J12, J13)", () => {
  beforeEach(() => {
    cy.reseed();
    cy.viewport(1600, 1000);
  });

  const idsIn = (bucketId: string, lane: string) =>
    cell(bucketId, lane).then(($c) =>
      [...$c.find('[data-testid="kanban-card"]')].map((c) => c.getAttribute("data-card-id")),
    );

  it('J11: pendingMove "origin" keeps the card in its Review cell while the Done dialog is open; cancel changes nothing, confirm moves it', () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    seeded().then(({ buckets }) => {
      const review = idOf(buckets, "Review");
      const done = idOf(buckets, "Done");
      openBoard("?pending=origin");
      lanesBy("priority");
      cardsIn(review, "normal")
        .first()
        .invoke("attr", "data-card-id")
        .then((id) => {
          idsIn(review, "normal").then((before) => {
            idsIn(done, "normal").then((doneBefore) => {
              centre(done, "normal");
              drag(cardsIn(review, "normal").first(), () => cell(done, "normal"), "middle");
              cy.get('[data-testid="tickets-done-confirm"]').should("be.visible");
              idsIn(review, "normal").should("deep.eq", before);
              idsIn(done, "normal").should("deep.eq", doneBefore);
              // From here on, no card may be added to or taken from the board.
              cy.get('[data-testid="kanban-scroll"]').then(($scroll) => {
                const box = $scroll[0] as HTMLElement;
                const win = box.ownerDocument.defaultView as unknown as typeof globalThis & {
                  __cardMoves?: number;
                };
                win.__cardMoves = 0;
                const isCard = (n: Node) =>
                  n.nodeType === 1 &&
                  ((n as Element).matches('[data-testid="kanban-card"]') ||
                    !!(n as Element).querySelector('[data-testid="kanban-card"]'));
                new win.MutationObserver((records: MutationRecord[]) => {
                  for (const r of records) {
                    for (const n of [...r.addedNodes, ...r.removedNodes]) {
                      if (isCard(n)) win.__cardMoves = (win.__cardMoves ?? 0) + 1;
                    }
                  }
                }).observe(box, { childList: true, subtree: true });
              });
              cy.get('[data-testid="tickets-done-cancel"]').click();
              cy.get('[data-testid="tickets-done-confirm"]').should("not.exist");
              cy.wait(400);
              cy.window().its("__cardMoves").should("eq", 0);
              idsIn(review, "normal").should("deep.eq", before);
              idsIn(done, "normal").should("deep.eq", doneBefore);
              cy.get("@mutate.all").should("have.length", 0);
              landedCards().should("not.exist");

              centre(done, "normal");
              drag(cardsIn(review, "normal").first(), () => cell(done, "normal"), "middle");
              cy.get('[data-testid="tickets-done-confirm"]').should("be.visible");
              cell(done, "normal").find(`[data-card-id="${id}"]`).should("not.exist");
              cy.get('[data-testid="tickets-done-ok"]').click();
              cy.wait("@mutate").its("request.body").should("deep.include", { op: "update", id });
              cardsIn(done, "normal")
                .filter(`[data-card-id="${id}"]`)
                .should("have.attr", "data-landed", "");
              cell(review, "normal").find(`[data-card-id="${id}"]`).should("not.exist");
            });
          });
        });
    });
  });

  it('J12 + J13: canDrop "warn" marks every Review cell for the whole drag, data-drop-target on the hovered one, takes the drop; the overlay is data-part="drag-overlay"', () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    seeded().then(({ buckets }) => {
      const backlog = idOf(buckets, "Backlog");
      const ready = idOf(buckets, "Ready");
      const review = idOf(buckets, "Review");
      openBoard(`?warn=${review}`);
      lanesBy("priority");
      cy.get("[data-drop-warning]").should("not.exist");
      cardsIn(backlog, "normal")
        .first()
        .then(($card) => {
          const id = $card.attr("data-card-id") as string;
          const title = $card.find('[data-testid="kanban-card-title"]').text();
          centre(review, "normal");
          drag(
            cardsIn(backlog, "normal").first(),
            () => cell(review, "normal"),
            "middle",
            () => {
              for (const lane of PRIORITIES) {
                cell(review, lane).should("have.attr", "data-drop-warning", "");
                cell(ready, lane).should("not.have.attr", "data-drop-warning");
              }
              cy.get("[data-drop-warning][data-drop-target]")
                .should("have.length", 1)
                .and("have.attr", "data-bucket-id", review)
                .and("have.attr", "data-lane", "normal");
              cell(review, "high").should("not.have.attr", "data-drop-target");
              cy.get("[data-drop-refused]").should("not.exist");
              cy.get('[data-part="drag-overlay"]')
                .should("have.length", 1)
                .and("contain.text", title);
            },
          );
          cy.wait("@mutate")
            .its("request.body")
            .should("deep.include", { op: "update", id })
            .its("row")
            .should("include", { bucket_id: review });
          cardsIn(review, "normal").filter(`[data-card-id="${id}"]`).should("have.length", 1);
          cy.get("[data-drop-warning]").should("not.exist");
          cy.get("[data-drop-target]").should("not.exist");
          cy.get('[data-part="drag-overlay"]').should("not.exist");
        });
    });
  });
});

describe("kanban lanes: + Add ticket on hover", () => {
  beforeEach(() => {
    cy.reseed();
    // These cases are about a device that hovers; on `hover: none` every row is shown.
    cy.window().then((win) => {
      expect(win.matchMedia("(hover: hover)").matches, "the browser reports hover: hover").to.eq(
        true,
      );
    });
  });
  afterEach(() => {
    if (dragging) mouse("mouseReleased", 2, 2);
  });

  it("at rest no cell's row shows; the pointer over a cell shows that cell's row only, leaving hides it", () => {
    seeded().then(({ buckets }) => {
      const backlog = idOf(buckets, "Backlog");
      const ready = idOf(buckets, "Ready");
      openBoard();
      mouseAway();
      lanesBy("priority");
      cy.get('[data-testid="kanban-cell"]').should("have.length", 25);
      // Every cell has its row (in the document, its space kept), none shown.
      cy.get('[data-testid="kanban-cell"] [data-add-visibility="hover"]').should("have.length", 25);
      cy.get('[data-testid="kanban-cell"] [data-testid="kanban-add-bottom"]')
        .should("have.length", 25)
        .and("not.have.attr", "aria-hidden");
      cy.get('[data-testid="kanban-cell"] [data-add-visibility="hover"]').each(($r) => {
        cy.wrap($r).should("have.css", "opacity", "0").and("not.have.css", "display", "none");
      });
      expectShown([]);

      // Over a card of a cell, not only over its row.
      mouseTo(onScreen(() => cardsIn(backlog, "normal").first()));
      addRow(backlog, "normal").should("have.css", "opacity", "1");
      expectShown([`${backlog}|normal`]);
      // Over the empty space of another cell (its top edge, above its cards and its row).
      centre(ready, "high");
      mouseTo(cell(ready, "high"), 4);
      addRow(ready, "high").should("have.css", "opacity", "1");
      addRow(backlog, "normal").should("have.css", "opacity", "0");
      expectShown([`${ready}|high`]);
      // Off the board: none.
      mouseAway();
      addRow(ready, "high").should("have.css", "opacity", "0");
      expectShown([]);
    });
  });

  it("showing a cell's row moves nothing: card and lane rects are the same before and during hover", () => {
    seeded().then(({ buckets }) => {
      const backlog = idOf(buckets, "Backlog");
      openBoard();
      mouseAway();
      lanesBy("priority");
      onScreen(() => cardsIn(backlog, "normal").first());
      cy.wait(200);
      rects('[data-testid="kanban-card"], [data-testid="kanban-lane"]').then((before) => {
        mouseTo(cardsIn(backlog, "normal").first());
        addRow(backlog, "normal").should("have.css", "opacity", "1");
        rects('[data-testid="kanban-card"], [data-testid="kanban-lane"]').should("deep.eq", before);
      });
    });
  });

  it("Tab shows each cell's button while it has the focus; the open form keeps its text off hover", () => {
    seeded().then(({ buckets }) => {
      const backlog = idOf(buckets, "Backlog");
      openBoard();
      mouseAway();
      lanesBy("priority");
      // From the low lane's fold button, Tab through the lane: each cell's "+ Add ticket" is a
      // tab stop, shown while focused, the other cells' rows staying hidden.
      cy.get(
        '[data-testid="kanban-lane"][data-lane="low"] [data-testid="kanban-lane-fold"]',
      ).focus();
      const seen: string[] = [];
      const tabThrough = (left: number) => {
        cy.press(Cypress.Keyboard.Keys.TAB);
        cy.focused().then(($f) => {
          const c = $f.closest('[data-testid="kanban-cell"]');
          if (!c.length || c.attr("data-lane") !== "low") return;
          if ($f.attr("data-testid") === "kanban-add-bottom") {
            const at = `${c.attr("data-bucket-id")}|low`;
            seen.push(at);
            cy.wrap($f).parent().should("have.css", "opacity", "1");
            // Only the focused cell's row (Chrome keeps the cell :focus-within, nothing else).
            expectShown([at]);
          }
          if (left > 0) tabThrough(left - 1);
        });
      };
      tabThrough(80);
      cy.then(() => {
        expect(seen, "an add row per low cell, in column order").to.deep.eq(
          buckets.map((b) => `${b.__meta.id}|low`),
        );
      });

      // The form: open in a cell, type, leave the cell with the pointer and the focus — it stays.
      mouseTo(onScreen(() => cardsIn(backlog, "normal").first()));
      cell(backlog, "normal").find('[data-testid="kanban-add-bottom"]').click();
      cell(backlog, "normal")
        .find('[data-testid="kanban-add-input-bottom"]')
        .should("be.focused")
        .type("Half typed");
      cy.focused().blur();
      mouseAway();
      cell(backlog, "normal")
        .find('[data-testid="kanban-add-input-bottom"]')
        .should("have.value", "Half typed")
        .parent()
        .should("have.attr", "data-open", "");
      addRow(backlog, "normal").should("have.css", "opacity", "1");
    });
  });

  it("no row appears in the cells a dragged card crosses", () => {
    seeded().then(({ buckets }) => {
      const backlog = idOf(buckets, "Backlog");
      const ready = idOf(buckets, "Ready");
      openBoard();
      mouseAway();
      lanesBy("priority");
      // A real drag: press on a card, move past dnd-kit's 5px, then over the cell to the right.
      let pressY = 0;
      onScreen(() => cardsIn(backlog, "normal").first()).then(($c) => {
        const r = $c[0]?.getBoundingClientRect() as DOMRect;
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        pressY = y;
        mouse("mouseMoved", x, y);
        mouse("mousePressed", x, y);
        mouse("mouseMoved", x + 10, y + 10);
        mouse("mouseMoved", x + 20, y + 20);
      });
      cy.get('[data-testid="kanban-lanes"]').should("have.attr", "data-dragging", "card");
      cell(ready, "normal").then(($t) => {
        const t = $t[0]?.getBoundingClientRect() as DOMRect;
        // The same height as the press, kept inside the cell.
        const y = Math.min(Math.max(pressY, t.top + 12), t.bottom - 12);
        mouse("mouseMoved", t.left + 20, y);
        mouse("mouseMoved", t.left + t.width / 2, y);
      });
      cy.wait(200);
      // The pointer is over Ready × normal (and the card is drawn there): no row anywhere.
      cell(ready, "normal").should("have.attr", "data-drop-target");
      expectShown([]);
      // Escape cancels the drag; the marker goes and the hovered cell's row shows again.
      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get('[data-testid="kanban-lanes"]').should("not.have.attr", "data-dragging");
      cell(ready, "normal").then(($t) => {
        const t = $t[0]?.getBoundingClientRect() as DOMRect;
        mouse(
          "mouseReleased",
          t.left + t.width / 2,
          Math.min(Math.max(pressY, t.top + 12), t.bottom - 12),
        );
      });
      mouseTo(cell(ready, "normal"), 12);
      addRow(ready, "normal").should("have.css", "opacity", "1");
    });
  });
});

/*
 * K4: the lane heads and the corner stick at the board's left padding from the first pixel of
 * a sideways scroll (0.17.0 slid them 16 px first), and nothing that scrolls under them shows
 * to their left or in the gap to the first column. At scroll 0 everything is where 0.17.0
 * drew it: measured on 0.17.0 at 1440×900, relative to the scroll box's left edge — the lane
 * head and the corner at +16 (136 px wide), the first lane's text at +56, the first column at
 * +164 (224 px wide).
 */
const V017 = { head: 16, headWidth: 136, label: 56, column: 164, columnWidth: 224 };

const xOf = (el: Element | null | undefined) => (el as Element).getBoundingClientRect().x;

describe("kanban lanes: the lane heads stay put sideways (K4)", () => {
  beforeEach(() => {
    cy.reseed();
    cy.viewport(1440, 900);
    openBoard();
    lanesBy("priority");
  });

  it("at scroll 0 as 0.17.0; scrolled by 1, 16 and 400 px the heads and the corner do not move and cover what is under them", () => {
    cy.get('[data-testid="kanban-scroll"]').then(($s) => {
      const box = $s[0] as HTMLElement;
      const left = box.getBoundingClientRect().x;
      const doc = box.ownerDocument;
      const heads = () => [...doc.querySelectorAll('[data-testid="kanban-lane-header"]')];
      const corner = () => doc.querySelector('[data-testid="kanban-lanes-corner"]');
      const firstColumn = () =>
        doc.querySelector(
          '[data-testid="kanban-lanes-header"] [data-testid="kanban-column-header"]',
        );
      // Scroll 0: the 0.17.0 geometry.
      expect(box.scrollLeft).to.eq(0);
      expect(heads().length).to.be.greaterThan(1);
      for (const h of heads()) {
        expect(xOf(h) - left, "lane head x").to.eq(V017.head);
        expect(h.getBoundingClientRect().width, "lane head width").to.eq(V017.headWidth);
      }
      expect(xOf(corner()) - left, "corner x").to.eq(V017.head);
      expect(corner()?.getBoundingClientRect().width, "corner width").to.eq(V017.headWidth);
      expect(xOf(doc.querySelector('[data-testid="kanban-lane-label"]')) - left).to.eq(V017.label);
      expect(xOf(firstColumn()) - left, "first column x").to.eq(V017.column);
      expect(firstColumn()?.getBoundingClientRect().width).to.eq(V017.columnWidth);
      const x0 = xOf(heads()[0]);
      const corner0 = xOf(corner());

      for (const by of [1, 16, 400]) {
        cy.then(() => {
          box.scrollLeft = by;
        });
        cy.wrap(box).should(() => expect(box.scrollLeft, "scrolled").to.eq(by));
        cy.wrap(box).should(() => {
          for (const h of heads()) expect(xOf(h), `lane head x at ${by}`).to.eq(x0);
          expect(xOf(corner()), `corner x at ${by}`).to.eq(corner0);
          // What a pointer meets left of a head and between it and the first column: the head or
          // the surface it stands on (L2, `lane-head-surface`, which replaced its strips), never a
          // card, a cell or a column head under it.
          const view = box.getBoundingClientRect();
          for (const el of [...heads(), corner()] as Element[]) {
            const r = el.getBoundingClientRect();
            const y = Math.max(r.top, view.top) + 6;
            if (y > Math.min(r.bottom, view.bottom)) continue;
            for (const x of [
              view.left + 1,
              view.left + 8,
              r.left + 4,
              r.right + 1,
              r.right + 6,
              r.right + 11,
            ]) {
              const hit = doc.elementFromPoint(x, y);
              const surface = hit?.getAttribute("data-part") === "lane-head-surface";
              expect(
                hit && (el.contains(hit) || surface),
                `${by}px: (${x}, ${y}) is ${el.getAttribute("data-testid")}`,
              ).to.eq(true);
            }
          }
        });
      }
      // At 400 px the first column has scrolled under the heads: the check above saw it covered.
      cy.wrap(box).should(() => expect(xOf(firstColumn())).to.be.lessThan(x0));
      cy.screenshot("kanban-lanes-k4-scrolled", { capture: "viewport" });
      cy.then(() => {
        box.scrollLeft = 0;
      });
    });
  });
});
