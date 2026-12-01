// @jsudc/react-native/chart: the chart renderer (React Native 15/19, spec 2026-11-30 §5.4). Drawn
// with react-native-svg, a peer of the package root, by the package itself: no chart library. The
// window control is not here: the data view draws it (the package root) on every tab once a window
// applies, as on the web.
import { ChartLineIcon } from "lucide-react-native";
import type { RendererDefinition } from "../renderers/types.js";
import { ChartRenderer } from "./ChartRenderer.js";

export { ChartRenderer, ChartView, type ChartViewProps } from "./ChartRenderer.js";
export {
  type Arc,
  AXIS_WIDTH,
  arcAt,
  arcPath,
  areaPath,
  barSlots,
  type CartesianGeometry,
  type CartesianSummary,
  cartesianGeometry,
  cartesianSummary,
  evenTicks,
  linear,
  linePath,
  monotonePath,
  nearestIndex,
  type PieSummary,
  PLOT_PAD,
  pieArcs,
  pieSummary,
  plotRect,
  type Rect,
  runs,
  type SeriesMarks,
  type SeriesSummary,
  type Side,
  sidesOf,
  stackSpans,
  type Tick,
  type XLayout,
  xLayout,
  type YLayout,
  yLayout,
} from "./model.js";

/**
 * `createRendererRegistry(chartRenderer, …)`: the `chart` tab. Loads its own rows (`paging:
 * false`, at most `max_rows`) and counts them against the filter without the window ("N points in
 * window of M").
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export const chartRenderer: RendererDefinition = {
  name: "chart",
  component: ChartRenderer,
  icon: ChartLineIcon,
  labelKey: "TAB_CHART",
  paging: false,
  editMode: false,
};
