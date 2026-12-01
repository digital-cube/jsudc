// The map renderer (spec 2026-11-30 §5.4, §7.7, §8.4; React Native 14/19) over the fake server, with
// MapLibre mocked (maplibreMock.tsx keeps the GeoJSON and the layers the renderer hands it): the
// phone's map.cy.ts, the map parts of sources.cy.ts (quakes) and flights.cy.ts. One circle per
// company, counted; chip city = Niš leaves only those, a marker opens its card and a tap elsewhere
// closes it; a region chip flies there, "Fit all" frames every marker; the tab and the filter over
// a remount and a switch to the table; nothing matching is the empty state; quakes sized by
// magnitude, the region chips, the mag range chip; flights as turned aeroplanes, a poll that moves
// them in place keeping the camera and the selection, the selected one's trail, the on-ground and
// altitude chips; trails of every marker up to 300 and of the selected one above; `max_rows` and
// the count in the map's unit; the OSM style and its attribution; the summary a flow reads.
import type { Row } from "@jsudc/core";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { UdcDataView } from "../../src";
import { createMapRenderer, mapRenderer, OSM_TILES } from "../../src/map";
import { createRendererRegistry } from "../../src/renderers/types";
import { tableRenderer } from "../../src/table";
import { describeOf, fakeServer, renderServer } from "./backend";
import { memoryStorage } from "./harness";
import { mapMock } from "./maplibreMock";

jest.mock("@maplibre/maplibre-react-native", () => require("./maplibreMock"));

const RENDERERS = createRendererRegistry(mapRenderer, tableRenderer);

type Fc = {
  features: {
    id: string;
    geometry: { coordinates: unknown };
    properties: Record<string, unknown>;
  }[];
};
const markersFc = () => mapMock.sources["udc-markers"]?.data as Fc;
const trailsFc = () => mapMock.sources["udc-trails"]?.data as Fc;
const ids = () => markersFc().features.map((f) => f.id);
const summary = () => String(screen.getByTestId("map-summary").props.accessibilityLabel);

/** A press on markers, as MapLibre reports the features under a finger. */
async function pressMarkers(...markerIds: string[]) {
  const features = markersFc().features.filter((f) => markerIds.includes(f.id));
  const onPress = mapMock.sources["udc-markers"]?.onPress as (e: unknown) => void;
  await act(async () =>
    onPress({
      nativeEvent: { features, lngLat: [0, 0], point: [0, 0] },
      stopPropagation: () => {},
    }),
  );
}

/** A press on the map where no marker is. */
async function pressMap() {
  const onPress = mapMock.map?.onPress as (e: unknown) => void;
  await act(async () => onPress({ nativeEvent: { lngLat: [0, 0], point: [0, 0] } }));
}

/** The map's frame on the screen, as a layout reports it. */
async function layout(width = 400, height = 600) {
  await fireEvent(screen.getByTestId("map-stage"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width, height } },
  });
}

beforeEach(() => mapMock.reset());

// --- companies (map.cy.ts) -----------------------------------------------------------------------

const CITY: Record<string, [number, number]> = {
  Beograd: [44.8125, 20.4612],
  "Novi Sad": [45.2671, 19.8335],
  Niš: [43.3209, 21.8958],
  Subotica: [46.1, 19.665],
  Vranje: [42.5514, 21.9],
};
const CITIES = Object.keys(CITY);

const companyRows = (n = 40): Row[] =>
  Array.from({ length: n }, (_, i) => {
    const city = CITIES[i % CITIES.length] as string;
    const [lat, lng] = CITY[city] as [number, number];
    return {
      __meta: { id: `c${i + 1}`, version: 1 },
      name: `company ${String(i + 1).padStart(3, "0")}`,
      city,
      industry: i % 2 ? "IT" : "Retail",
      employees: (i * 97) % 1500,
      active: i % 4 !== 0,
      lat: lat + ((i % 7) - 3) * 0.01,
      lng: lng + ((i % 5) - 2) * 0.01,
    };
  });

const companiesView = (map: Record<string, unknown> = {}, view: Record<string, unknown> = {}) =>
  describeOf(
    "companies",
    {
      name: { type: "string" },
      city: { type: "string" },
      industry: { type: "string" },
      employees: { type: "integer" },
      active: { type: "bool" },
      lat: { type: "decimal" },
      lng: { type: "decimal" },
    },
    {
      available_renderers: ["table", "map"],
      default_renderer: "table",
      columns: [
        { field: "name", transform: "titlecase" },
        { field: "city" },
        { field: "industry" },
        { field: "employees", render: "number_format", align: "right" },
      ],
      search: { fields: ["name", "city"], case_insensitive: true },
      filters: [{ field: "city", kind: "select", label: "City", options: CITIES }],
      row_color: { field: "active", rules: [{ value: false, color: "muted" }] },
      map_options: {
        lat_field: "lat",
        lng_field: "lng",
        radius_field: "employees",
        radius_min: 4,
        radius_scale: 0.02,
        radius_max: 24,
        popup_fields: ["name", "city", "industry", "employees"],
        center: [44.2, 20.9],
        zoom: 7,
        regions: [
          { id: "serbia", label: "Serbia", center: [44.2, 20.9], zoom: 7 },
          { id: "vojvodina", label: "Vojvodina", center: [45.4, 19.9], zoom: 8 },
          { id: "south", label: "South", center: [43.15, 21.9], zoom: 8 },
        ],
        ...map,
      },
      ...view,
    },
  );

function companiesServer(rows = companyRows(), map: Record<string, unknown> = {}, view = {}) {
  return fakeServer({ companies: { rows, describe: companiesView(map, view) } });
}

async function openCompanies(server = companiesServer(), extra: Record<string, unknown> = {}) {
  const r = await renderServer(
    <UdcDataView collection="companies" defaultRenderer="map" />,
    server,
    { renderers: RENDERERS, ...extra },
  );
  await screen.findByText(/on map of/, {}, { timeout: 3000 });
  return r;
}

/** Apply the quick-filter sheet once it has counted the draft. */
async function apply() {
  await waitFor(() =>
    expect(screen.getByTestId("chip-apply").props.accessibilityState?.disabled).toBeFalsy(),
  );
  await fireEvent.press(screen.getByTestId("chip-apply"));
}

async function pickCity(city: string) {
  await fireEvent.press(screen.getByTestId("filters-chip"));
  await fireEvent.press(screen.getByTestId("filter-toggle-city"));
  await fireEvent.press(screen.getByTestId(`chip-option-${city}`));
  await apply();
}

describe("map: companies", () => {
  it("draws one circle per company over Serbia, and counts them", async () => {
    await openCompanies();
    expect(screen.getByText("40 on map of 40")).toBeTruthy();
    expect(markersFc().features).toHaveLength(40);
    expect(markersFc().features.every((f) => f.properties.kind === "circle")).toBe(true);
    // The view opens on its center / zoom, which is the Serbia region (MapLibre's zoom is one lower).
    expect(mapMock.camera?.initialViewState).toEqual({ center: [20.9, 44.2], zoom: 6 });
    expect(screen.getByTestId("map-region-serbia").props.accessibilityState.selected).toBe(true);
    expect(summary()).toContain("40 markers, 0 aeroplanes (0 turned), 0 trails");
    expect(summary()).toContain("zoom 7, region serbia");
    expect(summary()).toContain("nothing selected");
    // OpenStreetMap's tiles, and their attribution over the map.
    const style = mapMock.map?.mapStyle as { sources: { tiles: { tiles: string[] } } };
    expect(style.sources.tiles.tiles).toEqual([OSM_TILES]);
    expect(within(screen.getByTestId("map-attribution")).getByText(/OpenStreetMap/)).toBeTruthy();
  });

  it("draws the markers as layers over GeoJSON: radius and colour as data", async () => {
    await openCompanies();
    const circles = mapMock.layers["udc-circles"];
    expect(circles?.type).toBe("circle");
    expect(circles?.filter).toEqual(["==", ["get", "kind"], "circle"]);
    expect(((circles?.paint ?? {}) as Record<string, unknown>)["circle-radius"]).toEqual([
      "get",
      "radius",
    ]);
    expect(((circles?.paint ?? {}) as Record<string, unknown>)["circle-color"]).toEqual([
      "get",
      "color",
    ]);
    const byId = Object.fromEntries(markersFc().features.map((f) => [f.id, f.properties]));
    // c1 has 0 employees: radius_min; c16 has 1455: radius_max. c1 is inactive: muted.
    expect(byId.c1).toMatchObject({ radius: 4, tone: "muted" });
    expect(byId.c16).toMatchObject({ radius: 24, tone: "accent" });
    expect(byId.c2?.radius).toBeCloseTo(4 + 97 * 0.02);
    expect(byId.c1?.color).not.toBe(byId.c2?.color);
  });

  it("chip city = Niš leaves only the Niš markers; a marker opens its card, a tap elsewhere closes it", async () => {
    await openCompanies();
    await pickCity("Niš");
    await screen.findByText("8 on map of 8");
    const nis = companyRows().filter((r) => r.city === "Niš");
    expect(new Set(ids())).toEqual(new Set(nis.map((r) => r.__meta.id)));

    const first = nis[0] as Row;
    await pressMarkers(first.__meta.id);
    const card = screen.getByTestId("map-popup");
    expect(within(card).getByTestId("map-popup-id").props.children).toBe(first.__meta.id);
    expect(within(screen.getByTestId("map-popup-name")).getByText("Company 003")).toBeTruthy();
    expect(within(screen.getByTestId("map-popup-city")).getByText("Niš")).toBeTruthy();
    expect(within(screen.getByTestId("map-popup-employees")).getByText("Employees")).toBeTruthy();
    // Each row reads as one, label and value, for a screen reader and a flow.
    expect(screen.getByTestId("map-popup-city").props.accessibilityLabel).toBe("City: Niš");
    expect(screen.getByTestId("map-popup-name").props.accessibilityLabel).toBe("Company 003");
    expect(markersFc().features.find((f) => f.id === first.__meta.id)?.properties.selected).toBe(
      true,
    );
    expect(summary()).toContain(`selected ${first.__meta.id}`);

    await pressMap();
    expect(screen.queryByTestId("map-popup")).toBeNull();
    expect(markersFc().features.some((f) => f.properties.selected)).toBe(false);
    // Its close button does the same.
    await pressMarkers(first.__meta.id);
    await fireEvent.press(screen.getByTestId("map-popup-close"));
    expect(screen.queryByTestId("map-popup")).toBeNull();
  });

  it("a press over two markers selects the one on top (the smaller, drawn last)", async () => {
    await openCompanies();
    // c16 (1455 employees, among the biggest, drawn first) and c2 (97, smaller, drawn later).
    await pressMarkers("c16", "c2");
    expect(screen.getByTestId("map-popup-id").props.children).toBe("c2");
  });

  it("a region chip flies the map there; fit all frames every marker", async () => {
    await openCompanies();
    await layout();
    await fireEvent.press(screen.getByTestId("map-region-vojvodina"));
    expect(mapMock.moves.at(-1)).toEqual({
      kind: "flyTo",
      stop: { center: [19.9, 45.4], zoom: 7, duration: 600 },
    });
    expect(summary()).toContain("zoom 8, region vojvodina");
    expect(screen.getByTestId("map-region-vojvodina").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("map-region-serbia").props.accessibilityState.selected).toBe(false);
    await fireEvent.press(screen.getByTestId("map-region-south"));
    expect(summary()).toContain("region south");

    await fireEvent.press(screen.getByTestId("map-fit-all"));
    const fit = mapMock.moves.at(-1);
    expect(fit?.kind).toBe("flyTo");
    // Subotica to Vranje on 400 × 600 dp: no region's view.
    expect(summary()).toContain("region —");
    const [lng, lat] = (fit?.stop.center ?? [0, 0]) as [number, number];
    expect(lat).toBeGreaterThan(44);
    expect(lat).toBeLessThan(44.5);
    expect(lng).toBeGreaterThan(20.5);
    expect(lng).toBeLessThan(21);
  });

  it("a pan by hand leaves every region chip off", async () => {
    await openCompanies();
    await act(async () => mapMock.report([20.0, 44.0], 6));
    expect(summary()).toContain("zoom 7, region —");
    expect(screen.getByTestId("map-region-serbia").props.accessibilityState.selected).toBe(false);
    await act(async () => mapMock.report([20.9, 44.2], 6));
    expect(screen.getByTestId("map-region-serbia").props.accessibilityState.selected).toBe(true);
  });

  it("fits every marker once, on the first rows, when the view has no center", async () => {
    await renderServer(
      <UdcDataView collection="companies" defaultRenderer="map" />,
      companiesServer(companyRows(), { center: undefined, regions: undefined }),
      { renderers: RENDERERS },
    );
    await screen.findByText("40 on map of 40");
    expect(mapMock.moves).toHaveLength(0);
    await layout();
    await waitFor(() => expect(mapMock.moves).toHaveLength(1));
    expect(mapMock.moves[0]?.kind).toBe("jumpTo");
    // A later filter leaves the view where it is.
    await pickCity("Niš");
    await screen.findByText("8 on map of 8");
    expect(mapMock.moves).toHaveLength(1);
  });

  it("keeps the tab and the filter over a remount and when switching to the table", async () => {
    const storage = memoryStorage();
    const server = companiesServer();
    const r = await openCompanies(server, { storage });
    await pickCity("Niš");
    await screen.findByText("8 on map of 8");
    await fireEvent.press(screen.getByTestId("tab-table"));
    await screen.findByText("Showing 8 of 8");
    await fireEvent.press(screen.getByTestId("tab-map"));
    await screen.findByText("8 on map of 8");
    expect(markersFc().features).toHaveLength(8);
    await r.unmount();
    mapMock.reset();
    // The renderer is remounted: the selection and the camera start again, the rows do not.
    await renderServer(<UdcDataView collection="companies" defaultRenderer="map" />, server, {
      renderers: RENDERERS,
      storage,
    });
    await screen.findByText(/on map of/);
    expect(screen.getByTestId("tab-map").props.accessibilityState.checked).toBe(true);
  });

  it("shows the empty state when nothing matches, and its Clear brings the markers back", async () => {
    await openCompanies();
    await fireEvent.changeText(screen.getByTestId("search-input"), "no such company anywhere");
    await screen.findByTestId("empty-filtered", {}, { timeout: 3000 });
    expect(markersFc().features).toHaveLength(0);
    expect(summary()).toContain("0 markers");
    await fireEvent.press(screen.getByTestId("empty-clear-filters"));
    await waitFor(() => expect(markersFc().features).toHaveLength(40));
    expect(screen.queryByTestId("empty-filtered")).toBeNull();
  });

  it("reads at most max_rows and counts them in the map's unit", async () => {
    await openCompanies(companiesServer(companyRows(), { max_rows: 10 }));
    await screen.findByText("10 on map of 40");
    expect(markersFc().features).toHaveLength(10);
  });

  it("says so when the view has no map_options", async () => {
    const describe = companiesView();
    (describe.view as { map_options?: unknown }).map_options = undefined;
    await renderServer(
      <UdcDataView collection="companies" defaultRenderer="map" />,
      fakeServer({ companies: { rows: companyRows(), describe } }),
      { renderers: RENDERERS },
    );
    expect(await screen.findByTestId("map-missing")).toBeTruthy();
  });

  it("draws over another tile source with its attribution", async () => {
    const renderers = createRendererRegistry(
      createMapRenderer({
        tiles: { tiles: ["https://tiles.example.com/{z}/{x}/{y}.png"], attribution: "© Example" },
      }),
      tableRenderer,
    );
    await renderServer(
      <UdcDataView collection="companies" defaultRenderer="map" />,
      companiesServer(),
      { renderers },
    );
    await screen.findByText(/on map of/);
    const style = mapMock.map?.mapStyle as { sources: { tiles: { tiles: string[] } } };
    expect(style.sources.tiles.tiles).toEqual(["https://tiles.example.com/{z}/{x}/{y}.png"]);
    expect(screen.getByText("© Example")).toBeTruthy();
  });
});

// --- quakes (sources.cy.ts) ------------------------------------------------------------------------

const quakeRows = (): Row[] =>
  Array.from({ length: 30 }, (_, i) => ({
    __meta: { id: `q${i}`, version: 1 },
    place: `place ${i}`,
    mag: 2 + (i % 10) * 0.6,
    lat: -40 + i * 3,
    lng: -170 + i * 11,
  }));

function quakesServer(rows = quakeRows()) {
  return fakeServer({
    quakes: {
      rows,
      describe: describeOf(
        "quakes",
        {
          place: { type: "string" },
          mag: { type: "decimal" },
          lat: { type: "decimal" },
          lng: { type: "decimal" },
        },
        {
          available_renderers: ["map", "table"],
          default_renderer: "map",
          columns: [{ field: "place" }, { field: "mag" }],
          filters: [
            { field: "mag", kind: "range", label: "Magnitude", min: 0, max: 10, step: 0.1 },
          ],
          map_options: {
            lat_field: "lat",
            lng_field: "lng",
            radius_field: "mag",
            radius_scale: 2.5,
            radius_min: 4,
            popup_fields: ["place", "mag"],
            zoom: 2,
            default_region: "world",
            fit_bounds: false,
            regions: [
              { id: "world", label: "World", center: [20, 0], zoom: 2 },
              { id: "europe", label: "Europe", center: [48, 15], zoom: 4 },
            ],
          },
        },
      ),
    },
  });
}

describe("map: quakes", () => {
  it("opens on the world with every marker, sized by magnitude", async () => {
    await renderServer(<UdcDataView collection="quakes" />, quakesServer(), {
      renderers: RENDERERS,
    });
    await screen.findByText("30 on map of 30");
    expect(screen.getByTestId("tab-map").props.accessibilityState.checked).toBe(true);
    expect(mapMock.camera?.initialViewState).toEqual({ center: [0, 20], zoom: 1 });
    expect(summary()).toContain("region world");
    const r = Object.fromEntries(markersFc().features.map((f) => [f.id, f.properties.radius]));
    // mag 2.0 (q0) and mag 7.4 (q9).
    expect(r.q9 as number).toBeGreaterThan((r.q0 as number) + 4);
    expect(summary()).toContain("sizes 9 to 22.5");
  });

  it("a region chip flies to Europe", async () => {
    await renderServer(<UdcDataView collection="quakes" />, quakesServer(), {
      renderers: RENDERERS,
    });
    await screen.findByText("30 on map of 30");
    await fireEvent.press(screen.getByTestId("map-region-europe"));
    expect(mapMock.moves.at(-1)?.stop).toMatchObject({ center: [15, 48], zoom: 3 });
    expect(summary()).toContain("zoom 4, region europe");
  });

  it("the mag range chip drops the small ones, on the map and on the table", async () => {
    await renderServer(<UdcDataView collection="quakes" />, quakesServer(), {
      renderers: RENDERERS,
    });
    await screen.findByText("30 on map of 30");
    const strong = quakeRows().filter((q) => Number(q.mag) >= 6);
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.changeText(screen.getByTestId("chip-min-mag"), "6");
    await apply();
    await screen.findByText(`${strong.length} on map of ${strong.length}`);
    expect(new Set(ids())).toEqual(new Set(strong.map((q) => q.__meta.id)));
    await fireEvent.press(screen.getByTestId("tab-table"));
    await screen.findByText(`Showing ${strong.length} of ${strong.length}`);
  });
});

// --- flights (flights.cy.ts) -----------------------------------------------------------------------

type Plane = {
  id: string;
  callsign: string;
  lat: number;
  lng: number;
  heading: number | null;
  ground: boolean;
  alt: number | null;
};

const RECORDING_1: Plane[] = [
  {
    id: "4b1805",
    callsign: "SWR1RV  ",
    lat: 44.1,
    lng: 20.2,
    heading: 132.5,
    ground: false,
    alt: 11000,
  },
  {
    id: "4ca7b5",
    callsign: "RYR8LB  ",
    lat: 43.5,
    lng: 21.4,
    heading: 290,
    ground: false,
    alt: 7000,
  },
  {
    id: "4b1a00",
    callsign: "ASL123  ",
    lat: 44.82,
    lng: 20.29,
    heading: 0,
    ground: true,
    alt: null,
  },
  {
    id: "4d2000",
    callsign: "WZZ44   ",
    lat: 45.0,
    lng: 19.5,
    heading: 45,
    ground: false,
    alt: 12000,
  },
];
// The next poll: every aircraft a little further along its track; one new.
const RECORDING_2: Plane[] = [
  ...RECORDING_1.map((p) => ({ ...p, lat: p.lat + 0.05, lng: p.lng + 0.05 })),
  {
    id: "4e9999",
    callsign: "AUA77   ",
    lat: 42.9,
    lng: 19.1,
    heading: 310,
    ground: false,
    alt: 9500,
  },
];

const planeRow = (p: Plane, history: Plane[][]): Row => {
  const seen = history.map((rec) => rec.find((x) => x.id === p.id)).filter((x): x is Plane => !!x);
  return {
    __meta: { id: p.id, version: 1 },
    icao24: p.id,
    callsign: p.callsign,
    lat: p.lat,
    lng: p.lng,
    heading: p.heading,
    on_ground: p.ground,
    baro_alt: p.alt,
    lat_history: seen.map((x) => x.lat),
    lng_history: seen.map((x) => x.lng),
  };
};

const recording = (n: 1 | 2): Row[] =>
  n === 1
    ? RECORDING_1.map((p) => planeRow(p, [RECORDING_1]))
    : RECORDING_2.map((p) => planeRow(p, [RECORDING_1, RECORDING_2]));

function flightsServer(rows: Row[], extra: Record<string, unknown> = {}) {
  const collections = {
    flights: {
      rows,
      describe: describeOf(
        "flights",
        {
          icao24: { type: "string" },
          callsign: { type: "string" },
          lat: { type: "decimal" },
          lng: { type: "decimal" },
          heading: { type: "decimal" },
          on_ground: { type: "bool" },
          baro_alt: { type: "decimal" },
          lat_history: { type: "json" },
          lng_history: { type: "json" },
        },
        {
          available_renderers: ["map", "table"],
          default_renderer: "map",
          refresh_interval_ms: 300,
          columns: [{ field: "callsign", transform: "trim" }, { field: "icao24" }],
          filters: [
            { field: "on_ground", kind: "bool", label: "On ground" },
            { field: "baro_alt", kind: "range", label: "Altitude", min: 0, max: 15000, step: 100 },
          ],
          map_options: {
            lat_field: "lat",
            lng_field: "lng",
            icon: "airplane",
            rotate_field: "heading",
            icon_size: 22,
            trail: { lat_history_field: "lat_history", lng_history_field: "lng_history" },
            popup_fields: ["callsign", "icao24"],
            center: [44.0, 21.0],
            zoom: 6,
            fit_bounds: false,
            default_region: "balkans",
            regions: [{ id: "balkans", label: "Balkans", center: [44.0, 21.0], zoom: 6 }],
            ...extra,
          },
        },
      ),
    },
  };
  return { server: fakeServer(collections), collections };
}

describe("map: flights", () => {
  it("opens with turned aeroplanes: a fill layer of the web's glyph, turned by rotate_field", async () => {
    const { server } = flightsServer(recording(1));
    await renderServer(<UdcDataView collection="flights" />, server, { renderers: RENDERERS });
    await screen.findByText("4 on map of 4");
    expect(summary()).toContain("zoom 6, region balkans");
    const fill = mapMock.layers["udc-planes"];
    expect(fill?.type).toBe("fill");
    expect(((fill?.paint ?? {}) as Record<string, unknown>)["fill-color"]).toEqual([
      "get",
      "color",
    ]);
    expect(mapMock.layers["udc-planes-edge"]?.type).toBe("line");
    type Poly = { id: string; geometry: { coordinates: number[][][] } };
    const polys = () =>
      ((mapMock.sources["udc-planes"]?.data ?? { features: [] }) as { features: Poly[] }).features;
    expect(
      polys()
        .map((f) => f.id)
        .sort(),
    ).toEqual(["4b1805", "4b1a00", "4ca7b5", "4d2000"]);
    // The nose (the path's first vertex) points along the track: 0° north, 132.5° south-east.
    const nose = (id: string) =>
      polys().find((f) => f.id === id)?.geometry.coordinates[0]?.[0] ?? [];
    expect(nose("4b1a00")[0]).toBeCloseTo(20.29, 6);
    expect(nose("4b1a00")[1] as number).toBeGreaterThan(44.82);
    expect(nose("4b1805")[0] as number).toBeGreaterThan(20.2);
    expect(nose("4b1805")[1] as number).toBeLessThan(44.1);
    // Sized for the zoom: a zoom in by the user and the outlines are built again, half as wide.
    const width = () => {
      const xs = (polys()[0]?.geometry.coordinates[0] ?? []).map((p) => p[0] as number);
      return Math.max(...xs) - Math.min(...xs);
    };
    const before = width();
    await act(async () => mapMock.report([21.0, 44.0], 6));
    expect(width()).toBeCloseTo(before / 2, 8);
    // A press on the aeroplanes' source opens the card as a circle's does.
    const onPress = mapMock.sources["udc-planes"]?.onPress as (e: unknown) => void;
    await act(async () =>
      onPress({
        nativeEvent: { features: [{ properties: { id: "4d2000", order: 3 } }] },
        stopPropagation: () => {},
      }),
    );
    expect(screen.getByTestId("map-popup-id").props.children).toBe("4d2000");
    await fireEvent.press(screen.getByTestId("map-popup-close"));

    const rot = Object.fromEntries(markersFc().features.map((f) => [f.id, f.properties.rotation]));
    expect(rot).toEqual({ "4b1805": 132.5, "4ca7b5": 290, "4b1a00": 0, "4d2000": 45 });
    expect(markersFc().features.every((f) => f.properties.kind === "plane")).toBe(true);
    expect(summary()).toContain("4 markers, 4 aeroplanes (3 turned), 0 trails");
    // One upstream answer so far: every history is one point long, no trail.
    expect(trailsFc().features).toHaveLength(0);
  });

  it("a poll moves the aeroplanes in place, keeps the camera and the selection, and the selected one has a trail", async () => {
    const { server, collections } = flightsServer(recording(1));
    await renderServer(<UdcDataView collection="flights" />, server, { renderers: RENDERERS });
    await screen.findByText("4 on map of 4");
    await pressMarkers("4b1805");
    expect(within(screen.getByTestId("map-popup-callsign")).getByText("SWR1RV")).toBeTruthy();
    const camera = mapMock.camera;
    const moves = mapMock.moves.length;

    collections.flights.rows = recording(2);
    await screen.findByText("5 on map of 5", {}, { timeout: 3000 });
    const moved = markersFc().features.find((f) => f.id === "4b1805");
    expect(moved?.geometry.coordinates).toEqual([20.25, 44.15]);
    expect(moved?.properties.selected).toBe(true);
    expect(screen.getByTestId("map-popup-id").props.children).toBe("4b1805");
    // The camera was not told to go anywhere; its first view is the same.
    expect(mapMock.moves).toHaveLength(moves);
    expect(mapMock.camera?.initialViewState).toEqual(camera?.initialViewState);
    // Two answers: a trail of two points for the aircraft in both, none for the new one.
    const trail = trailsFc().features.find((f) => f.id === "4b1805");
    expect(trail?.properties).toMatchObject({ points: 2, active: true });
    expect(trail?.geometry.coordinates).toEqual([
      [20.2, 44.1],
      [20.25, 44.15],
    ]);
    expect(trailsFc().features.find((f) => f.id === "4e9999")).toBeUndefined();
    expect(summary()).toContain("selected 4b1805, trail of 2");
  });

  it("the on-ground and altitude chips narrow the aeroplanes", async () => {
    const { server } = flightsServer(recording(2));
    await renderServer(<UdcDataView collection="flights" />, server, { renderers: RENDERERS });
    await screen.findByText("5 on map of 5");
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("chip-bool-on_ground-false"));
    await apply();
    await screen.findByText("4 on map of 4");
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.changeText(screen.getByTestId("chip-min-baro_alt"), "9000");
    await fireEvent.changeText(screen.getByTestId("chip-max-baro_alt"), "13000");
    await apply();
    await screen.findByText("3 on map of 3");
    expect(new Set(ids())).toEqual(new Set(["4b1805", "4d2000", "4e9999"]));
  });

  it("draws every trail up to 300 markers, above that only the selected one's", async () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        __meta: { id: `p${i}`, version: 1 },
        callsign: `P${i}`,
        icao24: `p${i}`,
        lat: 40 + i / 100,
        lng: 20,
        heading: i % 360,
        on_ground: false,
        baro_alt: 10000,
        lat_history: [39.9 + i / 100, 40 + i / 100],
        lng_history: [19.9, 20],
      }));
    const { server } = flightsServer(many(300));
    const r = await renderServer(<UdcDataView collection="flights" />, server, {
      renderers: RENDERERS,
    });
    await screen.findByText("300 on map of 300", {}, { timeout: 5000 });
    expect(trailsFc().features).toHaveLength(300);
    await r.unmount();
    mapMock.reset();

    const { server: more } = flightsServer(many(301));
    await renderServer(<UdcDataView collection="flights" />, more, { renderers: RENDERERS });
    await screen.findByText("301 on map of 301", {}, { timeout: 5000 });
    expect(trailsFc().features).toHaveLength(0);
    await pressMarkers("p7");
    expect(trailsFc().features.map((f) => f.id)).toEqual(["p7"]);
    expect(summary()).toContain("selected p7, trail of 2");
  });
});
