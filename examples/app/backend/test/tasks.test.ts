/**
 * The SQLite example (src/tasks/db.ts, collections tasks / task_columns / task_boards):
 * the migrations and the seed on a `:memory:` file, then the three collections made by
 * the library's `makeSource` over it and served by the dispatcher with the example's
 * row scope — no database server involved.
 */
import type { DescribeResponse, ListResponse, Row } from "@jsudc/core";
import {
  type CollectionRegistry,
  createDispatcher,
  loadRegistry,
  readCollectionAssets,
  type SqliteDatabase,
} from "@jsudc/server";
import { makeSource } from "@jsudc/server/postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { COLLECTIONS_DIR } from "../src/config.js";
import { demoRowScope } from "../src/mail/context.js";
import {
  migrateTasks,
  openTasksDb,
  SEED_BOARDS,
  SEED_TASKS,
  seedTasks,
  TASK_COLLECTIONS,
  TASK_MIGRATIONS,
  TASKS_DATABASE,
} from "../src/tasks/db.js";

let db: SqliteDatabase;
let registry: CollectionRegistry;

beforeAll(async () => {
  db = openTasksDb(":memory:");
  await migrateTasks(db);
  await seedTasks(db);
  // Only the SQLite collections: the rest of the directory needs Postgres or the net.
  registry = loadRegistry(COLLECTIONS_DIR, (a, reg) =>
    TASK_COLLECTIONS.has(a.name)
      ? makeSource(a, { registry: reg, sqlite: { [TASKS_DATABASE]: db } })
      : null,
  );
});
afterAll(() => db?.close());

function as(user: string | null) {
  const dispatcher = createDispatcher<{ user: string | null }>(registry, {
    log: { error: vi.fn() },
    rowScope: demoRowScope,
  });
  return async <T>(action: string, payload: unknown): Promise<T> => {
    const res = await dispatcher.dispatch({ kind: `udc.${action}`, id: "t", payload }, { user });
    if (!res.kind.endsWith(".ok")) throw new Error(JSON.stringify(res.payload));
    return res.payload as T;
  };
}

describe("the tasks file", () => {
  it("migrates once: a second run has nothing to do", async () => {
    expect(await migrateTasks(db)).toEqual({
      from: TASK_MIGRATIONS.length,
      to: TASK_MIGRATIONS.length,
    });
  });

  it("seeds an empty file only, and everything again with reset", async () => {
    expect((await seedTasks(db)).skipped).toBe(true);
    await db.run("UPDATE task SET title = 'changed' WHERE owner = 'ana'");
    expect(await seedTasks(db, { reset: true })).toEqual({
      skipped: false,
      boards: 2,
      columns: 6,
      tasks: 36,
    });
    const changed = await db.get("SELECT count(*) AS n FROM task WHERE title = 'changed'");
    expect(changed).toEqual({ n: 0 });
  });

  it("the version trigger bumps a row another writer updates", async () => {
    const id = SEED_TASKS[0]?.id as string;
    await db.run({ sql: "UPDATE task SET notes = 'by hand' WHERE id = ?", params: [id] });
    expect(await db.get({ sql: "SELECT version FROM task WHERE id = ?", params: [id] })).toEqual({
      version: 2,
    });
    await seedTasks(db, { reset: true });
  });
});

describe("the tasks collections", () => {
  it("are sqlite_table collections of the tasks file; the board reads fields that exist", () => {
    const assets = readCollectionAssets(COLLECTIONS_DIR).filter((a) =>
      TASK_COLLECTIONS.has(a.name),
    );
    expect(assets.map((a) => [a.name, a.source.kind])).toEqual([
      ["task_boards", "sqlite_table"],
      ["task_columns", "sqlite_table"],
      ["tasks", "sqlite_table"],
    ]);
    const tasks = assets.find((a) => a.name === "tasks");
    const columns = assets.find((a) => a.name === "task_columns");
    const opts = tasks?.view.kanban_options;
    expect(opts?.bucket_collection).toBe("task_columns");
    for (const f of [opts?.ticket_board_field, opts?.ticket_bucket_field, opts?.ticket_order_field])
      expect(tasks?.schema.fields).toHaveProperty(String(f));
    for (const f of [opts?.bucket_filter_field, opts?.bucket_order_field, opts?.bucket_label_field])
      expect(columns?.schema.fields).toHaveProperty(String(f));
    expect(tasks?.view.default_sort).toEqual([{ field: "due" }, { field: "title" }]);
    expect(tasks?.view.columns.filter((c) => c.hidden).map((c) => c.field)).toEqual([
      "notes",
      "position",
    ]);
  });

  it("describe leaves the scope field out", async () => {
    const d = await as("ana")<DescribeResponse>("describe", { collection: "tasks" });
    expect(d.source_kind).toBe("sqlite_table");
    expect(Object.keys(d.schema.fields)).not.toContain("owner");
    expect(d.capabilities).toMatchObject({ mutate: true, reindex: true });
  });

  it("each user lists their own twelve tasks; nobody lists none", async () => {
    for (const user of ["ana", "marko", "jelena"]) {
      const res = await as(user)<ListResponse>("list", {
        collection: "tasks",
        page: { limit: 100 },
      });
      expect(res.total).toBe(12);
      const own = new Set(SEED_TASKS.filter((t) => t.owner === user).map((t) => t.id));
      expect(res.rows.every((r) => own.has(r.__meta.id))).toBe(true);
      expect(res.rows[0]).not.toHaveProperty("owner");
    }
    const none = await as(null)<ListResponse>("list", { collection: "tasks" });
    expect(none.total).toBe(0);
  });

  it("an insert is pinned to the user; another user's task is not found", async () => {
    const board = SEED_BOARDS[0];
    const ins = await as("marko")<{ row: Row }>("mutate", {
      collection: "tasks",
      op: "insert",
      row: {
        board_id: board?.id,
        column_id: board?.columns[0]?.id,
        title: "Marko's new task",
        position: 50,
      },
    });
    const stored = await db.get<{ owner: string }>({
      sql: "SELECT owner FROM task WHERE id = ?",
      params: [ins.row.__meta.id],
    });
    expect(stored?.owner).toBe("marko");
    await expect(as("ana")("read", { collection: "tasks", id: ins.row.__meta.id })).rejects.toThrow(
      /not_found/,
    );
    await seedTasks(db, { reset: true });
  });

  it("reindex renumbers one column of the user's tasks only", async () => {
    const column = SEED_BOARDS[0]?.columns[0]?.id as string;
    await db.run({
      sql: "UPDATE task SET position = 100 WHERE column_id = ? AND owner = 'ana'",
      params: [column],
    });
    await as("ana")("reindex", {
      collection: "tasks",
      scope: { column_id: column },
      order_field: "position",
    });
    const rows = await db.all<{ owner: string; position: number }>({
      sql: "SELECT owner, position FROM task WHERE column_id = ? ORDER BY owner, position",
      params: [column],
    });
    expect(rows.filter((r) => r.owner === "ana").map((r) => r.position)).toEqual([100, 200, 300]);
    // Marko's cards in the same column kept their positions.
    expect(rows.filter((r) => r.owner === "marko").map((r) => r.position)).toEqual([100, 200, 300]);
    await seedTasks(db, { reset: true });
  });

  it("the table's default sort: by due date, the undated last, then by title", async () => {
    const res = await as("ana")<ListResponse>("list", {
      collection: "tasks",
      sort: [{ field: "due" }, { field: "title" }],
      page: { limit: 100 },
    });
    // A NULL is left out of the row (keepNulls off).
    const dues = res.rows.map((r) => (r.due as string | undefined) ?? null);
    const dated = dues.filter((d) => d !== null);
    expect(dated).toEqual([...dated].sort());
    expect(dues.slice(-2)).toEqual([null, null]);
  });
});
