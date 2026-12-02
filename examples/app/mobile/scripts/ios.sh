#!/usr/bin/env bash
# The iOS side of the mobile example on a Mac, one subcommand per step, for the e2e run
# (scripts/e2e.mjs with E2E_PLATFORM=ios) and by hand: android.sh's counterpart on the simulator.
# Every subcommand is idempotent and ends on its own.
#
#   scripts/ios.sh udid                  the simulator's UDID (created when missing)
#   scripts/ios.sh boot                  boot it headless and wait until it has booted
#   scripts/ios.sh stop                  shut it down
#   scripts/ios.sh status                the device, its state, the app installed or not
#   scripts/ios.sh build                 the dev client .app (expo prebuild + xcodebuild, Debug)
#   scripts/ios.sh install               install the .app built last
#   scripts/ios.sh open [url]            start the app (optionally on a dev-client URL)
#   scripts/ios.sh screenshot <file>     a PNG of the screen
#
# Environment: E2E_IOS_DEVICE (a device name or a UDID; default "iPhone 17 Pro"),
# E2E_IOS_RUNTIME (default "iOS 26.4": the runtime a device name is looked up in, and created on).
# The simulator shares the Mac's network: no port forwarding, `localhost` is the Mac's.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="$(cd "$HERE/.." && pwd)"
DEVICE="${E2E_IOS_DEVICE:-iPhone 17 Pro}"
RUNTIME="${E2E_IOS_RUNTIME:-iOS 26.4}"
BUNDLE_ID="dev.jsudc.mobile"
# The build's own derived data under the generated (ignored) ios/: the .app is found at a fixed
# path, like the APK, and outlives Xcode's DerivedData clean-ups.
DERIVED="$APP/ios/build/e2e"
APP_PATH="$DERIVED/Build/Products/Debug-iphonesimulator/jsudc.app"

log() { echo "[ios] $*"; }

# The UDID of DEVICE: itself when it is one, else the device of that name on RUNTIME (any runtime
# when RUNTIME has none), created on RUNTIME when there is none at all.
cmd_udid() {
  if [[ "$DEVICE" =~ ^[0-9A-Fa-f-]{36}$ ]]; then
    echo "$DEVICE"
    return
  fi
  local udid
  udid="$(xcrun simctl list devices available -j | DEVICE="$DEVICE" RUNTIME="$RUNTIME" node -e '
    const { devices } = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const want = process.env.RUNTIME.replace(/[ .]/g, "-");
    const all = Object.entries(devices).flatMap(([rt, ds]) => ds.map((d) => ({ ...d, rt })));
    const named = all.filter((d) => d.name === process.env.DEVICE);
    const pick = named.find((d) => d.rt.endsWith(want)) ?? named[0];
    if (pick) console.log(pick.udid);
  ')"
  if [ -z "$udid" ]; then
    local type runtime
    type="com.apple.CoreSimulator.SimDeviceType.${DEVICE// /-}"
    # "iOS 26.4" is the runtime com.apple.CoreSimulator.SimRuntime.iOS-26-4.
    runtime="com.apple.CoreSimulator.SimRuntime.$(echo "$RUNTIME" | tr ' .' '--')"
    log "creating the simulator \"$DEVICE\" ($RUNTIME)" >&2
    udid="$(xcrun simctl create "$DEVICE" "$type" "$runtime")"
  fi
  echo "$udid"
}

state() {
  xcrun simctl list devices -j | UDID="$1" node -e '
    const { devices } = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const d = Object.values(devices).flat().find((x) => x.udid === process.env.UDID);
    console.log(d ? d.state : "Missing");
  '
}

cmd_boot() {
  local udid
  udid="$(cmd_udid)"
  if [ "$(state "$udid")" = "Booted" ]; then
    log "$DEVICE ($udid) already booted"
    return
  fi
  log "booting $DEVICE ($udid)"
  # -b boots it when it is shut down and waits until the system has finished booting.
  xcrun simctl bootstatus "$udid" -b >/dev/null
  log "$DEVICE ($udid) booted"
}

cmd_stop() {
  local udid
  udid="$(cmd_udid)"
  if [ "$(state "$udid")" = "Booted" ]; then
    xcrun simctl shutdown "$udid"
  fi
  log "$DEVICE ($udid) shut down"
}

installed() {
  xcrun simctl get_app_container "$1" "$BUNDLE_ID" >/dev/null 2>&1
}

cmd_status() {
  local udid
  udid="$(cmd_udid)"
  log "$DEVICE ($udid): $(state "$udid")"
  if installed "$udid"; then log "$BUNDLE_ID installed"; else log "$BUNDLE_ID not installed"; fi
  if [ -d "$APP_PATH" ]; then log "built: $APP_PATH"; else log "not built"; fi
}

cmd_build() {
  local udid
  udid="$(cmd_udid)"
  cd "$APP"
  # The native project is generated (app.json and the config plugins are the source); prebuild
  # also installs the pods.
  if [ ! -d ios ] || [ "${JSUDC_PREBUILD:-}" = "clean" ]; then
    log "expo prebuild (ios)"
    CI=1 npx expo prebuild --platform ios ${JSUDC_PREBUILD:+--clean}
  fi
  local workspace
  workspace="$(ls -d ios/*.xcworkspace | head -1)"
  log "xcodebuild Debug for $DEVICE ($udid)"
  # The Debug dev client loads its JavaScript from Metro: nothing is bundled into it.
  xcodebuild -workspace "$workspace" -scheme jsudc -configuration Debug \
    -sdk iphonesimulator -destination "platform=iOS Simulator,id=$udid" \
    -derivedDataPath "$DERIVED" -quiet build
  log "app: $APP_PATH"
}

cmd_install() {
  local udid
  udid="$(cmd_udid)"
  [ -d "$APP_PATH" ] || { log "no app at $APP_PATH: run \`ios.sh build\` first"; exit 1; }
  log "installing $(basename "$APP_PATH") on $DEVICE ($udid)"
  xcrun simctl install "$udid" "$APP_PATH"
}

cmd_open() {
  local udid url="${1:-}"
  udid="$(cmd_udid)"
  if [ -n "$url" ]; then
    xcrun simctl openurl "$udid" "$url"
  else
    xcrun simctl launch "$udid" "$BUNDLE_ID" >/dev/null
  fi
  log "opened $BUNDLE_ID${url:+ on $url}"
}

cmd_screenshot() {
  local udid file="${1:?screenshot: name the PNG to write}"
  udid="$(cmd_udid)"
  mkdir -p "$(dirname "$file")"
  # simctl writes relative to its own directory: an absolute path.
  file="$(cd "$(dirname "$file")" && pwd)/$(basename "$file")"
  xcrun simctl io "$udid" screenshot "$file" >/dev/null
  log "screenshot $file"
}

sub="${1:-}"
shift || true
case "$sub" in
udid) cmd_udid ;;
boot) cmd_boot ;;
stop) cmd_stop ;;
status) cmd_status ;;
build) cmd_build ;;
install) cmd_install ;;
open) cmd_open "$@" ;;
screenshot) cmd_screenshot "$@" ;;
*)
  sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
  ;;
esac
