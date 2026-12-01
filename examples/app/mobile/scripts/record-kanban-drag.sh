#!/usr/bin/env bash
# A real long-press drag on the emulator, recorded; e2e/recording/kanban-drag.yaml is the stage.
# Waits for the stage's signal (a GET on 127.0.0.1:5199 once the board is on screen), then lifts
# the first Backlog card, holds it at the right edge until the board has turned to In progress and
# drops it at its top, while `screenrecord` films it. Maestro cannot hold a long-press and drag, and
# `input motionevent` starts a process per event (too slow for a finger), so scripts/drag-touch.sh
# writes raw touch events on the device (`sendevent`: needs `adb root`, a userdebug image).
# The card's place is the Pixel 7 AVD's (1080 × 2400): CARD_X / CARD_Y move it; TOUCH names the
# touchscreen (`adb shell getevent -lp`). Usage: record-kanban-drag.sh <out.mp4>
set -euo pipefail
source ~/Android/env.sh >/dev/null 2>&1 || true
S=${SERIAL:-emulator-5560}
OUT=$1
CX=${CARD_X:-480}
CY=${CARD_Y:-1215}
TOUCH=${TOUCH:-/dev/input/event2}
adb -s "$S" root >/dev/null
adb -s "$S" wait-for-device
adb -s "$S" push "$(dirname "$0")/drag-touch.sh" /data/local/tmp/drag-touch.sh >/dev/null
python3 -c '
import http.server
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", 5199), H).handle_request()
'
echo "stage ready"
sleep 2
SIZE=$(adb -s "$S" shell wm size | grep -o '[0-9]\+x[0-9]\+' | tail -1)
W=${SIZE%x*}
HGT=${SIZE#*x}
EDGE=$(( W - 25 ))
adb -s "$S" shell rm -f /sdcard/kanban-drag.mp4
adb -s "$S" shell screenrecord --bit-rate 8000000 --time-limit 40 /sdcard/kanban-drag.mp4 &
REC=$!
sleep 2
adb -s "$S" shell sh /data/local/tmp/drag-touch.sh "$TOUCH" "$W" "$HGT" "$CX" "$CY" "$EDGE" $(( W / 2 ))
sleep 4
adb -s "$S" shell pkill -INT screenrecord || true
wait "$REC" || true
sleep 1
adb -s "$S" pull /sdcard/kanban-drag.mp4 "$OUT"
echo "recorded $OUT"
