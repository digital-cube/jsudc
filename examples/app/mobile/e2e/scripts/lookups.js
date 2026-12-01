// What lookups.yaml must see, asked of the backend as lookups.cy.ts asks it: a ticket on the
// table's first rows with at least two assignees, its board (id, name) and its first two people;
// the boards sorted by name (the first one's id, name and ticket count); a person to search for.
// Runs in Maestro's JS (BACKEND_URL from the run).
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  return json(res.body).payload;
}

// The table's order: the view sets no sort, so the server's.
const rows = udc("list", { collection: "tickets", page: { limit: 8 } }).rows;
const ticket = rows.find((r) => r.assignees.length > 1);
const board = udc("read", { collection: "boards", id: ticket.board_id }).row;
const people = udc("list", {
  collection: "org",
  filter: { field: "id", op: "in", value: ticket.assignees },
  page: { limit: 10 },
}).rows;
const name = (id) => people.find((p) => p.__meta.id === id).name;
output.key = ticket.key;
output.boardId = board.__meta.id;
output.boardName = board.name;
output.person1 = name(ticket.assignees[0]);
output.person2 = name(ticket.assignees[1]);

// The board chip: the boards by name; the first one's tickets.
const boards = udc("list", { collection: "boards", sort: [{ field: "name" }] }).rows;
output.firstBoardId = boards[0].__meta.id;
output.firstBoardName = boards[0].name;
output.lastBoardName = boards[boards.length - 1].name;
const byBoard = udc("list", {
  collection: "tickets",
  filter: { field: "board_id", op: "in", value: [boards[0].__meta.id] },
  page: { limit: 1 },
}).total;
output.boardTotal = byBoard;
output.boardShown = Math.min(byBoard, 50);

// The assignee chip: the person of the ticket, searched by name (org has more than 50 rows).
const org = udc("list", { collection: "org", page: { limit: 1 } }).total;
if (org <= 50) throw new Error(`org has ${org} rows: the chip would not search`);
const searched = ticket.assignees[0];
output.personId = searched;
const byPerson = udc("list", {
  collection: "tickets",
  filter: { field: "assignees", op: "in", value: [searched] },
  page: { limit: 1 },
}).total;
output.personTotal = byPerson;
output.personShown = Math.min(byPerson, 50);

// The drill-down: the first board as the boards view lists it, and its tickets.
const first = udc("list", { collection: "boards", page: { limit: 1 } }).rows[0];
output.drillBoardName = first.name;
const drill = udc("list", {
  collection: "tickets",
  filter: { field: "board_id", op: "eq", value: first.__meta.id },
  page: { limit: 1 },
}).total;
output.drillTotal = drill;
output.drillShown = Math.min(drill, 50);

// The assignees edit (lookups.cy "edits the assignees with the combobox"): a person who is not yet
// on the ticket, by name; the ticket's id and assignees before, for check-assignees.js.
const persons = udc("list", {
  collection: "org",
  filter: { field: "kind", op: "eq", value: "person" },
  sort: [{ field: "name" }],
  page: { limit: 100 },
}).rows;
const extra = persons.find((p) => !ticket.assignees.includes(p.__meta.id));
output.ticketId = ticket.__meta.id;
output.before = JSON.stringify(ticket.assignees);
output.extraId = extra.__meta.id;
output.extraName = extra.name;
