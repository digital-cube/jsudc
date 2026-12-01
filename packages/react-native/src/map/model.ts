// The map renderer's model on React Native (spec 2026-11-30 §5.4, §7.7, §8.4): headless' markers
// (`toMarkers`, `trailMarkers`, `boundsOf`) as the GeoJSON MapLibre draws as layers, the OSM raster
// style, and the camera arithmetic the web gets from Leaflet (`fitBounds` with a padding and a
// zoom cap). Nothing here imports MapLibre: it is plain data, tested under Vitest.
import type { ColumnColor, LatLng, MapOptions } from "@jsudc/core";
import {
  AIRPLANE_PATH,
  boundsOf,
  type MapMarker,
  regionAt,
  trailMarkers,
} from "@jsudc/react/headless";
import type { Feature, FeatureCollection, LineString, Point, Polygon } from "geojson";

/** OpenStreetMap's standard tiles: the web's `MapRenderer` reads the same. */
export const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
/** The attribution OpenStreetMap's licence asks for, drawn visibly over the map. */
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";
export const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";

/** Fitting a single marker (or a tight cluster) should not zoom to a street: the web's cap. */
export const FIT_MAX_ZOOM = 12;
/** The room, dp, left around the markers by a fit: the web's 32 px. */
export const FIT_PADDING = 32;

/**
 * A raster tile source the map is drawn over.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export interface MapTiles {
  /** `{z}/{x}/{y}` URL templates. */
  tiles: readonly string[];
  /** The text the tile source's licence asks to show (drawn over the map, bottom right). */
  attribution: string;
  /** Opened when the attribution is tapped. */
  attributionUrl?: string | undefined;
  tileSize?: number | undefined;
  maxZoom?: number | undefined;
}

/** OpenStreetMap's standard tiles. Mind their usage policy (the package README). @experimental */
export const OSM_TILE_SOURCE: MapTiles = {
  tiles: [OSM_TILES],
  attribution: OSM_ATTRIBUTION,
  attributionUrl: OSM_COPYRIGHT_URL,
  tileSize: 256,
  maxZoom: 19,
};

/**
 * A MapLibre style of one raster layer: the tiles under the markers, no labels or glyphs of its
 * own (the markers are drawn as circles and an image, not text). The background is the theme's,
 * seen while tiles load and where there are none.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function rasterStyle(source: MapTiles, background: string) {
  return {
    version: 8 as const,
    sources: {
      tiles: {
        type: "raster" as const,
        tiles: [...source.tiles],
        tileSize: source.tileSize ?? 256,
        maxzoom: source.maxZoom ?? 19,
        attribution: source.attribution,
      },
    },
    layers: [
      { id: "background", type: "background" as const, paint: { "background-color": background } },
      { id: "tiles", type: "raster" as const, source: "tiles" },
    ],
  };
}

/** What a marker's feature carries: everything a layer styles by, as data. */
export interface MarkerProps {
  id: string;
  /** `circle` or `plane`: which layer draws it. */
  kind: "circle" | "plane";
  radius: number;
  tone: ColumnColor;
  color: string;
  /** Degrees clockwise from north; 0 for a circle. */
  rotation: number;
  selected: boolean;
  /** Draw order: the biggest first (headless' order), the selected last, on top. */
  order: number;
}

/**
 * The markers as one GeoJSON source: a point per marker, `[lng, lat]`, with its radius, colour and
 * turn as properties a circle layer and a symbol layer read by expression. `colorOf` paints a
 * tone in the theme.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function markerCollection(
  markers: readonly MapMarker[],
  colorOf: (tone: ColumnColor) => string,
  selected: string | null,
): FeatureCollection<Point, MarkerProps> {
  const features: Feature<Point, MarkerProps>[] = markers.map((m, i) => ({
    type: "Feature",
    id: m.id,
    geometry: { type: "Point", coordinates: [m.lng, m.lat] },
    properties: {
      id: m.id,
      kind: m.rotation === null ? "circle" : "plane",
      radius: m.radius,
      tone: m.tone,
      color: colorOf(m.tone),
      rotation: m.rotation ?? 0,
      selected: m.id === selected,
      order: m.id === selected ? markers.length : i,
    },
  }));
  return { type: "FeatureCollection", features };
}

/** What a trail's feature carries. */
export interface TrailProps {
  id: string;
  color: string;
  /** The selected marker's trail: drawn wider. */
  active: boolean;
  points: number;
}

/**
 * The trails as one GeoJSON source of lines: every marker's up to `TRAILS_FOR_ALL_MAX` markers,
 * above that only the selected one's (a phone has no hover), each from its first position to its
 * current one.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function trailCollection(
  markers: readonly MapMarker[],
  colorOf: (tone: ColumnColor) => string,
  selected: string | null,
): FeatureCollection<LineString, TrailProps> {
  const features: Feature<LineString, TrailProps>[] = trailMarkers(markers, null, selected).map(
    (m) => ({
      type: "Feature",
      id: m.id,
      geometry: { type: "LineString", coordinates: m.trail.map(([lat, lng]) => [lng, lat]) },
      properties: {
        id: m.id,
        color: colorOf(m.tone),
        active: m.id === selected,
        points: m.trail.length,
      },
    }),
  );
  return { type: "FeatureCollection", features };
}

/**
 * The zooms of a view (`zoom`, a region's `zoom`) are Leaflet's, as the web draws them: a world of
 * 256-px tiles. MapLibre's world is 512 dp at zoom 0, so the same scale is one zoom lower there.
 * Everything in this module and in the summary is in the view's zooms; the camera converts.
 */
const TILE = 256;

/** What an aeroplane's feature carries. */
export interface PlaneProps {
  id: string;
  color: string;
  selected: boolean;
  order: number;
}

/** `AIRPLANE_PATH`'s outline in its 24-unit box, centred on the origin (y down, nose up). */
const PLANE_OUTLINE: readonly [number, number][] = (() => {
  const n = AIRPLANE_PATH.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const pts: [number, number][] = [];
  for (let i = 0; i + 1 < n.length; i += 2)
    pts.push([(n[i] as number) - 12, (n[i + 1] as number) - 12]);
  return pts;
})();

/** The selected aeroplane is drawn this much larger. */
export const PLANE_SELECTED_SCALE = 1.25;

/**
 * The aeroplanes as one GeoJSON source of polygons: headless' `AIRPLANE_PATH` (the web's glyph)
 * around each position, `icon_size` dp square at the view's `zoom`, turned `rotation` degrees
 * clockwise from north, for a fill layer coloured by the tone. Drawn as geometry, not as a
 * symbol's image: a polygon is sized for one zoom, so the renderer builds them again when the
 * zoom settles. Circles (a row without a track) are not here.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function planeCollection(
  markers: readonly MapMarker[],
  colorOf: (tone: ColumnColor) => string,
  selected: string | null,
  viewZoom: number,
  iconSize: number,
): FeatureCollection<Polygon, PlaneProps> {
  const world = TILE * 2 ** viewZoom; // dp across the world at this zoom
  const features: Feature<Polygon, PlaneProps>[] = [];
  markers.forEach((m, i) => {
    if (m.rotation === null) return;
    const isSel = m.id === selected;
    const unit = (iconSize / 24) * (isSel ? PLANE_SELECTED_SCALE : 1); // dp per path unit
    const a = (m.rotation * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const x0 = (m.lng + 180) / 360;
    const y0 = mercY(m.lat);
    const ring = PLANE_OUTLINE.map(([px, py]) => {
      // Clockwise on the screen (y down), then dp to the world's unit square.
      const dx = (px * cos - py * sin) * unit;
      const dy = (px * sin + py * cos) * unit;
      return [round((x0 + dx / world) * 360 - 180, 7), round(latOfY(y0 + dy / world), 7)];
    });
    ring.push(ring[0] as number[]);
    features.push({
      type: "Feature",
      id: m.id,
      geometry: { type: "Polygon", coordinates: [ring] },
      properties: {
        id: m.id,
        color: colorOf(m.tone),
        selected: isSel,
        order: isSel ? markers.length : i,
      },
    });
  });
  return { type: "FeatureCollection", features };
}

/** The MapLibre camera zoom showing a view's `zoom` at the web's scale. @experimental */
export const toCameraZoom = (viewZoom: number) => viewZoom - 1;
/** A MapLibre camera zoom in the view's terms. @experimental */
export const fromCameraZoom = (cameraZoom: number) => cameraZoom + 1;

const mercY = (lat: number) => {
  const s = Math.sin((Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const latOfY = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * Where a fit puts the camera: the centre and the zoom that show `bounds` inside a `width` ×
 * `height` dp view with `padding` dp around, at most `maxZoom` (Leaflet's `fitBounds` with the
 * web's padding and cap). Computed here, not by MapLibre's own fit, so a fit of one marker stops
 * at the cap and the zoom it lands on is known. `null` for no bounds or no size.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function fitView(
  bounds: [LatLng, LatLng] | null,
  width: number,
  height: number,
  padding = FIT_PADDING,
  maxZoom = FIT_MAX_ZOOM,
): { center: LatLng; zoom: number } | null {
  if (!bounds || width <= 0 || height <= 0) return null;
  const [[s, w], [n, e]] = bounds;
  const x0 = (w + 180) / 360;
  const x1 = (e + 180) / 360;
  const y0 = mercY(n);
  const y1 = mercY(s);
  const center: LatLng = [round(latOfY((y0 + y1) / 2), 6), round((w + e) / 2, 6)];
  const availW = Math.max(1, width - 2 * padding);
  const availH = Math.max(1, height - 2 * padding);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const zx = dx > 0 ? Math.log2(availW / (dx * TILE)) : Infinity;
  const zy = dy > 0 ? Math.log2(availH / (dy * TILE)) : Infinity;
  const zoom = Math.min(maxZoom, zx, zy);
  // Leaflet snaps a fit down to a whole zoom (zoomSnap 1): the same, so a fit reads as the web's.
  return { center, zoom: Math.max(0, Math.floor(zoom)) };
}

/** The markers' bounds as `fitView` takes them. */
export function markerBounds(markers: readonly Pick<MapMarker, "lat" | "lng">[]) {
  return boundsOf(markers);
}

function round(x: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

/**
 * The view as a test and the region chips read it: the centre to 4 decimals and the zoom to 2 (a
 * fly lands a hair off a whole zoom), and the region whose view that is (`regionAt`).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function viewState(
  opts: MapOptions,
  center: LatLng,
  zoom: number,
): { center: LatLng; zoom: number; region: string | null } {
  const c: LatLng = [round(center[0], 4), round(center[1], 4)];
  const z = round(zoom, 2);
  return { center: c, zoom: z, region: regionAt(opts, c, z) };
}

/**
 * What the renderer root says for a screen reader and a flow (spec §7.8: a map's layers are
 * outside the accessibility tree): how many markers are drawn, of which aeroplanes and how many of
 * those are turned, the trails, the smallest and the largest circle, the view, and the selected
 * row with its trail.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export interface MapSummary {
  shown: number;
  planes: number;
  turned: number;
  trails: number;
  minRadius: number;
  maxRadius: number;
  zoom: number;
  region: string | null;
  selected: string | null;
  selectedTrail: number;
}

/** @experimental */
export function mapSummary(
  markers: readonly MapMarker[],
  trails: FeatureCollection<LineString, TrailProps>,
  view: { zoom: number; region: string | null },
  selected: string | null,
): MapSummary {
  const circles = markers.filter((m) => m.rotation === null);
  const planes = markers.filter((m) => m.rotation !== null);
  const radii = circles.map((m) => m.radius);
  const sel = selected ? markers.find((m) => m.id === selected) : undefined;
  const selTrail = trails.features.find((f) => f.properties.id === selected);
  return {
    shown: markers.length,
    planes: planes.length,
    turned: planes.filter((m) => (m.rotation ?? 0) !== 0).length,
    trails: trails.features.length,
    minRadius: radii.length ? round(Math.min(...radii), 1) : 0,
    maxRadius: radii.length ? round(Math.max(...radii), 1) : 0,
    zoom: view.zoom,
    region: view.region,
    selected: sel ? sel.id : null,
    selectedTrail: selTrail ? selTrail.properties.points : 0,
  };
}
