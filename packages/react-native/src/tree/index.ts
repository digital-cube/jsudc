// @jsudc/react-native/tree: the tree renderer (React Native 13/19, spec 2026-11-30 §5.4). No peer
// beyond the root's: the list is React Native's `FlatList`, the drag the platform's responder system.
import { ListTreeIcon } from "lucide-react-native";
import type { RendererDefinition } from "../renderers/types.js";
import { TreeRenderer } from "./TreeRenderer.js";

export { MoveToNodeSheet, type MoveToNodeSheetProps } from "./MoveToNodeSheet.js";
export {
  type Branch,
  dropTargetAt,
  type FlattenInput,
  flattenVisible,
  GAP_DP,
  INDENT,
  type ItemFrame,
  type MoveChoice,
  moveChoices,
  sameTarget,
  type TreeItem,
} from "./model.js";
export { TreeRenderer } from "./TreeRenderer.js";
export { useNodeLabel } from "./TreeRow.js";

/**
 * `createRendererRegistry(treeRenderer, …)`: the `tree` tab. Loads its own rows (`paging: false`)
 * and counts them in nodes.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export const treeRenderer: RendererDefinition = {
  name: "tree",
  component: TreeRenderer,
  icon: ListTreeIcon,
  labelKey: "TAB_TREE",
  paging: false,
  editMode: false,
};
