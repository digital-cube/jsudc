// What chart.yaml asks of the backend, as chart.cy.ts asks /udc/list: metrics' total, its points in
// the 24h and 6h windows ending at the frozen clock's noon in Belgrade (SEED_TODAY 2026-10-27),
// and db-1's sample at that noon, formatted as the table formats cpu (1 decimal) and load (2).
// A failed check throws, which fails the flow. Runs in Maestro's JS (BACKEND_URL from the run).
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  const out = json(res.body);
  if (!out.kind.endsWith(".ok")) throw new Error(`${action}: ${res.body}`);
  return out.payload;
}
/** 8640 → "8,640", as the count formats it in English (Maestro's JS has no Intl). */
function grouped(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
const between = (from, to) => ({ field: "ts", op: "between", value: [from, to] });
const count = (filter) => udc("list", { collection: "metrics", filter, page: { limit: 1 } }).total;

const total = count(undefined);
output.total = grouped(total);
output.inDay = grouped(
  count(between("2026-10-26T12:00:00.000+01:00", "2026-10-27T12:00:00.000+01:00")),
);
output.in6h = grouped(
  count(between("2026-10-27T06:00:00.000+01:00", "2026-10-27T12:00:00.000+01:00")),
);
const noon = udc("list", {
  collection: "metrics",
  filter: {
    and: [
      { field: "host", op: "eq", value: "db-1" },
      between("2026-10-27T11:00:00.000Z", "2026-10-27T11:00:00.000Z"),
    ],
  },
  page: { limit: 5 },
}).rows;
if (noon.length !== 1) throw new Error(`db-1 samples at noon: ${noon.length}`);
output.cpu = Number(noon[0].cpu).toFixed(1);
output.load = Number(noon[0].load).toFixed(2);
