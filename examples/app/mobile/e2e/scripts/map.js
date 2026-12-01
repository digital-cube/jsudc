// What map.yaml asks of the backend, as map.cy.ts asks /udc/list: the companies, those in Niš, and
// one of them to tap (its id, its PIB to find it alone, its name as the card shows it). A failed
// check throws, which fails the flow. Runs in Maestro's JS (BACKEND_URL from the run).
// quakes.yaml and flights.yaml take their numbers from the recorded fixtures instead: an upstream
// call made here would move the flights to the second recording before the app saw the first.
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  const out = json(res.body);
  if (!out.kind.endsWith(".ok")) throw new Error(`${action}: ${res.body}`);
  return out.payload;
}

const all = udc("list", { collection: "companies", page: { limit: 500 } });
const nis = udc("list", {
  collection: "companies",
  filter: { field: "city", op: "eq", value: "Niš" },
  sort: [{ field: "name" }],
  page: { limit: 500 },
}).rows;
if (nis.length < 5 || nis.length > 60) throw new Error(`seeded Niš companies: ${nis.length}`);
const first = nis[0];
output.total = all.total;
output.nis = nis.length;
output.nisId = first.__meta.id;
output.nisPib = String(first.pib);
output.nisName = String(first.name);
