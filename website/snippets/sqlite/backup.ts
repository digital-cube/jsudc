import { cp } from "node:fs/promises";
import type { SqliteDatabase } from "@jsudc/server/sqlite";

declare const books: SqliteDatabase; // the handle the server opened

// In WAL mode the newest commits are in books.db-wal too: fold them in, then copy.
const { busy } = await books.checkpoint(); // TRUNCATE: -wal is 0 bytes afterwards
if (busy) throw new Error("a reader of another process is still on the WAL; try again");
await cp("books.db", "/backup/books.db");
