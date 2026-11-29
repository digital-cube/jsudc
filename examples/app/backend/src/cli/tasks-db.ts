/**
 *   npm run tasks:db -- [--reset] [--file <path>]
 *
 * The SQLite example's file (src/tasks/db.ts): runs the migrations it has not
 * had (PRAGMA user_version), then seeds the boards, columns and tasks of every
 * demo user — into an empty file, or over everything with --reset. The file
 * is TASKS_DB, else backend/data/tasks.db; --file names another. Safe while
 * the server runs: SQLite takes the file's write lock, and the server (which
 * opens it with `watch`) tells every open board that the file changed.
 */
import { parseArgs } from "node:util";
import { config } from "../config.js";
import { migrateTasks, openTasksDb, seedTasks } from "../tasks/db.js";

const { values } = parseArgs({
  options: {
    reset: { type: "boolean", default: false },
    file: { type: "string" },
  },
});

const file = values.file ?? config.tasksDb;
const db = openTasksDb(file);
try {
  const { from, to } = await migrateTasks(db);
  console.log(from === to ? `${file}: schema version ${to}` : `${file}: migrated ${from} → ${to}`);
  const res = await seedTasks(db, { reset: values.reset });
  console.log(
    res.skipped
      ? `${file}: already has rows, left alone (use --reset to reseed)`
      : `${file}: ${res.boards} boards, ${res.columns} columns, ${res.tasks} tasks`,
  );
} finally {
  db.close();
}
