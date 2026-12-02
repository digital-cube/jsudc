// What tree-comments.yaml and tree-org.yaml ask of the backend, as tree.cy.ts asks /udc/list and
// /udc/read. STEP picks the question; a failed check throws, which fails the flow. Runs in Maestro's
// JS (BACKEND_URL from the run).
//   comments        the thread: its size, its roots, the open nodes (default_depth 99), a reply's
//                   parent (the first comment at depth 1)
//   comments-search for TERM: the matches marked, the lines left and the open ones (the tree's
//                   searchExpansion with collapse_others)
//   check-reply     the comment with body TEXT is under PARENT at depth 2, by "You" (YO)
//   org             the company, its departments, Inženjering, Prodaja and their teams, the total
//   check-rename    node ID is named NAME at version 2
//   check-move      team ID is under SALES at depth 2 with the right ancestors; ENG and SALES count
//                   their children again; its people moved with it
//   check-unmoved   node ID is still under PARENT at version 1 (no request reached the server)
//   leads           the people whose name or title contains "vođa"
//   check-drag      (the recording) Infrastruktura is Inženjering's first team, Platforma
//                   Prodaja's last
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  const out = json(res.body);
  if (!out.kind.endsWith(".ok")) throw new Error(`${action}: ${res.body}`);
  return out.payload;
}
function expect(what, got, want) {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) throw new Error(`${what}: ${g}, not ${w}`);
}
const all = (collection) => udc("list", { collection, page: { limit: 500 } }).rows;
const read = (collection, id) => udc("read", { collection, id }).row;
const eq = (field, value) => ({ field, op: "eq", value });

function occurrences(text, needle) {
  const hay = String(text ?? "").toLowerCase();
  let n = 0;
  for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + needle.length)) n++;
  return n;
}

if (STEP === "comments") {
  const seed = all("comments");
  const parents = new Set(seed.map((r) => r.parent_id).filter(Boolean));
  output.total = String(seed.length);
  output.roots = String(seed.filter((r) => r.parent_id == null).length);
  output.open = String(parents.size);
  const parent = seed.find((r) => r.depth === 1);
  output.parentId = parent.__meta.id;
  // Its row's name on iOS (the label is the body), as a pattern: the body read literally.
  output.parentBody = String(parent.body).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
} else if (STEP === "comments-search") {
  const seed = all("comments");
  const byId = {};
  for (const r of seed) byId[r.__meta.id] = r;
  const needle = TERM.toLowerCase();
  const matches = seed.filter(
    (r) => occurrences(r.body, needle) > 0 || occurrences(r.author, needle) > 0,
  );
  const open = {};
  for (const m of matches) {
    for (let p = m.parent_id; p && byId[p]; p = byId[p].parent_id) open[p] = true;
  }
  // A line is drawn when every ancestor is open: the roots, and under them only the open branches.
  let shown = 0;
  let marks = 0;
  for (const r of seed) {
    let visible = true;
    for (let p = r.parent_id; p && byId[p]; p = byId[p].parent_id) {
      if (!open[p]) visible = false;
    }
    if (!visible) continue;
    shown++;
    marks += occurrences(r.body, needle);
  }
  output.shown = String(shown);
  output.searchOpen = String(Object.keys(open).length);
  output.marks = String(marks);
  output.firstMatch = matches[0].__meta.id;
} else if (STEP === "check-reply") {
  const found = udc("list", { collection: "comments", filter: eq("body", TEXT) }).rows;
  expect("replies with that text", found.length, 1);
  const row = read("comments", found[0].__meta.id);
  expect("parent_id", row.parent_id, PARENT);
  expect("depth", row.depth, 2);
  expect("author", row.author, "You");
  expect("author_initials", row.author_initials, "YO");
} else if (STEP === "org") {
  const seed = all("org");
  const company = seed.find((r) => r.kind === "company");
  const named = (name) => {
    const r = seed.find((x) => x.name === name);
    if (!r) throw new Error(`no ${name}`);
    return r;
  };
  const departments = seed.filter((r) => r.parent_id === company.__meta.id);
  const eng = named("Inženjering");
  const sales = named("Prodaja");
  output.total = String(seed.length);
  output.departments = String(departments.length);
  output.firstLines = String(1 + departments.length);
  output.companyId = company.__meta.id;
  // iOS reports a node's parts beside its row, not under it: the flows find them by the names.
  output.companyName = company.name;
  output.engId = eng.__meta.id;
  output.engCount = String(eng.children_count);
  output.salesId = sales.__meta.id;
  output.teamId = named("Platforma").__meta.id;
  output.dataId = named("Podaci").__meta.id;
  output.mobileId = named("Mobilne aplikacije").__meta.id;
  output.infraId = named("Infrastruktura").__meta.id;
  output.engTeams = String(seed.filter((r) => r.parent_id === eng.__meta.id).length);
} else if (STEP === "check-rename") {
  const row = read("org", ID);
  expect("name", row.name, NAME);
  expect("version", row.__meta.version, 2);
} else if (STEP === "check-move") {
  const team = read("org", ID);
  expect("parent_id", team.parent_id, SALES);
  expect("depth", team.depth, 2);
  expect("ancestor_ids", team.ancestor_ids, [COMPANY, SALES]);
  expect("Inženjering's children", read("org", ENG).children_count, Number(ENG_COUNT) - 1);
  expect("Prodaja's children", read("org", SALES).children_count, Number(SALES_COUNT) + 1);
  const people = udc("list", { collection: "org", filter: eq("parent_id", ID) }).rows;
  for (const p of people) expect(`${p.name}'s ancestors`, p.ancestor_ids, [COMPANY, SALES, ID]);
} else if (STEP === "sales") {
  output.salesCount = String(read("org", SALES).children_count);
} else if (STEP === "check-unmoved") {
  const row = read("org", ID);
  expect("parent_id", row.parent_id, PARENT);
  expect("version", row.__meta.version, 1);
} else if (STEP === "leads") {
  const leads = all("org").filter(
    (r) => r.kind === "person" && `${r.name} ${r.title}`.toLowerCase().includes("vođa"),
  );
  output.leads = String(leads.length);
  output.firstLead = leads[0].__meta.id;
  output.firstLeadName = leads[0].name;
} else if (STEP === "check-drag") {
  const under = (parent) =>
    udc("list", {
      collection: "org",
      filter: eq("parent_id", parent),
      sort: [{ field: "order" }],
      page: { limit: 100 },
    }).rows.filter((r) => r.kind === "team");
  expect("Inženjering's first team", under(ENG)[0].name, "Infrastruktura");
  const sales = under(SALES);
  expect("Prodaja's last team", sales[sales.length - 1].__meta.id, TEAM);
} else {
  throw new Error(`no step ${STEP}`);
}
