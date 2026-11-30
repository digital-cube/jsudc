import {
  allZones,
  BROWSER_TZ,
  COMMON_ZONES,
  offsetLabel,
  offsetMinutes,
} from "@jsudc/react/headless";

/*
 * The choices of the time zone picker in Settings (spec 2026-11-30 §9.2), as the web's header
 * picker lists them: the device's zone first (stored as `BROWSER_TZ`, so it follows the device
 * wherever it goes), then the common zones, then every zone the runtime knows, each with its
 * offset now. `allZones()` falls back to a shipped IANA list on a runtime without
 * `Intl.supportedValuesOf` (Hermes).
 */

export interface ZoneChoice {
  /** What the picker stores: a zone name, or `BROWSER_TZ` for the device's. */
  value: string;
  zone: string;
  offset: string;
  group: "device" | "common" | "all";
}

export function zoneChoices(at: number, deviceZone: string): ZoneChoice[] {
  const off = (zone: string) => offsetLabel(offsetMinutes(at, zone));
  const common = COMMON_ZONES as readonly string[];
  return [
    { value: BROWSER_TZ, zone: deviceZone, offset: off(deviceZone), group: "device" },
    ...common.map(
      (zone): ZoneChoice => ({ value: zone, zone, offset: off(zone), group: "common" }),
    ),
    ...allZones()
      .filter((z) => !common.includes(z))
      .map((zone): ZoneChoice => ({ value: zone, zone, offset: off(zone), group: "all" })),
  ];
}
