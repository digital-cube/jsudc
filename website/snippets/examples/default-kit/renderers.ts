import { createRendererRegistry } from "@jsudc/react";
import { calendarRenderer } from "@jsudc/react/calendar";
import { cardsRenderer } from "@jsudc/react/cards";
import { chartRenderer } from "@jsudc/react/chart";
import { kanbanRenderer } from "@jsudc/react/kanban";
import { mapRenderer } from "@jsudc/react/map";
import { tableRenderer } from "@jsudc/react/table";
import { treeRenderer } from "@jsudc/react/tree";

export const EXAMPLE_RENDERERS = createRendererRegistry(
  tableRenderer,
  cardsRenderer,
  kanbanRenderer,
  calendarRenderer,
  treeRenderer,
  mapRenderer,
  chartRenderer,
);
