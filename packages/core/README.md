# @jsudc/core

[![npm](https://img.shields.io/npm/v/@jsudc/core)](https://www.npmjs.com/package/@jsudc/core)

The UDC (Universal Data Collection) protocol in TypeScript. One package holds
everything that crosses the wire between a UDC server and its clients, as Zod
schemas with inferred types: the message envelope, the filter DSL and an
in-memory evaluator, schema, view and source documents, every action's request
and response, row validation, and a small HTTP transport client.

A server validates what it receives with these schemas; a client builds its
requests with the same types. Neither side declares the protocol again, so the
two cannot drift. `zod` is the only runtime dependency; there is no React and no
Node API in the package, so it runs in the browser, in Node, in React Native and
in Angular alike.

```sh
npm install @jsudc/core
```

Two entry points:

| Import               | What                                       |
| -------------------- | ------------------------------------------ |
| `@jsudc/core`        | the protocol: schemas, types, helpers      |
| `@jsudc/core/client` | `UdcClient`, the envelope RPC over `fetch` |

## The envelope

Every action is one `POST <base>/udc/<action>` with the request payload as the
body. The answer is an envelope whose `kind` says how it went:

```json
{ "kind": "udc.list.ok",  "id": "…", "payload": { "rows": [], "next_cursor": null, "total": 0 } }
{ "kind": "udc.list.err", "id": "…", "payload": { "code": "not_found", "message": "no collection books" } }
```

`requestKind`, `okKind`, `errKind` and `parseKind` build and split the kinds.
An error payload carries one of a closed set of codes (`not_found`,
`validation_error`, `version_conflict`, `forbidden`, `unsupported_op`, `busy`
(0.7.0), `internal`); `UdcError` is the matching exception, with `toPayload()` and
`UdcError.fromPayload()` to cross the wire, and `isUdcError` /
`isVersionConflict` / `isBusy` as guards. `busy` means the data was locked by
another writer for longer than the server waits (a SQLite file another process
is writing): nothing was written, and the same request may be retried later.

"Not signed in" is not a code of its own: it is `forbidden` with
`details.reason: "unauthenticated"`, so a client that predates it still parses
the reply (as plain `forbidden`). `unauthenticatedError(message?, details?)`
builds it, and `isUnauthenticated(err)` recognises it on a `UdcError` or on a
raw error payload:

```json
{
  "kind": "udc.list.err",
  "id": "…",
  "payload": {
    "code": "forbidden",
    "message": "not signed in",
    "details": { "reason": "unauthenticated" }
  }
}
```

```ts
import { isUnauthenticated, unauthenticatedError } from "@jsudc/core";

// server side, in a host's `context` hook (see @jsudc/server, "Request context and scope")
if (!session) throw unauthenticatedError();

// client side
try {
  await client.list({ collection: "message" });
} catch (err) {
  if (isUnauthenticated(err)) location.assign("/login");
  else throw err;
}
```

## Actions

`ACTIONS` maps every action name to its request and response schema, so a
server can dispatch generically and a client is typed per action
(`ActionRequest<"list">`, `ActionResponse<"list">`).

| Action                     | Request                                                                              | Answer                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `collections`              | `{}`                                                                                 | `{ collections }`, what the server serves                                      |
| `describe`                 | `{ collection }`                                                                     | schema, view config, capabilities, filterable and sortable fields, source info |
| `list`                     | `{ collection, filter?, sort?, page?, search? }`                                     | `{ rows, next_cursor, total }`                                                 |
| `read`                     | `{ collection, id }`                                                                 | `{ row }`                                                                      |
| `mutate`                   | `{ collection, op: "insert" \| "update" \| "delete", id?, row?, expected_version? }` | `{ row }`                                                                      |
| `schema.add_field`         | `{ collection, name, fielddef, position }`                                           | `{ schema }`                                                                   |
| `schema.update_field`      | `{ collection, name, fielddef }`                                                     | `{ schema }`                                                                   |
| `schema.soft_delete_field` | `{ collection, field }`                                                              | `{ schema }`                                                                   |
| `reindex`                  | `{ collection, scope, order_field?, gap? }`                                          | `{ updated }`                                                                  |
| `tree.reparent`            | `{ collection, id, parent, order, fields, expected_version? }`                       | `{ row, updated }`                                                             |
| `source.read`              | `{ collection }`                                                                     | the source file as written                                                     |
| `mutate_many`              | `{ collection, op: "update" \| "delete", ids? \| filter?, except_ids?, row? }`       | `{ updated, failed }`                                                          |

A row is flat: `{ __meta: { id, version }, ...fields }`. `update` and `delete`
take `expected_version`; a stale one fails with `version_conflict`. Paging is
either a `cursor` (keyset) or an `offset`, never both.

```ts
import { ListRequestSchema, MutateRequestSchema } from "@jsudc/core";

const list = ListRequestSchema.parse({
  collection: "books",
  sort: [{ field: "year", dir: "desc" }],
  page: { limit: 50 },
});

MutateRequestSchema.parse({
  collection: "books",
  op: "update",
  id: "42",
  row: { title: "Na Drini ćuprija" },
  expected_version: 3,
});
```

### Search answered by the source: `search`

By default the search box is the client's business: `@jsudc/react` turns its
text into `contains` conditions over `view.search.fields` and ANDs them into
`filter`. A collection whose source has its own full-text index (a `tsvector`
in Postgres, OpenSearch beside it) says `capabilities.search: "source"`
instead. The client then sends the text as `ListRequest.search` and composes
nothing: the source matches it, narrowed by `filter` and by the caller's row
scope (a search never widens what a caller may see), and with no `sort` it may
return the rows in relevance order. Absent means today's behaviour, and a
source without the capability refuses a `search` with `unsupported_op` rather
than ignore it. `sourceAnswersSearch(capabilities)` says which way to go;
`SEARCH_CAPABILITIES` lists the values (only `"source"` for now).

```ts
import { sourceAnswersSearch, UdcClient } from "@jsudc/core";

const client = new UdcClient({ httpUrl: "" });
const { capabilities } = await client.describe("mail");

const page = sourceAnswersSearch(capabilities)
  ? // The source matches and ranks; `filter` keeps the chips only.
    await client.list({ collection: "mail", search: "invoice -draft", page: { limit: 50 } })
  : // Today's way: the text becomes `contains` in the filter.
    await client.list({
      collection: "mail",
      filter: { field: "subject", op: "contains", value: "invoice" },
      page: { limit: 50 },
    });
```

### The change feed: `changes`

A server that pushes changes says `capabilities.changes: true` on a
collection; absent means "poll as today" (`view.refresh_interval_ms`). It is a
new capability, not `subscribe`, which stays `false`: that one promises
udc-py's WebSocket subscription actions, which jsudc does not implement.

The feed is one long-lived `GET ${httpUrl}/udc/changes?collections=a,b`
(`CHANGES_ROUTE`) answered as Server-Sent Events. Each `change` event's data
is a `ChangeEvent`:

```ts
type ChangeEvent = {
  collection: string;
  op: "insert" | "update" | "delete"; // CHANGE_OPS, the same three as mutate
  ids?: string[]; // the changed rows you may see; absent: "this collection changed"
};
```

It carries no row data: the client refetches under its own scope, so a field
the caller may not see can never travel through the feed, and the server
only tells a caller about rows inside the caller's own scope. Without `ids`
(a burst coalesced into one event, a renumbering, a host that did not say
which rows) refetch whatever is shown of that collection. There is no replay:
after a reconnect, refetch, because changes made while the stream was down
were not sent.

`UdcClient.changes(opts)` reads the stream with `fetch` (not `EventSource`,
which cannot send headers), so the client's `headers` function (evaluated per
connection) and `credentials` apply exactly as to every call. It calls
`onChange` per event, `onOpen({ reconnected })` each time the stream is
subscribed, and `onError(err, { attempt, delayMs })` before each reconnect;
a dropped or idle stream (no heartbeat for `idleTimeoutMs`, default 45 s) is
reopened with exponential backoff and jitter (`minDelayMs`, default 1 s or the
server's `retry:` hint, up to `maxDelayMs`, default 30 s). It resolves when
`signal` aborts, and rejects without retrying when the server refuses: HTTP
401 with the "not signed in" error (`isUnauthenticated`), 403 `forbidden`, 404
`not_found` (a collection the caller may not see), 400 `validation_error`.

```ts
import { isUnauthenticated, sourcePushesChanges } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";

const udc = new UdcClient({ httpUrl: "", headers: () => ({ "x-csrftoken": csrf() }) });
const { capabilities } = await udc.describe("messages");

if (sourcePushesChanges(capabilities)) {
  const stop = new AbortController();
  udc
    .changes({
      collections: ["messages", "folders"],
      onChange: (e) => refetch(e.collection, e.ids), // ids absent: refetch it all
      onOpen: ({ reconnected }) => reconnected && refetchEverything(),
      signal: stop.signal, // stop.abort() closes the stream
    })
    .catch((err) => {
      if (isUnauthenticated(err)) location.assign("/login");
    });
}
```

`ChangeEventSchema`, `ChangeOpSchema`, `CHANGE_EVENT` / `CHANGES_READY_EVENT`
(the SSE event names; `ready` carries `{ collections }` once the stream is
subscribed) and `SseParser` (an incremental event-stream parser, for a host
that reads the stream itself) are exported as well.

### Many rows at once: `mutate_many`

`mutate_many` changes (`update`, with the patch `row`) or deletes many rows in
one request, inside the caller's row scope. It names the rows either by `ids`
(at most `MUTATE_MANY_MAX_IDS`, 10 000) or by `filter` — everything that
matches, minus `except_ids` ("all in the filter, except these"); exactly one of
`ids` and `filter`, and `{ and: [] }` is the filter that matches every row.
There is no `expected_version`: the server bumps the version of every row it
changes. The answer says how many rows were changed and which of the given ids
were not (`not_found` for a missing id and for one outside the scope alike). A
collection that serves it says `capabilities.mutate_many: true`; absent means
`false`, and a client loops over `mutate` instead.

```ts
import { filter, UdcClient } from "@jsudc/core";

const client = new UdcClient({ httpUrl: "" });

// The selected rows.
await client.mutateMany({ collection: "mail", op: "delete", ids: ["m1", "m2"] });

// Everything in the inbox but two, archived in one request.
const { updated, failed } = await client.mutateMany({
  collection: "mail",
  op: "update",
  filter: filter.eq("folder", "inbox"),
  except_ids: ["m7", "m9"],
  row: { archived: true },
});
```

### Host actions, typed end to end

A host adds actions of its own with `defineHostAction`: the name and the Zod
schemas of the request and the response, written once in a module the server
and the browser both import. `@jsudc/server`'s `Dispatcher.register` takes the
definition (the handler's payload and return type follow from it, and it
receives the request context), and `UdcClient.call` takes it too: the payload
is typed from the request schema, and the answer is parsed with the response
schema (one that does not parse throws `UdcError` `internal`). A built-in
action name is refused. `HostActionPayload`, `HostActionRequest`,
`HostActionReply` and `HostActionResponse` name the four sides.

```ts
// shared/actions.ts — imported by the server and the browser
import { defineHostAction } from "@jsudc/core";
import { z } from "zod";

export const archiveThread = defineHostAction({
  name: "mail.archive_thread",
  request: z.object({ thread_id: z.string() }),
  response: z.object({ archived: z.number().int() }),
});

// browser
const { archived } = await client.call(archiveThread, { thread_id: "t42" });
```

`call` keeps its signature for the built-in actions. For an action without a
shared definition, a plain name with explicit types is the escape hatch:
`client.call<{ pong: boolean }, { at: number }>("ping", { at: 1 })` (the answer
is not checked; a built-in name never falls through to it).

### Action eligibility and what an action does

An `ActionDef` (a view's `row_action_defs` and `bulk_actions`) says when it
applies with `when`: a boolean, or a filter node. `isActionEligible(def, row)`
evaluates it for one row and `isActionEligibleForAll(def, rows)` for a
selection (it must hold for every row; an empty selection is `false`). A filter
is evaluated with `evaluateFilter` against `row.__meta.state` when the source
provides one (udc-py's convention), else against the row's own fields; a
filter it cannot evaluate makes the action ineligible.

Three optional keys say what an action does when the client has no handler
for it: `set`, the patch it applies (`{ archived: true }`); `action`, the
server action to call (default the `kind`, `actionServerName(def)`); and
`confirm`, ask first (`true` or the question; default on for `delete` only,
`actionConfirms(def)`).

```ts
import { ActionDefSchema, actionConfirms, filter, isActionEligibleForAll } from "@jsudc/core";

const archive = ActionDefSchema.parse({
  kind: "archive",
  label: "Archive",
  when: filter.eq("archived", false),
  set: { archived: true },
});

isActionEligibleForAll(archive, selectedRows); // false as soon as one row is archived
actionConfirms(archive); // false; a "delete" action would ask
```

How a table draws a view's row actions is the view's `row_actions_display`:
`menu` (a ⋮ button in a trailing column), `inline` (icon buttons in a trailing
column of their own) or `hover` (a compact bar of icon buttons that appears
over the row's trailing cells while the pointer is over the row or focus is
in it, and takes no column of its own: the mail-list pattern). Two keys go
with `hover`, and every other display ignores them:

- `row_actions_max` on the view (a positive integer): the most buttons the bar
  shows. The renderer's default is 4.
- `placement` on a row `ActionDef`: `bar` (the default when absent) or `menu`.
  A `menu` action always goes to the ⋮ dropdown at the end of the bar, as does
  an action without an icon and every eligible action past `row_actions_max`.
  `bulk_actions` ignore it. (The preview's `placement`, `modal` /
  `right_drawer`, is a different key and unchanged.)

```yaml
row_actions_display: hover
row_actions_max: 3
row_action_defs:
  - kind: archive
    label: Archive
    icon: archive
  - kind: delete
    label: Delete
  - kind: mark_read
    label: Mark read
    icon: mail-open
    when: { field: read, op: eq, value: false }
  - kind: mark_unread
    label: Mark unread
    icon: mail
    when: { field: read, op: eq, value: true }
  - kind: move
    label: Move to…
    icon: folder-input
    placement: menu
```

**`hover` needs this core version on both sides.** Up to 0.8.0
`row_actions_display` is a strict `inline | menu` enum on the server (the
registry reads `view.yaml` through `ViewConfigSchema`) and in the client (it
parses the `describe` answer with it), so an older `@jsudc/core` refuses a view
that says `hover` at load: there is no fallback to `menu`. Upgrade the server
and the client before a view uses it. `row_actions_max` and `placement` pass an
older core untouched (both objects are loose) and are simply not read there.

## Filter DSL

A filter is a condition `{ field, op, value?, case_insensitive? }` or a group
`{ and: [...] }`, `{ or: [...] }`, `{ not: ... }`. The `filter` builders write
them for you, and `evaluateFilter(node, row)` runs one in memory with the same
semantics as the server's SQL compiler (useful for tests and optimistic
updates). One example per operator family:

```ts
import { evaluateFilter, filter } from "@jsudc/core";

filter.eq("status", "open"); // eq, neq
filter.in("country", ["RS", "HR"]); // in, not_in
filter.contains("title", "drina"); // contains, starts_with, ends_with (case-insensitive by default for contains)
filter.gte("year", 1945); // gt, gte, lt, lte
filter.between("price", 10, 20); // between, both ends inclusive
filter.isNull("deleted_at"); // is_null, is_not_null
filter.and(filter.eq("status", "open"), filter.not(filter.lt("year", 1900))); // and, or, not

evaluateFilter(filter.gte("year", 1945), { year: 1961 }); // true
```

The same JSON goes over the wire, so `{ "field": "year", "op": "gte", "value": 1945 }`
is exactly what `filter.gte("year", 1945)` returns; `FilterNodeSchema` validates
it.

## Schema, view and source documents

`SchemaDocSchema` (`{ version, core_fields, fields, field_order }` with one
`FieldDef` per field), `ViewConfigSchema` (renderers, columns, filters, search,
and the options of every renderer: cards, kanban, calendar, tree, map, chart)
and `SourceConfigSchema` parse the `schema.json`, `view.yaml` and `source.yaml`
files a collection is described by. `isValidFieldName` / `FIELD_NAME_RE` hold
the field-name rule (`^[a-z][a-z0-9_]{0,62}$`).

**Page size per paging mode** (N6, 0.22.0). `page_size_default` (1–1000,
default 50) is the rows of each load in `infinite` mode and of each page in
`pages` mode. `page_size_pages` (1–1000, optional, no default) gives pages mode
a size of its own; infinite mode keeps `page_size_default`:

```yaml
# collections/clients/view.yaml
pagination: infinite
page_size_default: 50 # each load in infinite mode
page_size_pages: 10   # each page in pages mode
```

`@jsudc/react`'s `pagesPageSize` prop beats it; a source that pages by cursor
only has no pages mode and never reads it.

A view's table columns are `columns` plus a default column for every live
schema field it does not list. To keep a field out of the table while the rows,
the filter builder and every cell's `row` still carry it, mark its column
`hidden: true`, or set `columns_mode: listed` for `columns` only (0.6.0):

```yaml
# collections/mail_messages/view.yaml
columns_mode: listed # all (default) | listed
columns:
  - { field: subject, render: mail_subject, width: 520 } # the cell reads row.snippet
  - { field: date, width: 110 }
  - { field: folder_id, hidden: true } # with columns_mode: all, the per-field way
```

A column's **width** is pixels, or `fill` (0.6.0): a `fill` column takes what
the table's pane has left after the fixed columns, never less than its
`min_width` (default: the view's `default_column_width`), and several share
it by `grow` (default 1); `grow` and `min_width` on a fixed column fail at
load. `hide_below: N` leaves a column out while the table's own width (its
pane, not the window) is under N px, so a narrow pane drops columns instead of
scrolling sideways. `@jsudc/react` lays the table out to its pane:

```yaml
# collections/mail_messages/view.yaml
columns:
  - { field: from, width: 210, hide_below: 560 }
  - { field: subject, width: fill, min_width: 240 } # the rest of the pane
  - { field: date, width: 84, align: right }
```

`pin: left` / `pin: right` holds a column at the table's edge while the rest
scrolls sideways. With **`pin_above: N`** (Q5, 0.25.0) it is held only while the
pane is at least N px wide; under that it stands in the same place and scrolls
with the rest. Without `pin` it does nothing:

```yaml
columns:
  - { field: model, pin: left, pin_above: 640, width: 235 }
  - { field: serial_number, pin: left, pin_above: 640, width: 124 }
```

A person can **resize a column by hand** (0.16.0): `@jsudc/react` puts a handle
on the right edge of each column's header. It is on without a word in the view;
`column_resize` sets it for the whole table, every key with a default
(`COLUMN_RESIZE_DEFAULTS`), and `column_resize: false` is short for
`{ enabled: false }`. A column's `resizable` wins over the table's `enabled`
both ways, and its `min_width` (on a `fill` column) is its floor instead of the
table's. A dragged width counts as a fixed width of the column, also of a
`fill` one; `hide_below` still applies. `resolveColumnResize(view, column?)`
gives the effective settings of the table or of one column:

```yaml
# collections/boards/view.yaml
column_resize:          # all optional; these are the defaults
  enabled: true         # false: no column has a handle (a column's resizable: true still does)
  min_width: 60         # px, the floor of a drag for a column without its own min_width
  max_width: 800        # px, the ceiling of a drag; null: none (never under min_width: refused)
  persist: local        # local: kept in the browser per collection; none: until a reload
  keyboard_step: 16     # px per Left / Right key press on a focused handle
  reset_on_double_click: true # a double click (or Enter) on the handle drops the dragged width
columns:
  - { field: key, width: 90, resizable: false } # never a handle, whatever the table says
```

J5 (0.19.0): `column_resize.layout` is `fixed` (absent: the view's widths, as before) or `auto`:
the web table lays its columns out by their content until the person's first drag of a handle
keeps every drawn column at the width it had and fixes the layout; kept widths start a reload
fixed, and dropping the last of them returns to `auto` (`COLUMN_LAYOUT_MODES`,
`ColumnLayoutSchema`, `COLUMN_LAYOUT_DEFAULT`; `resolveColumnResize(view).layout`). A parsed block
that does not set it carries no new key. A column's `max_width` (px) caps the column in either
layout and cuts its content with an ellipsis; it is the column's drag ceiling (under the table's
`max_width`) and lowers the table's `min_width` for that column when that is wider. A px `width`
over it, or a `fill` column's `min_width` over it, is refused. React Native accepts both and
ignores them.

```yaml
column_resize: { layout: auto }
columns:
  - { field: body, max_width: 192 } # never wider than 192 px, "…" on longer text
```

A person can **hide and show columns** at run time (J4, 0.19.0) when the view
says `column_visibility` (absent: off, and a parsed view carries no new key;
`true` / `false` are short for `{ enabled }`). Two column keys refine it, both
read only while it is on: `hideable: false` (never offered, never hidden) and
`hidden_by_default: true` (hidden until the person shows it; a stored choice
wins). A column with both is refused: it could never be shown.
`resolveColumnVisibility(view)` fills in `COLUMN_VISIBILITY_DEFAULTS`:

```yaml
column_visibility:      # or column_visibility: true
  enabled: true         # default false: no "Table columns" menu
  persist: local        # local (default): kept in the browser per collection; none: until a reload
columns:
  - { field: name, hideable: false }
  - { field: legal_form, hidden_by_default: true }
```

Unlike `hidden: true`, a hidden-by-default column is still a column: it stays in
`view.columns`, and the menu lists it. React Native's table has no menu; it
leaves a `hidden_by_default` column out while `column_visibility` is on.

A person can **arrange the unpinned columns** in an order of their own (Q1,
0.25.0) when the view says `column_order` (absent: off, and a parsed view
carries no new key; `true` / `false` are short for `{ enabled }`). A column with
a `pin` keeps its place and is never moved. `resolveColumnOrder(view)` fills in
`COLUMN_ORDER_DEFAULTS`:

```yaml
column_order:           # or column_order: true
  enabled: true         # default false: the view's order
  persist: local        # local (default): kept in the browser per collection; none: until a reload
```

The web table only: React Native's table does not read it and keeps the view's
order.

A column may **raise the table's row height** (J7, 0.19.0) with `row_height`
(px, > 0): every row is as high as the largest of the view's `row_height` (or
the renderer's default) and the `row_height` of each column drawn now. A column
left out by `hidden`, by `hide_below` on a narrow pane or by the person's
columns menu gives the rows their height back. `resolveTableRowHeight(base,
drawn)` is that rule; a view whose columns set no `row_height` renders as in
0.18.0, and a parsed column that does not set it carries no new key.

```yaml
row_height: 40
columns:
  - { field: name }
  - { field: avatar, row_height: 52 } # the rows are 52 px while avatar is shown, 40 px when hidden
```

A column may **tint one of its cells** by a rule on the row's data (N10, 0.22.0) with
`cell_color`: the shape of the view's `row_color` (`RowColorConfigSchema`, `{ apply?, field,
rules }`), its `field` any field of the row, the column's own included. The first matching rule's
`color` / `bg` go on that column's cell of that row; most specific wins, `cell_color` over the
column's `color` / `bg`, over `row_color`. A config with no `field` or no `rules` is refused at
load; a parsed column without it carries no new key. `CellColorConfig` is `RowColorConfig` by
another name.

```yaml
columns:
  - field: normal
    cell_color: { field: normal_own, rules: [{ value: true, bg: info, color: info }] }
```

Three more view keys draw the **table header** (J3, 0.16.0; `required_markers`
M6, 0.21.0), all optional and absent from a parsed view that does not set them;
`resolveTableHeader(view)` fills in `TABLE_HEADER_DEFAULTS`, which is the look
of 0.15.0:

```yaml
sort_indicator: always  # always | sorted (default) | user: a sortable column's ↕ at rest, or on hover only
column_dividers: true   # default false: a short line at the right edge of each header but the last
required_markers: false # default true: the red * after the header label of a required field
```

`required_markers: false` leaves the `*` out of the table's header only (a
read-only list); forms and the inline cell editor keep theirs.

With `sort_indicator: always` the ↕ of every sortable column that is not sorted
stays visible beside the label, dimmed; `sorted` shows it only on hover of the
header (the sorted column always shows its ↑ / ↓). `user` (P10, 0.24.0) is
`sorted` for the unsorted columns, and marks the sorted column at rest only
while the sort is not the view's `default_sort`: the user chose it, by a click
or from a restored URL or state. While the rows come in their default order no
column is marked at rest; the ↑ / ↓ shows on that header's hover. The header's
`aria-sort` says the order in every mode. With `column_dividers: true`
the header draws a 1 px × 16 px line between the columns; on a resizable column
it is the resize handle's line at rest. They sit beside `column_resize`, not in
a `table_options` block: the view has none, and the table's options stay in one
place. Native tables ignore the first two and honour `required_markers`. The sizes and colours of the header are CSS
tokens of `@jsudc/react` ("Table tokens" in its README).

What a **header click** does to the sort is `sort_cycle` (J6, 0.19.0), optional
and absent from a parsed view that does not set it (`SORT_CYCLE_DEFAULT`,
`cycle`, is today's behaviour):

```yaml
sort_cycle: toggle  # cycle (default): asc → desc → none; toggle: asc → desc → asc, never back to none
```

With `toggle` the first click sorts ascending and further clicks alternate
descending / ascending; Shift-click (multi sort) follows the same rule per
field. `SORT_CYCLE_MODES` and `SortCycleSchema` list and parse the two values.
`@jsudc/react` applies it to the table's header and `@jsudc/react-native` to its
header tap and its sort sheet.

A view's **default sort** (0.6.0) is the order its rows come in until the user
picks one: `default_sort`, a list of sort keys (`dir` defaults to `asc`).
`@jsudc/react` sends it as the list's `sort` while the URL state has none,
shows it in the headers and keeps it out of the URL; while a search answered by
the source is typed it steps aside, so the rows come best match first.
`defaultSortProblems(sort, schema)` names a key whose field the schema lacks
(the server refuses such a view when it loads):

```yaml
# collections/messages/view.yaml
default_sort:
  - { field: received_at, dir: desc }
```

**Sortable fields** (0.6.0): `describe.sortable.fields` lists the fields the
source sorts on; a `list` whose `sort` names any other is refused with
`validation_error`. Absent (an older server), every field sorts.
`sortableField(describe, field)` reads it. A view can also take the sort button
off a column the source does sort, with `sortable: false` on its column config;
that is display only, the server does not read it:

```yaml
# collections/mail_messages/view.yaml
columns:
  - { field: snippet, sortable: false } # the source sorts on it, the header does not offer it
```

`source.yaml` names one of seven kinds (`SOURCE_KINDS`), each with its options
schema: `postgres_jsonb` (one table, every field in `data jsonb`), `memory`,
`filesystem`, `http_api`, `yaml_menu`, `postgres_table` (an ordinary
relational table with typed columns) and `sqlite_table` (the same, in a SQLite
file; 0.7.0). `sourceGroup(kind)` puts each in the sidebar's `database`, `files` or
`internet` group; `postgres_table` and `sqlite_table` are `database`. Without a file a collection is `postgres_jsonb`.

`PostgresTableOptionsSchema`, the `postgres_table` block. Only identifiers
(lowercase snake_case, the table-name rule) go in the file; SQL expressions, a
`FROM` with joins and a base `WHERE` are given to `@jsudc/server`'s
`PostgresTableSource` in code:

```yaml
# collections/messages/source.yaml
kind: postgres_table
options:
  table: message # default: the collection name
  id_column: id # default: id
  id_type: uuid # uuid (default) | text | integer
  version_column: version # optional; without it every row is version 1
  columns: # field -> column; a field without an entry reads its own name
    subject: subject_line
  total_count: false # default true; false: no count(*), total is null
```

`SqliteTableOptionsSchema`, the `sqlite_table` block: the same options, plus
`database`, the name under which the host registered the SQLite file's handle
with `@jsudc/server` (default `main`). The file's path is never in
`source.yaml`; the host opens it.

```yaml
# collections/notes/source.yaml
kind: sqlite_table
options:
  database: vault # a handle the host registered; default: main
  table: note
  version_column: version
```

### Kanban options: `board`, `buckets` and `lanes`

`KanbanOptionsSchema` parses a view's `kanban_options`. These are switches a
host flips in YAML (`@jsudc/react`'s README has the board itself):

| Key | Type | Default | What it does |
| --- | --- | --- | --- |
| `buckets.add_ticket_visibility` (0.15.0) | `"always"` \| `"hover"` | not set | When a column's (a lanes cell's) "+ Add ticket" row shows: `always`, or `hover` — only while the pointer or the keyboard focus is in that column (cell), always on touch. Not set: `always` on the plain board, `hover` on the lanes board. It never adds a row `show_add_ticket_button: false` or read-only takes away. |
| `buckets.count_style` (J5) | `"pill"` \| `"plain"` | `"pill"` | How a column header's count (`show_count`) is drawn: the number in a small badge, or muted text after the name ("In progress 6"). The plain board's and the lanes board's column heads alike; a folded lanes cell keeps its pill. |
| `buckets.name_overflow` (J5) | `"ellipsis"` \| `"wrap"` | `"ellipsis"` | A column name longer than its header: one line cut with "…", or up to two lines and then "…". With `wrap` every header of the row takes the tallest one's height. |
| `board.extendable_with_buckets` | boolean | `true` | The "+ Add bucket" slot after the last column. |
| `board.buckets_sortable` | boolean | `true` | Columns reorder by dragging their heads. |
| `board.buckets_editable` (0.14.0) | boolean | `true` | Columns can be renamed and deleted; `false` keeps them as the data has them while cards still move. Adding and reordering are their own switches. |
| `lanes` (0.14.0) | object | absent | Lanes (swimlanes): the buckets across, one lane per value of a card field down. Absent: the plain kanban, unchanged. |
| `lanes.field` | field | absent | The lane field the board opens with; absent: no lanes until a person picks one. |
| `lanes.fields` | field[] | absent | The fields a "Lanes:" select offers, with "None". |
| `lanes.empty_label` | string | "No value" (i18n) | The label of the lane of cards without a value (always last). |
| `lanes.hide_empty` | boolean | `false` | A lane with no card is not drawn. |
| `lanes.narrow` (O6) | `picker` \| `grid` | `picker` | A board narrower than 640px (its container): `picker` one lane at a time under a lane picker; `grid` the wide board's grid of lanes and columns, scrolling sideways and down. `kanbanLanes.lanesNarrow` (web) goes first; React Native ignores it. |
| `lanes.count_label` (J5) | boolean | `false` | Under a lane's name, its count with the cards' noun ("6 tickets"; a folded lane, on its one line) instead of the bare number. The words are the i18n message `KANBAN_LANE_COUNT_LABEL`: a collection's own in `TBL_<COLLECTION>`, else the library's neutral "6 cards". |

`add_ticket_visibility` has no schema default on purpose, so a renderer can
tell "not set" from a choice: `addTicketVisibility(opts.buckets, lanes)`
answers the effective value for a plain (`false`) or a lanes (`true`) board.

A lane field is an `enum`, a `lookup`, a `relation`, a `lookup_array` or a
`string_array` (`LANE_FIELD_TYPES`; `laneFieldType(def)` answers for one
field, `null` when it cannot hold lanes). Lanes are drawn by the web kanban
only; React Native parses the block and ignores it.

```yaml
# collections/tickets/view.yaml
kanban_options:
  board:
    buckets_editable: false
  buckets:
    add_ticket_visibility: always # keep every cell's "+ Add ticket" on screen
    count_style: plain            # "In progress 6", no pill
    name_overflow: wrap           # "Waiting for the client" whole, on two lines
  lanes:
    fields: [priority, assignees] # no `field`: the board opens plain
    count_label: true             # "6 tickets" under the lane's name
```

React Native's kanban has columns and no lanes: it reads `name_overflow`
(a column name on two lines with `wrap`) and ignores `count_style` (its count
is muted text already) and `lanes`.

### Kanban card: `tags_field`, `tags_color` and `body_icon`

What a card shows is `kanban_options.card`: field names, plus two switches
for its look (J4):

| Key | Type | Default | What it does |
| --- | --- | --- | --- |
| `card.tags_field` | field | absent | The card's tags: an array field (`string_array`, `lookup_array`) is one tag per value, a scalar one (a string, an `enum`, a `lookup` key) is one tag. A lookup's tags read as their labels. `cards.tags_max_visible` caps them, then "+N". |
| `card.tags_color` | `"none"` \| `"field"` | `"none"` | `none`: every tag grey, as always. `field`: a tag takes the colour its value has elsewhere — (1) a `lookup` / `lookup_array` field's `color_field`, drawn as its chip; (2) else the view's column for the field with `render_options.map`, drawn as that badge (the column may be `hidden: true`); (3) else grey. |
| `card.body_icon` | icon name | absent | An icon before the body's first line: a bundled lucide name (`building-2`, `lucide:building-2`) or one the host registered. Not drawn when the body is empty; an unknown name draws nothing. |

**Which colours.** A badge's `render_options.map` names one of the seven
tones (`default`, `accent`, `success`, `warning`, `danger`, `info`,
`muted`). A design with more hues (Vivex's chip has 13) takes them from a
lookup instead: its `color_field` holds any name (`teal`, `violet`, …),
which the host maps to a colour pair (`@jsudc/react`'s README, "Lookups").

```yaml
# collections/tickets/view.yaml
kanban_options:
  card:
    title_field: title
    tags_field: type # an enum: one tag
    tags_color: field # the tone of `type`'s badge below
    body_field: client_short
    body_icon: building-2
columns:
  - field: type
    hidden: true # only here for the card's colours
    render: badge
    render_options: { map: { fault: danger, request: info, question: muted } }
```

React Native reads the same three keys.

### Planner options: `planner_options`

The `planner` renderer (web only, `@jsudc/react/planner`) draws a row per value
of a field and a bar per item over the days it covers. A view that lists
`planner` in `available_renderers` must carry `planner_options`; the server's
registry checks the fields against the schema at startup.

| Key | Type | Default | What it does |
| --- | --- | --- | --- |
| `start_field` | field | required | The first day: a `date` (a civil day) or a `datetime` (its day in the display zone). |
| `end_field` | field | absent | The last day, same types; empty means one day. Without it every item is one day. |
| `row_field` | field | required | The rows: an `enum`, `lookup`, `lookup_array`, `relation` or `string_array`. An item with two values is in two rows. |
| `title_field` | field | absent | A bar's title (else the item's id). |
| `color_field` | field | absent | A bar's tone: a lookup's `color_field`, else the view column's badge `map`, else the accent. |
| `default_preset` | `"weeks"` or `"day"` | `"weeks"` | The preset the planner opens with: the Week strip, or one day with each row's items as cards side by side (0.16.0). |
| `presets` | list of presets | `[default_preset]` | The presets a person may switch between; two draw a control above the grid. Must hold `default_preset`. `plannerPresets(opts)` resolves the default. |
| `weeks` | 1–104 | 16 | Weeks the strip opens with. |
| `weeks_before` | 0–103 | 5 | Of those, the weeks before today's week (less than `weeks`). |
| `today_offset_days` | 0–60 | 2 | Today's column, counted from the left edge when the strip opens. |
| `week_starts_on` | 0–6 or a weekday | 1 | The first day of a week (0 Sunday, 1 Monday, … or `monday`, `sunday`…). |
| `day_width` | CSS length or px | `"3.5rem"` | A day column's width. |
| `empty_label` | string | absent | The name of the row of items with no value (else "Unassigned", translated). |
| `empty_cell_label` | string | absent | A muted text in each empty day cell of the Day preset ("Free"); not while loading, not under a drop preview, hidden from screen readers. A host's `renderEmptyCell` draws its own. |
| `label_days` | 0–30 | 3 | Days kept free after a bar on its line, for its title. |
| `load_weeks` | 0–52 | 4 | Weeks added when the strip is scrolled to an end; `0` keeps the window fixed. |
| `unplaced.enabled` | boolean | `false` | A column of unplaced items beside the grid: the window's items with no value in `row_field` (they leave the grid's no-value row). A source and a target of the drag (0.16.0). |
| `unplaced.label` | string | absent | The column's title (else `empty_label`, else "Unassigned"). |
| `unplaced.undated` | boolean | `false` | A second list in the column: the items with no value in `start_field`, read with their own query. |
| `unplaced.undated_filter` | filter | absent | A filter for that list only (open orders, say); its fields must exist (`plannerOptionsProblems`). |
| `unplaced.side` | `start` \| `end` | `end` | The side of the layout it is on (0.17.0); stacked above the grid in the React planner's narrow layout. |
| `unplaced.sections` | boolean | `true` | `false`: the two lists drawn as ONE, in the same order, with no "Scheduled" / "No date" titles (0.21.0). |

```yaml
# collections/work_orders/view.yaml (the example app)
available_renderers: [planner, table]
planner_options:
  start_field: scheduled_for
  end_field: scheduled_to
  row_field: technicians
  title_field: customer_name
  color_field: status
  empty_label: Unassigned
  presets: [weeks, day]           # 0.16.0: a Weeks / Day control
  unplaced:                       # 0.16.0: the column of unplaced items
    enabled: true
    undated: true
    undated_filter: {field: status, op: neq, value: done}
```

## Lookups and drill-down

A field of type `lookup` stores the **key** of a row of another collection,
`lookup_array` a list of keys. The field says where the key points:

```json
"board_id":  { "type": "lookup", "required": true, "index": true,
               "lookup": { "collection": "boards", "label_field": "name" } },
"assignees": { "type": "lookup_array",
               "lookup": { "collection": "org", "label_field": "name", "extra_fields": ["title"] } }
```

`LookupDefSchema` is `{ collection, key_field?, label_field, extra_fields?,
color_field? }`. `color_field` (0.8.0) is a field of the target whose value colours the
key's chip: a named palette value (a tone such as `danger`, or a name the host's
theme maps, such as `red`), never a raw colour.
Without `key_field` the key is the target's row id (`__meta.id`). A key is a
string or an integer; `validateRow` refuses anything else. The flat udc-py
spelling (`"ref": "boards", "label_field": "name"`) parses too and comes out
nested, so a dclabs schema needs no edit; a `ref` without `label_field` (a
dc-lookups path such as `Books.Genre`) is left as it is.

Nothing in the protocol changes: the key travels as it is, a filter compares
the key (`LOOKUP_FILTER_OPS`: `eq neq in not_in is_null is_not_null`; on
`lookup_array` `in` / `not_in` mean "any key in the list" / "none"), and a
client resolves the labels with one `list` over the target
(`lookupKeysFilter(lookup, keys)`). A condition on `id`, in a collection whose
schema has no live `id` field, means the row id (`isRowIdField`), so a lookup by
id needs no stored copy of it.

Core checks the shape. Whether `collection`, `label_field`, `key_field`,
`extra_fields` and `color_field` exist needs the other collection's schema, so the server checks
that when it loads its registry: `lookupProblems(collection, schema, schemaOf)`
returns one message per problem, `<collection>.<field>: lookup target <x> has no
field <y>`.

**Drill-down.** `view.yaml` may say where a click on a row goes:

```yaml
row_link:
  collection: tickets
  filter: { field: board_id, value_from: id }
```

That opens `tickets` filtered by `board_id eq <the row's id>`
(`rowLinkCondition(row, link)`). `value_from` is a field of this collection, or
`id` for the row id. `rowLinkProblems` checks both ends. No lookup field is
needed: any two collections that share a value can be linked.

`relation` stays reserved for level 2 (a server-side JOIN, `expand`, dotted
paths in filter and sort); a schema that has one keeps parsing.

## validateRow

`validateRow(schema, row, { mode })` checks a row (`mode: "insert"`) or a
partial patch (`mode: "patch"`) against a schema and returns every problem; an
empty list means valid. The server runs it before writing, a form runs it
before sending.

```ts
import { SchemaDocSchema, validateRow } from "@jsudc/core";

const schema = SchemaDocSchema.parse({
  version: "1",
  fields: { title: { type: "string", required: true }, year: { type: "integer" } },
  field_order: ["title", "year"],
});

validateRow(schema, { year: "soon" }, { mode: "insert" });
// [{ field: "year", message: "must be an integer" }, { field: "title", message: "is required" }]
```

## The client

```ts
import { UdcClient } from "@jsudc/core/client";

const udc = new UdcClient({ httpUrl: "https://api.example.com" });
const { rows, total } = await udc.list({ collection: "books", page: { limit: 20 } });
```

`UdcClient({ httpUrl, headers?, credentials?, fetch? })` has one method per action
(`collections`, `describe`, `list`, `read`, `mutate`, `reindex`,
`treeReparent`, `schemaAddField`, `schemaUpdateField`,
`schemaSoftDeleteField`, `sourceRead`) and a generic `call(action, payload)`.
It returns the `.ok` payload and throws `UdcError` on `.err`; a transport
failure (network, a non-200 from a proxy) is a plain `Error`, so a retry policy
can tell the two apart; a 401 / 403 is a refusal and a `UdcError` (below). Every request carries an `x-udc-message-id` header for
log correlation. It needs only a global `fetch` (browsers, Node 18+, React
Native); pass `fetch` to inject one.

### Sessions: headers per call, credentials, 401 / 403

`headers` is either a fixed object or a function the client calls before every
request (it may be async), so a CSRF token that changes with the session needs
no new client. `credentials` is passed to `fetch` as is when given: leave it out
on the same origin, use `"include"` to send a cookie session to another origin.

```ts
import { UdcClient } from "@jsudc/core/client";

const csrf = () => document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)?.[1] ?? "";

const udc = new UdcClient({
  httpUrl: "https://api.example.com",
  credentials: "include", // the session cookie travels to the other origin
  headers: () => ({ "x-csrftoken": csrf() }), // read on every call
});
```

An HTTP 401 or 403 from whatever stands in front of `/udc` (the host's auth
middleware, a gateway) is a refusal, not a transport failure, so it is a
`UdcError` and nothing retries it:

| HTTP status   | thrown                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 401           | `forbidden`, `details: { reason: "unauthenticated", http_status: 401 }` — the same error as the in-protocol "not signed in", so `isUnauthenticated(err)` is `true` |
| 403           | `forbidden`, `details: { http_status: 403 }`                                                                                                                       |
| other non-200 | a plain `Error` (`udc.<action>: HTTP <status>`), as before                                                                                                         |

```ts
import { isUnauthenticated } from "@jsudc/core";

try {
  await udc.list({ collection: "message" });
} catch (err) {
  if (isUnauthenticated(err)) location.assign("/login");
  else throw err;
}
```

## Develop

Requires Node 24 (`.nvmrc`).

```sh
npm ci              # also builds dist (the prepare script)
npm run typecheck   # tsc --noEmit over src and test
npm run lint        # Biome
npm test            # Vitest
npm run build       # tsc -> dist (ESM + .d.ts)
```

## License

MIT, see [LICENSE](LICENSE).
