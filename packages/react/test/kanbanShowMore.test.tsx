// M2: a column's (a lanes cell's) "Show more" — `buckets.show_more` "step" | "all" — and
// "Show fewer" back to the first step; the row's stable hooks (`data-part="show-more"`,
// `data-state`). The plain board and the lanes board draw the same `ShowMoreRow`.

import { KanbanOptionsSchema } from "@jsudc/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { ShowMoreRow, showMoreAfter, showMoreState, useShowMore } from "../src/kanban/ShowMore";

afterEach(cleanup);

const bucketsOf = (buckets: Record<string, unknown>) =>
  KanbanOptionsSchema.parse({
    bucket_collection: "buckets",
    bucket_filter_field: "board_id",
    ticket_board_field: "board_id",
    ticket_bucket_field: "bucket_id",
    card: { title_field: "title" },
    buckets,
  }).buckets;

describe("showMoreAfter / showMoreState", () => {
  it("step adds a step, all shows every card", () => {
    expect(showMoreAfter(3, 3, "step")).toBe(6);
    expect(showMoreAfter(3, 3, "all")).toBe(Number.POSITIVE_INFINITY);
  });

  it("says what the row offers", () => {
    expect(showMoreState(3, 3, 3)).toEqual({ shown: 3, hidden: 0, fewer: false, state: null });
    expect(showMoreState(7, 3, 3)).toEqual({ shown: 3, hidden: 4, fewer: false, state: "more" });
    expect(showMoreState(7, 6, 3)).toEqual({ shown: 6, hidden: 1, fewer: true, state: "more" });
    expect(showMoreState(7, 9, 3)).toEqual({ shown: 7, hidden: 0, fewer: true, state: "fewer" });
    expect(showMoreState(7, Number.POSITIVE_INFINITY, 3).state).toBe("fewer");
  });
});

function Cell({ total, buckets }: { total: number; buckets: Record<string, unknown> }) {
  const ctl = useShowMore(total, bucketsOf(buckets));
  return (
    <div data-part="kanban-cell">
      {Array.from({ length: ctl.shown }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
        <div key={i} data-testid="card" />
      ))}
      <ShowMoreRow ctl={ctl} />
    </div>
  );
}

const draw = (total: number, buckets: Record<string, unknown>) =>
  render(
    <UdcI18nProvider locale="en">
      <Cell total={total} buckets={buckets} />
    </UdcI18nProvider>,
  );

const cards = () => screen.queryAllByTestId("card").length;
const row = () => document.querySelector<HTMLElement>('[data-part="show-more"]');

describe("ShowMoreRow", () => {
  it("draws no row when every card fits", () => {
    draw(3, { max_visible_tickets: 3 });
    expect(cards()).toBe(3);
    expect(row()).toBeNull();
  });

  it('"step" (default): a step per click, "Show fewer" from the second step on, then back', () => {
    draw(7, { max_visible_tickets: 3 });
    expect(cards()).toBe(3);
    expect(row()?.dataset.state).toBe("more");
    expect(screen.getByTestId("kanban-show-more").textContent).toBe("Show 4 more");
    expect(screen.queryByTestId("kanban-show-fewer")).toBeNull();

    fireEvent.click(screen.getByTestId("kanban-show-more"));
    expect(cards()).toBe(6);
    expect(row()?.dataset.state).toBe("more");
    expect(screen.getByTestId("kanban-show-more").textContent).toBe("Show 1 more");
    expect(screen.getByTestId("kanban-show-fewer").textContent).toBe("Show fewer");

    fireEvent.click(screen.getByTestId("kanban-show-more"));
    expect(cards()).toBe(7);
    expect(row()?.dataset.state).toBe("fewer");
    expect(screen.queryByTestId("kanban-show-more")).toBeNull();

    fireEvent.click(screen.getByTestId("kanban-show-fewer"));
    expect(cards()).toBe(3);
    expect(row()?.dataset.state).toBe("more");
    expect(screen.queryByTestId("kanban-show-fewer")).toBeNull();
  });

  it('"all": one click shows the rest, "Show fewer" returns to the first step', () => {
    draw(120, { max_visible_tickets: 50, show_more: "all" });
    expect(cards()).toBe(50);
    expect(screen.getByTestId("kanban-show-more").textContent).toBe("Show 70 more");

    fireEvent.click(screen.getByTestId("kanban-show-more"));
    expect(cards()).toBe(120);
    expect(row()?.dataset.state).toBe("fewer");
    expect(screen.queryByTestId("kanban-show-more")).toBeNull();

    fireEvent.click(screen.getByTestId("kanban-show-fewer"));
    expect(cards()).toBe(50);
    expect(row()?.dataset.state).toBe("more");
  });

  it("keeps the keyboard focus in the row across the switch", () => {
    draw(5, { max_visible_tickets: 2, show_more: "all" });
    const more = screen.getByTestId("kanban-show-more");
    more.focus();
    fireEvent.click(more);
    expect(document.activeElement).toBe(screen.getByTestId("kanban-show-fewer"));
    fireEvent.click(screen.getByTestId("kanban-show-fewer"));
    expect(document.activeElement).toBe(screen.getByTestId("kanban-show-more"));
  });
});
