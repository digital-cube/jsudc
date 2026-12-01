# The drag of scripts/record-kanban-drag.sh, pushed to the device and run there.
# Runs ON the device (adb shell sh): a finger's long-press drag as raw touch events, smooth enough
# for React Native's responder system (`input motionevent` starts a process per event, far too slow).
# Args: <touch device> <width px> <height px> <x0> <y> <edge x> <end x>
DEV=$1; W=$2; H=$3; X0=$4; Y=$5; EDGE=$6; END=$7
sx() { echo $(( $1 * 32767 / W )); }
sy() { echo $(( $1 * 32767 / H )); }
YY=$(sy "$Y")
move() { sendevent "$DEV" 3 53 "$(sx "$1")"; sendevent "$DEV" 3 54 "$YY"; sendevent "$DEV" 0 0 0; }
sendevent "$DEV" 3 47 0; sendevent "$DEV" 3 57 7
move "$X0"
sendevent "$DEV" 3 58 60; sendevent "$DEV" 1 330 1; sendevent "$DEV" 0 0 0
# Hold: a few pixels of tremor, as a finger has, until the card lifts.
i=0; while [ $i -lt 14 ]; do move $(( X0 + (i % 3) )); sleep 0.05; i=$((i+1)); done
sleep 0.3
# Carry it to the right edge and rest there: the board turns, one column, then another.
x=$X0; while [ $x -lt "$EDGE" ]; do move $x; x=$((x+18)); done
move "$EDGE"
i=0; while [ $i -lt 12 ]; do move $(( EDGE - (i % 2) )); sleep 0.05; i=$((i+1)); done
# Back into the column now under the finger, a moment over the slot, and let go.
x=$EDGE; while [ $x -gt "$END" ]; do move $x; x=$((x-18)); done
i=0; while [ $i -lt 12 ]; do move "$END"; sleep 0.05; i=$((i+1)); done
sendevent "$DEV" 3 57 4294967295; sendevent "$DEV" 1 330 0; sendevent "$DEV" 0 0 0
