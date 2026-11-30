// The server's total for COLLECTION under FILTER (JSON), as `cy.udc("list")` answers it on the web:
// what a flow's "Showing N of M" must say. Runs in Maestro's JS (BACKEND_URL from the run).
const filter = FILTER ? JSON.parse(FILTER) : undefined;
const res = http.post(`${BACKEND_URL}/udc/list`, {
  headers: { "content-type": "application/json", "x-demo-user": "ana" },
  body: JSON.stringify({ collection: COLLECTION, filter, page: { limit: 1 } }),
});
const total = json(res.body).payload.total;
output.total = total;
output.shown = Math.min(total, 50);
