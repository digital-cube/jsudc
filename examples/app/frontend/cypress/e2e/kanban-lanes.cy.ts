import type { Row } from "@jsudc/core";

/*
 * The tickets board's lanes mode (0.15.0), seeded: the first board ("Product roadmap") has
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

function openBoard() {
  cy.visit("/udc/tickets");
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
