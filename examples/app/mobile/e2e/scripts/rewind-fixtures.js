// Starts COLLECTION's recorded upstream answers over (the backend's e2e hook, only under
// UDC_HTTP_FIXTURES): its next upstream call reads <collection>.1.json again, with no cache and no
// history, as on a fresh backend. A refusal throws, which fails the flow. Runs in Maestro's JS
// (BACKEND_URL from the run).
const res = http.post(`${BACKEND_URL}/e2e/http-fixtures/${COLLECTION}/rewind`, {
  headers: { "content-type": "application/json" },
  body: "{}",
});
if (res.status !== 200) {
  throw new Error(`rewind ${COLLECTION}: HTTP ${res.status} ${res.body}`);
}
