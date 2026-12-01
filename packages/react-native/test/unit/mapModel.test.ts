// The native map's GeoJSON and camera (React Native 14/19): headless' `toMarkers` as the features
// MapLibre's circle, symbol and line layers read (radius, tone, rotation, the trail threshold),
// the raster style, the fit the web gets from Leaflet, and the summary a flow reads.
import { readFileSync } from "node:fs";
import { type MapOptions, MapOptionsSchema, type Row } from "@jsudc/core";
import { AIRPLANE_PATH, TRAILS_FOR_ALL_MAX, toMarkers } from "@jsudc/react/headless";
import { describe, expect, it } from "vitest";
import {
  airplanePath,
  parsePath,
  planeIconModule,
  SIZE,
  sdfAlpha,
} from "../../scripts/plane-icon.mjs";
import {
  FIT_MAX_ZOOM,
  fitView,
  fromCameraZoom,
  mapSummary,
  markerBounds,
  markerCollection,
  OSM_TILE_SOURCE,
  planeIconScale,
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

  it("are icon_size dp at the symbol's icon-size", () => {
    // The image's 24-unit box is 32 dp: 22 dp is 22 / 32 of it.
    expect(planeIconScale({ icon_size: 22 })).toBeCloseTo(22 / 32);
    expect(planeIconScale({ icon_size: 64 })).toBe(2);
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

describe("the aeroplane image", () => {
  it("is headless' AIRPLANE_PATH", () => {
    expect(airplanePath(new URL("../..", import.meta.url).pathname)).toBe(AIRPLANE_PATH);
    expect(parsePath(AIRPLANE_PATH)[0]).toEqual([12, 1.5]);
  });

  it("is a distance field: opaque at the nose's centre line, clear in the corners", () => {
    const a = sdfAlpha(AIRPLANE_PATH);
    expect(a[Math.round(SIZE / 2) * SIZE + Math.round(SIZE / 2)]).toBeGreaterThanOrEqual(191);
    expect(a[0]).toBe(0);
    expect(a[SIZE * SIZE - 1]).toBe(0);
  });

  it("is generated: src/map/plane.generated.ts matches the script's output", () => {
    const onDisk = readFileSync(
      new URL("../../src/map/plane.generated.ts", import.meta.url),
      "utf8",
    );
    expect(onDisk).toBe(planeIconModule(AIRPLANE_PATH));
  });
});
