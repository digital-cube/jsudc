// A series on the web calendar (TCK3JWFQ96): the host's server expands a series into one row per
// occurrence, each with an id of its own; `series_field` draws a repeat mark; the data view's
// `calendar` prop hands the renderer `beforeChange`, asked before a move, a resize, an edit or a
// Delete writes ("this one / this and the following / all"), answered with a patch, `false` or
// `"handled"`.
import {
  CalendarOptionsSchema,
  type DescribeResponse,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CalendarRenderer } from "../src/calendar/CalendarRenderer";
import {
  askBeforeChange,
  type CalendarChange,
  type CalendarChangeAnswer,
  type CalendarHostOptions,
  moveDaysKind,
  moveKind,
} from "../src/calendar/host";
import { isSeriesRow, toEvents } from "../src/calendar/model";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { createMemoryUrlStateAdapter } from "../src/url-state/adapters";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const BG = "Europe/Belgrade";
const OPTS = {
  start_field: "start",
  end_field: "end",
  series_field: "series_id",
  default_preset: "day",
  available_presets: ["day", "week", "month", "agenda"],
  detail: { fields: [{ field: "title", editable: true }], delete: true },
};
const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    series_id: { type: "string" },
    start: { type: "datetime", required: true },
    end: { type: "datetime", required: true },
  },
});

/** An occurrence on 2026-10-27 (a Tuesday), Belgrade, `hour`:00 for an hour. */
const occ = (id: string, hour: number, series: string | null, day = 27): Row =>
  row(id, 4, {
    title: `Standup ${id}`,
    series_id: series,
    start: `2026-10-${day}T${String(hour).padStart(2, "0")}:00:00+01:00`,
    end: `2026-10-${day}T${String(hour + 1).padStart(2, "0")}:00:00+01:00`,
  });

function describeOf(opts: Record<string, unknown> = OPTS): DescribeResponse {
  return {
    collection: "events",
    capabilities: {
      mutate: true,
      subscribe: false,
      total_count: true,
      schema_edit: false,
      config_edit: false,
      reindex: false,
      tree_reparent: false,
      source_yaml: false,
      supported_filter_ops: [],
    },
    schema,
    view: ViewConfigSchema.parse({
      available_renderers: ["calendar", "table"],
      default_renderer: "calendar",
      calendar_options: opts,
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

function renderCalendar(
  rows: Row[],
  {
    calendar,
    query = "date=2026-10-27",
    opts = OPTS,
  }: { calendar?: CalendarHostOptions; query?: string; opts?: Record<string, unknown> } = {},
) {
  localStorage.setItem("udc-tz", BG);
  const mock = mockUdcFetch({
    list: () => ({ ok: listOf(rows) }),
    mutate: (body) => ({ ok: { row: { ...rows[0], ...(body.row as object) } } }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const props: RendererProps = {
    collection: "events",
    describe: describeOf(opts),
    data: {} as UdcCollectionResult,
    filter: undefined,
    baseFilter: undefined,
    search: "",
    sort: [],
    onSort: () => {},
    mode: "infinite",
    page: 1,
    limit: 50,
    onPage: () => {},
    filtered: false,
    onClearFilters: () => {},
    resetKey: "",
    onCount: vi.fn(),
    ...(calendar ? { calendar } : {}),
  };
  render(
    <UdcI18nProvider>
      <TimezoneProvider>
        <UdcProvider client={client} renderers={RENDERERS}>
          <QueryClientProvider client={createUdcQueryClient()}>
            <TooltipProvider>
              <Toaster>
                <MemoryRouter initialEntries={[`/udc/events?${query}`]}>
                  <UdcReactRouterUrlState>
                    <CalendarRenderer {...props} />
                  </UdcReactRouterUrlState>
                </MemoryRouter>
              </Toaster>
            </TooltipProvider>
          </QueryClientProvider>
        </UdcProvider>
      </TimezoneProvider>
    </UdcI18nProvider>,
  );
  return mock;
}

const block = async (id: string) =>
  await waitFor(() => {
    const el = screen.getAllByTestId("cal-event").find((e) => e.dataset.eventId === id);
    if (!el) throw new Error(`no event ${id}`);
    return el;
  });

/** Press `el`, move an hour down, let go: a drag in the time grid. */
function dragDown(el: HTMLElement) {
  fireEvent.pointerDown(el, { button: 0, clientX: 0, clientY: 10 });
  fireEvent.pointerMove(document, { clientX: 0, clientY: 10 + 48 });
  fireEvent.pointerUp(document, { clientX: 0, clientY: 10 + 48 });
}

const writes = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "mutate");
const lists = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "list");

/** A `beforeChange` that answers `answer` and records what it was asked. */
function host(answer: CalendarChangeAnswer | (() => Promise<CalendarChangeAnswer>)) {
  const beforeChange = vi.fn(async (_c: CalendarChange) =>
    typeof answer === "function" ? answer() : answer,
  );
  return { beforeChange };
}

describe("the series model", () => {
  const opts = CalendarOptionsSchema.parse(OPTS);
  const r = (series: unknown) => row("x", 1, { start: "2026-10-27T09:00Z", series_id: series });

  it("isSeriesRow: a value in series_field; empty, blank, null or false is none", () => {
    expect(isSeriesRow(r("S1"), opts)).toBe(true);
    expect(isSeriesRow(r(17), opts)).toBe(true);
    for (const none of [null, undefined, "", "  ", false]) {
      expect(isSeriesRow(r(none), opts)).toBe(false);
    }
    // Without the key no row is one, whatever it holds.
    expect(isSeriesRow(r("S1"), CalendarOptionsSchema.parse({}))).toBe(false);
  });

  it("toEvents: one event per row, `series` only on the occurrences", () => {
    const events = toEvents([occ("a", 9, "S1"), occ("b", 11, "S1"), occ("c", 13, "")], opts);
    expect(events.map((e) => [e.id, e.series])).toEqual([
      ["a", true],
      ["b", true],
      ["c", undefined],
    ]);
  });

  it("askBeforeChange: no host sends the patch; a patch, false and handled as they say", async () => {
    const change: CalendarChange = { row: occ("a", 9, "S1"), kind: "move", patch: { start: "x" } };
    expect(await askBeforeChange(undefined, change)).toEqual({ send: { start: "x" } });
    expect(await askBeforeChange({}, { ...change, kind: "delete", patch: null })).toEqual({
      send: {},
    });
    expect(await askBeforeChange({ beforeChange: () => false }, change)).toEqual({
      skip: "cancel",
    });
    expect(await askBeforeChange({ beforeChange: async () => "handled" as const }, change)).toEqual(
      {
        skip: "handled",
      },
    );
    expect(await askBeforeChange({ beforeChange: () => ({ start: "y" }) }, change)).toEqual({
      send: { start: "y" },
    });
    await expect(
      askBeforeChange({ beforeChange: () => true as unknown as CalendarChangeAnswer }, change),
    ).rejects.toThrow(/a patch, false or "handled"/);
  });

  it("moveKind / moveDaysKind: the same length is a move, another a resize", () => {
    expect(moveKind({ start: 0, end: 60 }, 30, 90)).toBe("move");
    expect(moveKind({ start: 0, end: 60 }, 0, 90)).toBe("resize");
    const d = (day: number) => ({ y: 2026, m: 10, d: day });
    expect(moveDaysKind({ first: d(1), last: d(2) }, { first: d(5), last: d(6) })).toBe("move");
    expect(moveDaysKind({ first: d(1), last: d(2) }, { first: d(1), last: d(3) })).toBe("resize");
  });
});

describe("CalendarRenderer: the series mark", () => {
  it("two occurrences of one series are two blocks, each marked; a row without one is not", async () => {
    renderCalendar([occ("s1-0900", 9, "S1"), occ("s1-1100", 11, "S1"), occ("one", 13, "")]);
    const a = await block("s1-0900");
    const b = await block("s1-1100");
    const c = await block("one");
    expect(screen.getAllByTestId("cal-event")).toHaveLength(3);
    for (const el of [a, b]) {
      expect(el).toHaveAttribute("data-series", "true");
      expect(within(el).getByTestId("cal-series")).toHaveAttribute("aria-label", "Repeats");
      expect(el.getAttribute("aria-label")).toMatch(/, Repeats$/);
    }
    expect(c).not.toHaveAttribute("data-series");
    expect(within(c).queryByTestId("cal-series")).toBeNull();
  });

  it("the month chip and the agenda row carry the mark too", async () => {
    renderCalendar([occ("s", 9, "S1"), occ("o", 11, null)], {
      query: "preset=month&date=2026-10-27",
    });
    await waitFor(() => expect(screen.getAllByTestId("cal-chip")).toHaveLength(2));
    const [s, o] = screen.getAllByTestId("cal-chip") as [HTMLElement, HTMLElement];
    expect(within(s).getByTestId("cal-series")).toBeInTheDocument();
    expect(within(o).queryByTestId("cal-series")).toBeNull();
  });

  it("the agenda row carries the mark", async () => {
    renderCalendar([occ("s", 9, "S1"), occ("o", 11, null)], {
      query: "preset=agenda&date=2026-10-27",
    });
    await waitFor(() => expect(screen.getAllByTestId("cal-agenda-event")).toHaveLength(2));
    const [s, o] = screen.getAllByTestId("cal-agenda-event") as [HTMLElement, HTMLElement];
    expect(s).toHaveAttribute("data-series", "true");
    expect(within(s).getByTestId("cal-series")).toBeInTheDocument();
    expect(within(o).queryByTestId("cal-series")).toBeNull();
  });

  it("without series_field nothing is marked", async () => {
    const { series_field: _, ...plain } = OPTS;
    renderCalendar([occ("s", 9, "S1")], { opts: plain });
    const el = await block("s");
    expect(el).not.toHaveAttribute("data-series");
    expect(screen.queryByTestId("cal-series")).toBeNull();
  });
});

describe("CalendarRenderer: beforeChange", () => {
  it("false: asked with the move's patch, nothing sent, the block snaps back", async () => {
    const h = host(false);
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    const el = await block("s1-0900");
    const before = el.dataset.start;
    dragDown(el);
    await waitFor(() => expect(h.beforeChange).toHaveBeenCalledTimes(1));
    const change = h.beforeChange.mock.calls[0]?.[0] as CalendarChange;
    expect(change.kind).toBe("move");
    expect(change.row.__meta.id).toBe("s1-0900");
    expect(change.patch).toEqual({
      start: "2026-10-27T10:00:00+01:00",
      end: "2026-10-27T11:00:00+01:00",
    });
    await act(async () => {});
    expect(writes(mock)).toHaveLength(0);
    expect((await block("s1-0900")).dataset.start).toBe(before);
  });

  it("an edge is asked as a resize", async () => {
    const h = host(false);
    renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    const el = await block("s1-0900");
    dragDown(within(el).getByTestId("cal-resize-end"));
    await waitFor(() => expect(h.beforeChange).toHaveBeenCalledTimes(1));
    expect(h.beforeChange.mock.calls[0]?.[0]).toMatchObject({
      kind: "resize",
      patch: { start: "2026-10-27T09:00:00+01:00", end: "2026-10-27T11:00:00+01:00" },
    });
  });

  it("while the host decides, the block stays where it was dropped", async () => {
    let answer: (a: CalendarChangeAnswer) => void = () => {};
    const h = host(() => new Promise<CalendarChangeAnswer>((res) => (answer = res)));
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    const el = await block("s1-0900");
    const before = el.dataset.start;
    dragDown(el);
    await waitFor(() => expect(h.beforeChange).toHaveBeenCalled());
    expect((await block("s1-0900")).dataset.start).not.toBe(before);
    await act(async () => answer(false));
    await waitFor(async () => expect((await block("s1-0900")).dataset.start).toBe(before));
    expect(writes(mock)).toHaveLength(0);
  });

  it("'handled': nothing sent by jsudc, the window is listed again", async () => {
    const h = host("handled");
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    const el = await block("s1-0900");
    const listed = lists(mock).length;
    dragDown(el);
    await waitFor(() => expect(lists(mock).length).toBe(listed + 1));
    expect(writes(mock)).toHaveLength(0);
    expect(lists(mock).at(-1)?.body).toEqual(lists(mock)[0]?.body);
  });

  it("a patch: that patch is sent in place of the calendar's, with the row's id and version", async () => {
    const h = host({
      start: "2026-10-27T10:00:00+01:00",
      end: "2026-10-27T11:00:00+01:00",
      scope: "this",
    });
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    dragDown(await block("s1-0900"));
    await waitFor(() => expect(writes(mock)).toHaveLength(1));
    expect(writes(mock)[0]?.body).toEqual({
      collection: "events",
      op: "update",
      id: "s1-0900",
      expected_version: 4,
      row: { start: "2026-10-27T10:00:00+01:00", end: "2026-10-27T11:00:00+01:00", scope: "this" },
    });
  });

  it("a rejection is shown as a failed move, nothing sent", async () => {
    const h = host(() => Promise.reject(new Error("the series is locked")));
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    dragDown(await block("s1-0900"));
    expect(await screen.findByText("The change was not saved")).toBeInTheDocument();
    expect(screen.getByText("the series is locked")).toBeInTheDocument();
    expect(writes(mock)).toHaveLength(0);
  });

  it("an edit in the detail is asked as `edit` with the field; false sends nothing", async () => {
    const h = host(false);
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    fireEvent.click(await block("s1-0900"));
    const detail = await screen.findByTestId("cal-detail");
    fireEvent.click(within(detail).getByTestId("cal-detail-edit-title"));
    const input = within(detail).getByRole("textbox");
    fireEvent.change(input, { target: { value: "Retro" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(h.beforeChange).toHaveBeenCalledTimes(1));
    expect(h.beforeChange.mock.calls[0]?.[0]).toMatchObject({
      kind: "edit",
      patch: { title: "Retro" },
    });
    await act(async () => {});
    expect(writes(mock)).toHaveLength(0);
    // The editor closed on the row's own value.
    await waitFor(() => expect(within(detail).queryByRole("textbox")).toBeNull());
    expect(within(detail).getByTestId("cal-detail-edit-title")).toHaveTextContent("Standup");
  });

  it("an edit answered with a patch sends that patch", async () => {
    const h = host({ title: "Retro", scope: "following" });
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    fireEvent.click(await block("s1-0900"));
    const detail = await screen.findByTestId("cal-detail");
    fireEvent.click(within(detail).getByTestId("cal-detail-edit-title"));
    const input = within(detail).getByRole("textbox");
    fireEvent.change(input, { target: { value: "Retro" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(writes(mock)).toHaveLength(1));
    expect(writes(mock)[0]?.body).toMatchObject({
      op: "update",
      id: "s1-0900",
      expected_version: 4,
      row: { title: "Retro", scope: "following" },
    });
  });

  const deleteFromDetail = async () => {
    fireEvent.click(await block("s1-0900"));
    const detail = await screen.findByTestId("cal-detail");
    fireEvent.click(within(detail).getByTestId("cal-delete"));
    fireEvent.click(await within(detail).findByTestId("cal-delete-confirm"));
  };

  it("Delete from the detail is asked as `delete`, patch null; an object goes on and deletes", async () => {
    const h = host({});
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    await deleteFromDetail();
    await waitFor(() => expect(writes(mock)).toHaveLength(1));
    expect(h.beforeChange.mock.calls[0]?.[0]).toMatchObject({ kind: "delete", patch: null });
    expect(writes(mock)[0]?.body).toEqual({
      collection: "events",
      op: "delete",
      id: "s1-0900",
      expected_version: 4,
    });
  });

  it("Delete answered false sends nothing", async () => {
    const cancel = host(false);
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: cancel });
    await deleteFromDetail();
    await waitFor(() => expect(cancel.beforeChange).toHaveBeenCalled());
    await act(async () => {});
    expect(writes(mock)).toHaveLength(0);
  });

  it("Delete answered 'handled': no delete from jsudc, the window is listed again", async () => {
    const h = host("handled");
    const mock = renderCalendar([occ("s1-0900", 9, "S1")], { calendar: h });
    const listed = await waitFor(() => {
      const n = lists(mock).length;
      if (n === 0) throw new Error("not listed yet");
      return n;
    });
    await deleteFromDetail();
    await waitFor(() => expect(lists(mock).length).toBe(listed + 1));
    expect(writes(mock)).toHaveLength(0);
    await waitFor(() => expect(screen.queryByTestId("cal-detail")).toBeNull());
  });

  it("the latest calendar prop is the one asked", async () => {
    const first = host(false);
    const second = host(false);
    localStorage.setItem("udc-tz", BG);
    const mock = mockUdcFetch({
      describe: () => ({ ok: describeOf() }),
      list: () => ({ ok: listOf([occ("s1-0900", 9, "S1")]) }),
      mutate: () => ({ ok: { row: occ("s1-0900", 9, "S1") } }),
    });
    const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
    const qc = createUdcQueryClient();
    const store = createMemoryUrlStateAdapter("date=2026-10-27&preset=day");
    const tree = (calendar: CalendarHostOptions) => (
      <Providers client={client} qc={qc}>
        <UdcDataView collection="events" urlState={store} calendar={calendar} />
      </Providers>
    );
    const view = render(tree(first));
    view.rerender(tree({ beforeChange: (c) => second.beforeChange(c) }));
    dragDown(await block("s1-0900"));
    await waitFor(() => expect(second.beforeChange).toHaveBeenCalledTimes(1));
    expect(first.beforeChange).not.toHaveBeenCalled();
  });
});

function Providers({
  client,
  qc,
  children,
}: {
  client: UdcClient;
  qc: ReturnType<typeof createUdcQueryClient>;
  children: ReactNode;
}) {
  return (
    <UdcI18nProvider>
      <TimezoneProvider>
        <UdcProvider client={client} renderers={RENDERERS}>
          <QueryClientProvider client={qc}>
            <TooltipProvider>
              <Toaster>{children}</Toaster>
            </TooltipProvider>
          </QueryClientProvider>
        </UdcProvider>
      </TimezoneProvider>
    </UdcI18nProvider>
  );
}
