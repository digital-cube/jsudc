#!/usr/bin/env bash
# The Android side of the mobile example, one subcommand per step, for this app's tickets and its
# e2e run (spec 2026-11-30 §10). Every subcommand is idempotent and ends on its own.
#
#   scripts/android.sh avd                 create the AVD `jsudc` (Pixel 7, API 35, 4 GB) if missing
#   scripts/android.sh boot                start it headless and wait for sys.boot_completed=1
#   scripts/android.sh stop                stop the emulator this script started
#   scripts/android.sh status              the device, its boot state, the app installed or not
#   scripts/android.sh build [debug|release]   the dev client APK (expo prebuild + Gradle)
#   scripts/android.sh install             install the APK built last
#   scripts/android.sh open [url]          start the app (optionally on a dev-client URL)
#   scripts/android.sh reverse <port>...   adb reverse tcp:<port> tcp:<port> for each port
#   scripts/android.sh screenshot <file>   a PNG of the screen
#
# Environment: JSUDC_AVD (default jsudc), JSUDC_EMULATOR_PORT (5560), JSUDC_AVD_IMAGE.
# The AVD `belville` belongs to another project: this script never touches it.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="$(cd "$HERE/.." && pwd)"
STATE="$APP/.emulator"
mkdir -p "$STATE"

# shellcheck disable=SC1091
[ -f "$HOME/Android/env.sh" ] && source "$HOME/Android/env.sh"
: "${ANDROID_HOME:?ANDROID_HOME is not set: source ~/Android/env.sh}"

AVD="${JSUDC_AVD:-jsudc}"
PORT="${JSUDC_EMULATOR_PORT:-5560}"
SERIAL="emulator-$PORT"
IMAGE="${JSUDC_AVD_IMAGE:-system-images;android-35;google_apis;x86_64}"
PACKAGE="dev.jsudc.mobile"
APK="$APP/android/app/build/outputs/apk/debug/app-debug.apk"

if [ "$AVD" = "belville" ]; then
  echo "android.sh: the AVD belville is another project's; pick another JSUDC_AVD" >&2
  exit 2
fi

log() { echo "[android] $*"; }
adb_() { adb -s "$SERIAL" "$@"; }

# /dev/kvm needs group kvm. Until the next login after `usermod -aG kvm`, `sg kvm` runs a
# command with it; once the session has the group, run the command as it is.
with_kvm() {
  if id -nG | tr ' ' '\n' | grep -qx kvm || [ -w /dev/kvm ]; then
    "$@"
  else
    sg kvm -c "$(printf '%q ' "$@")"
  fi
}

booted() {
  [ "$(adb_ shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]
}

cmd_avd() {
  if emulator -list-avds | grep -qx "$AVD"; then
    log "AVD $AVD exists"
    return
  fi
  if [ ! -d "$ANDROID_HOME/$(echo "$IMAGE" | tr ';' '/')" ]; then
    log "installing $IMAGE"
    yes | sdkmanager "$IMAGE" >/dev/null
  fi
  log "creating AVD $AVD (pixel_7, $IMAGE)"
  echo no | avdmanager create avd -n "$AVD" -k "$IMAGE" -d pixel_7 >/dev/null
  local ini="$HOME/.android/avd/$AVD.avd/config.ini"
  # 4 GB of RAM, a disk the dev client and its data fit on, no audio, a hardware keyboard.
  sed -i -e '/^hw.ramSize/d' -e '/^disk.dataPartition.size/d' -e '/^hw.keyboard/d' \
    -e '/^hw.audioInput/d' -e '/^hw.audioOutput/d' "$ini"
  cat >>"$ini" <<EOF
hw.ramSize=4096
disk.dataPartition.size=6G
hw.keyboard=yes
hw.audioInput=no
hw.audioOutput=no
EOF
  log "AVD $AVD created"
}

cmd_boot() {
  cmd_avd
  if adb devices | grep -q "^$SERIAL" && booted; then
    log "$SERIAL already booted"
    return
  fi
  log "booting $AVD headless on $SERIAL"
  # setsid: the emulator outlives this script; its pid is kept for `stop`.
  with_kvm setsid emulator -avd "$AVD" -port "$PORT" -no-window -gpu swiftshader_indirect \
    -no-audio -no-boot-anim -no-snapshot-save -camera-back none -camera-front none \
    >"$STATE/emulator.log" 2>&1 </dev/null &
  echo $! >"$STATE/emulator.pid"
  local deadline=$((SECONDS + ${JSUDC_BOOT_TIMEOUT:-300}))
  adb start-server >/dev/null 2>&1 || true
  until booted; do
    if [ $SECONDS -ge $deadline ]; then
      log "no boot within the timeout; the last lines of $STATE/emulator.log:"
      tail -20 "$STATE/emulator.log" >&2
      exit 1
    fi
    if ! pgrep -f -- "-avd $AVD -port $PORT" >/dev/null; then
      log "the emulator exited; the last lines of $STATE/emulator.log:"
      tail -20 "$STATE/emulator.log" >&2
      exit 1
    fi
    sleep 3
  done
  # Animations off: flows and screenshots do not wait for them.
  for k in window_animation_scale transition_animation_scale animator_duration_scale; do
    adb_ shell settings put global "$k" 0 || true
  done
  # No crash / "isn't responding" dialogs: on a software GPU System UI is slow to answer, and
  # its dialog would sit over the app under test.
  adb_ shell settings put global hide_error_dialogs 1 || true
  log "$SERIAL booted (sys.boot_completed=1)"
}

cmd_stop() {
  if adb devices | grep -q "^$SERIAL"; then
    adb_ emu kill >/dev/null 2>&1 || true
  fi
  local pid
  pid="$(cat "$STATE/emulator.pid" 2>/dev/null || true)"
  for _ in $(seq 1 20); do
    pgrep -f -- "-avd $AVD -port $PORT" >/dev/null || break
    sleep 1
  done
  pkill -f -- "-avd $AVD -port $PORT" 2>/dev/null || true
  [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
  rm -f "$STATE/emulator.pid"
  log "emulator $AVD stopped"
}

cmd_status() {
  adb devices -l
  if booted; then log "$SERIAL booted"; else log "$SERIAL not booted"; fi
  if adb_ shell pm list packages 2>/dev/null | grep -q "$PACKAGE"; then
    log "$PACKAGE installed"
  else
    log "$PACKAGE not installed"
  fi
}

cmd_build() {
  local variant="${1:-debug}"
  cd "$APP"
  # The native project is generated (app.json and the config plugins are the source).
  if [ ! -d android ] || [ "${JSUDC_PREBUILD:-}" = "clean" ]; then
    log "expo prebuild (android)"
    CI=1 npx expo prebuild --platform android --no-install ${JSUDC_PREBUILD:+--clean}
  fi
  log "gradle assemble ${variant}"
  cd android
  local task="assembleDebug"
  [ "$variant" = "release" ] && task="assembleRelease"
  ./gradlew "$task" -PreactNativeArchitectures=x86_64 --console=plain
  log "APK: $APK"
}

cmd_install() {
  [ -f "$APK" ] || { log "no APK at $APK: run \`android.sh build\` first"; exit 1; }
  log "installing $(basename "$APK") on $SERIAL"
  adb_ install -r -g "$APK"
}

cmd_open() {
  local url="${1:-}"
  if [ -n "$url" ]; then
    adb_ shell am start -a android.intent.action.VIEW -d "$url" "$PACKAGE" >/dev/null
  else
    adb_ shell monkey -p "$PACKAGE" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  fi
  log "opened $PACKAGE${url:+ on $url}"
}

cmd_reverse() {
  [ $# -gt 0 ] || { log "reverse: name at least one port"; exit 2; }
  for p in "$@"; do
    adb_ reverse "tcp:$p" "tcp:$p" >/dev/null
    log "adb reverse tcp:$p"
  done
}

cmd_screenshot() {
  local file="${1:?screenshot: name the PNG to write}"
  mkdir -p "$(dirname "$file")"
  adb_ exec-out screencap -p >"$file"
  log "screenshot $file"
}

sub="${1:-}"
shift || true
case "$sub" in
avd) cmd_avd ;;
boot) cmd_boot ;;
stop) cmd_stop ;;
status) cmd_status ;;
build) cmd_build "$@" ;;
install) cmd_install ;;
open) cmd_open "$@" ;;
reverse) cmd_reverse "$@" ;;
screenshot) cmd_screenshot "$@" ;;
*)
  sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
  ;;
esac
