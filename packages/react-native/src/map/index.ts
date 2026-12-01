// @jsudc/react-native/map: the map renderer (React Native 14/19, spec 2026-11-30 §5.4). Needs the
// optional peer `@maplibre/maplibre-react-native` (and a development build carrying its native
// module): this subpath fails at its import without it, and nothing else of the package does.
import { MapPinnedIcon } from "lucide-react-native";
import type { RendererDefinition } from "../renderers/types.js";
import { mapComponentFor } from "./MapRenderer.js";
import { type MapTiles, OSM_TILE_SOURCE } from "./model.js";

export { MapRenderer, mapComponentFor } from "./MapRenderer.js";
export {
  FIT_MAX_ZOOM,
  FIT_PADDING,
  fitView,
  fromCameraZoom,
  type MapSummary,
  type MapTiles,
  type MarkerProps,
  mapSummary,
  markerBounds,
  markerCollection,
  OSM_ATTRIBUTION,
  OSM_COPYRIGHT_URL,
  OSM_TILE_SOURCE,
  OSM_TILES,
  PLANE_SELECTED_SCALE,
  type PlaneProps,
  planeCollection,
  rasterStyle,
  type TrailProps,
  toCameraZoom,
  trailCollection,
  viewState,
} from "./model.js";

/**
 * A `map` tab over another raster tile source: a host's own tile server or a provider's, with
 * the attribution its licence asks for. `mapRenderer` is this over OpenStreetMap's tiles.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function createMapRenderer(options: { tiles?: MapTiles } = {}): RendererDefinition {
  return {
    name: "map",
    component: mapComponentFor(options.tiles ?? OSM_TILE_SOURCE),
    icon: MapPinnedIcon,
    labelKey: "TAB_MAP",
    paging: false,
    editMode: false,
  };
}

/**
 * `createRendererRegistry(mapRenderer, …)`: the `map` tab over OpenStreetMap's tiles. Loads its
 * own rows (`paging: false`, at most `max_rows`) and counts them in the map's unit ("N on map of
 * M").
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export const mapRenderer: RendererDefinition = createMapRenderer();
