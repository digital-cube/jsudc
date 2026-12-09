// A row's look on a phone (TCKJ3WC5W9), as the web's `eventTint`: `style_field`'s `tentative` is a
// dashed outline over a lighter tint, `cancelled` a fainter tint with the title struck through,
// `busy` hatched (diagonal stripes, there is no gradient in a plain view) with "Busy" for a title.
// The text stays `foreground` on every look, in both themes.
import type { CalendarEventStyle } from "@jsudc/core";
import type { CalendarEvent } from "@jsudc/react/headless";
import { RepeatIcon } from "lucide-react-native";
import { type StyleProp, StyleSheet, type TextStyle, View, type ViewStyle } from "react-native";

/** The tint of a look's fill over the surface, for a solid event's `solid`. */
export function lookTint(look: CalendarEventStyle, solid: number): number {
  return look === "tentative" || look === "cancelled" ? solid / 2 : look === "busy" ? 0 : solid;
}

/**
 * A look's edges: a dashed outline in the colour for `tentative`, one width all round (iOS draws a
 * dashed border only when every side has the same width).
 */
export function lookBorder(look: CalendarEventStyle, color: string): ViewStyle | null {
  return look === "tentative"
    ? { borderStyle: "dashed", borderColor: color, borderWidth: 1.5, borderLeftWidth: 1.5 }
    : null;
}

/** A look's title: struck through when `cancelled`. */
export function lookTitle(look: CalendarEventStyle): TextStyle | null {
  return look === "cancelled" ? { textDecorationLine: "line-through" } : null;
}

/** A month cell's dot: filled, a dashed ring (`tentative`), faint (`cancelled`), a ring (`busy`). */
export function lookDot(look: CalendarEventStyle, color: string): ViewStyle {
  switch (look) {
    case "tentative":
      return { borderWidth: 1, borderStyle: "dashed", borderColor: color };
    case "cancelled":
      return { backgroundColor: color, opacity: 0.35 };
    case "busy":
      return { borderWidth: 1.5, borderColor: color };
    default:
      return { backgroundColor: color };
  }
}

const GAP = 8;
const STRIPE = 3;

/**
 * Diagonal stripes over a `width` × `height` box in `color`: a busy block's fill. A square as wide
 * as the box's width and height together, turned 45°, covers the box whatever its shape.
 */
export function Hatch({
  color,
  width,
  height,
  opacity = 0.22,
}: {
  color: string;
  width: number;
  height: number;
  opacity?: number;
}) {
  const span = Math.ceil(Math.max(1, width) + Math.max(1, height));
  const stripes = Math.ceil(span / GAP);
  return (
    <View testID="cal-hatch" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
      <View
        style={{
          position: "absolute",
          left: (width - span) / 2,
          top: (height - span) / 2,
          width: span,
          height: span,
          transform: [{ rotate: "45deg" }],
        }}
      >
        {Array.from({ length: stripes }, (_, i) => (
          <View
            // biome-ignore lint/suspicious/noArrayIndexKey: one stripe per gap, never reordered
            key={i}
            style={[styles.stripe, { top: i * GAP, backgroundColor: color, opacity }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  stripe: { position: "absolute", left: 0, right: 0, height: STRIPE },
});

/**
 * The repeat mark of an occurrence of a series (`series_field`, TCK3JWFQ96), as the web's: a
 * small icon; nothing for a row that is not one. Its name goes into the row's own label.
 */
export function SeriesMark({
  ev,
  color,
  size = 11,
  style,
}: {
  ev: Pick<CalendarEvent, "series">;
  color: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  if (!ev.series) return null;
  return (
    <View testID="cal-series" pointerEvents="none" style={style}>
      <RepeatIcon size={size} color={color} />
    </View>
  );
}

/** A row's accessibility label with the repeat mark's name when it is an occurrence of a series. */
export function seriesLabel(label: string, ev: Pick<CalendarEvent, "series">, repeats: string) {
  return ev.series ? `${label}, ${repeats}` : label;
}
