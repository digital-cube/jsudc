// What calendar.yaml asks of the backend, as calendar.cy.ts asks /udc/list, /udc/read and
// /udc/mutate. STEP picks the question; a failed check throws, which fails the flow. Runs in
// Maestro's JS (BACKEND_URL from the run). The seed day is 2026-10-27 (SEED_TODAY); Belgrade is on
// +01:00 from 2026-10-25, New York on −04:00 until 2026-11-01.
//   seed      the demo row (the first 08:00 Belgrade appointment of the seed day), the counts of
//             the work week, the next one, the one before, Ana's, the New York week; the tickets
//             calendar's board and its week
//   check     the row ID has START and END (and ROOM when given), read again while a write lands
//   elsewhere another client moves ID to 10:00–10:30 (what the screen does not know yet)
//   gone      the row ID no longer exists
//   restore   the row ID back at START–END in ROOM, the seed's (calendar.yaml's onFlowComplete)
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
const between = (field, from, to) => ({ field, op: "between", value: [from, to] });
// The calendar's window condition (`windowFilter`): every event that overlaps [from, to].
const overlap = (start, end, from, to) => ({
  and: [
    { field: start, op: "lte", value: to },
    {
      or: [
        { field: end, op: "gte", value: from },
        { field: start, op: "gte", value: from },
      ],
    },
  ],
});
const list = (collection, filter) =>
  udc("list", { collection, filter, sort: [{ field: "start" }], page: { limit: 500 } }).rows;
const count = (collection, filter) => udc("list", { collection, filter, page: { limit: 1 } }).total;
const DEMO_START = "2026-10-27T08:00:00+01:00";
const read = (id) => udc("read", { collection: "appointments", id }).row;

if (STEP === "seed") {
  const demo = list("appointments", between("start", DEMO_START, DEMO_START))[0];
  if (!demo) throw new Error("no 08:00 appointment on the seed day");
  output.id = demo.__meta.id;
  output.title = demo.title;
  // Where the seed has it, for `restore`.
  output.seedStart = demo.start;
  output.seedEnd = demo.end;
  output.seedRoom = demo.room ?? "";
  output.room = demo.room === "B2" ? "C1" : "B2";
  const week = overlap(
    "start",
    "end",
    "2026-10-26T00:00:00.000+01:00",
    "2026-10-30T23:59:59.999+01:00",
  );
  output.weekCount = String(count("appointments", week));
  output.nextCount = String(
    count(
      "appointments",
      overlap("start", "end", "2026-11-02T00:00:00.000+01:00", "2026-11-06T23:59:59.999+01:00"),
    ),
  );
  output.beforeCount = String(
    count(
      "appointments",
      overlap("start", "end", "2026-10-19T00:00:00.000+02:00", "2026-10-23T23:59:59.999+02:00"),
    ),
  );
  output.anaCount = String(
    count("appointments", { and: [{ field: "doctor", op: "in", value: ["Ana Vuković"] }, week] }),
  );
  output.nyCount = String(
    count(
      "appointments",
      overlap("start", "end", "2026-10-26T00:00:00.000-04:00", "2026-10-30T23:59:59.999-04:00"),
    ),
  );
  // The tickets calendar: the second board's week (Mon 26 – Sun 1 Nov), coloured by priority.
  const boards = udc("list", {
    collection: "boards",
    sort: [{ field: "order" }],
    page: { limit: 50 },
  }).rows;
  const board = boards[1];
  output.boardId = board.__meta.id;
  output.boardName = board.name;
  const tickets = udc("list", {
    collection: "tickets",
    filter: {
      and: [
        { field: "board_id", op: "eq", value: board.__meta.id },
        overlap(
          "starts_at",
          "ends_at",
          "2026-10-26T00:00:00.000+01:00",
          "2026-11-01T23:59:59.999+01:00",
        ),
      ],
    },
    page: { limit: 200 },
  }).rows;
  if (tickets.length === 0) throw new Error("no scheduled tickets on the second board that week");
  output.ticketCount = String(tickets.length);
  const priorities = {};
  for (const t of tickets) priorities[t.priority ?? ""] = true;
  output.ticketColours = String(Object.keys(priorities).length);
}

if (STEP === "check") {
  // The screen draws a drop before the server has it (optimistic): read again until it is there,
  // ten seconds at most (60 reads back to back were under a second, shorter than a resize's write
  // takes to land after a move on the software-GPU emulator).
  let row = read(ID);
  const until = Date.now() + 10000;
  while ((row.start !== START || row.end !== END) && Date.now() < until) row = read(ID);
  expect("start", row.start, START);
  expect("end", row.end, END);
  if (typeof ROOM !== "undefined" && ROOM) expect("room", row.room, ROOM);
}

if (STEP === "elsewhere") {
  const row = read(ID);
  udc("mutate", {
    collection: "appointments",
    op: "update",
    id: ID,
    row: { start: "2026-10-27T10:00:00+01:00", end: "2026-10-27T10:30:00+01:00" },
    expected_version: row.__meta.version,
  });
}

if (STEP === "restore") {
  // calendar.yaml's onFlowComplete: the demo row back where the seed had it (when the flow got as
  // far as the seed step at all), for the flows after it in the same run.
  const given = (v) => typeof v === "string" && v !== "" && v !== "undefined" && v !== "null";
  if (typeof ID !== "undefined" && given(ID) && given(START) && given(END)) {
    const room = typeof ROOM !== "undefined" && given(ROOM) ? ROOM : null;
    const row = read(ID);
    if (row.start !== START || row.end !== END || (row.room ?? null) !== room) {
      udc("mutate", {
        collection: "appointments",
        op: "update",
        id: ID,
        row: { start: START, end: END, room },
        expected_version: row.__meta.version,
      });
    }
  }
}

if (STEP === "gone") {
  const res = http.post(`${BACKEND_URL}/udc/read`, {
    headers: H,
    body: JSON.stringify({ collection: "appointments", id: ID }),
  });
  if (json(res.body).kind.endsWith(".ok")) throw new Error(`${ID} still exists`);
}
