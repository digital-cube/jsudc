// @jsudc/react-native/calendar: the calendar renderer (React Native 12/19, spec 2026-11-30 §5.4).
// No peer beyond the root's: the drag is the platform's responder system; the "Move…" sheet's
// pickers are the kit's `DatePicker` (`@react-native-community/datetimepicker` when installed).
import type { DescribeResponse } from "@jsudc/core";
import { CalendarDaysIcon } from "lucide-react-native";
import { createElement } from "react";
import { KanbanBoardSwitcher } from "../kanban/KanbanBoardSwitcher.js";
import type { RendererDefinition } from "../renderers/types.js";
import { CalendarRenderer } from "./CalendarRenderer.js";

export { AgendaList, type AgendaListProps } from "./AgendaList.js";
export { CalendarRenderer } from "./CalendarRenderer.js";
export { AgendaRow, MonthView, type MonthViewProps } from "./MonthView.js";
export {
  blockFrame,
  DAY_COLUMN_MIN,
  type DragStart,
  draftEndAt,
  draftOnDay,
  draftShift,
  draftStartAt,
  draftStretch,
  dragDelta,
  type GridColumns,
  GUTTER,
  gestureResult,
  gridColumns,
  laneFrame,
  MIN_BLOCK,
  MONTH_DOTS,
  type MoveDraft,
  monthMarks,
  openingScroll,
  SWIPE_MIN,
  swipeStep,
  tapMinutes,
} from "./model.js";
export {
  detailFields,
  EventDetailSheet,
  type EventDetailSheetProps,
  MoveSheet,
  type MoveSheetProps,
  NewEventSheet,
  type NewEventSheetProps,
  whenText,
  ZonePicker,
} from "./sheets.js";
export { TimeGrid, type TimeGridProps } from "./TimeGrid.js";

/** The calendar of a kanban collection keeps the board switcher: it shows the board's tickets. */
function CalendarToolbar(props: { collection: string; describe: DescribeResponse }) {
  return props.describe.view.kanban_options ? createElement(KanbanBoardSwitcher, props) : null;
}

/**
 * `createRendererRegistry(calendarRenderer, …)`: the `calendar` tab, with the board switcher as
 * its toolbar on a kanban collection. Loads its own rows (`paging: false`).
 */
export const calendarRenderer: RendererDefinition = {
  name: "calendar",
  component: CalendarRenderer,
  icon: CalendarDaysIcon,
  labelKey: "TAB_CALENDAR",
  paging: false,
  editMode: false,
  toolbar: CalendarToolbar,
};
