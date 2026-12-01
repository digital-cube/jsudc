// The native map's GeoJSON and camera (React Native 14/19): headless' `toMarkers` as the features
// MapLibre's circle, fill and line layers read (radius, tone, the aeroplanes' outline and turn, the
// trail threshold),
// the raster style, the fit the web gets from Leaflet, and the summary a flow reads.
import { type MapOptions, MapOptionsSchema, type Row } from "@jsudc/core";
import { TRAILS_FOR_ALL_MAX, toMarkers } from "@jsudc/react/headless";
import { describe, expect, it } from "vitest";
import {
  FIT_MAX_ZOOM,
  fitView,
  fromCameraZoom,
  mapSummary,
  markerBounds,
  markerCollection,
  OSM_TILE_SOURCE,
  PLANE_SELECTED_SCALE,
  planeCollection,
  rasterStyle,
  toCameraZoom,
  trailCollection,
  viewState,
} from "../../src/map/model";

const COLORS: Record<string, string> = {
  accent: "#2563eb",
  muted: "#71717a",
  danger: "#dc2626",
};
const colorOf = (tone: string) => COLORS[tone] ?? "#000000";

const company = (id: string, lat: number, lng: number, employees: number, active = true): Row => ({
  __meta: { id, version: 1 },
  lat,
  lng,
  employees,
  active,
});

const circles: MapOptions = MapOptionsSchema.parse({
  lat_field: "lat",
  lng_field: "lng",
  radius_field: "employees",
  radius_min: 4,
  radius_scale: 0.02,
  radius_max: 24,
  center: [44.2, 20.9],
  zoom: 7,
  regions: [
    { id: "serbia", label: "Serbia", center: [44.2, 20.9], zoom: 7 },
    { id: "south", label: "South", center: [43.15, 21.9], zoom: 8 },
  ],
});

const rowColor = { field: "active", rules: [{ value: false, color: "muted" as const }] };

describe("markerCollection", () => {
  const rows = [
    company("small", 43.3, 21.9, 50),
    company("big", 44.8, 20.4, 5000),
    company("mid", 45.2, 19.8, 400, false),
    { __meta: { id: "nowhere", version: 1 }, lat: null, lng: 20, employees: 10 } as Row,
  ];
  const markers = toMarkers(rows, circles, rowColor);

  it("is one point per placeable row, [lng, lat], biggest first", () => {
    const fc = markerCollection(markers, colorOf, null);
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features.map((f) => f.id)).toEqual(["big", "mid", "small"]);
    expect(fc.features[0]?.geometry.coordinates).toEqual([20.4, 44.8]);
  });

  it("carries the radius of radius_field, radius_min, radius_scale and radius_max", () => {
    const fc = markerCollection(markers, colorOf, null);
    const r = Object.fromEntries(fc.features.map((f) => [f.id, f.properties.radius]));
    expect(r.small).toBeCloseTo(4 + 50 * 0.02);
    expect(r.mid).toBeCloseTo(4 + 400 * 0.02);
    expect(r.big).toBe(24); // capped
  });

  it("carries the row_color tone and the theme's colour of it", () => {
    const fc = markerCollection(markers, colorOf, null);
    const mid = fc.features.find((f) => f.id === "mid");
    const big = fc.features.find((f) => f.id === "big");
    expect(mid?.properties).toMatchObject({ tone: "muted", color: COLORS.muted });
    expect(big?.properties).toMatchObject({ tone: "accent", color: COLORS.accent });
  });

  it("draws circles as circles, unturned", () => {
    const fc = markerCollection(markers, colorOf, null);
    for (const f of fc.features)
      expect(f.properties).toMatchObject({ kind: "circle", rotation: 0 });
  });

  it("puts the selected marker last in the draw order", () => {
    const fc = markerCollection(markers, colorOf, "big");
    const big = fc.features.find((f) => f.id === "big");
    expect(big?.properties.selected).toBe(true);
    expect(big?.properties.order).toBe(3);
    expect(fc.features.filter((f) => f.properties.selected)).toHaveLength(1);
  });
});

const flightsOpts: MapOptions = MapOptionsSchema.parse({
  lat_field: "lat",
  lng_field: "lng",
  icon: "airplane",
  rotate_field: "heading",
  icon_size: 22,
  trail: { lat_history_field: "lat_history", lng_history_field: "lng_history" },
});

const plane = (id: string, heading: unknown, lats: number[], lngs: number[]): Row => ({
  __meta: { id, version: 1 },
  lat: lats.at(-1) ?? 44,
  lng: lngs.at(-1) ?? 21,
  heading,
  lat_history: lats,
  lng_history: lngs,
});

describe("aeroplanes", () => {
  it("are planes turned by rotate_field, normalised to [0, 360)", () => {
    const markers = toMarkers(
      [plane("a", 90, [44], [21]), plane("b", -45, [44.1], [21.1]), plane("c", 725, [44.2], [21])],
      flightsOpts,
      undefined,
    );
    const fc = markerCollection(markers, colorOf, null);
    const rot = Object.fromEntries(fc.features.map((f) => [f.id, f.properties.rotation]));
    expect(rot).toEqual({ a: 90, b: 315, c: 5 });
    for (const f of fc.features) expect(f.properties.kind).toBe("plane");
  });

  it("a row without a track is a circle, not a plane pointing north", () => {
    const markers = toMarkers([plane("x", null, [44], [21])], flightsOpts, undefined);
    expect(markerCollection(markers, colorOf, null).features[0]?.properties.kind).toBe("circle");
  });

  it("are polygons of the web's glyph, icon_size dp at the view's zoom, turned clockwise", () => {
    const markers = toMarkers(
      [plane("n", 0, [44], [21]), plane("e", 90, [44], [21])],
      flightsOpts,
      undefined,
    );
    const fc = planeCollection(markers, colorOf, null, 6, 22);
    expect(fc.features.map((f) => f.id)).toEqual(["n", "e"]);
    const ring = (id: string) =>
      fc.features.find((f) => f.id === id)?.geometry.coordinates[0] ?? [];
    // Closed, one point per vertex of AIRPLANE_PATH (16) plus the closing one.
    expect(ring("n")).toHaveLength(17);
    expect(ring("n")[0]).toEqual(ring("n").at(-1));
    // Nose north: the first vertex is due north of the position; turned 90°, due east.
    const [nLng, nLat] = ring("n")[0] as [number, number];
    expect(nLng).toBeCloseTo(21, 6);
    expect(nLat).toBeGreaterThan(44);
    const [eLng, eLat] = ring("e")[0] as [number, number];
    expect(eLat).toBeCloseTo(44, 6);
    expect(eLng).toBeGreaterThan(21);
    // 22 dp at zoom 6: the wings span 21 of the 24 units, 19.25 dp of a world of 256·2⁶ dp.
    const lngs = ring("n").map((p) => p[0] as number);
    const span = Math.max(...lngs) - Math.min(...lngs);
    expect(span).toBeCloseTo((19.25 / (256 * 64)) * 360, 5);
    // One zoom in, half the degrees: the same size on the screen.
    const zoomed =
      planeCollection(markers, colorOf, null, 7, 22).features[0]?.geometry.coordinates[0] ?? [];
    const zl = zoomed.map((p) => p[0] as number);
    expect(Math.max(...zl) - Math.min(...zl)).toBeCloseTo(span / 2, 6);
  });

  it("draws the selected aeroplane larger and last, in its tone", () => {
    const markers = toMarkers(
      [plane("a", 10, [44], [21]), plane("b", 10, [44.5], [21])],
      flightsOpts,
      undefined,
    );
    const fc = planeCollection(markers, colorOf, "a", 6, 22);
    const width = (id: string) => {
      const r = fc.features.find((f) => f.id === id)?.geometry.coordinates[0] ?? [];
      const xs = r.map((p) => p[0] as number);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width("a") / width("b")).toBeCloseTo(PLANE_SELECTED_SCALE, 5);
    expect(fc.features.find((f) => f.id === "a")?.properties).toMatchObject({
      selected: true,
      order: 2,
      color: COLORS.accent,
    });
  });

  it("leaves a row without a track to the circles", () => {
    const markers = toMarkers([plane("x", null, [44], [21])], flightsOpts, undefined);
    expect(planeCollection(markers, colorOf, null, 6, 22).features).toHaveLength(0);
  });
});

describe("trailCollection", () => {
  it("draws a line through each marker's positions, [lng, lat], oldest first", () => {
    const markers = toMarkers(
      [plane("a", 90, [44, 44.1, 44.2], [21, 21.1, 21.2]), plane("b", 0, [45], [20])],
      flightsOpts,
      undefined,
    );
    const fc = trailCollection(markers, colorOf, null);
    // One point is not a trail.
    expect(fc.features.map((f) => f.id)).toEqual(["a"]);
    expect(fc.features[0]?.geometry.coordinates).toEqual([
      [21, 44],
      [21.1, 44.1],
      [21.2, 44.2],
    ]);
    expect(fc.features[0]?.properties).toMatchObject({ points: 3, active: false });
  });

  it("marks the selected marker's trail active", () => {
    const markers = toMarkers([plane("a", 90, [44, 44.1], [21, 21.1])], flightsOpts, undefined);
    expect(trailCollection(markers, colorOf, "a").features[0]?.properties.active).toBe(true);
  });

  const many = (n: number) =>
    toMarkers(
      Array.from({ length: n }, (_, i) =>
        plane(`p${i}`, i % 360, [40 + i / 1000, 40.1 + i / 1000], [20, 20.1]),
      ),
      flightsOpts,
      undefined,
    );

  it(`draws every trail up to ${TRAILS_FOR_ALL_MAX} markers`, () => {
    expect(trailCollection(many(TRAILS_FOR_ALL_MAX), colorOf, null).features).toHaveLength(
      TRAILS_FOR_ALL_MAX,
    );
  });

  it(`above ${TRAILS_FOR_ALL_MAX} markers, only the selected one's`, () => {
    const markers = many(TRAILS_FOR_ALL_MAX + 1);
    expect(trailCollection(markers, colorOf, null).features).toHaveLength(0);
    const fc = trailCollection(markers, colorOf, "p7");
    expect(fc.features.map((f) => f.id)).toEqual(["p7"]);
  });
});

describe("rasterStyle", () => {
  it("is OSM's raster tiles over the theme's background, with the attribution", () => {
    const style = rasterStyle(OSM_TILE_SOURCE, "#ffffff");
    expect(style.version).toBe(8);
    expect(style.sources.tiles.tiles).toEqual(["https://tile.openstreetmap.org/{z}/{x}/{y}.png"]);
    expect(style.sources.tiles.attribution).toContain("OpenStreetMap");
    expect(style.layers.map((l) => l.type)).toEqual(["background", "raster"]);
    expect(style.layers[0]).toMatchObject({ paint: { "background-color": "#ffffff" } });
  });
});

describe("the camera", () => {
  it("speaks the view's (Leaflet's) zooms; MapLibre's is one lower", () => {
    expect(toCameraZoom(7)).toBe(6);
    expect(fromCameraZoom(toCameraZoom(4))).toBe(4);
  });

  it("fits bounds inside the padded view at a whole zoom", () => {
    // Serbia, Subotica to Vranje, on a 400 × 600 dp map.
    const v = fitView(
      [
        [42.5, 19.0],
        [46.1, 22.9],
      ],
      400,
      600,
    );
    expect(v?.center[1]).toBeCloseTo(20.95);
    expect(v?.center[0]).toBeGreaterThan(44.2);
    expect(v?.center[0]).toBeLessThan(44.4);
    expect(v?.zoom).toBe(6);
    expect(Number.isInteger(v?.zoom)).toBe(true);
  });

  it("stops a fit of one marker at the cap", () => {
    const one = markerBounds([{ lat: 43.32, lng: 21.9 }]);
    expect(fitView(one, 400, 600)).toEqual({ center: [43.32, 21.9], zoom: FIT_MAX_ZOOM });
  });

  it("fits nothing without markers or without a size", () => {
    expect(fitView(markerBounds([]), 400, 600)).toBeNull();
    expect(fitView(markerBounds([{ lat: 1, lng: 1 }]), 0, 600)).toBeNull();
  });

  it("reads the region whose view it is, a hair off included", () => {
    expect(viewState(circles, [44.20001, 20.89999], 7.0000001)).toEqual({
      center: [44.2, 20.9],
      zoom: 7,
      region: "serbia",
    });
    expect(viewState(circles, [44.2, 20.9], 7.5).region).toBeNull();
  });
});

describe("mapSummary", () => {
  it("counts the markers, the aeroplanes turned, the trails and the sizes, and names the selection", () => {
    const markers = toMarkers(
      [plane("a", 90, [44, 44.1], [21, 21.1]), plane("b", 0, [45], [20])],
      flightsOpts,
      undefined,
    );
    const trails = trailCollection(markers, colorOf, "a");
    expect(mapSummary(markers, trails, { zoom: 6, region: "balkans" }, "a")).toEqual({
      shown: 2,
      planes: 2,
      turned: 1,
      trails: 1,
      minRadius: 0,
      maxRadius: 0,
      zoom: 6,
      region: "balkans",
      selected: "a",
      selectedTrail: 2,
    });
  });

  it("gives the smallest and the largest circle; a selection no longer drawn is none", () => {
    const markers = toMarkers(
      [company("s", 43, 21, 50), company("b", 44, 20, 5000)],
      circles,
      undefined,
    );
    const s = mapSummary(
      markers,
      trailCollection(markers, colorOf, null),
      {
        zoom: 7,
        region: null,
      },
      "gone",
    );
    expect(s).toMatchObject({ shown: 2, planes: 0, minRadius: 5, maxRadius: 24, selected: null });
  });
});
