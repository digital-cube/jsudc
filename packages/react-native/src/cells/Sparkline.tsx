// The sparkline and the heading glyph (spec 2026-11-30 §8.2): headless' arithmetic
// (`sparkValues`, `sparkGeometry`, `headingDegrees`) drawn with react-native-svg and a lucide
// arrow. What the web shows in a tooltip (min – max · last, the degrees) is the accessibility
// label here: a phone has no hover.
import { headingDegrees, sparkGeometry, sparkValues } from "@jsudc/react/headless";
import { Navigation2Icon } from "lucide-react-native";
import { Text, View } from "react-native";
import { Circle, Polyline, Svg } from "react-native-svg";
import { useUdcTheme } from "../theme/theme.js";

/** The web's default box for a sparkline cell, dp. */
export const SPARKLINE_SIZE = { width: 96, height: 22 };

export interface SparklineProps {
  value: unknown;
  width?: number | undefined;
  height?: number | undefined;
  /** How min, max and the last value read in the label. */
  format?: ((n: number) => string) | undefined;
  /** The line's colour. Default the theme's info tone, as the web's. */
  color?: string | undefined;
  testID?: string | undefined;
}

/**
 * A number array as a line, the newest value a dot. "—" for no values.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function Sparkline({
  value,
  width = SPARKLINE_SIZE.width,
  height = SPARKLINE_SIZE.height,
  format = String,
  color,
  testID = "sparkline",
}: SparklineProps) {
  const theme = useUdcTheme();
  const values = sparkValues(value);
  const geo = sparkGeometry(values, width, height);
  if (!geo) return <Blank />;
  const last = geo.points[geo.points.length - 1] as [number, number];
  const stroke = color ?? theme.colors.semInfo;
  const label = `${format(geo.min)} – ${format(geo.max)} · ${format(values[values.length - 1] as number)}`;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width, height }}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {geo.points.length > 1 ? (
          <Polyline
            points={geo.points.map((p) => p.join(",")).join(" ")}
            fill="none"
            stroke={stroke}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}
        <Circle cx={last[0]} cy={last[1]} r={2} fill={stroke} />
      </Svg>
    </View>
  );
}

/**
 * An arrow pointing where the value says (north up); its degrees are its label.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function HeadingGlyph({ value }: { value: unknown }) {
  const theme = useUdcTheme();
  const deg = headingDegrees(value);
  if (deg === null) return <Blank />;
  const label = `${Math.round(deg)}°`;
  return (
    <View
      testID="heading-glyph"
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: 20, height: 20, alignItems: "center", justifyContent: "center" }}
    >
      <View style={{ transform: [{ rotate: `${deg}deg` }] }}>
        <Navigation2Icon
          size={14}
          color={theme.colors.mutedForeground}
          fill={theme.colors.mutedForeground}
        />
      </View>
    </View>
  );
}

/** A blank value: "—" in the muted tone. */
export function Blank({ testID = "cell-blank" }: { testID?: string }) {
  const theme = useUdcTheme();
  return (
    <Text testID={testID} style={{ color: theme.colors.mutedForeground, opacity: 0.6 }}>
      —
    </Text>
  );
}
