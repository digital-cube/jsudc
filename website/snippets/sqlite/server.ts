import { readFileSync } from "node:fs";
import { createDispatcher, loadRegistry, makeSource, udcPlugin } from "@jsudc/server";
import { openNodeSqlite } from "@jsudc/server/sqlite";
import Fastify from "fastify";

// One SqliteDatabase per file, opened once: a write connection behind a queue, a read
// connection, WAL. node:sqlite is built into Node 24; nothing to install.
const books = openNodeSqlite("books.db", { name: "books" });
await books.exec(readFileSync("schema.sql", "utf8")); // the host owns the table, not jsudc

// source.yaml says `database: books`: the name the file is registered under here.
const registry = loadRegistry("./collections", (asset, registry) =>
  makeSource(asset, { registry, sqlite: { books } }),
);
const app = Fastify({ logger: true });
const dispatcher = createDispatcher(registry, { log: app.log });
await app.register(udcPlugin, { dispatcher, registry, swagger: false });
// close() folds the WAL into books.db and removes -wal and -shm: the file alone is the data.
app.addHook("onClose", () => books.close());
process.once("SIGTERM", () => void app.close());
await app.listen({ port: 5100 });
