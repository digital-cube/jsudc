import { Navigation2 } from "lucide-react";
import { cn } from "../lib/utils.js";
import { CELL_EMPTY } from "./pagerTokens.js";
import { headingDegrees, sparkGeometry, sparkValues } from "./spark.js";

export { headingDegrees, type SparkGeometry, sparkGeometry, sparkValues } from "./spark.js";

/**
 * A number array as a line: the newest value a dot, min–max and the last
 * value in the tooltip. "—" for no values.
 */
export function Sparkline({
  value,
  width = 96,
  height = 22,
  format = String,
  className,
}: {
  value: unknown;
  width?: number;
  height?: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const values = sparkValues(value);
  const geo = sparkGeometry(values, width, height);
  if (!geo) return <span className={CELL_EMPTY}>—</span>;
  const last = geo.points[geo.points.length - 1] as [number, number];
  const title = `${format(geo.min)} – ${format(geo.max)} · ${format(values[values.length - 1] as number)}`;
  return (
    <svg
      data-testid="sparkline"
      data-points={values.length}
      data-min={geo.min}
      data-max={geo.max}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("udc:block udc:shrink-0 udc:overflow-visible udc:text-sem-info", className)}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      {geo.points.length > 1 ? (
        <polyline
          points={geo.points.map((p) => p.join(",")).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      <circle data-testid="sparkline-last" cx={last[0]} cy={last[1]} r={2} fill="currentColor" />
    </svg>
  );
}

/** An arrow pointing where the value says (north up), the degrees in its tooltip. */
export function HeadingGlyph({ value }: { value: unknown }) {
  const deg = headingDegrees(value);
  if (deg === null) return <span className={CELL_EMPTY}>—</span>;
  const label = `${Math.round(deg)}°`;
  return (
    <span
      data-testid="heading-glyph"
      data-deg={deg}
      title={label}
      className="udc:inline-grid udc:size-5 udc:place-items-center udc:text-muted-foreground"
    >
      <Navigation2
        className="udc:size-3.5 udc:fill-current"
        style={{ transform: `rotate(${deg}deg)` }}
        aria-label={label}
      />
    </span>
  );
}
