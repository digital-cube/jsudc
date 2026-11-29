import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { openTestApp, type TestApp } from "@jsudc/server/testing";

let t: TestApp;
before(async () => {
  // A :memory: database of its own, the DDL run, the collections made over it, the app ready.
  t = await openTestApp({
    collections: "./collections",
    database: "books", // the name source.yaml's `database:` gives
    ddl: readFileSync("schema.sql", "utf8"),
  });
});
after(() => t.close());

test("lists the books, oldest first", async () => {
  const res = await t.call<{ rows: { title: string }[] }>("list", {
    collection: "books",
    sort: [{ field: "year", dir: "asc" }],
  });
  assert.equal(res.kind, "udc.list.ok");
  assert.equal(res.payload.rows[0]?.title, "The Bridge on the Drina");
});

test("refuses a book without a title", async () => {
  const res = await t.call("mutate", { collection: "books", op: "insert", row: { year: 2001 } });
  assert.equal(res.kind, "udc.mutate.err");
});
