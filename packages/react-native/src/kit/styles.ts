import type { UdcTheme } from "../theme/css.js";
import type { ButtonVariant, KitTone } from "./types.js";

/** A tone's text / icon colour and its background. */
export function toneColors(theme: UdcTheme, tone: KitTone): { fg: string; bg: string } {
  const key = `sem${tone[0]?.toUpperCase()}${tone.slice(1)}` as
    | "semAccent"
    | "semSuccess"
    | "semWarning"
    | "semDanger"
    | "semInfo"
    | "semMuted";
  return { fg: theme.colors[key], bg: theme.colors[`${key}Bg`] };
}

/** A button's background, border and text colours for a variant. */
export function buttonColors(
  theme: UdcTheme,
  variant: ButtonVariant,
  pressed: boolean,
): { bg: string; border: string; fg: string } {
  const c = theme.colors;
  switch (variant) {
    case "primary":
      return { bg: c.primary, border: c.primary, fg: c.primaryForeground };
    case "danger":
      return { bg: c.semDanger, border: c.semDanger, fg: c.primaryForeground };
    case "ghost":
      return { bg: pressed ? c.hover : "transparent", border: "transparent", fg: c.foreground };
    default:
      return { bg: pressed ? c.hover : c.surface, border: c.border, fg: c.foreground };
  }
}

/** The hit slop that brings a control of `height` × `width` dp to a 44 dp target. */
export function slopTo44(
  height: number,
  width = 44,
): { top: number; bottom: number; left: number; right: number } {
  const v = Math.max(0, Math.ceil((44 - height) / 2));
  const h = Math.max(0, Math.ceil((44 - width) / 2));
  return { top: v, bottom: v, left: h, right: h };
}
