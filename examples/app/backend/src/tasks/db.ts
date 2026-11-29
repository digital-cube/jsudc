/**
 * The SQLite example: a small task board in a SQLite file of its own
 * (backend/data/tasks.db, or TASKS_DB), served by three `sqlite_table`
 * collections — `task_boards`, `task_columns` (the kanban's columns) and
 * `tasks` (the cards, each owned by a demo user and held to that user by the
 * row scope). No database server: `node:sqlite`, built into Node 24, through
 * the one `SqliteDatabase` per file that `@jsudc/server/sqlite` opens.
 *
 * The schema is versioned by `PRAGMA user_version`: `migrateTasks` runs the
 * steps the file has not had yet, in one transaction each, so the server
 * (at startup), `npm run tasks:db` and the seed CLI can all call it.
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { SqliteDatabase } from "@jsudc/server";
import { openNodeSqlite, sqliteVersionTriggerSql } from "@jsudc/server/sqlite";
import { DEMO_USERS } from "../mail/users.js";

/** The name the collections' `source.yaml` gives (`database: tasks`): the key in `SourceDeps.sqlite`. */
export const TASKS_DATABASE = "tasks";

/** The collections served from the file; `tasks` is the one held to the demo user. */
export const TASK_COLLECTIONS: ReadonlySet<string> = new Set([
  "task_boards",
  "task_columns",
  "tasks",
]);

/**
 * Open the tasks file (its directory is created when missing). `watch` polls
 * the file's `data_version`, so a write another process makes — the seed CLI,
 * the `sqlite3` shell — reaches the change feed within a second.
 */
export function openTasksDb(file: string, opts: { watch?: boolean } = {}): SqliteDatabase {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  return openNodeSqlite(file, { name: TASKS_DATABASE, watch: opts.watch ?? false });
}

const version = (table: string) => sqliteVersionTriggerSql({ table, versionColumn: "version" });

/** One entry per schema version: the SQL that brings the file from the previous one to it. */
export const TASK_MIGRATIONS: readonly string[] = [
  // 1: boards, their columns, the tasks. Ids are uuid TEXT, `version` is bumped by the source
  // and, for any other writer, by the trigger; `position` orders a board's columns and a
  // column's cards (the kanban renumbers it with `reindex` when two cards collide).
  `
  CREATE TABLE task_board (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    position INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE task_column (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES task_board (id),
    name TEXT NOT NULL,
    color TEXT,
    position INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE task (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    board_id TEXT NOT NULL REFERENCES task_board (id),
    column_id TEXT NOT NULL REFERENCES task_column (id),
    position INTEGER,
    title TEXT NOT NULL,
    notes TEXT,
    priority TEXT,
    due TEXT,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX task_owner_column ON task (owner, column_id, position);
  CREATE INDEX task_column_board ON task_column (board_id, position);
  ${version("task_board")}
  ${version("task_column")}
  ${version("task")}
  `,
];

async function userVersion(db: SqliteDatabase): Promise<number> {
  const row = await db.get<{ user_version: number }>("PRAGMA user_version");
  return Number(row?.user_version ?? 0);
}

/** Run the migrations the file has not had; answers the schema version before and after. */
export async function migrateTasks(db: SqliteDatabase): Promise<{ from: number; to: number }> {
  const from = await userVersion(db);
  for (let v = from; v < TASK_MIGRATIONS.length; v++) {
    // `exec` runs in one write transaction: a step lands whole or not at all.
    await db.exec(`${TASK_MIGRATIONS[v]}\nPRAGMA user_version = ${v + 1};`);
  }
  return { from, to: await userVersion(db) };
}

/** A fixed uuid per seeded row, so the e2e specs and a reseed always see the same ids. */
const uuid = (kind: number, n: number) =>
  `7a5c0000-0000-4000-8${kind}00-${String(n).padStart(12, "0")}`;

export interface SeedBoard {
  id: string;
  name: string;
  position: number;
  columns: { id: string; name: string; color: string; position: number }[];
}

const COLUMNS = [
  { name: "To do", color: "muted" },
  { name: "Doing", color: "info" },
  { name: "Done", color: "success" },
] as const;

export const SEED_BOARDS: readonly SeedBoard[] = ["Home", "Work"].map((name, b) => ({
  id: uuid(1, b + 1),
  name,
  position: (b + 1) * 100,
  columns: COLUMNS.map((c, i) => ({
    id: uuid(2, b * 10 + i + 1),
    name: c.name,
    color: c.color,
    position: (i + 1) * 100,
  })),
}));

/** Per board: the title, the column (by index), the priority and the due date of each task. */
const TITLES: Record<string, [string, number, string, string | null][]> = {
  Home: [
    ["Book the dentist", 0, "normal", "2026-12-02"],
    ["Fix the bathroom tap", 0, "high", "2026-11-28"],
    ["Plan the winter trip", 0, "low", null],
    ["Renew the car insurance", 1, "high", "2026-11-30"],
    ["Sort the photo backup", 1, "low", null],
    ["Return the library books", 2, "normal", "2026-11-20"],
  ],
  Work: [
    ["Write the release notes", 0, "high", "2026-11-27"],
    ["Review the SQLite example", 0, "normal", "2026-12-01"],
    ["Update the onboarding guide", 0, "low", null],
    ["Prepare the sprint demo", 1, "high", "2026-11-26"],
    ["Answer the customer survey", 1, "normal", "2026-12-05"],
    ["Close the old tickets", 2, "low", "2026-11-21"],
  ],
};

export interface SeedTask {
  id: string;
  owner: string;
  board_id: string;
  column_id: string;
  position: number;
  title: string;
  notes: string;
  priority: string;
  due: string | null;
}

/** Every demo user gets the same twelve tasks (six per board), at positions 100, 200, … per column. */
export const SEED_TASKS: readonly SeedTask[] = DEMO_USERS.flatMap((user, u) =>
  SEED_BOARDS.flatMap((board, b) => {
    const perColumn = new Map<number, number>();
    return (TITLES[board.name] ?? []).map(([title, col, priority, due], i) => {
      const n = (perColumn.get(col) ?? 0) + 1;
      perColumn.set(col, n);
      return {
        id: uuid(3, u * 100 + b * 10 + i + 1),
        owner: user.id,
        board_id: board.id,
        column_id: board.columns[col]?.id as string,
        position: n * 100,
        title,
        notes: `${title}: a task of ${user.name.split(" ")[0]} on the ${board.name} board.`,
        priority,
        due,
      };
    });
  }),
);

export interface TaskSeedResult {
  skipped: boolean;
  boards: number;
  columns: number;
  tasks: number;
}

/**
 * The seeded boards, columns and tasks. Without `reset` a file that already
 * has a board is left alone; with it every row is replaced, in one transaction.
 */
export async function seedTasks(
  db: SqliteDatabase,
  opts: { reset?: boolean } = {},
): Promise<TaskSeedResult> {
  const columns = SEED_BOARDS.flatMap((b) => b.columns.map((c) => ({ ...c, board_id: b.id })));
  const counts = { boards: SEED_BOARDS.length, columns: columns.length, tasks: SEED_TASKS.length };
  if (!opts.reset) {
    const any = await db.get("SELECT 1 AS one FROM task_board LIMIT 1");
    if (any) return { skipped: true, boards: 0, columns: 0, tasks: 0 };
  }
  await db.transaction((tx) => {
    tx.run("DELETE FROM task");
    tx.run("DELETE FROM task_column");
    tx.run("DELETE FROM task_board");
    for (const b of SEED_BOARDS) {
      tx.run({
        sql: "INSERT INTO task_board (id, name, position) VALUES (?, ?, ?)",
        params: [b.id, b.name, b.position],
      });
    }
    for (const c of columns) {
      tx.run({
        sql: "INSERT INTO task_column (id, board_id, name, color, position) VALUES (?, ?, ?, ?, ?)",
        params: [c.id, c.board_id, c.name, c.color, c.position],
      });
    }
    for (const t of SEED_TASKS) {
      tx.run({
        sql:
          "INSERT INTO task (id, owner, board_id, column_id, position, title, notes, priority, due)" +
          " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        params: [
          t.id,
          t.owner,
          t.board_id,
          t.column_id,
          t.position,
          t.title,
          t.notes,
          t.priority,
          t.due,
        ],
      });
    }
  });
  return { skipped: false, ...counts };
}
