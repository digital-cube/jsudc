// The first collection the server lists (not the menu): where `/` leads, as on the web.
const res = http.post(`${BACKEND_URL}/udc/collections`, {
  headers: { "content-type": "application/json", "x-demo-user": "ana" },
  body: "{}",
});
const names = json(res.body).payload.collections.map((c) => c.name);
output.first = names.filter((n) => n !== "menu")[0];
