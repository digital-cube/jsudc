// The map renderer on React Native (spec 2026-11-30 §5.4, §7.7, §8.4): MapLibre over raster tiles
// (OpenStreetMap's by default), every row with a position as a circle or a turned aeroplane. The
// markers are layers over GeoJSON sources, not one view per marker: a circle layer whose radius
// and colour are data (`markerRadius`, `markerTone` through the theme), a symbol layer of an SDF
// aeroplane turned by `rotate_field`, a line layer of trails (every marker's up to 300, then only
// the selected one's). The model is headless' and the web's: `toMarkers`, `trailMarkers`,
// `boundsOf`, `initialView`, `regionById`, `regionAt`.
//
// A tap on a marker opens a card over the map (`popup_fields`, drawn by `CellValue`); a tap
// elsewhere closes it. The view's regions are chips that fly there, "Fit all" frames every marker.
// A poll (`refresh_interval_ms`) replaces the sources' data: the markers move in place, the
// camera (uncontrolled after it opens) and the selection (an id) stay. A map's layers are outside
// the accessibility tree, so the root carries a summary a screen reader and a flow read (§7.8).
import type { ColumnColor, DescribeResponse, LatLng, MapOptions, Row } from "@jsudc/core";
import {
  displayText,
  initialView,
  type MapMarker,
  regionById,
  renderKind,
  toMarkers,
  useTimezone,
  useUdcAllRows,
} from "@jsudc/react/headless";
import { tableSection, useI18n } from "@jsudc/react/i18n";
import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map as MapLibreMap,
  type ViewStateChangeEvent,
} from "@maplibre/maplibre-react-native";
import { MaximizeIcon, XIcon } from "lucide-react-native";
import { type ComponentType, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  Linking,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CellValue } from "../cells/CellValue.js";
import { EmptyState, ErrorState } from "../data-view/states.js";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { toneColors } from "../kit/styles.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import {
  fitView,
  fromCameraZoom,
  type MapSummary,
  type MapTiles,
  mapSummary,
  markerBounds,
  markerCollection,
  OSM_TILE_SOURCE,
  planeCollection,
  rasterStyle,
  toCameraZoom,
  trailCollection,
  viewState,
} from "./model.js";

/** A fly to a region or to every marker: the web's 0.6 s. */
const FLY_MS = 600;

/**
 * The `map` tab over `tiles` (OpenStreetMap's by default).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function MapRenderer(props: RendererProps & { tiles?: MapTiles | undefined }) {
  const opts = props.describe.view.map_options;
  const theme = useUdcTheme();
  const { t } = useI18n();
  if (!opts) {
    return (
      <View testID="map-missing" style={styles.message}>
        <Text style={{ color: theme.colors.mutedForeground }}>{t("APP", "MAP_NO_OPTIONS")}</Text>
      </View>
    );
  }
  return <MapView {...props} opts={opts} tiles={props.tiles ?? OSM_TILE_SOURCE} />;
}

/** The component of a definition drawing over `tiles`. @experimental */
export function mapComponentFor(tiles: MapTiles): ComponentType<RendererProps> {
  // biome-ignore lint/correctness/noComponentHookFactories: made once per definition (module scope), not per render.
  const Component = (props: RendererProps) => <MapRenderer {...props} tiles={tiles} />;
  Component.displayName = "MapRenderer";
  return Component;
}

function MapView({
  collection,
  describe,
  filter,
  listSearch,
  sort,
  filtered,
  onClearFilters,
  onCount,
  opts,
  tiles,
}: RendererProps & { opts: MapOptions; tiles: MapTiles }) {
  const { Button, Chip, Skeleton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const kt = useKitT();

  const q = useUdcAllRows({
    collection,
    filter,
    sort,
    capabilities: describe.capabilities,
    max: opts.max_rows,
    refetchInterval: describe.view.refresh_interval_ms,
    search: listSearch,
  });
  const rowColor = describe.view.row_color;
  const markers = useMemo(() => toMarkers(q.rows, opts, rowColor), [q.rows, opts, rowColor]);

  useEffect(() => {
    onCount(
      q.total === null
        ? null
        : {
            shown: markers.length,
            total: q.total,
            unit: "map",
            fetchedAt: q.fetchedAt,
            stale: q.stale,
          },
    );
  }, [onCount, markers.length, q.total, q.fetchedAt, q.stale]);
  useEffect(() => () => onCount(null), [onCount]);

  // --- selection: an id, so a poll that moves the row keeps it -------------------------------
  const [selected, setSelected] = useState<string | null>(null);
  const selectedMarker = selected ? markers.find((m) => m.id === selected) : undefined;
  // A selection the filter took away goes with it.
  useEffect(() => {
    if (selected && !selectedMarker && !q.isFetching) setSelected(null);
  }, [selected, selectedMarker, q.isFetching]);

  // --- the layers' data ----------------------------------------------------------------------
  const colorOf = useCallback(
    (tone: ColumnColor) => toneColors(theme, tone === "default" ? "accent" : tone).fg,
    [theme],
  );
  const points = useMemo(
    () => markerCollection(markers, colorOf, selected),
    [markers, colorOf, selected],
  );
  const trails = useMemo(
    () => trailCollection(markers, colorOf, selected),
    [markers, colorOf, selected],
  );

  // --- the camera: opened on the view's start, then the user's ------------------------------
  const start = useMemo(() => initialView(opts), [opts]);
  const camera = useRef<CameraRef>(null);
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [view, setView] = useState(() => viewState(opts, start.center, start.zoom));
  // The aeroplanes are polygons sized for a zoom: built again when the camera settles on another.
  const planes = useMemo(
    () => planeCollection(markers, colorOf, selected, view.zoom, opts.icon_size),
    [markers, colorOf, selected, view.zoom, opts.icon_size],
  );

  const moveTo = useCallback(
    (center: LatLng, zoom: number, animate: boolean) => {
      // The view is known before the camera reports it (the region chip is on at once), and a
      // camera not yet attached is not an error to show.
      setView(viewState(opts, center, zoom));
      try {
        const stop = {
          center: [center[1], center[0]] as [number, number],
          zoom: toCameraZoom(zoom),
        };
        if (animate) camera.current?.flyTo({ ...stop, duration: FLY_MS });
        else camera.current?.jumpTo(stop);
      } catch {
        // The native camera is not attached yet: the next layout or poll fits again.
      }
    },
    [opts],
  );

  const fitAll = useCallback(
    (animate: boolean) => {
      const fit = size ? fitView(markerBounds(markers), size.width, size.height) : null;
      if (fit) moveTo(fit.center, fit.zoom, animate);
      return fit !== null;
    },
    [markers, size, moveTo],
  );

  // Fit once, when the first rows arrive; later filters leave the view where the user put it.
  const fitted = useRef(false);
  useEffect(() => {
    if (!opts.fit_bounds || fitted.current || !ready || markers.length === 0) return;
    if (fitAll(false)) fitted.current = true;
  }, [opts.fit_bounds, ready, markers.length, fitAll]);

  const flyToRegion = (id: string) => {
    const r = regionById(opts, id);
    if (r) moveTo(r.center, r.zoom, true);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s && s.width === width && s.height === height ? s : { width, height }));
  };

  // --- taps: a marker opens its card, anywhere else closes it --------------------------------
  const onMarkerPress = (e: {
    nativeEvent: { features?: readonly { properties?: unknown }[] };
    stopPropagation?: () => void;
  }) => {
    e.stopPropagation?.();
    const hit = topmost(e.nativeEvent.features ?? []);
    if (hit) setSelected(hit);
  };
  const onMapPress = (e: { nativeEvent: object }) => {
    // A press a marker took bubbles here with its features: the card it opened stays.
    const features = (e.nativeEvent as { features?: unknown[] }).features;
    if (features && features.length > 0) return;
    setSelected(null);
  };

  const summary = mapSummary(markers, trails, view, selected);
  const firstLoad = q.isLoading && q.rows.length === 0;
  const error = q.error && q.rows.length === 0 ? q.error : null;
  const empty = !firstLoad && !error && !q.isFetching && q.rows.length === 0;
  const regions = opts.regions ?? [];
  const style = useMemo(() => rasterStyle(tiles, c.muted), [tiles, c.muted]);
  const sans = fontFamilyOf(theme, "sans");

  return (
    <View testID="map" style={styles.root}>
      <AllRowsStatus result={q} />
      <View testID="map-toolbar" style={[styles.toolbar, { borderBottomColor: c.border }]}>
        {regions.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityLabel={t("APP", "MAP_REGIONS")}
            contentContainerStyle={styles.regions}
            style={styles.regionScroll}
          >
            {regions.map((r) => (
              <Chip
                key={r.id}
                testID={`map-region-${r.id}`}
                label={r.label}
                selected={view.region === r.id}
                onPress={() => flyToRegion(r.id)}
              />
            ))}
          </ScrollView>
        ) : (
          <View style={styles.regionScroll} />
        )}
        <Button
          testID="map-fit-all"
          size="sm"
          variant="ghost"
          icon={MaximizeIcon}
          label={t("APP", "MAP_FIT_ALL")}
          disabled={markers.length === 0}
          onPress={() => fitAll(true)}
        />
        {/* What a flow cannot see: the layers. Read by a screen reader and asserted by a flow. */}
        <View
          testID="map-summary"
          accessible
          accessibilityLabel={summaryText(kt, summary)}
          style={styles.summary}
        />
      </View>
      <View testID="map-stage" style={styles.stage} onLayout={onLayout}>
        <MapLibreMap
          testID="map-canvas"
          style={StyleSheet.absoluteFill}
          mapStyle={style}
          attribution={false}
          logo={false}
          compass={false}
          touchPitch={false}
          onPress={onMapPress}
          onDidFinishLoadingMap={() => setReady(true)}
          onRegionDidChange={(e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
            const { center, zoom } = e.nativeEvent;
            setView(viewState(opts, [center[1], center[0]], fromCameraZoom(zoom)));
          }}
        >
          <Camera
            ref={camera}
            initialViewState={{
              center: [start.center[1], start.center[0]],
              zoom: toCameraZoom(start.zoom),
            }}
          />
          <GeoJSONSource id="udc-trails" data={trails}>
            <Layer
              type="line"
              id="udc-trail"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": ["case", ["get", "active"], 2.5, 1.5],
                "line-opacity": ["case", ["get", "active"], 0.9, 0.55],
              }}
            />
          </GeoJSONSource>
          <GeoJSONSource id="udc-markers" data={points} onPress={onMarkerPress}>
            <Layer
              type="circle"
              id="udc-circles"
              filter={["==", ["get", "kind"], "circle"]}
              layout={{ "circle-sort-key": ["get", "order"] }}
              paint={{
                "circle-radius": ["get", "radius"],
                "circle-color": ["get", "color"],
                "circle-opacity": ["case", ["get", "selected"], 0.7, 0.4],
                "circle-stroke-color": [
                  "case",
                  ["get", "selected"],
                  c.foreground,
                  ["get", "color"],
                ],
                "circle-stroke-width": ["case", ["get", "selected"], 2.5, 1.5],
              }}
            />
          </GeoJSONSource>
          <GeoJSONSource id="udc-planes" data={planes} onPress={onMarkerPress}>
            <Layer
              type="fill"
              id="udc-planes"
              layout={{ "fill-sort-key": ["get", "order"] }}
              paint={{ "fill-color": ["get", "color"], "fill-opacity": 0.95 }}
            />
            <Layer
              type="line"
              id="udc-planes-edge"
              layout={{ "line-join": "round" }}
              paint={{
                "line-color": ["case", ["get", "selected"], c.foreground, c.surface],
                "line-width": ["case", ["get", "selected"], 1.5, 0.75],
              }}
            />
          </GeoJSONSource>
        </MapLibreMap>
        <Pressable
          testID="map-attribution"
          accessibilityRole="link"
          accessibilityLabel={tiles.attribution}
          onPress={
            tiles.attributionUrl
              ? () => void Linking.openURL(tiles.attributionUrl as string)
              : undefined
          }
          style={[styles.attribution, { backgroundColor: `${c.surface}cc` }]}
        >
          <Text style={[styles.attributionText, { color: c.foreground, fontFamily: sans }]}>
            {tiles.attribution}
          </Text>
        </Pressable>
        {firstLoad ? (
          <View testID="map-skeleton" style={[StyleSheet.absoluteFill, styles.cover]}>
            <Skeleton width="100%" height={size?.height ?? 320} radius={theme.radius * 1.5} />
          </View>
        ) : null}
        {error || empty ? (
          <View
            style={[
              StyleSheet.absoluteFill,
              styles.overlay,
              { backgroundColor: `${c.background}b3` },
            ]}
          >
            <View
              style={[
                styles.overlayCard,
                {
                  backgroundColor: c.surface,
                  borderColor: c.border,
                  borderRadius: theme.radius * 2,
                },
              ]}
            >
              {error ? (
                <ErrorState error={error} onRetry={() => void q.refetch()} />
              ) : (
                <EmptyState collection={collection} filtered={filtered} onClear={onClearFilters} />
              )}
            </View>
          </View>
        ) : null}
        {selectedMarker ? (
          <MarkerCard
            marker={selectedMarker}
            collection={collection}
            describe={describe}
            opts={opts}
            onClose={() => setSelected(null)}
          />
        ) : null}
      </View>
    </View>
  );
}

/** The marker on top among those under a finger: the selected one, else the last drawn. */
function topmost(features: readonly { properties?: unknown }[]): string | null {
  let best: { id: string; order: number } | null = null;
  for (const f of features) {
    const p = f.properties as { id?: unknown; order?: unknown } | null | undefined;
    if (!p || typeof p.id !== "string") continue;
    const order = typeof p.order === "number" ? p.order : 0;
    if (!best || order > best.order) best = { id: p.id, order };
  }
  return best?.id ?? null;
}

/** The summary's words: what is drawn, the view, and the selection. */
function summaryText(kt: ReturnType<typeof useKitT>, s: MapSummary): string {
  const parts = [
    kt("MAP_SUMMARY", {
      shown: s.shown,
      planes: s.planes,
      turned: s.turned,
      trails: s.trails,
    }),
  ];
  if (s.shown > s.planes)
    parts.push(kt("MAP_SUMMARY_SIZES", { min: s.minRadius, max: s.maxRadius }));
  parts.push(kt("MAP_SUMMARY_VIEW", { zoom: s.zoom, region: s.region ?? "—" }));
  parts.push(
    s.selected
      ? kt("MAP_SUMMARY_SELECTED", { id: s.selected, points: s.selectedTrail })
      : kt("MAP_SUMMARY_NONE"),
  );
  return parts.join("; ");
}

/**
 * The card of a tapped marker, over the foot of the map: `popup_fields` (else the first four
 * columns) as the table formats them, the first as its title. The web's popup.
 */
function MarkerCard({
  marker,
  collection,
  describe,
  opts,
  onClose,
}: {
  marker: MapMarker;
  collection: string;
  describe: DescribeResponse;
  opts: MapOptions;
  onClose: () => void;
}) {
  const { IconButton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t, locale, intlLocale } = useI18n();
  const { timeZone } = useTimezone();
  const kt = useKitT();
  const { view, schema } = describe;
  const row: Row = marker.row;
  // A row read as one ("City: Niš"): a screen reader says the label with the value, and a flow
  // reads the same words off the row.
  const plain = (field: string) => {
    const v = row[field];
    if (v === null || v === undefined || v === "") return "—";
    const col = column(field);
    return displayText(v, col, renderKind(col, schema.fields[field]), locale, intlLocale, timeZone);
  };
  const section = tableSection(collection);
  const fields = (opts.popup_fields ?? view.columns.slice(0, 4).map((col) => col.field)).filter(
    (f) => schema.fields[f],
  );
  const column = (field: string) => view.columns.find((col) => col.field === field) ?? { field };
  const [head, ...rest] = fields;
  const sans = fontFamilyOf(theme, "sans");
  const edge = toneColors(theme, marker.tone === "default" ? "accent" : marker.tone).fg;
  return (
    <View
      testID="map-popup"
      accessibilityLabel={kt("MAP_CARD")}
      style={[
        styles.card,
        {
          backgroundColor: c.surfaceRaised,
          borderColor: c.border,
          borderLeftColor: edge,
          borderRadius: theme.radius * 2,
        },
      ]}
    >
      <View style={styles.cardHead}>
        <View style={styles.cardTitle}>
          {head ? (
            <View
              testID={`map-popup-${head}`}
              collapsable={false}
              accessible
              accessibilityRole="header"
              accessibilityLabel={plain(head)}
            >
              <CellValue
                value={row[head]}
                column={column(head)}
                def={schema.fields[head]}
                row={row}
                collection={collection}
                surface="card"
              />
            </View>
          ) : null}
          {/* The row's id, for a flow to match the card to the summary's selection. */}
          <Text
            testID="map-popup-id"
            numberOfLines={1}
            style={[styles.cardId, { color: c.mutedForeground, fontFamily: sans }]}
          >
            {row.__meta.id}
          </Text>
        </View>
        <IconButton
          testID="map-popup-close"
          icon={XIcon}
          label={kt("CLOSE")}
          variant="ghost"
          onPress={onClose}
        />
      </View>
      {rest.map((field) => (
        <View
          key={field}
          testID={`map-popup-${field}`}
          accessible
          accessibilityLabel={`${t(section, field)}: ${plain(field)}`}
          style={[styles.cardRow, { borderTopColor: c.border }]}
        >
          <Text style={[styles.cardLabel, { color: c.mutedForeground, fontFamily: sans }]}>
            {t(section, field)}
          </Text>
          <View style={styles.cardValue}>
            <CellValue
              value={row[field]}
              column={{ ...column(field), align: "right" }}
              def={schema.fields[field]}
              row={row}
              collection={collection}
              surface="card"
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  message: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  regionScroll: { flex: 1 },
  regions: { gap: 6, alignItems: "center" },
  summary: { position: "absolute", right: 0, bottom: 0, width: 1, height: 1 },
  stage: { flex: 1, overflow: "hidden" },
  attribution: {
    position: "absolute",
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderTopLeftRadius: 4,
  },
  attributionText: { fontSize: 10 },
  cover: { padding: 12 },
  overlay: { alignItems: "center", justifyContent: "center", padding: 16 },
  overlayCard: { borderWidth: 1, alignSelf: "stretch", maxHeight: "80%" },
  card: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 24,
    paddingLeft: 12,
    paddingRight: 4,
    paddingBottom: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 4 },
  cardTitle: { flex: 1, paddingTop: 8 },
  cardId: { fontSize: 11 },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    minHeight: 28,
    marginRight: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
  },
  cardLabel: { fontSize: 12, flexShrink: 0 },
  cardValue: { flexShrink: 1, alignItems: "flex-end" },
});
