#!/usr/bin/env bash
# A real move and a real resize on the calendar's time grid, recorded; e2e/recording/calendar-drag.yaml
# is the stage (the demo appointment at 08:00 on the day view of 2026-10-27, Belgrade). Waits for
# the stage's signal (a GET on 127.0.0.1:5199), then, under `screenrecord`: a long-press lifts the
# event and carries it an hour down (09:00–09:30); the lifted event stays selected, and its bottom
# handle is dragged half an hour down (09:00–10:00). Raw touch events (scripts/press-drag-touch.sh,
# `sendevent` after `adb root`), since Maestro cannot hold a long-press and drag.
# The event's place is the Pixel 7 AVD's (1080 × 2400) at hour_height_px 64 (168 px an hour), the
# grid opened at 07:30 (`scroll_to_hour`): EVENT_X, EVENT_TOP (its top, 08:00) and HOUR_PX move it;
# at 09:00 the event joins a cluster of three lanes and takes the right one, where RESIZE_X finds
# its handle. TOUCH names the touchscreen.
# Usage: record-calendar-drag.sh <out.mp4>
set -euo pipefail
source ~/Android/env.sh >/dev/null 2>&1 || true
S=${SERIAL:-emulator-5560}
OUT=$1
EX=${EVENT_X:-600}
TOP0=${EVENT_TOP:-1440}
# Pressed in its upper half.
EY=$(( TOP0 + 30 ))
HOUR=${HOUR_PX:-168}
RX=${RESIZE_X:-920}
TOUCH=${TOUCH:-/dev/input/event2}
adb -s "$S" root >/dev/null
adb -s "$S" wait-for-device
adb -s "$S" push "$(dirname "$0")/press-drag-touch.sh" /data/local/tmp/press-drag-touch.sh >/dev/null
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
adb -s "$S" shell rm -f /sdcard/calendar-drag.mp4
adb -s "$S" shell screenrecord --bit-rate 8000000 --time-limit 40 /sdcard/calendar-drag.mp4 &
REC=$!
sleep 2
# The move: a long-press (0.8 s), an hour down.
adb -s "$S" shell sh /data/local/tmp/press-drag-touch.sh "$TOUCH" "$W" "$HGT" "$EX" "$EY" $(( EY + HOUR )) 8
sleep 3
# The resize: the bottom handle of the event, now 09:00–09:30 (its bottom edge half an hour under
# its top), half an hour down; a handle takes the finger at once.
BOTTOM=$(( TOP0 + HOUR + HOUR / 2 ))
adb -s "$S" shell sh /data/local/tmp/press-drag-touch.sh "$TOUCH" "$W" "$HGT" "$RX" "$BOTTOM" $(( BOTTOM + HOUR / 2 )) 1
sleep 4
adb -s "$S" shell pkill -INT screenrecord || true
wait "$REC" || true
sleep 1
adb -s "$S" pull /sdcard/calendar-drag.mp4 "$OUT"
echo "recorded $OUT"
