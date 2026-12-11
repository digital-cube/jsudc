# tickets

The kanban example: 60 tickets on 3 boards (`boards`) of 5 columns each
(`buckets`), drawn as a drag-and-drop board, a table, cards and a calendar.
Everything the board does is `kanban_options` in `view.yaml`; the walkthrough
is [docs/demo.md](../../../docs/demo.md#the-kanban-tickets).

- **Lookups.** `board_id` and `bucket_id` are `lookup`s (shown by name, each a
  link), `assignees` a `lookup_array` into `org` (one chip per person).
- **Order.** Each column keeps one sparse order (`order`: 100, 200, …); a drop
  between two neighbours one apart reindexes the column first.
- **Lanes** (0.14.0). `kanban_options.lanes.fields: [priority, assignees]` with
  no `field`: the board opens as the plain kanban and the *Lanes:* select
  above it switches to one lane per priority (the enum's order, a *No value*
  lane last) or per assignee (a ticket with two assignees is drawn in both
  lanes; a drag out of one replaces that assignee only). A drop is one
  `update` of the bucket, the lane field and the order; folded lanes and
  columns are kept per board in local storage. The seed has, on *Product
  roadmap*, tickets in every priority, tickets with two and three assignees
  and tickets with none, so every kind of lane has cards.
- **The card's look.** `card.tags_color: field` gives each tag the tone its
  value's badge has in the table (the `tags` column's `render_options.map`;
  a tag the map does not name is muted), and `card.body_icon: file-text`
  draws an icon before the body's first line.
- **The host channel.** `frontend/src/ticketsKanban.tsx` hands the board a
  `beforeMove` that asks for a confirmation before a ticket enters the last
  column of its board (*Done*) and lets every other move through.
- **Tests.** `frontend/cypress/e2e/kanban.cy.ts` (the plain board),
  `kanban-lanes.cy.ts` (lanes, the confirmation, folding, "Move to…", 360px)
  and `kanban-card-look.cy.ts` (coloured tags against the table's badges and
  the body icon, light and dark).
