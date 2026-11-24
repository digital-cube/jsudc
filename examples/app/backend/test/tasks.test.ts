/**
 * The SQLite example (src/tasks/db.ts, collections tasks / task_columns / task_boards),
 * stood up by `@jsudc/server/testing`: a `:memory:` database with the example's
 * migrations as DDL, the three collection directories, and a ready app with the
 * example's `context` and row scope — then everything goes through HTTP, with the
 * `x-demo-user` header the frontend sends. No database server involved.
 */
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DescribeResponse, ListResponse, Row } from "@jsudc/core";
import { readCollectionAssets, type SqliteDatabase } from "@jsudc/server";
import { openTestApp, type TestApp } from "@jsudc/server/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COLLECTIONS_DIR } from "../src/config.js";
import { type DemoCtx, demoContext, demoRowScope } from "../src/mail/context.js";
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

let collections: string;
let t: TestApp;
let db: SqliteDatabase;

beforeAll(async () => {
  // A directory with the three SQLite collections only: the rest of COLLECTIONS_DIR
  // needs Postgres or the net. Copies, not symlinks: the loader takes directories.
  collections = mkdtempSync(join(tmpdir(), "jsudc-tasks-"));
  for (const name of TASK_COLLECTIONS)
    cpSync(join(COLLECTIONS_DIR, name), join(collections, name), { recursive: true });
  t = await openTestApp<DemoCtx>({
    collections,
    database: TASKS_DATABASE,
    ddl: TASK_MIGRATIONS,
    dispatcher: { rowScope: demoRowScope },
    context: demoContext,
  });
  db = t.db;
  await seedTasks(db);
});
afterAll(async () => {
  await t?.close();
  if (collections) rmSync(collections, { recursive: true, force: true });
});

/** `POST /udc/<action>` as a demo user (`null`: no header); the payload of an `.ok`, or throws with the error's. */
function as(user: string | null) {
  return async <T>(action: string, payload: unknown): Promise<T> => {
    const res = await t.call<T>(action, payload, user ? { "x-demo-user": user } : {});
    if (!res.kind.endsWith(".ok")) throw new Error(JSON.stringify(res.payload));
    return res.payload;
  };
}

describe("the tasks file", () => {
  it("migrates a new file once: a second run has nothing to do", async () => {
    // The migrator on a file of its own: the test app ran the same SQL as plain DDL.
    const fresh = openTasksDb(":memory:");
    try {
      expect(await migrateTasks(fresh)).toEqual({ from: 0, to: TASK_MIGRATIONS.length });
      expect(await migrateTasks(fresh)).toEqual({
        from: TASK_MIGRATIONS.length,
        to: TASK_MIGRATIONS.length,
      });
    } finally {
      fresh.close();
    }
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
    const assets = readCollectionAssets(collections);
    expect(assets.map((a) => [a.name, a.source.kind])).toEqual([
      ["task_boards", "sqlite_table"],
      ["task_columns", "sqlite_table"],
      ["tasks", "sqlite_table"],
    ]);
    expect(
      t.registry
        .list()
        .map((c) => c.name)
        .sort(),
    ).toEqual(["task_boards", "task_columns", "tasks"]);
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

  it("each user lists their own twelve tasks", async () => {
    for (const user of ["ana", "marko", "jelena"]) {
      const res = await as(user)<ListResponse>("list", {
        collection: "tasks",
        page: { limit: 100 },
      });
      expect(res.total).toBe(12);
      const own = new Set(SEED_TASKS.filter((s) => s.owner === user).map((s) => s.id));
      expect(res.rows.every((r) => own.has(r.__meta.id))).toBe(true);
      expect(res.rows[0]).not.toHaveProperty("owner");
    }
  });

  it("without a known user the request is refused as unauthenticated", async () => {
    const anonymous: Record<string, string>[] = [{}, { "x-demo-user": "nobody" }];
    for (const headers of anonymous) {
      const res = await t.call<{ code: string; details?: { reason?: string } }>(
        "list",
        { collection: "tasks" },
        headers,
      );
      expect(res.kind).toBe("udc.list.err");
      expect(res.payload).toMatchObject({
        code: "forbidden",
        details: { reason: "unauthenticated" },
      });
    }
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
