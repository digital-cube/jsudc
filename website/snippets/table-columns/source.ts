import type { SchemaDoc, ViewConfig } from "@jsudc/core";
import type { CollectionRegistry } from "@jsudc/server";
import { type Db, PostgresTableSource } from "@jsudc/server/postgres";

declare const db: Db;
declare const registry: CollectionRegistry;
declare const asset: { schema: SchemaDoc; view: ViewConfig };

registry.register({
  name: "messages",
  view: asset.view,
  source: new PostgresTableSource({
    db,
    schema: asset.schema,
    table: "message",
    fields: {
      // No index on the text: not a sort the source offers. describe.sortable leaves it out,
      // the header is plain, a list sorted by it is a validation_error.
      snippet: { column: "snippet", sortable: false },
    },
    // A list with no `sort` comes newest first instead of by id; cursor paging follows it.
    defaultSort: [{ field: "received_at", dir: "desc" }],
  }),
});
