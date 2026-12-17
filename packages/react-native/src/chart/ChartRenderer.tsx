// The chart renderer on React Native (React Native 15/19, spec 2026-11-30 §5.4, §7.7, §8.4): the
// rows of the filter (and of the window the data view applies) drawn as `chart_options` says, with
// react-native-svg and no chart library. Line, area and bar over a time or a category axis, a pie
// (a donut) with "Other"; two y axes framed per side (`baseline`, `format`); stacks; down-sampling
// to the plot's width. The series model, the frames, the ticks and the palette are headless'
// (`cartesianData`, `maxPointsFor`, `axisFrames`, `timeTicks`, `seriesColor`) and core's
// (`foldSlices`); model.ts places them.
//
// A touch device cannot hover: a press, and a drag across the plot, shows the read-out of the
// point under the finger (its x and every visible series' value, formatted as the table formats
// them); it stays when the finger lifts, until its × or another press. On a pie a tap on a slice
// (or on its legend row) reads that slice. The legend toggles a series. Marks are outside the
// accessibility tree, so the root carries a summary a screen reader and a flow read (spec §7.8).
import {
  type ChartOptions,
  type ColumnConfig,
  chartXKind,
  type DescribeResponse,
  foldSlices,
  type PieSlice,
  type Row,
} from "@jsudc/core";
import {
  axisFrames,
  CHART_SLOTS,
  type ChartPoint,
  COUNT_KEY,
  cartesianData,
  displayText,
  maxPointsFor,
  renderKind,
  seriesColor,
  useTimezone,
  useUdcAllRows,
  useUdcCollection,
  X_KEY,
} from "@jsudc/react/headless";
import { tableSection, useI18n } from "@jsudc/react/i18n";
import { XIcon } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Circle, G, Line, Path, Svg, Rect as SvgRect, Text as SvgText } from "react-native-svg";
import { CellValue } from "../cells/CellValue.js";
import { EmptyState, ErrorState } from "../data-view/states.js";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { MIN_TOUCH } from "../kit/types.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import type { UdcTheme } from "../theme/css.js";
import { resolveToken } from "../theme/resolve.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import {
  arcAt,
  type CartesianSummary,
  cartesianGeometry,
  cartesianSummary,
  nearestIndex,
  type PieSummary,
  pieArcs,
  pieSummary,
  plotRect,
  sidesOf,
} from "./model.js";

/** The screen's padding around the chart's card, and the card's own. */
const OUTER = 12;
const INNER = 8;
/** What the legend and the card's padding take under the plot, in dp. */
const RESERVED = 72;
/** The least height a chart is drawn at, whatever the screen leaves. */
const MIN_HEIGHT = 180;

/**
 * The `chart` tab.
 */
export function ChartRenderer(props: RendererProps) {
  const opts = props.describe.view.chart_options;
  const theme = useUdcTheme();
  const { t } = useI18n();
  if (!opts) {
    return (
      <View testID="chart-missing" style={styles.message}>
        <Text style={{ color: theme.colors.mutedForeground }}>{t("APP", "CHART_NO_OPTIONS")}</Text>
      </View>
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
}: RendererProps & { opts: ChartOptions }) {
  const { Skeleton } = useNativeUiKit();
  const theme = useUdcTheme();
  const { schema, capabilities, view } = describe;
  const xKind = chartXKind(opts, schema);
  // Pages in x order, so a cut by max_rows keeps the start of the window; a pie keeps its biggest.
  const sort = useMemo(
    () =>
      opts.type === "pie"
        ? [{ field: opts.value_field ?? "", dir: "desc" as const }]
        : xKind === "time" && opts.x_field
          ? [{ field: opts.x_field }]
          : [],
    [opts.type, opts.value_field, opts.x_field, xKind],
  );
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

  // The space the screen leaves: the chart is `height_px` dp tall when that fits, else what is
  // left (never less than MIN_HEIGHT; the tab scrolls then).
  // Until the tab is measured, the window's width and the configured height.
  const screen = useWindowDimensions();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((b) => (b && b.width === width && b.height === height ? b : { width, height }));
  };
  const width = Math.max(120, (box?.width ?? screen.width) - 2 * OUTER - 2 * INNER - 2);
  const height = Math.max(
    MIN_HEIGHT,
    Math.min(opts.height_px, (box?.height ?? opts.height_px + RESERVED) - RESERVED - 2 * OUTER),
  );

  const error = q.error && q.rows.length === 0 ? q.error : null;
  const firstLoad = q.isLoading && q.rows.length === 0;
  const empty = !firstLoad && !q.isFetching && q.rows.length === 0;
  return (
    <View testID="chart-tab" style={styles.root} onLayout={onLayout}>
      <AllRowsStatus result={q} />
      {error ? (
        <ErrorState error={error} onRetry={() => void q.refetch()} />
      ) : firstLoad ? (
        <View style={styles.pad}>
          <Skeleton
            testID="chart-loading"
            width="100%"
            height={height}
            radius={theme.radius * 1.5}
          />
        </View>
      ) : empty ? (
        <EmptyState
          collection={collection}
          filtered={filtered}
          onClear={onClearFilters}
          body={opts.empty_label}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.pad}>
          <ChartView
            collection={collection}
            describe={describe}
            rows={q.rows}
            opts={opts}
            width={width}
            height={height}
            range={chartWindow?.range}
            timeZone={chartWindow?.timeZone}
          />
        </ScrollView>
      )}
    </View>
  );
}

/** What `ChartView` draws: rows already loaded, in a box of `width` × `height` dp. */
export interface ChartViewProps {
  collection: string;
  describe: DescribeResponse;
  rows: readonly Row[];
  opts: ChartOptions;
  /** The width of the drawing, in dp. */
  width: number;
  /** The plot's height (with its x labels), in dp. */
  height: number;
  /** The window, when there is one: the time axis spans it. */
  range?: readonly [number | null, number | null] | undefined;
  /** The zone the time axis reads in; the header's (the provider's) without one. */
  timeZone?: string | undefined;
}

/**
 * The chart over rows already loaded: cartesian or pie.
 */
export function ChartView(props: ChartViewProps) {
  return props.opts.type === "pie" ? <PieView {...props} /> : <CartesianView {...props} />;
}

/** `view.columns`' block for `field`, or a bare one: values format as the table does. */
function columnOf(describe: DescribeResponse, field: string): ColumnConfig {
  return describe.view.columns.find((c) => c.field === field) ?? { field };
}

/** A field's name as the table heads it: the collection's dictionary, the series' label, the field. */
function useFieldLabel(collection: string) {
  const { t, tMaybe } = useI18n();
  const section = tableSection(collection);
  return useCallback(
    (field: string, label?: string) => tMaybe(section, field) ?? label ?? t(section, field),
    [t, tMaybe, section],
  );
}

/** A value as plain text, formatted as its column (the summary, a row's accessible label). */
function usePlain(describe: DescribeResponse) {
  const { locale, intlLocale, datePatterns } = useI18n();
  const { timeZone } = useTimezone();
  return useCallback(
    (field: string, value: unknown) => {
      const col = columnOf(describe, field);
      const def = describe.schema.fields[field];
      return displayText(
        value,
        col,
        renderKind(col, def),
        locale,
        intlLocale,
        timeZone,
        datePatterns,
      );
    },
    [describe, locale, intlLocale, timeZone, datePatterns],
  );
}

/** The x of a touch on the plot, in the drawing's dp. */
const touchX = (e: GestureResponderEvent) => e.nativeEvent.locationX;

/**
 * Press-and-drag handlers: a press (and every move while it lasts) calls `at` with where the
 * finger is; the drag is the plot's, not the screen's scroll.
 */
function touchHandlers(at: (x: number, y: number) => void) {
  return {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => at(touchX(e), e.nativeEvent.locationY),
    onResponderMove: (e: GestureResponderEvent) => at(touchX(e), e.nativeEvent.locationY),
  };
}

function CartesianView({
  collection,
  describe,
  rows,
  opts,
  width,
  height,
  range,
  timeZone,
}: ChartViewProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const header = useTimezone().timeZone;
  const zone = timeZone ?? header;
  const fieldLabel = useFieldLabel(collection);
  const plain = usePlain(describe);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [active, setActive] = useState<number | null>(null);
  const xKind = chartXKind(opts, describe.schema);
  const plot = plotRect(width, height, sidesOf(opts));
  const { points, bucket } = useMemo(
    () => cartesianData(rows, opts, xKind, maxPointsFor(plot.width)),
    [rows, opts, xKind, plot.width],
  );
  const geometry = useMemo(
    () =>
      cartesianGeometry({
        points,
        opts,
        xKind,
        hidden,
        frames: axisFrames(points, opts, hidden),
        width,
        height,
        range,
        timeZone: zone,
        intlLocale,
      }),
    [points, opts, xKind, hidden, width, height, range, zone, intlLocale],
  );
  // New rows (a poll, another window) move the points: the read-out goes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on new points only.
  useEffect(() => setActive(null), [points]);
  const colors = opts.series.map((s, i) => resolveToken(seriesColor(s, i), theme));
  const labelOf = (field: string) =>
    fieldLabel(field, opts.series.find((s) => s.field === field)?.label);
  const summary = cartesianSummary(geometry, points, opts, hidden, labelOf, plain);
  const toggle = (field: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (!next.delete(field)) next.add(field);
      return next;
    });
  const sides = sidesOf(opts);
  const { plot: p, x, y } = geometry;
  const grid = y.left ?? y.right;
  const font = fontFamilyOf(theme, "sans");
  const point = active === null ? undefined : points[active];
  const activeX = active === null ? null : (x.xs[active] ?? null);
  const anchorOf = (at: number) =>
    at < p.x + 12 && !y.left ? "start" : at > p.x + p.width - 12 && !y.right ? "end" : "middle";

  return (
    <View
      testID="chart"
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      <View
        testID="chart-summary"
        accessible
        accessibilityLabel={cartesianText(kt, summary)}
        style={styles.summary}
      />
      <View style={{ width, height }}>
        <Svg width={width} height={height}>
          {grid?.ticks.map((tk) => (
            <Line
              key={`g${tk.at}`}
              x1={p.x}
              x2={p.x + p.width}
              y1={tk.at}
              y2={tk.at}
              stroke={c.border}
              strokeWidth={StyleSheet.hairlineWidth * 2}
            />
          ))}
          <Line
            x1={p.x}
            x2={p.x + p.width}
            y1={p.y + p.height}
            y2={p.y + p.height}
            stroke={c.borderStrong}
            strokeWidth={1}
          />
          {(["left", "right"] as const).map((side) =>
            y[side]?.ticks.map((tk) => (
              <SvgText
                key={`${side}${tk.at}`}
                x={side === "left" ? p.x - 6 : p.x + p.width + 6}
                y={tk.at + 3.5}
                fontSize={10}
                fontFamily={font}
                fill={c.mutedForeground}
                textAnchor={side === "left" ? "end" : "start"}
              >
                {tk.label}
              </SvgText>
            )),
          )}
          {x.ticks.map((tk) => (
            <SvgText
              key={`x${tk.at}`}
              x={tk.at}
              y={p.y + p.height + 15}
              fontSize={10}
              fontFamily={font}
              fill={c.mutedForeground}
              textAnchor={anchorOf(tk.at)}
            >
              {tk.label}
            </SvgText>
          ))}
          {geometry.series.map((s) =>
            s.hidden ? null : (
              <G key={s.field}>
                {s.area ? (
                  <Path
                    testID={`chart-area-${s.field}`}
                    d={s.area}
                    fill={colors[s.index]}
                    fillOpacity={0.16}
                    stroke="none"
                  />
                ) : null}
                {s.line ? (
                  <Path
                    testID={`chart-line-${s.field}`}
                    d={s.line}
                    fill="none"
                    stroke={colors[s.index]}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ) : null}
                {s.bars.map((b) => (
                  <SvgRect
                    key={b.point}
                    testID={`chart-bar-${s.field}`}
                    x={b.x}
                    y={b.y}
                    width={b.width}
                    height={b.height}
                    rx={opts.series[s.index]?.stack ? 0 : Math.min(2, b.width / 2)}
                    fill={colors[s.index]}
                    fillOpacity={active === null || active === b.point ? 1 : 0.55}
                  />
                ))}
              </G>
            ),
          )}
          {activeX !== null ? (
            <G>
              <Line
                x1={activeX}
                x2={activeX}
                y1={p.y}
                y2={p.y + p.height}
                stroke={c.borderStrong}
                strokeDasharray="3,3"
              />
              {opts.type !== "bar"
                ? geometry.series.map((s) => {
                    const d = active === null ? null : s.dots[active];
                    return d && !s.hidden ? (
                      <Circle
                        key={s.field}
                        cx={d.x}
                        cy={d.y}
                        r={4}
                        fill={colors[s.index]}
                        stroke={c.surface}
                        strokeWidth={2}
                      />
                    ) : null;
                  })
                : null}
            </G>
          ) : null}
        </Svg>
        <View
          testID="chart-plot"
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={kt("CHART_PLOT")}
          style={[StyleSheet.absoluteFill]}
          {...touchHandlers((at) => {
            const i = nearestIndex(x.xs, at);
            setActive(i < 0 ? null : i);
          })}
        />
        {point && active !== null ? (
          <Readout
            side={(activeX ?? 0) > width / 2 ? "left" : "right"}
            onClose={() => setActive(null)}
          >
            <View
              testID="chart-readout-x"
              accessible
              accessibilityLabel={plain(opts.x_field ?? "", xValue(point))}
            >
              <ReadoutValue
                describe={describe}
                field={opts.x_field ?? ""}
                value={xValue(point)}
                muted
              />
            </View>
            {opts.series.map((s, i) =>
              hidden.has(s.field) ? null : (
                <View
                  key={s.field}
                  testID={`chart-readout-${s.field}`}
                  accessible
                  accessibilityLabel={`${labelOf(s.field)} ${plain(s.field, point[s.field])}`}
                  style={styles.readoutRow}
                >
                  <View style={[styles.dot, { backgroundColor: colors[i] }]} />
                  <Text
                    numberOfLines={1}
                    style={[styles.readoutLabel, { color: c.foreground, fontFamily: font }]}
                  >
                    {labelOf(s.field)}
                  </Text>
                  <ReadoutValue describe={describe} field={s.field} value={point[s.field]} />
                </View>
              ),
            )}
            {Number(point[COUNT_KEY] ?? 1) > 1 ? (
              <Text style={[styles.readoutNote, { color: c.mutedForeground }]}>
                {t(
                  "APP",
                  bucket === 0
                    ? "CHART_CATEGORY_ROWS"
                    : bucket > 1
                      ? "CHART_BUCKET_ROWS"
                      : "CHART_MERGED_ROWS",
                  { count: Number(point[COUNT_KEY]) },
                )}
              </Text>
            ) : null}
          </Readout>
        ) : null}
      </View>
      {/* One series needs no legend: the tab and the axis name it. */}
      {opts.legend && opts.series.length > 1 ? (
        <View testID="chart-legend" style={styles.legend}>
          {opts.series.map((s, i) => {
            const off = hidden.has(s.field);
            return (
              <Pressable
                key={s.field}
                testID={`chart-legend-${s.field}`}
                accessibilityRole="switch"
                accessibilityState={{ checked: !off }}
                accessibilityLabel={labelOf(s.field)}
                onPress={() => toggle(s.field)}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.legendItem,
                  pressed ? { backgroundColor: c.hover } : null,
                ]}
              >
                <View
                  style={[
                    opts.type === "line" ? styles.swatchLine : styles.swatch,
                    { backgroundColor: colors[i], opacity: off ? 0.3 : 1 },
                  ]}
                />
                <Text
                  style={[
                    styles.legendText,
                    {
                      color: off ? c.mutedForeground : c.foreground,
                      fontFamily: font,
                      textDecorationLine: off ? "line-through" : "none",
                    },
                  ]}
                >
                  {labelOf(s.field)}
                  {sides.length > 1 ? (
                    <Text style={{ color: c.mutedForeground }}>
                      {s.axis === "left" ? " ◂" : " ▸"}
                    </Text>
                  ) : null}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** A point's x as its column reads it: an instant as an ISO string, a category as it is. */
function xValue(point: ChartPoint): unknown {
  const v = point[X_KEY];
  return typeof v === "number" ? new Date(v).toISOString() : v;
}

/** The read-out's box, over the side of the plot the finger is not on. */
function Readout({
  side,
  onClose,
  children,
}: {
  side: "left" | "right";
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { IconButton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const kt = useKitT();
  return (
    <View
      testID="chart-readout"
      style={[
        styles.readout,
        side === "left" ? { left: 4 } : { right: 4 },
        {
          backgroundColor: c.surfaceRaised,
          borderColor: c.border,
          borderRadius: theme.radius,
          shadowColor: c.shadowPin,
        },
      ]}
    >
      <View style={styles.readoutBody}>{children}</View>
      <IconButton
        testID="chart-readout-close"
        icon={XIcon}
        label={kt("CHART_READOUT_CLOSE")}
        variant="ghost"
        onPress={onClose}
      />
    </View>
  );
}

function ReadoutValue({
  describe,
  field,
  value,
  muted,
}: {
  describe: DescribeResponse;
  field: string;
  value: unknown;
  muted?: boolean;
}) {
  return (
    <View style={[styles.readoutValue, muted ? styles.readoutX : null]}>
      <CellValue
        value={value}
        column={columnOf(describe, field)}
        def={describe.schema.fields[field]}
      />
    </View>
  );
}

/** The summary's words: the chart, each series, the x labels and the y axes. */
function cartesianText(kt: ReturnType<typeof useKitT>, s: CartesianSummary): string {
  const parts = [kt("CHART_SUMMARY", { type: s.type, points: s.points })];
  for (const x of s.series) {
    const side = kt(x.side === "left" ? "CHART_LEFT" : "CHART_RIGHT");
    parts.push(
      x.hidden
        ? kt("CHART_SUMMARY_HIDDEN", { name: x.label, side })
        : kt("CHART_SUMMARY_SERIES", {
            name: x.label,
            side,
            points: x.points,
            last: x.last ?? "—",
          }),
    );
  }
  parts.push(kt("CHART_SUMMARY_TICKS", { ticks: s.xTicks.join(", ") }));
  for (const a of s.axes) {
    parts.push(
      kt("CHART_SUMMARY_AXIS", {
        side: kt(a.side === "left" ? "CHART_LEFT" : "CHART_RIGHT"),
        from: a.from,
        to: a.to,
      }),
    );
  }
  return parts.join("; ");
}

function pieText(kt: ReturnType<typeof useKitT>, s: PieSummary): string {
  return [
    kt("CHART_SUMMARY_PIE", { slices: s.slices.length }),
    ...s.slices.map((x) => `${x.label} ${x.value}`),
  ].join("; ");
}

/** The colour of slice `i`; "Other" is the muted tone. */
function sliceColor(theme: UdcTheme, s: PieSlice, i: number): string {
  return s.other
    ? theme.colors.semMuted
    : resolveToken(`var(--chart-${(i % CHART_SLOTS) + 1})`, theme);
}

function PieView({ collection, describe, rows, opts, width, height }: ChartViewProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const fieldLabel = useFieldLabel(collection);
  const plain = usePlain(describe);
  const font = fontFamilyOf(theme, "sans");
  const category = opts.category_field ?? "";
  const value = opts.value_field ?? "";
  const slices = useMemo(
    () => foldSlices(rows, category, value, opts.max_slices),
    [rows, category, value, opts.max_slices],
  );
  const [active, setActive] = useState<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on new slices only.
  useEffect(() => setActive(null), [slices]);
  const sum = slices.reduce((s, x) => s + x.value, 0);
  const pct = (v: number) =>
    new Intl.NumberFormat(intlLocale, { style: "percent", maximumFractionDigits: 1 }).format(
      sum > 0 ? v / sum : 0,
    );
  const nameOf = (s: PieSlice) => (s.other ? t("APP", "CHART_OTHER") : s.category || "—");
  const size = Math.min(width, height);
  const center = { x: width / 2, y: size / 2 };
  const r = Math.max(40, size / 2 - 6);
  const r0 = r * 0.58;
  const arcs = useMemo(
    () =>
      pieArcs(
        slices.map((s) => s.value),
        { x: width / 2, y: size / 2 },
        r,
        r0,
      ),
    [slices, width, size, r, r0],
  );
  const summary = pieSummary(slices, nameOf, (v) => plain(value, v));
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
  const picked = active === null ? undefined : slices[active];
  return (
    <View
      testID="chart"
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      <View
        testID="chart-summary"
        accessible
        accessibilityLabel={pieText(kt, summary)}
        style={styles.summary}
      />
      <View style={{ width, height: size }}>
        <Svg width={width} height={size}>
          {arcs.map((a, i) => {
            const s = slices[i] as PieSlice;
            return a.path ? (
              <Path
                key={s.other ? "__other" : s.category}
                testID="chart-arc"
                d={a.path}
                fill={sliceColor(theme, s, i)}
                fillOpacity={active === null || active === i ? 1 : 0.4}
                stroke={c.surface}
                strokeWidth={2}
              />
            ) : null;
          })}
          {picked ? (
            <>
              <SvgText
                x={center.x}
                y={center.y - 4}
                fontSize={12}
                fontFamily={font}
                fill={c.mutedForeground}
                textAnchor="middle"
              >
                {nameOf(picked).slice(0, 18)}
              </SvgText>
              <SvgText
                x={center.x}
                y={center.y + 14}
                fontSize={15}
                fontWeight="700"
                fontFamily={font}
                fill={c.foreground}
                textAnchor="middle"
              >
                {pct(picked.value)}
              </SvgText>
            </>
          ) : null}
        </Svg>
        <View
          testID="chart-plot"
          accessible
          accessibilityLabel={kt("CHART_PLOT")}
          style={StyleSheet.absoluteFill}
          {...touchHandlers((px, py) => {
            const i = arcAt(arcs, center, r, r0, { x: px, y: py });
            if (i >= 0) setActive(i);
          })}
        />
        {picked && active !== null ? (
          <Readout side="left" onClose={() => setActive(null)}>
            <Text
              testID="chart-readout-x"
              numberOfLines={1}
              style={[styles.readoutTitle, { color: c.foreground, fontFamily: font }]}
            >
              {nameOf(picked)}
            </Text>
            <View
              testID={`chart-readout-${value}`}
              accessible
              accessibilityLabel={`${fieldLabel(value)} ${plain(value, picked.value)} · ${pct(picked.value)}`}
              style={styles.readoutRow}
            >
              <Text style={[styles.readoutLabel, { color: c.mutedForeground, fontFamily: font }]}>
                {fieldLabel(value)}
              </Text>
              <ReadoutValue describe={describe} field={value} value={picked.value} />
              <Text style={{ color: c.mutedForeground, fontFamily: font }}>
                {` · ${pct(picked.value)}`}
              </Text>
            </View>
            {picked.other ? (
              <Text style={[styles.readoutNote, { color: c.mutedForeground }]}>
                {t("APP", "CHART_OTHER_COUNT", { count: picked.count })}
              </Text>
            ) : null}
          </Readout>
        ) : null}
      </View>
      {opts.legend ? (
        <View testID="chart-legend" style={styles.pieLegend}>
          {slices.map((s, i) => (
            <Pressable
              key={s.other ? "__other" : s.category}
              testID={`chart-slice-${i}`}
              accessibilityRole="button"
              accessibilityState={{ selected: active === i }}
              accessibilityLabel={`${nameOf(s)} ${pct(s.value)}`}
              onPress={() => setActive(active === i ? null : i)}
              style={({ pressed }) => [
                styles.sliceRow,
                pressed || active === i ? { backgroundColor: c.hover } : null,
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: sliceColor(theme, s, i) }]} />
              <Text
                numberOfLines={1}
                style={[styles.sliceName, { color: c.foreground, fontFamily: font }]}
              >
                {nameOf(s)}
              </Text>
              <Text style={[styles.slicePct, { color: c.mutedForeground, fontFamily: font }]}>
                {pct(s.value)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pad: { padding: OUTER },
  message: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  card: {
    padding: INNER,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  // At the top-left corner: always on screen, whatever the card's height (a pie's legend).
  summary: { position: "absolute", left: 0, top: 0, width: 1, height: 1 },
  readout: {
    position: "absolute",
    top: 4,
    maxWidth: "70%",
    flexDirection: "row",
    alignItems: "flex-start",
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 10,
    paddingVertical: 6,
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  readoutBody: { flexShrink: 1, gap: 3, paddingTop: 4 },
  readoutRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  readoutLabel: { fontSize: 12, flexShrink: 1 },
  readoutTitle: { fontSize: 13, fontWeight: "600" },
  readoutValue: { marginLeft: "auto" },
  readoutX: { marginLeft: 0 },
  readoutNote: { fontSize: 11, marginTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: 4,
    marginTop: 4,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  legendText: { fontSize: 13 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  swatchLine: { width: 14, height: 3, borderRadius: 2 },
  pieLegend: { marginTop: 8, alignSelf: "stretch" },
  sliceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  sliceName: { flex: 1, fontSize: 13 },
  slicePct: { fontSize: 13, fontVariant: ["tabular-nums"] },
});
