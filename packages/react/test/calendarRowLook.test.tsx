// A row's own look on the web calendar (TCKJ3WC5W9): `color_value_field` (a CSS colour from the
// row, guarded), `style_field` (tentative dashed, cancelled struck, busy hatched with "Busy" and
// no title anywhere, no detail, no drag) and `editable_field` (a row the viewer may not edit:
// no drag, no resize, a detail without editors or Delete).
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
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CalendarRenderer } from "../src/calendar/CalendarRenderer";
import { eventColor, toEvents } from "../src/calendar/model";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const BG = "Europe/Belgrade";
const LOOK = {
  start_field: "start",
  end_field: "end",
  color_field: "label",
  color_map: {},
  color_value_field: "label_color",
  style_field: "display_style",
  editable_field: "can_edit",
  default_preset: "day",
  available_presets: ["day", "week", "month"],
  detail: { fields: [{ field: "title", editable: true }, "label"], delete: true },
};
const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    label: { type: "string" },
    label_color: { type: "string" },
    display_style: { type: "string" },
    can_edit: { type: "bool" },
    start: { type: "datetime", required: true },
    end: { type: "datetime", required: true },
  },
});

let n = 0;
/** One event on 2026-10-27 (a Tuesday), Belgrade, `hour`:00 for an hour. */
const ev = (fields: Record<string, unknown>, hour = 9 + n): Row =>
  row(`e${++n}`, 1, {
    title: `Event ${n}`,
    start: `2026-10-27T${String(hour).padStart(2, "0")}:00:00+01:00`,
    end: `2026-10-27T${String(hour + 1).padStart(2, "0")}:00:00+01:00`,
    ...fields,
  });

function renderCalendar(
  rows: Row[],
  {
    mutate = true,
    calendar = LOOK,
    query = "date=2026-10-27",
  }: { mutate?: boolean; calendar?: Record<string, unknown>; query?: string } = {},
) {
  localStorage.setItem("udc-tz", BG);
  const mock = mockUdcFetch({
    list: () => ({ ok: listOf(rows) }),
    mutate: (body) => ({ ok: { row: { ...rows[0], ...(body.row as object) } } }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const describe: DescribeResponse = {
    collection: "events",
    capabilities: {
      mutate,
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
      calendar_options: calendar,
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
  const props: RendererProps = {
    collection: "events",
    describe,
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
  };
  const view = render(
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
  return { mock, container: view.container };
}

const block = async (id: string) =>
  await waitFor(() => {
    const el = screen.getAllByTestId("cal-event").find((e) => e.dataset.eventId === id);
    if (!el) throw new Error(`no event ${id}`);
    return el;
  });

/** Press, move an hour down, let go: a drag in the time grid. */
function dragDown(el: HTMLElement) {
  fireEvent.pointerDown(el, { button: 0, clientX: 0, clientY: 10 });
  fireEvent.pointerMove(document, { clientX: 0, clientY: 10 + 48 });
  fireEvent.pointerUp(document, { clientX: 0, clientY: 10 + 48 });
}

describe("the model", () => {
  const opts = CalendarOptionsSchema.parse(LOOK);
  const r = (fields: Record<string, unknown>) =>
    row("x", 1, { start: "2026-10-27T09:00Z", ...fields });

  it("eventColor: the row's colour wins over color_map; anything not a colour falls back", () => {
    const mapped = CalendarOptionsSchema.parse({ ...LOOK, color_map: { work: "#16a34a" } });
    expect(eventColor(r({ label_color: "#e11d48", label: "work" }), mapped)).toBe("#e11d48");
    expect(eventColor(r({ label_color: "red; background:url(x)", label: "work" }), mapped)).toBe(
      "#16a34a",
    );
    expect(eventColor(r({ label_color: "red; background:url(x)" }), opts)).toBeNull();
    expect(eventColor(r({ label_color: null, label: "work" }), mapped)).toBe("#16a34a");
  });

  it("toEvents: a busy row shows the label it is given, never its title, and is not editable", () => {
    const [busy, locked, open] = toEvents(
      [
        r({ title: "Doctor", display_style: "busy" }),
        r({ title: "Review", can_edit: false }),
        r({ title: "Lunch", display_style: "nonsense", can_edit: true }),
      ],
      opts,
      { busy: "Zauzeto" },
    );
    expect(busy).toMatchObject({ title: "Zauzeto", look: "busy", editable: false });
    expect(locked).toMatchObject({ title: "Review", look: "solid", editable: false });
    expect(open).toMatchObject({ title: "Lunch", look: "solid", editable: true });
  });

  it("without the three keys every event is solid, editable and coloured from color_map", () => {
    const plain = CalendarOptionsSchema.parse({ color_field: "label", color_map: { a: "#111" } });
    const [e] = toEvents(
      [
        r({
          title: "T",
          label: "a",
          label_color: "#e11d48",
          display_style: "busy",
          can_edit: false,
        }),
      ],
      plain,
    );
    expect(e).toMatchObject({ title: "T", color: "#111", look: "solid", editable: true });
  });
});

describe("CalendarRenderer: a row's own look", () => {
  it("a busy row: 'Busy', hatched, its title nowhere in the DOM, no detail, no drag", async () => {
    const busy = ev({ title: "Doctor", display_style: "busy", label_color: "#e11d48" });
    const { mock, container } = renderCalendar([busy]);
    const el = await block(busy.__meta.id);
    expect(el.tagName).toBe("DIV");
    expect(el).toHaveAttribute("data-look", "busy");
    expect(within(el).getByTestId("cal-event-title")).toHaveTextContent("Busy");
    expect(el.style.background).toContain("repeating-linear-gradient");
    expect(within(el).queryByTestId("cal-resize-end")).toBeNull();
    expect(within(el).queryByTestId("cal-resize-start")).toBeNull();
    // Not in text, nor in any attribute.
    expect(container.innerHTML).not.toContain("Doctor");
    fireEvent.click(el);
    expect(screen.queryByTestId("cal-detail")).toBeNull();
    dragDown(el);
    await act(async () => {});
    expect(mock.calls.some((c) => c.action === "mutate")).toBe(false);
    expect(document.body.innerHTML).not.toContain("Doctor");
  });

  it("a busy row in the month: a 'Busy' chip that opens nothing and does not drag", async () => {
    const busy = ev({ title: "Doctor", display_style: "busy" });
    const { container } = renderCalendar([busy], { query: "preset=month&date=2026-10-27" });
    const chip = await screen.findByTestId("cal-chip");
    expect(chip.tagName).toBe("DIV");
    expect(chip).not.toHaveAttribute("draggable");
    expect(within(chip).getByTestId("cal-chip-title")).toHaveTextContent("Busy");
    fireEvent.click(chip);
    expect(screen.queryByTestId("cal-detail")).toBeNull();
    expect(container.innerHTML).not.toContain("Doctor");
  });

  it("can_edit false in a collection that can mutate: no drag, no resize, a read-only detail", async () => {
    const locked = ev({ title: "Review", can_edit: false });
    const { mock } = renderCalendar([locked]);
    const el = await block(locked.__meta.id);
    expect(el.tagName).toBe("BUTTON");
    expect(within(el).queryByTestId("cal-resize-end")).toBeNull();
    expect(within(el).queryByTestId("cal-resize-start")).toBeNull();
    dragDown(el);
    await act(async () => {});
    expect(mock.calls.some((c) => c.action === "mutate")).toBe(false);
    fireEvent.click(el);
    const detail = await screen.findByTestId("cal-detail");
    // The header (`cal-detail-title`, as the title field's row): the title, as text.
    expect(within(detail).getAllByTestId("cal-detail-title")[0]).toHaveTextContent("Review");
    expect(within(detail).queryByTestId("cal-detail-edit-title")).toBeNull();
    expect(within(detail).queryByTestId("cal-delete")).toBeNull();
  });

  it("an editable row next to it keeps its handles, editors and Delete", async () => {
    const open = ev({ title: "Standup", can_edit: true });
    const { mock } = renderCalendar([open]);
    const el = await block(open.__meta.id);
    expect(within(el).getByTestId("cal-resize-end")).toBeInTheDocument();
    fireEvent.click(el);
    const detail = await screen.findByTestId("cal-detail");
    expect(within(detail).getByTestId("cal-detail-edit-title")).toBeInTheDocument();
    expect(within(detail).getByTestId("cal-delete")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    dragDown(el);
    await waitFor(() => expect(mock.calls.some((c) => c.action === "mutate")).toBe(true));
  });

  it("a collection that cannot mutate stays read-only even where can_edit is true", async () => {
    const open = ev({ title: "Standup", can_edit: true });
    renderCalendar([open], { mutate: false });
    const el = await block(open.__meta.id);
    expect(within(el).queryByTestId("cal-resize-end")).toBeNull();
    fireEvent.click(el);
    const detail = await screen.findByTestId("cal-detail");
    expect(within(detail).queryByTestId("cal-detail-edit-title")).toBeNull();
    expect(within(detail).queryByTestId("cal-delete")).toBeNull();
  });

  it("colours from the row with an empty color_map; an injection falls back to the accent", async () => {
    const red = ev({ label_color: "#e11d48" });
    const blue = ev({ label_color: "#2563eb" });
    const bad = ev({ label_color: "red; background:url(x)" });
    const { container } = renderCalendar([red, blue, bad]);
    expect(await block(red.__meta.id)).toHaveAttribute("data-color", "#e11d48");
    expect((await block(red.__meta.id)).style.borderLeftColor).toBe("rgb(225, 29, 72)");
    expect(await block(blue.__meta.id)).toHaveAttribute("data-color", "#2563eb");
    const fallback = await block(bad.__meta.id);
    expect(fallback).toHaveAttribute("data-color", "");
    expect(fallback.getAttribute("style")).toContain("var(--primary)");
    expect(container.innerHTML).not.toContain("url(x)");
  });

  it("tentative is dashed, cancelled struck through; both keep the foreground text", async () => {
    const maybe = ev({ title: "Maybe lunch", display_style: "tentative", label_color: "#2563eb" });
    const off = ev({ title: "Old meeting", display_style: "cancelled" });
    const odd = ev({ title: "Plain", display_style: "whatever" });
    renderCalendar([maybe, off, odd]);
    const t = await block(maybe.__meta.id);
    expect(t).toHaveAttribute("data-look", "tentative");
    expect(t.style.borderStyle).toBe("dashed");
    expect(t).toHaveClass("udc:text-foreground");
    const c = await block(off.__meta.id);
    expect(c).toHaveAttribute("data-look", "cancelled");
    expect(within(c).getByTestId("cal-event-title").style.textDecorationLine).toBe("line-through");
    expect(c).toHaveClass("udc:text-foreground");
    const s = await block(odd.__meta.id);
    expect(s).toHaveAttribute("data-look", "solid");
    expect(s.style.borderStyle).toBe("");
    expect(within(s).getByTestId("cal-event-title").style.textDecorationLine).toBe("");
  });

  it("tentative and cancelled in the month's chips too", async () => {
    const maybe = ev({ display_style: "tentative" });
    const off = ev({ display_style: "cancelled" });
    renderCalendar([maybe, off], { query: "preset=month&date=2026-10-27" });
    await waitFor(() => expect(screen.getAllByTestId("cal-chip")).toHaveLength(2));
    const [a, b] = screen.getAllByTestId("cal-chip") as [HTMLElement, HTMLElement];
    expect(a.style.borderStyle).toBe("dashed");
    expect(within(b).getByTestId("cal-chip-title").style.textDecorationLine).toBe("line-through");
  });

  it("a view without the three keys draws exactly as before", async () => {
    const plain = { ...LOOK };
    delete (plain as Record<string, unknown>).color_value_field;
    delete (plain as Record<string, unknown>).style_field;
    delete (plain as Record<string, unknown>).editable_field;
    const e = ev(
      { title: "Doctor", display_style: "busy", label_color: "#e11d48", can_edit: false },
      9,
    );
    renderCalendar([e], { calendar: plain });
    const el = await block(e.__meta.id);
    expect(el.tagName).toBe("BUTTON");
    expect(el).toHaveAttribute("data-look", "solid");
    expect(el).toHaveAttribute("data-color", "");
    expect(el).toHaveTextContent("Doctor");
    expect(within(el).getByTestId("cal-resize-end")).toBeInTheDocument();
    expect(el.getAttribute("style")).toBe(
      "background: color-mix(in srgb, var(--primary) 16%, var(--surface)); border-left-color: var(--primary); top: 432px; height: 48px; left: calc(0% + 2px); width: calc(100% - 4px);",
    );
  });
});
