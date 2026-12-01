# A finger on the device (adb shell sh): pressed at x, y0, held HOLD tenths of a second (a
# long-press: a few pixels of tremor, as a finger has), carried straight down or up to y1, rested
# and let go. Raw touch events (`sendevent`), smooth enough for React Native's responder system.
# Used by scripts/record-calendar-drag.sh. Args: <touch device> <width px> <height px> <x> <y0>
# <y1> <hold tenths>
DEV=$1; W=$2; H=$3; X=$4; Y0=$5; Y1=$6; HOLD=$7
sx() { echo $(( $1 * 32767 / W )); }
sy() { echo $(( $1 * 32767 / H )); }
XX=$(sx "$X")
at() { sendevent "$DEV" 3 53 "$XX"; sendevent "$DEV" 3 54 "$(sy "$1")"; sendevent "$DEV" 0 0 0; }
sendevent "$DEV" 3 47 0; sendevent "$DEV" 3 57 9
at "$Y0"
sendevent "$DEV" 3 58 60; sendevent "$DEV" 1 330 1; sendevent "$DEV" 0 0 0
i=0; while [ $i -lt "$HOLD" ]; do at $(( Y0 + (i % 2) )); sleep 0.1; i=$((i+1)); done
STEP=6; [ "$Y1" -lt "$Y0" ] && STEP=-6
y=$Y0
while [ $(( (Y1 - y) * STEP )) -gt 0 ]; do at $y; sleep 0.02; y=$((y+STEP)); done
i=0; while [ $i -lt 8 ]; do at "$Y1"; sleep 0.05; i=$((i+1)); done
sendevent "$DEV" 3 57 4294967295; sendevent "$DEV" 1 330 0; sendevent "$DEV" 0 0 0
