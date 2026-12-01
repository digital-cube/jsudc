// What edit.yaml asks of the backend, as edit.cy.ts asks /udc/list, /udc/read and /udc/mutate.
// STEP picks the question; a failed check throws, which fails the flow. Runs in Maestro's JS
// (BACKEND_URL from the run).
//   first        a company and a board (the first of each by the view's sort; the flow opens
//                each searched, as the server's order without a sort is not stable)
//   check-name   the company ID is named NAME, on version VERSION
//   check-number the company ID has employees 4321, a number
//   elsewhere    another client renames the company ID to "changed elsewhere"
//   check-board  the board BOARD is named NAME
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  const out = json(res.body);
  if (!out.kind.endsWith(".ok")) throw new Error(`${action}: ${res.body}`);
  return out.payload;
}
function first(collection) {
  const sort = udc("describe", { collection }).view.default_sort;
  return udc("list", { collection, ...(sort ? { sort } : {}), page: { limit: 1 } }).rows[0];
}
const read = (collection, id) => udc("read", { collection, id }).row;
function expect(what, got, want) {
  if (got !== want) throw new Error(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
}

if (STEP === "first") {
  const c = first("companies");
  output.id = c.__meta.id;
  output.name = c.name;
  output.version = c.__meta.version;
  output.pib = c.pib;
  output.nextVersion = c.__meta.version + 1;
  const b = first("boards");
  output.boardId = b.__meta.id;
  output.boardName = b.name;
  output.boardQ = encodeURIComponent(b.name);
} else if (STEP === "check-name") {
  const row = read("companies", ID);
  expect("name", row.name, NAME);
  expect("version", row.__meta.version, Number(VERSION));
} else if (STEP === "check-number") {
  expect("employees", read("companies", ID).employees, 4321);
} else if (STEP === "elsewhere") {
  const row = read("companies", ID);
  udc("mutate", {
    collection: "companies",
    op: "update",
    id: ID,
    row: { name: "changed elsewhere" },
    expected_version: row.__meta.version,
  });
} else if (STEP === "check-board") {
  expect("board name", read("boards", BOARD).name, NAME);
} else {
  throw new Error(`unknown STEP ${STEP}`);
}
