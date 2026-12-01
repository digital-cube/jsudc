// What schema.yaml asks of the backend, as schema.cy.ts asks /udc/describe and /udc/read. STEP
// picks the question; a failed check throws, which fails the flow. Runs in Maestro's JS
// (BACKEND_URL from the run), as the demo user ana.
//   first          the first company by the view's sort: ID, PIB; and the schema's VERSION
//   check-added    describe has website right after name, a string with its EN and SR labels
//   check-value    the company ID has website VALUE
//   check-required describe says website is required
//   check-deleted  describe serves no website: not in the schema, the columns or the filterable
//                  fields; VERSION is the schema's version now
//   unchanged      the schema's version is still VERSION and it has no field named NAME (nothing
//                  was sent, or the server refused it)
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  const out = json(res.body);
  if (!out.kind.endsWith(".ok")) throw new Error(`${action}: ${res.body}`);
  return out.payload;
}
function expect(what, got, want) {
  if (got !== want) throw new Error(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
}
const describe = () => udc("describe", { collection: "companies" });
const order = (schema) => schema.field_order || Object.keys(schema.fields);

if (STEP === "first") {
  const d = describe();
  const sort = d.view.default_sort;
  const c = udc("list", {
    collection: "companies",
    ...(sort ? { sort } : {}),
    page: { limit: 1 },
  }).rows[0];
  if (d.schema.fields.website) throw new Error("companies already has website: not reseeded?");
  output.id = c.__meta.id;
  output.pib = c.pib;
} else if (STEP === "check-added") {
  const s = describe().schema;
  const o = order(s);
  expect("after name", o[o.indexOf("name") + 1], "website");
  const def = s.fields.website;
  expect("type", def.type, "string");
  expect("label en", def.label.en, "Website");
  expect("label sr", def.label.sr, "Veb sajt");
} else if (STEP === "check-value") {
  expect("website", udc("read", { collection: "companies", id: ID }).row.website, VALUE);
} else if (STEP === "check-required") {
  expect("required", describe().schema.fields.website.required, true);
} else if (STEP === "check-deleted") {
  const d = describe();
  if (d.schema.fields.website) throw new Error("website is still in describe's schema");
  if (d.view.columns.some((c) => c.field === "website")) throw new Error("website is a column");
  if (d.filterable.fields.some((f) => f.field === "website")) {
    throw new Error("website is still filterable");
  }
  output.version = String(d.schema.version);
} else if (STEP === "unchanged") {
  const s = describe().schema;
  expect("version", String(s.version), VERSION);
  if (s.fields[NAME]) throw new Error(`${NAME} was added`);
} else {
  throw new Error(`unknown STEP ${STEP}`);
}
