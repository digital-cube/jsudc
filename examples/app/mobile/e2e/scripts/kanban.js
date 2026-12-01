// What kanban.yaml asks of the backend, as kanban.cy.ts asks /udc/list, /udc/read and /udc/mutate.
// STEP picks the question; a failed check throws, which fails the flow. Runs in Maestro's JS
// (BACKEND_URL from the run).
//   boards        the second board: id, name, first bucket (links.yaml)
//   seed          the boards, the first board's buckets with their counts, the first Backlog card
//   check-move    the card ID is in In progress, above the card that was first there (ORDER)
//   collide       the first two In progress cards get orders 100 and 101 (no room between them)
//   check-collide In progress reads A, ID, B at 100, 150, 200, every order distinct
//   check-add     Review's last card is TITLE at order LAST + 100
//   check-bucket  bucket ID is named NAME; a bucket named ADDED exists on the board at order 600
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
const list = (collection, filter, sort) =>
  udc("list", { collection, filter, sort, page: { limit: 200 } }).rows;
const eq = (field, value) => ({ field, op: "eq", value });
const boards = list("boards", undefined, [{ field: "order" }]);
const board = boards[0];
const buckets = list("buckets", eq("board_id", board.__meta.id), [{ field: "order" }]);
const named = (name) => {
  const b = buckets.find((x) => x.name === name);
  if (!b) throw new Error(`no bucket ${name}`);
  return b;
};
const cards = (bucket) => list("tickets", eq("bucket_id", bucket.__meta.id), [{ field: "order" }]);

if (STEP === "boards") {
  // links.yaml: only the boards, whatever kanban.yaml did to the first board's buckets earlier in
  // the same run (it renames Ready and adds a bucket).
  output.board2Id = boards[1].__meta.id;
  output.board2Name = boards[1].name;
  output.board2First = list("buckets", eq("board_id", boards[1].__meta.id), [
    { field: "order" },
  ])[0].name;
} else if (STEP === "seed") {
  output.boardName = board.name;
  output.board2Id = boards[1].__meta.id;
  output.board2Name = boards[1].name;
  output.board3Id = boards[2].__meta.id;
  output.board3Name = boards[2].name;
  output.board2First = list("buckets", eq("board_id", boards[1].__meta.id), [
    { field: "order" },
  ])[0].name;
  output.board3First = list("buckets", eq("board_id", boards[2].__meta.id), [
    { field: "order" },
  ])[0].name;
  output.total = udc("list", {
    collection: "tickets",
    filter: eq("board_id", board.__meta.id),
    page: { limit: 1 },
  }).total;
  for (const [key, name] of [
    ["backlog", "Backlog"],
    ["ready", "Ready"],
    ["progress", "In progress"],
    ["review", "Review"],
    ["done", "Done"],
  ]) {
    output[`${key}Count`] = String(cards(named(name)).length);
  }
  output.readyId = named("Ready").__meta.id;
  const backlog = cards(named("Backlog"));
  output.firstId = backlog[0].__meta.id;
  output.firstTitle = backlog[0].title;
  output.secondId = backlog[1].__meta.id;
  output.secondTitle = backlog[1].title;
  const progress = cards(named("In progress"));
  output.progressFirstTitle = progress[0].title;
  output.progressFirstOrder = String(progress[0].order);
} else if (STEP === "check-move") {
  const row = udc("read", { collection: "tickets", id: ID }).row;
  expect("bucket", row.bucket_id, named("In progress").__meta.id);
  if (!(row.order < Number(ORDER))) throw new Error(`order ${row.order} is not under ${ORDER}`);
  expect("first in In progress", cards(named("In progress"))[0].__meta.id, ID);
} else if (STEP === "collide") {
  const [a, b] = cards(named("In progress"));
  udc("mutate", { collection: "tickets", op: "update", id: a.__meta.id, row: { order: 100 } });
  udc("mutate", { collection: "tickets", op: "update", id: b.__meta.id, row: { order: 101 } });
  output.aId = a.__meta.id;
  output.bId = b.__meta.id;
  output.bTitle = b.title;
} else if (STEP === "check-collide") {
  const after = cards(named("In progress"));
  expect(
    "In progress",
    after
      .slice(0, 3)
      .map((r) => r.__meta.id)
      .join(","),
    [A, ID, B].join(","),
  );
  const orders = after.map((r) => r.order);
  expect("distinct orders", new Set(orders).size, orders.length);
  expect("orders", orders.slice(0, 3).join(","), "100,150,200");
} else if (STEP === "check-add") {
  const review = cards(named("Review"));
  const last = review[review.length - 1];
  expect("title", last.title, TITLE);
  expect("order", last.order, Number(LAST) + 100);
} else if (STEP === "review-last") {
  const review = cards(named("Review"));
  output.reviewLast = String(review[review.length - 1].order);
} else if (STEP === "check-bucket") {
  expect("renamed", udc("read", { collection: "buckets", id: ID }).row.name, NAME);
  const added = buckets.filter((b) => b.name === ADDED);
  expect("added buckets", added.length, 1);
  expect("added order", added[0].order, 600);
} else {
  throw new Error(`unknown STEP ${STEP}`);
}
