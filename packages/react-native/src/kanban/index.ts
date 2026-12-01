// @jsudc/react-native/kanban: the kanban renderer and its board switcher (React Native 11/19, spec
// 2026-11-30 §5.4). No peer beyond the root's: the drag is the platform's responder system.
import { SquareKanbanIcon } from "lucide-react-native";
import type { RendererDefinition } from "../renderers/types.js";
import { KanbanBoardSwitcher } from "./KanbanBoardSwitcher.js";
import { KanbanRenderer } from "./KanbanRenderer.js";

export { KanbanBoardSwitcher } from "./KanbanBoardSwitcher.js";
export { cardTone, KanbanCardBody } from "./KanbanCard.js";
export { KanbanRenderer } from "./KanbanRenderer.js";
export {
  BOARD_PAD,
  type BoardLayout,
  boardLayout,
  bucketOfCard,
  type CardFrame,
  COLUMN_GAP,
  COLUMN_SHARE,
  type ColumnIds,
  columnAt,
  EDGE_DWELL_MS,
  EDGE_ZONE,
  edgeDirection,
  idsAfterDrop,
  KANBAN_PHONE_BELOW,
  type MovePosition,
  pageCount,
  pageOf,
  planBucketMove,
  planCardMove,
  slotAt,
  slotOfPosition,
  slotY,
} from "./model.js";
export {
  CardDetailSheet,
  type CardDetailSheetProps,
  MoveToSheet,
  type MoveToSheetProps,
} from "./sheets.js";

/**
 * `createRendererRegistry(kanbanRenderer, …)`: the `kanban` tab, with the board switcher as its
 * toolbar. Loads its own rows (`paging: false`).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export const kanbanRenderer: RendererDefinition = {
  name: "kanban",
  component: KanbanRenderer,
  icon: SquareKanbanIcon,
  labelKey: "TAB_KANBAN",
  paging: false,
  editMode: false,
  toolbar: KanbanBoardSwitcher,
};
