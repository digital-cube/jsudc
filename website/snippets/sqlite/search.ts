import { loadRegistry, makeSource } from "@jsudc/server";
import {
  openNodeSqlite,
  SqliteTableSource,
  sqliteFts5Search,
  sqliteFts5Sql,
} from "@jsudc/server/sqlite";

const books = openNodeSqlite("books.db", { name: "books" });
// An external-content FTS5 table over `book`, and the triggers that keep it in step whoever
// writes the file. Every statement is IF NOT EXISTS: run it at every start.
await books.exec(sqliteFts5Sql({ table: "book", columns: ["title", "author"] }));

export const registry = loadRegistry("./collections", (asset, registry) =>
  asset.name === "books"
    ? new SqliteTableSource({
        db: books,
        schema: asset.schema,
        table: "book",
        idType: "integer",
        versionColumn: "version",
        // capabilities.search: "source". A title hit counts three times an author hit.
        search: sqliteFts5Search({ table: "book", weights: [3, 1] }),
      })
    : makeSource(asset, { registry, sqlite: { books } }),
);
