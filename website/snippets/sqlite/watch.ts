import { createChangeFeed, createDispatcher, loadRegistry, makeSource } from "@jsudc/server";
import { openNodeSqlite } from "@jsudc/server/sqlite";

// Another program writes books.db too (a sync job, the sqlite3 shell). With `watch` the
// server polls the file's data_version and tells every stream of its collections.
const books = openNodeSqlite("books.db", { name: "books", watch: true }); // or { intervalMs: 500 }

const registry = loadRegistry("./collections", (asset, registry) =>
  makeSource(asset, { registry, sqlite: { books } }),
);
export const dispatcher = createDispatcher(registry, { log: console, changes: createChangeFeed() });
