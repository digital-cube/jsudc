#!/usr/bin/env bash
# A poll moving the aeroplanes, recorded; e2e/recording/flights-poll.yaml is the stage (flights on
# the map, the first recording drawn). Waits for the stage's signal (a GET on 127.0.0.1:5199), then
# records the screen until the page's next poll has drawn the second recording (it comes within
# 30 s; 45 s are recorded) and pulls the film.
# Usage: record-flights-poll.sh <out.mp4>
set -euo pipefail
source ~/Android/env.sh >/dev/null 2>&1 || true
S=${SERIAL:-emulator-5560}
OUT=$1
SECONDS_RECORDED=${SECONDS_RECORDED:-45}
python3 -c '
import http.server
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", 5199), H).handle_request()
'
echo "stage ready"
adb -s "$S" shell rm -f /sdcard/flights-poll.mp4
adb -s "$S" shell screenrecord --bit-rate 6000000 --time-limit "$SECONDS_RECORDED" \
  /sdcard/flights-poll.mp4
sleep 1
adb -s "$S" pull /sdcard/flights-poll.mp4 "$OUT"
echo "recorded $OUT"
