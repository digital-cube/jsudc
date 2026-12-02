// What tasks.yaml asks of the backend, as tasks.cy.ts asks /udc/list and /udc/read as the demo user
// Ana. STEP picks the question; a failed check throws, which fails the flow. Runs in Maestro's JS.
//   seed        Ana's Home board, its columns, the first To do card, her task total
//   check-move  the task ID is first in Doing, at a position under 100, written once (version 2);
//               it waits for the write first (up to 10 s): the board draws a move before it lands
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
const eq = (field, value) => ({ field, op: "eq", value });
const board = udc("list", { collection: "task_boards", sort: [{ field: "position" }] }).rows[0];
const columns = udc("list", {
  collection: "task_columns",
  filter: eq("board_id", board.__meta.id),
  sort: [{ field: "position" }],
}).rows;
const column = (name) => columns.find((c) => c.name === name);
const cards = (name) =>
  udc("list", {
    collection: "tasks",
    filter: eq("column_id", column(name).__meta.id),
    sort: [{ field: "position" }],
    page: { limit: 100 },
  }).rows;

if (STEP === "seed") {
  output.boardName = board.name;
  output.columns = columns.map((c) => c.name).join(",");
  const todo = cards("To do");
  output.firstId = todo[0].__meta.id;
  output.firstTitle = todo[0].title;
  output.secondTitle = todo[1].title;
  output.doingFirstTitle = cards("Doing")[0].title;
  output.total = udc("list", { collection: "tasks", page: { limit: 1 } }).total;
} else if (STEP === "check-move") {
  // The board draws a move before the server has it (optimistic: the card is first in Doing, the
  // counts are 2 and 3, before the request leaves), so the flow's UI steps cannot tell that the
  // write landed. Read the row again until it has been written (its version moved), ten seconds
  // at most, as calendar.js does for a drop; then every check below as it was. A write that
  // landed in the wrong place still fails, at once.
  const read = () => udc("read", { collection: "tasks", id: ID }).row;
  const until = Date.now() + 10000;
  let row = read();
  while (row.__meta.version === 1 && Date.now() < until) row = read();
  const doing = cards("Doing");
  expect("first in Doing", doing[0].__meta.id, ID);
  if (!(doing[0].position < 100)) throw new Error(`position ${doing[0].position} is not under 100`);
  // One mutate of column_id and position: the row's version moved by one.
  expect("version", doing[0].__meta.version, 2);
  expect("Doing", doing.length, 3);
  expect("To do", cards("To do").length, 2);
} else {
  throw new Error(`unknown STEP ${STEP}`);
}
