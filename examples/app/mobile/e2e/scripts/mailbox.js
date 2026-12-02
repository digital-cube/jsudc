// What the Mail tab's flows (mailbox*.yaml) ask of the backend, as mail.cy.ts, mail-050.cy.ts and
// mail-051.cy.ts ask /udc/list, /udc/read and the host actions. STEP picks the question; a failed
// check throws, which fails the flow. Every subject it outputs is escaped for a `text:` regex. Runs in Maestro's JS (BACKEND_URL from the run). USER is
// the demo user (default ana; "none" sends no user).
//   folders         ana's folder ids by role, and the newest subject of Sent, Projects, Archive
//   unread-second   the second-newest unread message of the Inbox: ID, SUBJECT
//   seen            the message ID has seen SEEN ("true" / "false")
//   inbox-at        the Inbox's messages at AT (comma-separated positions, newest first): S1…, ID1…
//   in-folder       the messages IDS (comma-separated) are in the folder NAME
//   archive-unread  every message of the Archive is unread, at least MIN of them
//   simulate        mail.simulate_incoming as USER: SUBJECT
//   newest          the newest message of the Inbox: NEWEST
//   search          the source's answer to `search: "invoices"` in the Inbox, first: SEARCHFIRST
//   newsletters     the Newsletters' newest and oldest subjects: FIRST, LAST
//   signed-out      a mailbox list without a user is forbidden, reason unauthenticated
const who = typeof USER === "string" && USER ? USER : "ana";
const H =
  who === "none"
    ? { "content-type": "application/json" }
    : { "content-type": "application/json", "x-demo-user": who };
function call(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  return json(res.body);
}
function udc(action, body) {
  const out = call(action, body);
  if (!out.kind.endsWith(".ok")) throw new Error(`${action}: ${JSON.stringify(out)}`);
  return out.payload;
}
function expect(what, got, want) {
  if (got !== want) throw new Error(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
}
/** A subject as a Maestro `text:` matches it: a regular expression, so its own characters escaped. */
const re = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NEWEST = [{ field: "received_at", dir: "desc" }];
const inFolder = (name) => ({ field: "folder_name", op: "eq", value: name });
function list(filter, limit, extra) {
  const body = { collection: "mail_messages", filter, sort: NEWEST, page: { limit } };
  if (extra) for (const k of Object.keys(extra)) body[k] = extra[k];
  return udc("list", body).rows;
}
/** Every message of a folder (the source has no total: pages until the last). */
function all(name) {
  const rows = [];
  let cursor = null;
  for (let i = 0; i < 40; i++) {
    const page = udc("list", {
      collection: "mail_messages",
      filter: inFolder(name),
      page: cursor ? { limit: 200, cursor } : { limit: 200 },
    });
    for (const r of page.rows) rows.push(r);
    cursor = page.next_cursor;
    if (!cursor) break;
  }
  return rows;
}

if (STEP === "folders") {
  const folders = udc("list", { collection: "mail_folders", page: { limit: 50 } }).rows;
  for (const f of folders) output[`${f.role}Id`] = f.__meta.id;
  output.sentFirst = re(list(inFolder("Sent"), 1)[0].subject);
  output.customFirst = re(list(inFolder("Projects"), 1)[0].subject);
  output.archiveFirst = re(list(inFolder("Archive"), 1)[0].subject);
} else if (STEP === "unread-second") {
  const rows = list({ and: [inFolder("Inbox"), { field: "seen", op: "eq", value: false }] }, 2);
  output.id = rows[1].__meta.id;
  output.subject = re(rows[1].subject);
} else if (STEP === "seen") {
  expect("seen", udc("read", { collection: "mail_messages", id: ID }).row.seen, SEEN === "true");
} else if (STEP === "inbox-at") {
  const rows = list(inFolder("Inbox"), 10);
  AT.split(",").forEach((at, i) => {
    output[`s${i + 1}`] = re(rows[Number(at)].subject);
    output[`id${i + 1}`] = rows[Number(at)].__meta.id;
  });
} else if (STEP === "in-folder") {
  for (const id of IDS.split(",")) {
    expect(
      `folder of ${id}`,
      udc("read", { collection: "mail_messages", id }).row.folder_name,
      NAME,
    );
  }
} else if (STEP === "archive-unread") {
  const rows = all("Archive");
  if (rows.length < Number(MIN)) throw new Error(`Archive: ${rows.length} messages`);
  for (const r of rows) expect(`seen of ${r.subject}`, r.seen, false);
} else if (STEP === "simulate") {
  output.subject = re(udc("mail.simulate_incoming", {}).subject);
} else if (STEP === "newest") {
  output.newest = re(list(inFolder("Inbox"), 1)[0].subject);
} else if (STEP === "search") {
  // The source orders by rank: no sort with a search.
  const rows = udc("list", {
    collection: "mail_messages",
    filter: inFolder("Inbox"),
    search: "invoices",
    page: { limit: 50 },
  }).rows;
  if (rows.length === 0) throw new Error("no message matches invoices");
  output.searchFirst = re(rows[0].subject);
} else if (STEP === "newsletters") {
  output.first = re(list(inFolder("Newsletters"), 1)[0].subject);
  output.last = udc("list", {
    collection: "mail_messages",
    filter: inFolder("Newsletters"),
    sort: [{ field: "received_at", dir: "asc" }],
    page: { limit: 1 },
  }).rows[0].subject;
  output.last = re(output.last);
} else if (STEP === "signed-out") {
  const out = call("list", { collection: "mail_messages", page: { limit: 1 } });
  expect("kind", out.kind, "udc.list.err");
  expect("code", out.payload.code, "forbidden");
  expect("reason", out.payload.details && out.payload.details.reason, "unauthenticated");
} else {
  throw new Error(`unknown STEP ${STEP}`);
}
