import type { Row } from "@jsudc/core";

/*
 * The SQLite example: `tasks`, a `sqlite_table` over backend/data/tasks.db (each e2e worker
 * has a file of its own, TASKS_DB), held to the demo user by the row scope. Seeded: two
 * boards (Home, Work), three columns each (To do, Doing, Done), twelve tasks per user; on
 * Ana's Home board To do has three cards, Doing two, Done one, at positions 100, 200, ….
 * Every test starts from that seed (cy.task tasksReset). Drags use pointer events, as in
 * kanban.cy.ts.
 */

const USER = "ana";

const column = (name: string) =>
  cy.get(`[data-testid="kanban-column"][data-bucket-name="${name}"]`);
const cardsIn = (name: string) => column(name).find('[data-testid="kanban-card"]');
const card = (title: string, timeout = 8000) =>
  cy.contains('[data-testid="kanban-card"]', title, { timeout });

/** `POST /udc/<action>` as a demo user; yields the `.ok` payload. */
function udcAs<T>(user: string, action: string, payload: unknown): Cypress.Chainable<T> {
  const answer = cy
    .request({
      method: "POST",
      url: `/udc/${action}`,
      body: payload as Cypress.RequestBody,
      headers: { "x-demo-user": user },
    })
    .then((res) => {
      expect(res.body.kind, `udc.${action} reply`).to.eq(`udc.${action}.ok`);
      return res.body.payload;
    });
  return answer as unknown as Cypress.Chainable<T>;
}

interface Home {
  board: Row;
  /** The Home board's columns by name. */
  columns: Record<string, Row>;
}

function home(): Cypress.Chainable<Home> {
  return udcAs<{ rows: Row[] }>(USER, "list", {
    collection: "task_boards",
    sort: [{ field: "position" }],
  }).then(({ rows: boards }) => {
    const board = boards[0] as Row;
    return udcAs<{ rows: Row[] }>(USER, "list", {
      collection: "task_columns",
      filter: { field: "board_id", op: "eq", value: board.__meta.id },
      sort: [{ field: "position" }],
    }).then(({ rows }) => ({
      board,
      columns: Object.fromEntries(rows.map((c) => [c.name as string, c])),
    }));
  });
}

/** The user's cards of one column, by position. */
function columnCards(user: string, columnId: string): Cypress.Chainable<Row[]> {
  return udcAs<{ rows: Row[] }>(user, "list", {
    collection: "tasks",
    filter: { field: "column_id", op: "eq", value: columnId },
    sort: [{ field: "position" }],
    page: { limit: 100 },
  }).then((res) => res.rows);
}

function visitAs(path: string, user = USER) {
  cy.visit(path, { onBeforeLoad: (win) => win.localStorage.setItem("example:demo-user", user) });
}

function openBoard() {
  visitAs("/udc/tasks?tab=kanban");
  cy.get('[data-testid="kanban-column"]', { timeout: 15_000 }).should("have.length", 3);
  cy.get('[data-testid="kanban-card"]').should("have.length", 6);
}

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

/** Drag `source` and release it `dy` px from the top of `target` (dnd-kit pointer sensor). */
function drag(
  source: Cypress.Chainable<JQuery<HTMLElement>>,
  target: () => Cypress.Chainable<JQuery<HTMLElement>>,
  dy = 6,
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
      const ty = t.top + dy;
      cy.document().trigger("pointermove", pointer(tx, ty - 20));
      cy.wait(50);
      cy.document().trigger("pointermove", pointer(tx, ty));
      cy.wait(150);
      cy.document().trigger("pointerup", pointer(tx, ty));
    });
  });
}

describe("tasks: a SQLite table as a board and a table", () => {
  beforeEach(() => {
    cy.task("tasksReset", null, { timeout: 60_000 });
  });

  it("lists the user's own tasks on the Home board, by position", () => {
    openBoard();
    home().then(({ board }) => {
      cy.get('[data-testid="kanban"]').should("have.attr", "data-board-id", board.__meta.id);
    });
    cy.get('[data-testid="kanban-column-name"]').then(($n) => {
      expect([...$n].map((n) => n.textContent)).to.deep.eq(["To do", "Doing", "Done"]);
    });
    column("To do").should("have.attr", "data-count", "3");
    column("Doing").should("have.attr", "data-count", "2");
    column("Done").should("have.attr", "data-count", "1");
    cardsIn("To do").first().should("contain.text", "Book the dentist");
    cy.screenshot("tasks-board", { capture: "viewport" });
    cardsIn("To do").eq(1).should("contain.text", "Fix the bathroom tap");
    // The cards on screen are Ana's; Marko's rows are other rows, never hers.
    udcAs<{ rows: Row[]; total: number }>(USER, "list", {
      collection: "tasks",
      page: { limit: 100 },
    }).then((ana) => {
      expect(ana.total).to.eq(12);
      expect(ana.rows[0]).not.to.have.property("owner");
      const own = new Set(ana.rows.map((r) => r.__meta.id));
      cy.get('[data-testid="kanban-card"]').each(($c) => {
        expect(own.has($c.attr("data-card-id") as string)).to.eq(true);
      });
      udcAs<{ rows: Row[] }>("marko", "list", {
        collection: "tasks",
        page: { limit: 100 },
      }).then((marko) => {
        expect(marko.rows).to.have.length(12);
        expect(marko.rows.some((r) => own.has(r.__meta.id))).to.eq(false);
      });
    });
  });

  it("the table: by due date, the undated last; notes and position hidden but searched", () => {
    visitAs("/udc/tasks?tab=table");
    cy.get('[data-testid="row"]', { timeout: 15_000 }).should("have.length", 12);
    cy.get('[data-testid="row"]')
      .first()
      .find('[data-testid="cell-title"]')
      .should("have.text", "Return the library books");
    cy.get('[data-testid="row"]')
      .eq(1)
      .find('[data-testid="cell-title"]')
      .should("have.text", "Close the old tickets");
    cy.get('[data-testid="cell-notes"]').should("not.exist");
    cy.get('[data-testid="cell-position"]').should("not.exist");
    cy.get('[data-testid="cell-priority"]').should("exist");

    // A word only the notes hold: the hidden column is still searched.
    udcAs<{ rows: Row[] }>(USER, "list", {
      collection: "tasks",
      filter: { field: "title", op: "eq", value: "Plan the winter trip" },
    }).then(({ rows }) => {
      const t = rows[0] as Row;
      udcAs(USER, "mutate", {
        collection: "tasks",
        op: "update",
        id: t.__meta.id,
        row: { notes: "Pack the snowshoes" },
        expected_version: t.__meta.version,
      });
    });
    cy.get('[data-testid="search-input"]').type("snowshoes");
    cy.get('[data-testid="row"]').should("have.length", 1);
    cy.get('[data-testid="row"]')
      .first()
      .find('[data-testid="cell-title"]')
      .should("have.text", "Plan the winter trip");
  });

  it("edits a title in the table; the file has it after a reload", () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    visitAs("/udc/tasks?tab=table");
    const first = () => cy.get('[data-testid="row"]').first();
    first().find('[data-testid="cell-title"]', { timeout: 15_000 }).dblclick();
    cy.get('[data-testid="cell-editor"] input')
      .should("have.value", "Return the library books")
      .clear()
      .type("Return the library books today{enter}");
    cy.wait("@mutate").its("request.body.row").should("deep.eq", {
      title: "Return the library books today",
    });
    cy.get('[data-testid="cell-editor"]').should("not.exist");
    cy.reload();
    first()
      .find('[data-testid="cell-title"]')
      .should("have.text", "Return the library books today");
    udcAs<{ rows: Row[] }>(USER, "list", {
      collection: "tasks",
      filter: { field: "title", op: "eq", value: "Return the library books today" },
    }).then(({ rows }) => {
      expect(rows).to.have.length(1);
      expect(rows[0]?.__meta.version).to.eq(2);
    });
  });

  it("drags a card to another column: one mutate of column_id and position", () => {
    cy.intercept("POST", "/udc/mutate").as("mutate");
    home().then(({ columns }) => {
      const doing = columns.Doing as Row;
      openBoard();
      cardsIn("To do")
        .first()
        .invoke("attr", "data-card-id")
        .then((id) => {
          drag(cardsIn("To do").first(), () => cardsIn("Doing").first());
          cy.wait("@mutate").then(({ request }) => {
            expect(request.body).to.deep.include({ collection: "tasks", op: "update", id });
            expect(request.body.row.column_id).to.eq(doing.__meta.id);
            expect(request.body.row.position).to.be.a("number").and.lessThan(100);
          });
          column("Doing").should("have.attr", "data-count", "3");
          column("To do").should("have.attr", "data-count", "2");
          cardsIn("Doing").first().should("have.attr", "data-card-id", id);
          columnCards(USER, doing.__meta.id).should((rows) => {
            expect(rows[0]?.__meta.id).to.eq(id);
            expect(rows).to.have.length(3);
          });
        });
    });
  });

  it("a drop between two equal positions forces a reindex of that column, then moves", () => {
    cy.intercept("POST", "/udc/reindex").as("reindex");
    cy.intercept("POST", "/udc/mutate").as("mutate");
    home().then(({ columns }) => {
      const doing = columns.Doing as Row;
      columnCards(USER, doing.__meta.id).then((rows) => {
        const [a, b] = rows as [Row, Row];
        // No number between 100 and 100: the board has to renumber the column first.
        udcAs(USER, "mutate", {
          collection: "tasks",
          op: "update",
          id: b.__meta.id,
          row: { position: 100 },
        });
        columnCards("marko", doing.__meta.id).then((markoBefore) => {
          openBoard();
          cardsIn("To do")
            .first()
            .invoke("attr", "data-card-id")
            .then((id) => {
              drag(cardsIn("To do").first(), () => cardsIn("Doing").eq(1));
              cy.wait("@reindex")
                .its("request.body")
                .should("deep.eq", {
                  collection: "tasks",
                  scope: { column_id: doing.__meta.id },
                  order_field: "position",
                });
              cy.wait("@mutate")
                .its("request.body")
                .should("deep.include", {
                  id,
                  row: { column_id: doing.__meta.id, position: 150 },
                });
              cardsIn("Doing").eq(1).should("have.attr", "data-card-id", id);
              cy.get('[data-testid="toast"]').should("not.exist");
              columnCards(USER, doing.__meta.id).should((after) => {
                expect(after.map((r) => r.__meta.id)).to.deep.eq([a.__meta.id, id, b.__meta.id]);
                expect(after.map((r) => r.position)).to.deep.eq([100, 150, 200]);
              });
              // The reindex ran inside Ana's scope: Marko's cards in that column kept theirs.
              columnCards("marko", doing.__meta.id).should((after) => {
                expect(after.map((r) => [r.__meta.id, r.position])).to.deep.eq(
                  markoBefore.map((r) => [r.__meta.id, r.position]),
                );
              });
            });
        });
      });
    });
  });

  it("another client and another program: the open board follows without a reload", () => {
    home().then(({ columns }) => {
      openBoard();
      // A reload would drop this marker: the board must change in place.
      cy.window().then((win) => {
        (win as unknown as { __sameTab: boolean }).__sameTab = true;
      });

      // A second client of the same user (another tab, another device) moves a card.
      udcAs<{ rows: Row[] }>(USER, "list", {
        collection: "tasks",
        filter: { field: "title", op: "eq", value: "Fix the bathroom tap" },
      }).then(({ rows }) => {
        const t = rows[0] as Row;
        udcAs(USER, "mutate", {
          collection: "tasks",
          op: "update",
          id: t.__meta.id,
          row: { column_id: (columns.Done as Row).__meta.id, position: 50 },
          expected_version: t.__meta.version,
        });
        cardsIn("Done").first({ timeout: 10_000 }).should("have.attr", "data-card-id", t.__meta.id);
        column("Done").should("have.attr", "data-count", "2");
        column("To do").should("have.attr", "data-count", "2");
      });

      // Marko writes too: his change is not on Ana's board.
      udcAs<{ rows: Row[] }>("marko", "list", {
        collection: "tasks",
        filter: { field: "title", op: "eq", value: "Book the dentist" },
      }).then(({ rows }) => {
        udcAs("marko", "mutate", {
          collection: "tasks",
          op: "update",
          id: (rows[0] as Row).__meta.id,
          row: { title: "Marko's dentist" },
        });
      });

      // Another program writes the file itself (its own SQLite connection, outside the
      // server): the server notices the file's data_version move and the board refetches.
      udcAs<{ rows: Row[] }>(USER, "list", {
        collection: "tasks",
        filter: { field: "title", op: "eq", value: "Plan the winter trip" },
      }).then(({ rows }) => {
        const id = (rows[0] as Row).__meta.id;
        cy.get(`[data-testid="kanban-card"][data-card-id="${id}"]`).should(
          "contain.text",
          "Plan the winter trip",
        );
        cy.task(
          "tasksSql",
          `UPDATE task SET title = 'Edited by another program' WHERE id = '${id}'`,
        );
        cy.get(`[data-testid="kanban-card"][data-card-id="${id}"]`, { timeout: 10_000 }).should(
          "contain.text",
          "Edited by another program",
        );
      });
      card("Edited by another program").should("have.length", 1);
      cy.contains('[data-testid="kanban-card"]', "Marko's dentist").should("not.exist");
      cy.window().its("__sameTab").should("eq", true);
    });
  });

  it("nobody picked: the tasks are refused, signed out, like the mailbox", () => {
    visitAs("/udc/tasks?tab=kanban", "none");
    cy.get('[data-testid="demo-user"]', { timeout: 15_000 }).should(
      "have.attr",
      "data-signed-out",
      "true",
    );
    cy.get('[data-testid="kanban-card"]').should("not.exist");
    cy.request({
      method: "POST",
      url: "/udc/list",
      body: { collection: "tasks", page: { limit: 1 } },
    }).then((res) => {
      expect(res.body.kind).to.eq("udc.list.err");
      expect(res.body.payload).to.deep.include({ code: "forbidden" });
      expect(res.body.payload.details).to.deep.eq({ reason: "unauthenticated" });
    });
    // The columns and boards are not the user's: they still answer.
    cy.udc("list", { collection: "task_columns" }).its("rows").should("have.length", 6);
  });
});
