#!/usr/bin/env bash
# Two real long-press drags on the org tree, recorded; e2e/recording/tree-drag.yaml is the stage
# (org with Inženjering open). Waits for the stage's signal (a GET on 127.0.0.1:5199), then, under
# `screenrecord`: Platforma (Inženjering's first team) is lifted and dropped onto Prodaja's line, so
# it becomes Prodaja's last team; then Infrastruktura is lifted and let go in the gap above Mobilne
# aplikacije (the top strip of its line), so it becomes Inženjering's first team. Raw touch
# events (scripts/press-drag-touch.sh, `sendevent` after `adb root`), since Maestro cannot hold a
# long-press and drag.
# The lines' places are the Pixel 7 AVD's (1080 × 2400) as the tree-org flow's screenshot shows
# them: ENG_Y is the middle of Inženjering's line, ROW its height in px; its four teams follow,
# then Prodaja. X is where the finger presses (on the label). TOUCH names the touchscreen.
# Usage: record-tree-drag.sh <out.mp4>
set -euo pipefail
source ~/Android/env.sh >/dev/null 2>&1 || true
S=${SERIAL:-emulator-5560}
OUT=$1
X=${X:-560}
ENG_Y=${ENG_Y:?the middle of the Inženjering line, px}
ROW=${ROW:-126}
TOUCH=${TOUCH:-/dev/input/event2}
TEAM_Y=$(( ENG_Y + ROW ))
SALES_Y=$(( ENG_Y + 5 * ROW ))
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
sleep 4
SIZE=$(adb -s "$S" shell wm size | grep -o '[0-9]\+x[0-9]\+' | tail -1)
W=${SIZE%x*}
HGT=${SIZE#*x}
adb -s "$S" shell rm -f /sdcard/tree-drag.mp4
adb -s "$S" shell screenrecord --bit-rate 8000000 --time-limit 40 /sdcard/tree-drag.mp4 &
REC=$!
sleep 2
# 1. Onto a node: Platforma (Inženjering's first team) down onto Prodaja's line.
adb -s "$S" shell sh /data/local/tmp/press-drag-touch.sh "$TOUCH" "$W" "$HGT" "$X" \
  "$TEAM_Y" "$SALES_Y" 12
sleep 4
# 2. Into the gap: Infrastruktura (now Inženjering's third team) up to the top strip of Mobilne
# aplikacije's line (now its first), so it becomes the first team. Prodaja opened under the drop
# point, which moves nothing above it.
adb -s "$S" shell sh /data/local/tmp/press-drag-touch.sh "$TOUCH" "$W" "$HGT" "$X" \
  $(( ENG_Y + 3 * ROW )) $(( ENG_Y + ROW / 2 + 10 )) 12
sleep 5
adb -s "$S" shell pkill -INT screenrecord || true
wait "$REC" || true
sleep 1
adb -s "$S" pull /sdcard/tree-drag.mp4 "$OUT"
echo "recorded $OUT"
