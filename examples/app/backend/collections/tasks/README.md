# Tasks (SQLite)

The SQLite example (jsudc 0.8.0): a small task board kept in a SQLite file,
`backend/data/tasks.db` (`TASKS_DB` moves it), with no database server. The
server opens the file once with `openNodeSqlite` from `@jsudc/server/sqlite`
(`node:sqlite`, built into Node 24) and hands it to the collections as
`SourceDeps.sqlite.tasks`; three `sqlite_table` collections read and write
its tables: `task_boards`, `task_columns` and `tasks`.

- **The same view as Postgres.** The board (`kanban_options`), the table, the
  search box, the filters and `default_sort` are the `view.yaml` a
  Postgres collection has. Only `source.yaml` says SQLite.
- **Rows per user.** Like the mailbox, `owner` is the row scope: the user in
  the switcher at the top right sees and edits only their own tasks, the
  scope sits in the SQL of every statement, and `owner` is in no row and in
  no `describe`. Without a user the request is refused (signed out).
- **Drag and drop.** A card dropped into another column or between two cards
  is one `mutate` of `column_id` and `position`. When two neighbours share a
  position there is no number between them: the board asks for `reindex`
  (one transaction renumbers the column at 100, 200, …) and retries.
- **Live.** The server has a change feed: a change made in another tab, by
  another client or by another program writing the file (the server opens it
  with `watch`, so a `sqlite3` shell or `npm run tasks:db -- --reset` counts)
  reaches this board without a reload.
- **Schema and seed.** `src/tasks/db.ts` holds the migrations (numbered by
  `PRAGMA user_version`) and the seed: two boards (Home, Work), three columns
  each, twelve tasks per demo user. The server migrates at startup and seeds
  an empty file; `npm run tasks:db -- --reset` reseeds it.
- **Hidden columns.** `notes` is the card's body on the board and
  `hidden: true` in the table (still in every row, still searched);
  `position` is hidden too.
- **Lanes.** This board has none; the tickets board shows them (0.14.0,
  `../tickets/README.md`). They are view configuration only, so adding
  `lanes: { fields: [priority] }` under `kanban_options` here would give the
  SQLite board the same "Lanes:" select: a drop between lanes is the same
  one `mutate` of `column_id`, `position` and, now, `priority`.
