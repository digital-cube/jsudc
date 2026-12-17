# faults

The M15 example: a plant's weekly roll-up of faults per category, 192 rows
(`seed.json`: 12 weeks from 2026-09-07, two sites, eight categories; each row
counts one category's faults at one site in one week, with the hours of
downtime they caused). The source is the database (Postgres jsonb).

- **Chart.** "Faults by category" (`chart_options` in `view.yaml`): the rows
  summed per category (`agg: sum`), drawn as horizontal bars
  (`orientation: horizontal`), largest first (`sort: desc`), each total at its
  bar's end (`value_labels`; inside the bar's end when outside would leave the
  plot). A long category ("Pneumatics and compressed air") is cut with an
  ellipsis; the label's tooltip has the whole name.
- **Chart · Table.** `table_toggle: true` draws the switch above the plot: the
  table shows the same totals, in the same order and format.
- **Filter.** The *Site* chip (North plant / South plant) and the search box
  re-draw both.
