import type { KanbanOptions } from "@jsudc/core";
import { useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { useUiKit } from "../ui-kit/context.js";

/*
 * M2: a column's (a lanes cell's) "Show {n} more" / "Show fewer" row, the same on both boards.
 * `buckets.show_more` decides what "Show more" does (`step`: `max_visible_tickets` more; `all`:
 * the rest); "Show fewer" returns to the first `max_visible_tickets`. The row is a stable hook,
 * `data-part="show-more"` with `data-state="more" | "fewer"`, always as tall as one button, so a
 * host's stylesheet may hide it (opacity) without the cell changing height.
 */

export type ShowMoreMode = "step" | "all";

/** How many cards are shown after a click on "Show more": `all` is every card, now and later. */
export function showMoreAfter(visible: number, step: number, mode: ShowMoreMode): number {
  return mode === "all" ? Number.POSITIVE_INFINITY : visible + step;
}

export interface ShowMoreState {
  /** Cards drawn. */
  shown: number;
  /** Cards not drawn ("Show {hidden} more"). */
  hidden: number;
  /** More than the first step is drawn: "Show fewer" is offered. */
  fewer: boolean;
  /** The row's `data-state`: `more` while a card is hidden, else `fewer`; `null`: no row. */
  state: "more" | "fewer" | null;
}

export function showMoreState(total: number, visible: number, step: number): ShowMoreState {
  const shown = Math.min(total, visible);
  const hidden = total - shown;
  const fewer = shown > step;
  return { shown, hidden, fewer, state: hidden > 0 ? "more" : fewer ? "fewer" : null };
}

/** The nearest ancestor that scrolls vertically (the plain column's cards, the lanes board). */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === "auto" || overflowY === "scroll") && p.scrollHeight > p.clientHeight) {
      return p;
    }
  }
  return null;
}

export interface ShowMore extends ShowMoreState {
  more: () => void;
  less: () => void;
  ref: React.RefObject<HTMLDivElement | null>;
}

/**
 * The cards a column (a cell) of `total` draws and its row's actions. After "Show fewer" the row
 * stays under the pointer: the nearest scroller moves by as much as the row moved (as far as it
 * can scroll), and the keyboard focus stays in the row.
 */
export function useShowMore(total: number, buckets: KanbanOptions["buckets"]): ShowMore {
  const step = buckets.max_visible_tickets;
  const mode: ShowMoreMode = buckets.show_more ?? "step";
  const [visible, setVisible] = useState(step);
  const ref = useRef<HTMLDivElement | null>(null);
  const anchor = useRef<{ top: number; focused: "more" | "fewer" | null } | null>(null);
  const state = showMoreState(total, visible, step);

  const remember = (button: "more" | "fewer") => {
    const row = ref.current;
    if (!row) return;
    anchor.current = {
      top: row.getBoundingClientRect().top,
      focused: row.contains(document.activeElement) ? button : null,
    };
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs after each change of `visible`
  useLayoutEffect(() => {
    const was = anchor.current;
    const row = ref.current;
    anchor.current = null;
    if (!was || !row) return;
    const delta = row.getBoundingClientRect().top - was.top;
    if (delta !== 0) {
      const scroller = scrollParent(row);
      if (scroller) scroller.scrollTop += delta;
      else window.scrollBy(0, delta);
    }
    if (was.focused) {
      const other = was.focused === "fewer" ? "more" : "fewer";
      const target =
        row.querySelector<HTMLElement>(`[data-show="${was.focused}"]`) ??
        row.querySelector<HTMLElement>(`[data-show="${other}"]`);
      target?.focus();
    }
  }, [visible]);

  return {
    ...state,
    ref,
    more: () => {
      remember("more");
      setVisible((v) => showMoreAfter(Math.min(v, total), step, mode));
    },
    less: () => {
      remember("fewer");
      setVisible(step);
    },
  };
}

/** The row: "Show {n} more" while a card is hidden, "Show fewer" once more than a step is shown. */
export function ShowMoreRow({ ctl }: { ctl: ShowMore }) {
  const { Button } = useUiKit();
  const { t, intlLocale } = useI18n();
  if (!ctl.state) return null;
  return (
    <div
      ref={ctl.ref}
      data-part="show-more"
      data-state={ctl.state}
      className="udc:flex udc:shrink-0 udc:items-center udc:gap-1"
    >
      {ctl.hidden > 0 ? (
        <Button
          size="sm"
          variant="ghost"
          className="udc:flex-1"
          data-testid="kanban-show-more"
          data-show="more"
          onClick={ctl.more}
        >
          {t("APP", "KANBAN_SHOW_MORE", {
            n: new Intl.NumberFormat(intlLocale).format(ctl.hidden),
          })}
        </Button>
      ) : null}
      {ctl.fewer ? (
        <Button
          size="sm"
          variant="ghost"
          className="udc:flex-1"
          data-testid="kanban-show-fewer"
          data-show="fewer"
          onClick={ctl.less}
        >
          {t("APP", "KANBAN_SHOW_FEWER")}
        </Button>
      ) : null}
    </div>
  );
}
