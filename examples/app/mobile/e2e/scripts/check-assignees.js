// The ticket TICKET has the assignees BEFORE (JSON) and EXTRA appended, as ids: what the picker
// saved (lookups.cy "the ids are saved"). Runs in Maestro's JS; a mismatch throws.
const H = { "content-type": "application/json", "x-demo-user": "ana" };
const res = http.post(`${BACKEND_URL}/udc/read`, {
  headers: H,
  body: JSON.stringify({ collection: "tickets", id: TICKET }),
});
const got = JSON.stringify(json(res.body).payload.row.assignees);
const want = JSON.stringify(JSON.parse(BEFORE).concat([EXTRA]));
if (got !== want) throw new Error(`assignees ${got}, not ${want}`);
