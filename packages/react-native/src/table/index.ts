// @jsudc/react-native/table: the table renderer (React Native 6/19, spec 2026-11-30 §5.4). No peer
// beyond the root's.
import { TableIcon } from "lucide-react-native";
import type { RendererDefinition } from "../renderers/types.js";
import { TableRenderer } from "./TableRenderer.js";

export {
  DEFAULT_ROW_HEIGHT,
  fitPinned,
  PIN_FLOOR,
  PIN_SHARE,
  type TableColumn,
  type TableLayout,
  tableLayout,
} from "./layout.js";
export { TABLE_HEADER_HEIGHT, TableRenderer } from "./TableRenderer.js";

/**
 * `createRendererRegistry(tableRenderer, …)`: the `table` tab, paged.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export const tableRenderer: RendererDefinition = {
  name: "table",
  component: TableRenderer,
  icon: TableIcon,
  labelKey: "TAB_TABLE",
  paging: true,
  editMode: true,
};
