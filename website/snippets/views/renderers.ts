import { createRendererRegistry } from "@jsudc/react";
import { kanbanRenderer } from "@jsudc/react/kanban";
import { tableRenderer } from "@jsudc/react/table";

export const renderers = createRendererRegistry(tableRenderer, kanbanRenderer);
