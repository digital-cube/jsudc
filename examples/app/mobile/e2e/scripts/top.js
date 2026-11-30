// The first row of COLLECTION sorted by FIELD descending, as table.cy.ts asks /udc/list for it:
// output.top is that row's FIELD as the table's number_format shows it (en-US grouping).
// Runs in Maestro's JS (BACKEND_URL from the run).
const res = http.post(`${BACKEND_URL}/udc/list`, {
  headers: { "content-type": "application/json", "x-demo-user": "ana" },
  body: JSON.stringify({
    collection: COLLECTION,
    sort: [{ field: FIELD, dir: "desc" }],
    page: { limit: 1 },
  }),
});
const top = Math.round(Number(json(res.body).payload.rows[0][FIELD]));
output.top = String(top).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
