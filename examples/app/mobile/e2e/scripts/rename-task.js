// Another client of the same user writes: renames the task titled FROM to TO through
// POST /udc/mutate (tasks.cy.ts, "another client and another program"). Runs in Maestro's JS.
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  const out = json(res.body);
  if (!out.kind.endsWith(".ok")) throw new Error(`${action}: ${res.body}`);
  return out.payload;
}
const t = udc("list", {
  collection: "tasks",
  filter: { field: "title", op: "eq", value: FROM },
}).rows[0];
if (!t) throw new Error(`no task titled ${FROM}`);
udc("mutate", {
  collection: "tasks",
  op: "update",
  id: t.__meta.id,
  row: { title: TO },
  expected_version: t.__meta.version,
});
output.renamed = TO;
