// What row-actions.yaml and mail.yaml ask of the backend, as row-icons.cy.ts and mail-050.cy.ts
// ask /udc/list, /udc/read and /udc/mutate_many. STEP picks the question; a failed check throws,
// which fails the flow. Runs in Maestro's JS (BACKEND_URL from the run), as the demo user ana.
//   company-first   the first active company (by the view's sort): ID, PIB, NAME
//   company-active  the company ID has active ACTIVE ("true" / "false")
//   mail-first      the newest message of ana's Inbox, made unread: ID, SUBJECT
//   mail-seen       the message ID has seen SEEN ("true" / "false")
//   mail-exists     the message ID is still there (a declined delete)
//   archive-unread  every message of ana's Archive made unread; COUNT, ARCHIVEFIRST (newest)
//   archive-read    every message of ana's Archive is read, and more than one page of them
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  const out = json(res.body);
  if (!out.kind.endsWith(".ok")) throw new Error(`${action}: ${res.body}`);
  return out.payload;
}
const read = (collection, id) => udc("read", { collection, id }).row;
function expect(what, got, want) {
  if (got !== want) throw new Error(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
}
const folder = (name) => ({ field: "folder_name", op: "eq", value: name });
/** Every message of a folder (the source has no total: pages until the last). */
function all(name) {
  const rows = [];
  let cursor = null;
  for (let i = 0; i < 20; i++) {
    const page = udc("list", {
      collection: "mail_messages",
      filter: folder(name),
      page: cursor ? { limit: 200, cursor } : { limit: 200 },
    });
    for (const r of page.rows) rows.push(r);
    cursor = page.next_cursor;
    if (!cursor) break;
  }
  return rows;
}

if (STEP === "company-first") {
  const sort = udc("describe", { collection: "companies" }).view.default_sort;
  const c = udc("list", {
    collection: "companies",
    filter: { field: "active", op: "eq", value: true },
    ...(sort ? { sort } : {}),
    page: { limit: 1 },
  }).rows[0];
  output.id = c.__meta.id;
  output.pib = c.pib;
  output.name = c.name;
} else if (STEP === "company-active") {
  expect("active", read("companies", ID).active, ACTIVE === "true");
} else if (STEP === "mail-first") {
  const m = udc("list", {
    collection: "mail_messages",
    filter: folder("Inbox"),
    sort: [{ field: "received_at", dir: "desc" }],
    page: { limit: 1 },
  }).rows[0];
  if (m.seen) {
    udc("mutate_many", {
      collection: "mail_messages",
      op: "update",
      ids: [m.__meta.id],
      row: { seen: false },
    });
  }
  output.id = m.__meta.id;
  output.subject = m.subject;
} else if (STEP === "mail-seen") {
  expect("seen", read("mail_messages", ID).seen, SEEN === "true");
} else if (STEP === "mail-exists") {
  expect("id", read("mail_messages", ID).__meta.id, ID);
} else if (STEP === "archive-unread") {
  udc("mutate_many", {
    collection: "mail_messages",
    op: "update",
    filter: folder("Archive"),
    row: { seen: false },
  });
  output.count = String(all("Archive").length);
  // The newest of them: the first card once the Archive's list is drawn.
  output.archiveFirst = udc("list", {
    collection: "mail_messages",
    filter: folder("Archive"),
    sort: [{ field: "received_at", dir: "desc" }],
    page: { limit: 1 },
  }).rows[0].subject;
} else if (STEP === "archive-read") {
  const rows = all("Archive");
  // More than the first page of 50: the action went by the filter, not by the loaded ids.
  if (rows.length <= 50) throw new Error(`the Archive has ${rows.length} messages, not > 50`);
  const unread = rows.filter((r) => r.seen !== true).length;
  expect("unread in the Archive", unread, 0);
} else {
  throw new Error(`unknown STEP ${STEP}`);
}
