import type { ChangeFeed } from "@jsudc/server";
import type { SqliteDatabase } from "@jsudc/server/sqlite";

// One vault of several in one process, each with its own udcPlugin, feed and files.
interface Vault {
  closed: boolean; // an onRequest hook of its prefix answers 404 once this is true
  changes: ChangeFeed;
  databases: SqliteDatabase[];
}

export async function closeVault(vault: Vault) {
  vault.closed = true; // new requests: 404
  await vault.changes.close(); // ends its open streams; their reconnect gets 404, and stops
  for (const db of vault.databases) db.close(); // last: a statement on a closed database throws
}
