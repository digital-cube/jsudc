import {
  type ChartOptions,
  type ChartSeries,
  type ChartViewMode,
  type ColumnConfig,
  chartXKind,
  type DescribeResponse,
  foldSlices,
  type PieSlice,
  type Row,
} from "@jsudc/core";
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  type BarShapeProps,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  type PieLabelRenderProps,
  Rectangle,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { tableSection, useI18n } from "../i18n/i18n.js";
import { cn, humanize } from "../lib/utils.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { CellValue } from "../table/cells.js";
import { EmptyState, ErrorState } from "../table/states.js";
import { DAY, isoInZone, zonedFormat } from "../time/zoned.js";
import { useUdcAllRows, useUdcCollection } from "../udc/hooks.js";
import { useUiKit } from "../ui-kit/context.js";
import {
  axisFrames,
  barSize,
  CHART_SLOTS,
  type ChartPoint,
  type ChartTableData,
  COUNT_KEY,
  cartesianData,
  cartesianTable,
  formatAxisValue,
  formatTimeTick,
  horizontalHeight,
  insideInk,
  isHorizontal,
  LABEL_GAP,
  maxPointsFor,
  parseCssLength,
  pieTable,
  seriesColor,
  textWidth,
  timeTicks,
  truncateLabel,
  valueLabelPlacement,
  X_KEY,
} from "./model.js";

/** The `chart` tab: the rows of the filter (and the window) drawn as `chart_options` says. */
export function ChartRenderer(props: RendererProps) {
  const opts = props.describe.view.chart_options;
  const { t } = useI18n();
  if (!opts) {
    return (
      <div
        className="udc:p-8 udc:text-center udc:text-sm udc:text-muted-foreground"
        data-testid="chart-missing"
      >
        {t("APP", "CHART_NO_OPTIONS")}
      </div>
    );
  }
  return <ChartTab {...props} opts={opts} />;
}

function ChartTab({
  collection,
  describe,
  filter,
  listSearch,
  unwindowedFilter,
  chartWindow,
  filtered,
  onClearFilters,
  onCount,
  opts,
  chartView,
  onChartViewChange,
}: RendererProps & { opts: ChartOptions }) {
  const { Skeleton, Segmented } = useUiKit();
  const { t } = useI18n();
  // M15: the host's word wins; without one the tab keeps the person's pick.
  const [ownView, setOwnView] = useState<ChartViewMode>("chart");
  const shown = chartView ?? ownView;
  const setView = (v: ChartViewMode) => {
    if (chartView === undefined) setOwnView(v);
    onChartViewChange?.(v);
  };
  const { schema, capabilities, view } = describe;
  const xKind = chartXKind(opts, schema);
  // Pages in x order, so a cut by max_rows keeps the start of the window; a pie keeps its biggest.
  const sort =
    opts.type === "pie"
      ? [{ field: opts.value_field ?? "", dir: "desc" as const }]
      : xKind === "time" && opts.x_field
        ? [{ field: opts.x_field }]
        : [];
  const q = useUdcAllRows({
    collection,
    filter,
    sort,
    capabilities,
    max: opts.max_rows,
    refetchInterval: view.refresh_interval_ms,
    search: listSearch,
  });
  // "N points in window of M": M counts the filter without the window (one row asked for).
  const outside = useUdcCollection({
    collection,
    filter: unwindowedFilter,
    mode: "pages",
    pageLimit: 1,
    enabled: chartWindow !== undefined,
    capabilities,
    search: listSearch,
  });

  const windowed = chartWindow !== undefined;
  const windowTotal = windowed ? outside.total : null;
  useEffect(() => {
    if (q.total === null) {
      onCount(null);
      return;
    }
    onCount({
      shown: q.total,
      total: windowTotal ?? q.total,
      ...(windowed ? { unit: "chart" as const } : {}),
      fetchedAt: q.fetchedAt,
      stale: q.stale,
    });
  }, [onCount, q.total, windowTotal, windowed, q.fetchedAt, q.stale]);
  useEffect(() => () => onCount(null), [onCount]);

  if (q.error && q.rows.length === 0) {
    return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  }
  const firstLoad = q.isLoading && q.rows.length === 0;
  const empty = !firstLoad && !q.isFetching && q.rows.length === 0;
  return (
    <div
      className="udc-chart udc:flex udc:min-h-0 udc:flex-1 udc:flex-col udc:overflow-auto"
      data-testid="chart-tab"
      data-view={shown}
    >
      <AllRowsStatus result={q} />
      {opts.table_toggle ? (
        <div className="udc:flex udc:justify-end udc:px-4 udc:pt-3" data-part="chart-view-row">
          <Segmented<ChartViewMode>
            aria-label={t("APP", "CHART_VIEW")}
            data-testid="chart-view"
            value={shown}
            onChange={setView}
            options={[
              { value: "chart", testId: "chart-view-chart", label: t("APP", "TAB_CHART") },
              { value: "table", testId: "chart-view-table", label: t("APP", "TAB_TABLE") },
            ]}
          />
        </div>
      ) : null}
      {firstLoad ? (
        <div className="udc:p-6">
          <Skeleton
            className="udc:w-full"
            style={{ height: opts.height_px }}
            data-testid="chart-loading"
          />
        </div>
      ) : empty ? (
        <EmptyState
          collection={collection}
          filtered={filtered}
          onClear={onClearFilters}
          body={opts.empty_label}
        />
      ) : shown === "table" ? (
        <ChartTable
          collection={collection}
          describe={describe}
          rows={q.rows}
          opts={opts}
          range={chartWindow?.range}
          timeZone={chartWindow?.timeZone}
        />
      ) : (
        <ChartView
          collection={collection}
          describe={describe}
          rows={q.rows}
          opts={opts}
          range={chartWindow?.range}
          timeZone={chartWindow?.timeZone}
        />
      )}
    </div>
  );
}

/** The width of an element, followed as it resizes (jsdom has no layout: 720 there). */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const obs = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(Math.floor(w));
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, width > 0 ? width : 720];
}

const MARGIN = { top: 12, right: 12, bottom: 4, left: 4 };
const Y_AXIS_WIDTH = 56;
const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };
/** Recharts' x axis band under the plot (its default height). */
const X_AXIS_HEIGHT = 30;
/** `--udc-chart-category-width`'s fallback: 7.5rem. */
const CATEGORY_WIDTH = 120;
const LABEL_FONT = 11;

/** The plot's width in a chart `width` px wide: what the time buckets are sized by. */
function plotWidthOf(width: number, opts: ChartOptions): number {
  const sides = (["left", "right"] as const).filter((side) =>
    opts.series.some((s) => s.axis === side),
  );
  return width - MARGIN.left - MARGIN.right - sides.length * Y_AXIS_WIDTH;
}

/** A CSS length token read off `el` in px (`px` or `rem`), else `fallback`. */
function useCssLength(
  ref: React.RefObject<HTMLElement | null>,
  name: string,
  fallback: number,
  deps: unknown,
): number {
  const [px, setPx] = useState(fallback);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-read when the chart re-lays out
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof getComputedStyle !== "function") return;
    const root = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    setPx(parseCssLength(getComputedStyle(el).getPropertyValue(name), root) ?? fallback);
  }, [deps]);
  return px;
}

export interface ChartViewProps {
  collection: string;
  describe: DescribeResponse;
  rows: readonly Row[];
  opts: ChartOptions;
  /** The window, when there is one: the time axis spans it. */
  range?: [number | null, number | null] | undefined;
  /** The header's zone (the time axis and the tooltip read in it); the browser's without one. */
  timeZone?: string | undefined;
}

/** The chart over rows already loaded: cartesian or pie. Exported for the unit tests. */
export function ChartView(props: ChartViewProps) {
  return props.opts.type === "pie" ? <PieView {...props} /> : <CartesianView {...props} />;
}

/** `view.columns`' block for `field`, or a bare one: tooltips format as the table does. */
function columnOf(describe: DescribeResponse, field: string): ColumnConfig {
  return describe.view.columns.find((c) => c.field === field) ?? { field };
}

function useFieldLabel(collection: string) {
  const { tMaybe } = useI18n();
  const section = tableSection(collection);
  return (field: string, label?: string) => tMaybe(section, field) ?? label ?? humanize(field);
}

function CartesianView({ collection, describe, rows, opts, range, timeZone }: ChartViewProps) {
  const { intlLocale } = useI18n();
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const fieldLabel = useFieldLabel(collection);
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const xKind = chartXKind(opts, describe.schema);
  const sides = (["left", "right"] as const).filter((side) =>
    opts.series.some((s) => s.axis === side),
  );
  const horizontal = isHorizontal(opts, xKind);
  const categoryWidth = useCssLength(ref, "--udc-chart-category-width", CATEGORY_WIDTH, width);
  const plotWidth = plotWidthOf(width, opts);
  const { points, bucket } = useMemo(
    () => cartesianData(rows, opts, xKind, maxPointsFor(plotWidth)),
    [rows, opts, xKind, plotWidth],
  );
  const frames = axisFrames(points, opts, hidden);

  // The time axis spans the window when there is one, else the rows.
  const xs = points.map((p) => p[X_KEY]).filter((x): x is number => typeof x === "number");
  const from = range?.[0] ?? (xs.length ? Math.min(...xs) : 0);
  const to = range?.[1] ?? (xs.length ? Math.max(...xs) : 0);
  const ticks =
    xKind === "time" ? timeTicks(from, to, zone, Math.max(3, Math.floor(plotWidth / 110))) : [];

  const toggle = (field: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (!next.delete(field)) next.add(field);
      return next;
    });

  const timeBar = barSize(plotWidth, points.length);
  const height = horizontal
    ? horizontalHeight(opts.height_px, points.length, MARGIN.top + MARGIN.bottom + X_AXIS_HEIGHT)
    : opts.height_px;
  const series = opts.series.map((s, i) => {
    const common = {
      dataKey: s.field,
      name: fieldLabel(s.field, s.label),
      // Horizontal: one value axis (the bottom) and the category axis, both recharts' default ids
      // (the tooltip's cursor finds its band on the default axis).
      ...(horizontal ? {} : { yAxisId: s.axis }),
      hide: hidden.has(s.field),
      isAnimationActive: false,
    };
    const color = seriesColor(s, i);
    if (opts.type === "bar") {
      const format = opts.y_axis[horizontal ? "left" : s.axis].format;
      return (
        <Bar
          key={s.field}
          {...common}
          fill={color}
          stackId={s.stack}
          maxBarSize={horizontal ? 24 : undefined}
          radius={s.stack ? 0 : horizontal ? [0, 2, 2, 0] : [2, 2, 0, 0]}
          // A number axis has no bands: recharts sizes a bar by the closest two instants (two
          // quakes a minute apart leave it 0.4 px wide), so a time bar is drawn at a fixed width.
          shape={
            xKind === "time"
              ? (p: BarShapeProps) => (
                  <Rectangle
                    {...p}
                    x={p.x + p.width / 2 - timeBar / 2}
                    width={timeBar}
                    // A ring of the surface keeps two close instants apart.
                    stroke="var(--surface)"
                    strokeWidth={1}
                    radius={s.stack ? 0 : [2, 2, 0, 0]}
                  />
                )
              : undefined
          }
        >
          {opts.value_labels && !hidden.has(s.field) ? (
            <LabelList
              dataKey={s.field}
              content={(p) => (
                <ValueLabel
                  {...p}
                  horizontal={horizontal}
                  field={s.field}
                  color={color}
                  text={(v) => formatAxisValue(v, format, intlLocale)}
                  barWidth={xKind === "time" ? timeBar : undefined}
                />
              )}
            />
          ) : null}
        </Bar>
      );
    }
    if (opts.type === "area") {
      return (
        <Area
          key={s.field}
          {...common}
          type="monotone"
          stroke={color}
          strokeWidth={2}
          fill={color}
          fillOpacity={0.16}
          stackId={s.stack}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }}
        />
      );
    }
    return (
      <Line
        key={s.field}
        {...common}
        type="monotone"
        stroke={color}
        strokeWidth={2}
        dot={false}
        activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }}
      />
    );
  });

  const Chart = opts.type === "bar" ? BarChart : opts.type === "area" ? AreaChart : LineChart;
  const frameAttr = (side: "left" | "right") => frames[side]?.domain.join(",") ?? undefined;

  return (
    <div
      ref={ref}
      className="udc:px-4 udc:pt-4 udc:pb-2"
      data-testid="chart"
      data-type={opts.type}
      data-x-kind={xKind}
      data-points={points.length}
      data-bucket={bucket}
      data-tz={zone}
      data-from={range?.[0] != null ? isoInZone(range[0], zone, true) : undefined}
      data-to={range?.[1] != null ? isoInZone(range[1], zone, true) : undefined}
      data-left-domain={frameAttr("left")}
      data-right-domain={frameAttr("right")}
      data-orientation={horizontal ? "horizontal" : "vertical"}
      data-sort={opts.sort}
      data-value-labels={opts.value_labels}
      data-categories={horizontal ? points.map((p) => String(p[X_KEY])).join("|") : undefined}
    >
      {horizontal ? (
        <BarChart
          width={width - 32}
          height={height}
          data={points}
          margin={MARGIN}
          layout="vertical"
          barCategoryGap="20%"
        >
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis
            type="number"
            domain={frames.left?.domain ?? ["auto", "auto"]}
            ticks={frames.left?.ticks}
            allowDataOverflow
            tickFormatter={(v: number) => formatAxisValue(v, opts.y_axis.left.format, intlLocale)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            height={X_AXIS_HEIGHT}
          />
          <YAxis
            type="category"
            dataKey={X_KEY}
            width={categoryWidth}
            interval={0}
            tickLine={false}
            axisLine={{ stroke: "var(--border-strong)" }}
            tick={(p: {
              x?: number | string;
              y?: number | string;
              payload?: { value?: unknown };
            }) => (
              <CategoryTick
                x={Number(p.x ?? 0)}
                y={Number(p.y ?? 0)}
                value={String(p.payload?.value ?? "")}
                width={categoryWidth}
              />
            )}
          />
          <Tooltip
            isAnimationActive={false}
            cursor={{ fill: "var(--hover)" }}
            content={(p) => (
              <SeriesTooltip
                active={p.active === true}
                point={p.payload?.[0]?.payload as ChartPoint | undefined}
                describe={describe}
                opts={opts}
                hidden={hidden}
                fieldLabel={fieldLabel}
                bucket={bucket}
              />
            )}
          />
          {series}
        </BarChart>
      ) : (
        <Chart
          width={width - 32}
          height={opts.height_px}
          data={points}
          margin={MARGIN}
          barCategoryGap="10%"
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey={X_KEY}
            type={xKind === "time" ? "number" : "category"}
            scale={xKind === "time" ? "time" : "auto"}
            domain={xKind === "time" ? [from, to] : undefined}
            ticks={xKind === "time" ? ticks : undefined}
            tickFormatter={(v: number | string) =>
              xKind === "time" && typeof v === "number"
                ? formatTimeTick(v, ticks, intlLocale, zone)
                : String(v)
            }
            allowDataOverflow={xKind === "time"}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: "var(--border-strong)" }}
            minTickGap={8}
          />
          {sides.map((side) => (
            <YAxis
              key={side}
              yAxisId={side}
              orientation={side}
              width={Y_AXIS_WIDTH}
              domain={frames[side]?.domain ?? ["auto", "auto"]}
              ticks={frames[side]?.ticks}
              allowDataOverflow
              tickFormatter={(v: number) =>
                formatAxisValue(v, opts.y_axis[side].format, intlLocale)
              }
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
            />
          ))}
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: "var(--border-strong)", fill: "var(--hover)" }}
            content={(p) => (
              <SeriesTooltip
                active={p.active === true}
                point={p.payload?.[0]?.payload as ChartPoint | undefined}
                describe={describe}
                opts={opts}
                hidden={hidden}
                fieldLabel={fieldLabel}
                bucket={bucket}
              />
            )}
          />
          {series}
        </Chart>
      )}
      {/* One series needs no legend: the tab and the axis name it. */}
      {opts.legend && opts.series.length > 1 ? (
        <ul
          className="udc:mt-1 udc:flex udc:flex-wrap udc:items-center udc:justify-center udc:gap-x-4 udc:gap-y-1"
          data-testid="chart-legend"
        >
          {opts.series.map((s, i) => {
            const off = hidden.has(s.field);
            return (
              <li key={s.field}>
                <button
                  type="button"
                  data-testid="chart-legend-item"
                  data-field={s.field}
                  data-axis={s.axis}
                  data-hidden={off}
                  aria-pressed={!off}
                  onClick={() => toggle(s.field)}
                  className={cn(
                    "udc:inline-flex udc:items-center udc:gap-1.5 udc:rounded-sm udc:px-1.5 udc:py-0.5 udc:text-xs udc:text-foreground udc:hover:bg-hover",
                    off && "udc:text-muted-foreground udc:line-through",
                  )}
                >
                  <span
                    className={cn(
                      "udc:inline-block udc:h-0.5 udc:w-3.5 udc:rounded-full",
                      opts.type !== "line" && "udc:h-2.5 udc:w-2.5 udc:rounded-sm",
                      off && "udc:opacity-30",
                    )}
                    style={{ background: seriesColor(s, i) }}
                  />
                  {fieldLabel(s.field, s.label)}
                  {sides.length > 1 ? (
                    <span className="udc:text-muted-foreground">
                      {s.axis === "left" ? "◂" : "▸"}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** A category's name left of its bar: cut to the column, its whole text as the `<title>`. */
function CategoryTick({
  x,
  y,
  value,
  width,
}: {
  x: number;
  y: number;
  value: string;
  width: number;
}) {
  const full = value === "" ? "—" : value;
  const cut = truncateLabel(full, width - 8, LABEL_FONT);
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={-6}
        y={0}
        dy="0.355em"
        textAnchor="end"
        fontSize={LABEL_FONT}
        fill="var(--foreground)"
        data-testid="chart-category-tick"
        data-cut={cut !== full}
      >
        {cut !== full ? <title>{full}</title> : null}
        {cut}
      </text>
    </g>
  );
}

interface Box {
  x?: number | string | undefined;
  y?: number | string | undefined;
  width?: number | string | undefined;
  height?: number | string | undefined;
}

/**
 * M15: a bar's value at its end, in the text ink: after the end while it fits before the plot's
 * edge, else inside the end in the ink of the bar's colour, else not at all (the tooltip and the
 * table still have it). Vertical bars: above the bar (below a negative one), only when the label is
 * no wider than its bar and a little air.
 */
function ValueLabel(props: {
  viewBox?: unknown;
  parentViewBox?: unknown;
  value?: unknown;
  index?: number | undefined;
  horizontal: boolean;
  field: string;
  color: string;
  text: (v: number) => string;
  barWidth?: number | undefined;
}) {
  const v = typeof props.value === "number" ? props.value : Number(props.value);
  const bar = props.viewBox as Box | undefined;
  const plot = props.parentViewBox as Box | undefined;
  if (!Number.isFinite(v) || !bar || !plot) return null;
  const n = (x: unknown) => Number(x ?? 0);
  const label = props.text(v);
  const labelW = textWidth(label, LABEL_FONT);
  const [bx, by, bw, bh] = [n(bar.x), n(bar.y), n(bar.width), n(bar.height)];
  const [x0, x1] = [Math.min(bx, bx + bw), Math.max(bx, bx + bw)];
  const [y0, y1] = [Math.min(by, by + bh), Math.max(by, by + bh)];
  const [px, py, pw, ph] = [n(plot.x), n(plot.y), n(plot.width), n(plot.height)];
  const neg = v < 0;
  const common = {
    fontSize: LABEL_FONT,
    "data-testid": "chart-value-label",
    "data-field": props.field,
    "data-index": props.index,
    style: { fontVariantNumeric: "tabular-nums" },
  } as const;
  if (props.horizontal) {
    const length = x1 - x0;
    const room = neg ? x0 - px : px + pw - x1;
    const place = valueLabelPlacement(length, room, labelW);
    if (place === "none") return null;
    const end = neg ? x0 : x1;
    const out = place === "outside";
    const dir = (neg ? -1 : 1) * (out ? 1 : -1);
    return (
      <text
        {...common}
        x={end + dir * LABEL_GAP}
        y={(y0 + y1) / 2}
        dy="0.355em"
        textAnchor={dir > 0 ? "start" : "end"}
        fill={out ? "var(--foreground)" : insideInk(props.color)}
        data-placement={place}
      >
        {label}
      </text>
    );
  }
  // Vertical: the label must fit across its bar; a thin bar (a time axis) keeps it in the tooltip.
  const across = props.barWidth ?? x1 - x0;
  if (labelW > across + 2 * LABEL_GAP) return null;
  const lineH = LABEL_FONT + 2;
  const length = y1 - y0;
  const room = neg ? py + ph - y1 : y0 - py;
  const place = valueLabelPlacement(length, room, lineH);
  if (place === "none") return null;
  const out = place === "outside";
  // The end the label stands at: the top of a positive bar, the bottom of a negative one.
  const end = neg ? y1 : y0;
  const up = neg !== out ? 1 : -1; // +1: the label goes down from the end, -1: up
  return (
    <text
      {...common}
      x={(x0 + x1) / 2}
      y={end + up * LABEL_GAP}
      dy={up > 0 ? "0.71em" : 0}
      textAnchor="middle"
      fill={out ? "var(--foreground)" : insideInk(props.color)}
      data-placement={place}
    >
      {label}
    </text>
  );
}

function TooltipBox({ children, testId }: { children: ReactNode; testId: string }) {
  return (
    <div
      data-testid={testId}
      className="udc:min-w-40 udc:rounded-md udc:border udc:border-border udc:bg-surface-raised udc:px-3 udc:py-2 udc:text-xs udc:text-foreground udc:shadow-md"
    >
      {children}
    </div>
  );
}

/** One point: its x as the table shows it, then every visible series' value, formatted the same way. */
function SeriesTooltip({
  active,
  point,
  describe,
  opts,
  hidden,
  fieldLabel,
  bucket,
}: {
  active: boolean;
  point: ChartPoint | undefined;
  describe: DescribeResponse;
  opts: ChartOptions;
  hidden: ReadonlySet<string>;
  fieldLabel: (field: string, label?: string) => string;
  bucket: number;
}) {
  const { t, locale, intlLocale } = useI18n();
  if (!active || !point) return null;
  const x = opts.x_field ?? "";
  const xValue = point[X_KEY];
  const count = Number(point[COUNT_KEY] ?? 1);
  return (
    <TooltipBox testId="chart-tooltip">
      <div
        className="udc:mb-1.5 udc:font-medium udc:text-muted-foreground"
        data-testid="chart-tooltip-x"
      >
        <CellValue
          value={typeof xValue === "number" ? new Date(xValue).toISOString() : xValue}
          column={columnOf(describe, x)}
          def={describe.schema.fields[x]}
          locale={locale}
          intlLocale={intlLocale}
        />
      </div>
      <table className="udc:w-full">
        <tbody>
          {opts.series.map((s, i) =>
            hidden.has(s.field) ? null : (
              <tr key={s.field} data-testid="chart-tooltip-row" data-field={s.field}>
                <td className="udc:pr-3">
                  <span className="udc:inline-flex udc:items-center udc:gap-1.5">
                    <span
                      className="udc:inline-block udc:size-2 udc:rounded-full"
                      style={{ background: seriesColor(s, i) }}
                    />
                    {fieldLabel(s.field, s.label)}
                  </span>
                </td>
                <td
                  className="udc:text-right udc:font-medium udc:tabular-nums"
                  data-testid="chart-tooltip-value"
                >
                  <CellValue
                    value={point[s.field]}
                    column={columnOf(describe, s.field)}
                    def={describe.schema.fields[s.field]}
                    locale={locale}
                    intlLocale={intlLocale}
                  />
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {count > 1 ? (
        <div className="udc:mt-1.5 udc:text-[11px] udc:text-muted-foreground">
          {t(
            "APP",
            bucket === 0
              ? "CHART_CATEGORY_ROWS"
              : bucket > 1
                ? "CHART_BUCKET_ROWS"
                : "CHART_MERGED_ROWS",
            { count },
          )}
        </div>
      ) : null}
    </TooltipBox>
  );
}

const OTHER_COLOR = "var(--sem-muted)";

function PieView({ collection, describe, rows, opts }: ChartViewProps) {
  const { t, locale, intlLocale } = useI18n();
  const fieldLabel = useFieldLabel(collection);
  const [ref, width] = useWidth<HTMLDivElement>();
  const category = opts.category_field ?? "";
  const value = opts.value_field ?? "";
  const slices = useMemo(
    () => foldSlices(rows, category, value, opts.max_slices),
    [rows, category, value, opts.max_slices],
  );
  const sum = slices.reduce((s, x) => s + x.value, 0);
  const pct = (v: number) =>
    new Intl.NumberFormat(intlLocale, { style: "percent", maximumFractionDigits: 1 }).format(
      sum > 0 ? v / sum : 0,
    );
  const nameOf = (s: PieSlice) => (s.other ? t("APP", "CHART_OTHER") : s.category || "—");
  const colorOf = (s: PieSlice, i: number) =>
    s.other ? OTHER_COLOR : `var(--chart-${(i % CHART_SLOTS) + 1})`;
  const data = slices.map((s, i) => ({ ...s, name: nameOf(s), fill: colorOf(s, i) }));
  const radius = Math.max(60, Math.min(opts.height_px / 2 - 40, width / 4));

  if (slices.length === 0) {
    return (
      <EmptyState
        collection={collection}
        filtered={false}
        onClear={() => {}}
        body={opts.empty_label}
      />
    );
  }
  return (
    <div
      ref={ref}
      className="udc:flex udc:flex-wrap udc:items-center udc:justify-center udc:gap-6 udc:px-4 udc:pt-4 udc:pb-2"
      data-testid="chart"
      data-type="pie"
      data-slices={slices.length}
      data-other={slices.some((s) => s.other)}
    >
      <PieChart width={Math.min(width - 32, radius * 2 + 360)} height={opts.height_px}>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={radius * 0.55}
          outerRadius={radius}
          paddingAngle={1}
          stroke="var(--surface)"
          strokeWidth={2}
          isAnimationActive={false}
          // Labels wear the text ink, not the slice's colour; the slice beside them says which.
          label={(e: PieLabelRenderProps) => (
            <text
              x={e.x}
              y={e.y}
              textAnchor={e.textAnchor}
              dominantBaseline="central"
              fill="var(--muted-foreground)"
              fontSize={11}
              data-testid="chart-slice-label"
            >
              {`${e.name ?? ""} ${pct(Number(e.value ?? 0))}`}
            </text>
          )}
          labelLine={false}
        >
          {data.map((s) => (
            <Cell
              key={s.other ? "__other" : s.category}
              fill={s.fill}
              data-testid="chart-slice"
              data-other={s.other === true}
            />
          ))}
        </Pie>
        <Tooltip
          isAnimationActive={false}
          content={(p) => {
            const s = p.payload?.[0]?.payload as (PieSlice & { name: string }) | undefined;
            if (!p.active || !s) return null;
            return (
              <TooltipBox testId="chart-tooltip">
                <div className="udc:mb-1 udc:font-medium">{s.name}</div>
                <div className="udc:flex udc:justify-between udc:gap-4">
                  <span className="udc:text-muted-foreground">{fieldLabel(value)}</span>
                  <span
                    className="udc:font-medium udc:tabular-nums"
                    data-testid="chart-tooltip-value"
                  >
                    <CellValue
                      value={s.value}
                      column={columnOf(describe, value)}
                      def={describe.schema.fields[value]}
                      locale={locale}
                      intlLocale={intlLocale}
                    />{" "}
                    · {pct(s.value)}
                  </span>
                </div>
                {s.other ? (
                  <div className="udc:mt-1 udc:text-[11px] udc:text-muted-foreground">
                    {t("APP", "CHART_OTHER_COUNT", { count: s.count })}
                  </div>
                ) : null}
              </TooltipBox>
            );
          }}
        />
      </PieChart>
      {opts.legend ? (
        <ul className="udc:grid udc:gap-1 udc:text-xs" data-testid="chart-legend">
          {data.map((s) => (
            <li
              key={s.other ? "__other" : s.category}
              className="udc:flex udc:items-center udc:gap-2"
              data-testid="chart-legend-item"
            >
              <span
                className="udc:inline-block udc:size-2.5 udc:rounded-sm"
                style={{ background: s.fill }}
              />
              <span className="udc:min-w-0 udc:truncate">{s.name}</span>
              <span className="udc:ml-auto udc:pl-3 udc:text-muted-foreground udc:tabular-nums">
                {pct(s.value)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export interface ChartTableProps extends ChartViewProps {
  /** The table's caption (read by a screen reader, not shown); "<series> by <x>" without one. */
  caption?: string | undefined;
  className?: string | undefined;
}

/**
 * M15: the chart's data as a table, for a host that wants it outside the chart tab: the same
 * aggregated rows the chart draws (categories in its order, time buckets, a pie's slices with Other),
 * every number formatted as the value labels and the axis format it. `{ columns, rows }`, each cell
 * `{ value, text }`; `caption` is "<series> by <x>".
 */
export function useChartTable({
  collection,
  describe,
  rows,
  opts,
  timeZone,
  width = 720,
}: ChartViewProps & { width?: number | undefined }): ChartTableData & { caption: string } {
  const { t, intlLocale } = useI18n();
  const fieldLabel = useFieldLabel(collection);
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const xKind = chartXKind(opts, describe.schema);
  const maxPoints = maxPointsFor(plotWidthOf(width, opts));
  // The heavy part, once per rows / options / width: the same aggregation the chart draws.
  const data = useMemo(
    () =>
      opts.type === "pie"
        ? {
            slices: foldSlices(
              rows,
              opts.category_field ?? "",
              opts.value_field ?? "",
              opts.max_slices,
            ),
          }
        : cartesianData(rows, opts, xKind, maxPoints),
    [rows, opts, xKind, maxPoints],
  );
  if ("slices" in data) {
    const category = opts.category_field ?? "";
    const value = opts.value_field ?? "";
    const labels = {
      category: fieldLabel(category),
      value: fieldLabel(value),
      share: t("APP", "CHART_SHARE"),
      other: t("APP", "CHART_OTHER"),
    };
    return {
      ...pieTable(data.slices, labels, intlLocale),
      caption: t("APP", "CHART_TABLE_CAPTION", { series: labels.value, x: labels.category }),
    };
  }
  const { points, bucket } = data;
  const x = opts.x_field ?? "";
  const seriesLabel = (s: ChartSeries) => fieldLabel(s.field, s.label);
  const when = zonedFormat(
    intlLocale,
    zone,
    bucket >= DAY
      ? { day: "numeric", month: "short", year: "numeric" }
      : {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        },
  );
  const table = cartesianTable(
    points,
    opts,
    { x: fieldLabel(x), series: seriesLabel },
    (v) => (typeof v === "number" ? when.format(v) : String(v)),
    intlLocale,
  );
  return {
    ...table,
    caption: t("APP", "CHART_TABLE_CAPTION", {
      series: opts.series.map(seriesLabel).join(", "),
      x: fieldLabel(x),
    }),
  };
}

/**
 * M15: the chart's data as a plain semantic table (`<table>` with a caption, `scope`d headers, the
 * x of each row as its header): what the chart tab's "Table" shows, exported for a host that
 * wants it elsewhere. Rows already loaded, as `ChartView`.
 */
export function ChartTable(props: ChartTableProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const table = useChartTable({ ...props, width });
  const { opts } = props;
  const colorOf = (key: string) => {
    const i = opts.series.findIndex((s) => s.field === key);
    return i < 0 ? undefined : seriesColor(opts.series[i] as ChartSeries, i);
  };
  return (
    <div
      ref={ref}
      className={cn("udc:px-4 udc:pt-4 udc:pb-2", props.className)}
      data-testid="chart-table-view"
    >
      <table
        className="udc:w-full udc:max-w-3xl udc:border-collapse udc:text-[13px] udc:text-foreground"
        data-testid="chart-table"
        data-type={opts.type}
      >
        <caption className="udc:sr-only">{props.caption ?? table.caption}</caption>
        <thead>
          <tr>
            {table.columns.map((c) => {
              const color = opts.type === "pie" ? undefined : colorOf(c.key);
              return (
                <th
                  key={c.key}
                  scope="col"
                  data-key={c.key}
                  className={cn(
                    "udc:border-b udc:border-border-strong udc:px-3 udc:py-2 udc:text-xs udc:font-medium udc:text-muted-foreground",
                    c.numeric ? "udc:text-right" : "udc:text-left",
                  )}
                >
                  <span className="udc:inline-flex udc:items-center udc:gap-1.5">
                    {color ? (
                      <span
                        aria-hidden
                        className="udc:inline-block udc:size-2 udc:rounded-sm"
                        style={{ background: color }}
                      />
                    ) : null}
                    {c.label}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr key={r.key} data-testid="chart-table-row" data-key={r.key}>
              {r.cells.map((cell, i) => {
                const col = table.columns[i];
                const cls = cn(
                  "udc:border-b udc:border-border udc:px-3 udc:py-1.5",
                  col?.numeric
                    ? "udc:text-right udc:tabular-nums"
                    : "udc:max-w-80 udc:truncate udc:text-left udc:font-normal",
                );
                return i === 0 ? (
                  <th key={col?.key} scope="row" className={cls} title={cell.text}>
                    {cell.text}
                  </th>
                ) : (
                  <td
                    key={col?.key}
                    className={cls}
                    data-testid="chart-table-cell"
                    data-key={col?.key}
                  >
                    {cell.text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
