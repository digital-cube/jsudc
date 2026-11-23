import { execSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { defineConfig } from "cypress";

/** One JSON line per spec event for `scripts/e2e.mjs`, which owns the progress file. */
function report(event: Record<string, unknown>) {
  const file = process.env.E2E_EVENTS_FILE;
  if (file) appendFileSync(file, `${JSON.stringify({ ...event, at: new Date().toISOString() })}\n`);
}

// `npm run e2e` at the root starts the servers and passes `baseUrl`; this
// default fits `npm run dev` for `cypress open`.
export default defineConfig({
  e2e: {
    baseUrl: "http://localhost:5173",
    specPattern: "cypress/e2e/**/*.cy.ts",
    supportFile: "cypress/support/e2e.ts",
    viewportWidth: 1440,
    viewportHeight: 900,
    video: false,
    screenshotOnRunFailure: true,
    defaultCommandTimeout: 8000,
    retries: { runMode: 1, openMode: 0 },
    setupNodeEvents(on, config) {
      on("before:spec", (spec) => report({ event: "start", spec: spec.relative }));
      on("after:spec", (spec, results) =>
        report({
          event: "end",
          spec: spec.relative,
          stats: results?.stats,
          // A test that passed on its retry: green, but worth knowing about.
          retried: (results?.tests ?? []).filter((t) => t.attempts.length > 1).length,
          error: results?.error ?? null,
        }),
      );
      on("task", {
        // `npm run e2e` sets E2E_SEED_CMD; without it (cypress open on the dev DB) reseed is a no-op.
        reseed() {
          const cmd = process.env.E2E_SEED_CMD;
          if (cmd) execSync(cmd, { stdio: "inherit", timeout: 120_000 });
          return Boolean(cmd);
        },
        // The SQLite example (tasks.cy.ts). `npm run e2e` sets TASKS_DB, each worker's own file;
        // without it both are no-ops, so `cypress open` never rewrites the dev file.
        tasksReset() {
          const file = process.env.TASKS_DB;
          if (file) {
            execSync("npx tsx src/cli/tasks-db.ts --reset", {
              cwd: join(config.projectRoot, "..", "backend"),
              env: { ...process.env, TASKS_DB: file },
              stdio: "inherit",
              timeout: 60_000,
            });
          }
          return Boolean(file);
        },
        // SQL on the file from a connection of its own: "another program" writing it.
        tasksSql(sql: string) {
          const file = process.env.TASKS_DB;
          if (!file) return false;
          const db = new DatabaseSync(file);
          try {
            db.exec("PRAGMA busy_timeout = 5000");
            db.exec(sql);
          } finally {
            db.close();
          }
          return true;
        },
      });
    },
  },
});
