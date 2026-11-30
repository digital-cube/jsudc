import { parseWindowPreset } from "@jsudc/core";
import type { Translate } from "../lib/translate.js";

/** `24h` → "24h" / "24 č", `7d` → "7d" / "7 d". @experimental */
export function presetLabel(preset: string, t: Translate): string {
  const p = parseWindowPreset(preset);
  if (!p) return preset;
  return t("APP", p.unit === "h" ? "CHART_PRESET_H" : "CHART_PRESET_D", { n: p.n });
}
