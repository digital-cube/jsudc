// What every card of a board reads besides its row, provided once by the renderer so the plain
// board, the drag overlay and the lanes board draw the same card (and the same card menu, M1).
import type { ColumnConfig } from "@jsudc/core";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import type { KanbanHostOptions } from "./host.js";

/**
 * The view's columns (a tag's `render_options.map`), the host's `renderCardBody` and its card
 * menu (`cardMenu`, `cardMenuMoveTo`, `cardMenuIcon`, `cardMenuClassName`).
 */
export interface KanbanCardLook {
  columns?: readonly ColumnConfig[] | undefined;
  renderCardBody?: KanbanHostOptions["renderCardBody"];
  cardMenu?: KanbanHostOptions["cardMenu"];
  cardMenuMoveTo?: KanbanHostOptions["cardMenuMoveTo"];
  cardMenuIcon?: KanbanHostOptions["cardMenuIcon"];
  cardMenuClassName?: KanbanHostOptions["cardMenuClassName"];
}

const CardLookContext = createContext<KanbanCardLook>({});

export function KanbanCardLookProvider({
  columns,
  renderCardBody,
  cardMenu,
  cardMenuMoveTo,
  cardMenuIcon,
  cardMenuClassName,
  children,
}: KanbanCardLook & { children: ReactNode }) {
  const value = useMemo(
    () => ({ columns, renderCardBody, cardMenu, cardMenuMoveTo, cardMenuIcon, cardMenuClassName }),
    [columns, renderCardBody, cardMenu, cardMenuMoveTo, cardMenuIcon, cardMenuClassName],
  );
  return <CardLookContext.Provider value={value}>{children}</CardLookContext.Provider>;
}

export const useKanbanCardLook = (): KanbanCardLook => useContext(CardLookContext);
