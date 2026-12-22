# Work orders

A service company's field work: eight technicians in three teams (North,
South, Service) and about 170 work orders over the planner's opening
window: 16 weeks from the Monday five weeks before the week of the day the
database was seeded. The source is the database (Postgres jsonb); there is no `seed.json` — `npm run seed` runs
`backend/scripts/generate-work-orders.ts` (deterministic, seed 7) with that
day. `SEED_TODAY=2026-10-27 npm run seed` pins the day (the Cypress run does).

- **Days.** `scheduled_for` and `scheduled_to` are `date` fields: civil days,
  the same in every zone. An order lasts one to four days; half the one-day
  orders leave `scheduled_to` empty. Some overlap (a double booking).
- **People.** `technicians` is a `string_array`: most orders have one, some
  two (drawn in both rows), a few none (the *Unassigned* column beside the
  grid). Five have no day yet (`scheduled_for` empty; four open, one done):
  the column's *No date* list, which leaves the done one out
  (`unplaced.undated_filter`). The roster
  and teams are not in the collection: the `/planner` page passes them
  (`examples/app/shared/src/work-orders.ts`). Vesna Jović is in the roster
  with no work order.
- **Status.** `planned`, `in_progress`, `done`, `late` (from the seed day), toned by the view's
  badge map (`planner_options.color_field: status`).
- **Views.** `planner` (16 weeks, 5 before today's, today two days in; a
  Day preset; the unplaced column) and
  `table` (the first two columns pinned from 640 px on, `pin_above`). `/planner` adds the host's rows and groups, `canDrag` / `canDrop`,
  `onDayOpen`, a non-working day and a bar mark; `/udc/work_orders` draws
  rows from the field.

`npm run generate:work-orders [YYYY-MM-DD]` prints the rows for a day.
