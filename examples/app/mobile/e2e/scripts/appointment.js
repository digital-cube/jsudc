// The first appointment of the table (the view's default sort, as the app asks for it) and its
// start as the table shows it (en, medium date, short time) in UTC and in Asia/Tokyo (UTC+9 all
// year): `output.utc` and `output.tokyo` are patterns of the time part ("10:30.AM": the space
// before AM/PM may be a narrow no-break space). Runs in Maestro's JS.
const H = { "content-type": "application/json", "x-demo-user": "ana" };
function udc(action, body) {
  const res = http.post(`${BACKEND_URL}/udc/${action}`, { headers: H, body: JSON.stringify(body) });
  return json(res.body).payload;
}
const describe = udc("describe", { collection: "appointments" });
const sort = describe.view.default_sort;
const row = udc("list", {
  collection: "appointments",
  ...(sort ? { sort } : {}),
  page: { limit: 1 },
}).rows[0];
const at = Date.parse(row.start);
function clock(ms) {
  const d = new Date(ms);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${m}.${h < 12 ? "AM" : "PM"}`;
}
output.title = row.title;
output.utc = clock(at);
output.tokyo = clock(at + 9 * 3600 * 1000);
