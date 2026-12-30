// @jsudc/react/planner: the planner renderer (J8b) and the scroll frame it draws into (J8a): a
// head and panels of rows over columns of equal width, on one sideways scroll. The frame knows
// no collection, renderer or dates; a host's own planner may be built on it. No optional peer.
import { CalendarRange } from "lucide-react";
import type { RendererDefinition } from "../renderers/types.js";
import { PlannerRenderer } from "./PlannerRenderer.js";

// J8c: a host's own elements as a source and a target of the planner's drag; R6: a source of a
// payload that is no row of the planner.
export {
  type PlannerDraggableArgs,
  type PlannerDragOver,
  type PlannerDragSnapshot,
  type PlannerDropTargetArgs,
  type PlannerPayloadDraggableArgs,
  usePlannerDrag,
  usePlannerDraggable,
  usePlannerDropTarget,
} from "./dnd.js";
// The host channel and the pure model, also in `@jsudc/react/headless`.
export * from "./host.js";
export * from "./model.js";
// R7: planners of different collections on the same days.
export { UdcPlannerLink, type UdcPlannerLinkProps } from "./PlannerLink.js";
export { PlannerRenderer } from "./PlannerRenderer.js";
export {
  PLANNER_DATE_PARAM,
  PLANNER_PRESET_PARAM,
  PLANNER_TO_PARAM,
  type PlannerUrl,
  type PlannerUrlDays,
  usePlannerUrl,
} from "./usePlannerUrl.js";

/** `createRendererRegistry(plannerRenderer, …)`: the `planner` tab (J8b). */
export const plannerRenderer: RendererDefinition = {
  name: "planner",
  component: PlannerRenderer,
  icon: CalendarRange,
  labelKey: "TAB_PLANNER",
  paging: false,
  editMode: false,
};
export {
  ScrollFrame,
  ScrollFrameCell,
  type ScrollFrameCellProps,
  type ScrollFrameHandle,
  ScrollFrameHeadCell,
  type ScrollFrameHeadCellProps,
  ScrollFrameHeadLine,
  type ScrollFrameHeadLineProps,
  ScrollFramePanel,
  type ScrollFramePanelProps,
  type ScrollFrameProps,
  ScrollFrameRow,
  type ScrollFrameRowProps,
} from "./ScrollFrame.js";
// The controller, also in `@jsudc/react/headless`.
export * from "./scrollController.js";
export * from "./useScrollFrame.js";
