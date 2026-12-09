// The calendar's legend (TCK2EEYK7J): `group_field` (an enum or a lookup) draws one toggle per
// value; a hidden value is in the URL (`?hide=`) and left out of the `list` (`in` on the field
// with the values still shown).
import {
  type DescribeResponse,
  type FilterNode,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CalendarRenderer } from "../src/calendar/CalendarRenderer";
import { groupCondition, groupFieldDef } from "../src/calendar/legend";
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
const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    kind: { type: "enum", values: ["work", "home", "sport"] },
    owner: { type: "lookup", lookup: { collection: "people", label_field: "name" } },
    tint: { type: "string" },
    start: { type: "datetime", required: true },
    end: { type: "datetime", required: true },
  },
});
const BY_KIND = {
  group_field: "kind",
  color_field: "kind",
  color_map: { work: "#2563eb", home: "#16a34a" },
  default_preset: "day",
};
const BY_OWNER = { group_field: "owner", color_value_field: "tint", default_preset: "day" };
const PEOPLE = [
  row("p1", 1, { name: "Ana" }),
  row("p2", 1, { name: "Boris" }),
  row("p3", 1, { name: "Cvijeta" }),
];

let n = 0;
const ev = (fields: Record<string, unknown>): Row =>
  row(`e${++n}`, 1, {
    title: `Event ${n}`,
    start: "2026-10-27T09:00:00+01:00",
    end: "2026-10-27T10:00:00+01:00",
    ...fields,
  });

function renderCalendar(rows: Row[], calendar: Record<string, unknown>, query = "date=2026-10-27") {
  localStorage.setItem("udc-tz", BG);
  const mock = mockUdcFetch({
    list: (body) => ({ ok: listOf(body.collection === "people" ? PEOPLE : rows) }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const describe: DescribeResponse = {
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
      available_renderers: ["calendar"],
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
  /** The `list`s of the events collection, in order. */
  const eventLists = () =>
    mock.calls.filter((c) => c.action === "list" && c.body.collection === "events");
  return { mock, eventLists };
}

/** The legend's condition on `field` in a `list` filter, if any. */
function groupOf(filter: unknown, field: string): FilterNode | undefined {
  const node = filter as Record<string, unknown> | undefined;
  if (!node) return undefined;
  if (node.field === field && (node.op === "in" || node.op === "not_in")) return node as FilterNode;
  for (const k of ["and", "or"]) {
    for (const child of (node[k] as unknown[] | undefined) ?? []) {
      const hit = groupOf(child, field);
      if (hit) return hit;
    }
  }
  return undefined;
}

const entry = (key: string) => screen.findByTestId(`cal-legend-${key}`);

describe("groupCondition", () => {
  const domain = ["a", "b", "c"].map((k) => ({ key: k, raw: k, label: k }));
  it("adds nothing while every value is shown", () => {
    expect(groupCondition({ field: "f", domain, complete: true, hidden: [] })).toBeUndefined();
  });
  it("is `in` the values still shown when the domain is whole", () => {
    expect(groupCondition({ field: "f", domain, complete: true, hidden: ["b"] })).toEqual({
      field: "f",
      op: "in",
      value: ["a", "c"],
    });
  });
  it("is null when every value is hidden: nothing to ask", () => {
    expect(
      groupCondition({ field: "f", domain, complete: true, hidden: ["a", "b", "c"] }),
    ).toBeNull();
  });
  it("is `not_in` the hidden ones (as stored) when the legend does not list every value", () => {
    const keyed = [{ key: "7", raw: 7, label: "Seven" }];
    expect(
      groupCondition({ field: "f", domain: keyed, complete: false, hidden: ["7", "9"] }),
    ).toEqual({ field: "f", op: "not_in", value: [7, "9"] });
  });
  it("groupFieldDef: an enum or a lookup with a label, else no legend", () => {
    expect(groupFieldDef({ group_field: "kind" }, schema)?.field).toBe("kind");
    expect(groupFieldDef({ group_field: "owner" }, schema)?.field).toBe("owner");
    expect(groupFieldDef({ group_field: "tint" }, schema)).toBeUndefined();
    expect(groupFieldDef({}, schema)).toBeUndefined();
  });
});

describe("the legend over an enum", () => {
  it("lists every value with color_map's swatch; no condition while all are shown", async () => {
    const { eventLists } = renderCalendar([ev({ kind: "work" }), ev({ kind: "home" })], BY_KIND);
    const work = await entry("work");
    expect(work).toHaveAttribute("aria-pressed", "true");
    expect(work).toHaveTextContent("work");
    expect(work.dataset.color).toBe("#2563eb");
    expect((await entry("home")).dataset.color).toBe("#16a34a");
    // In color_map's absence the swatch is the accent.
    expect((await entry("sport")).dataset.color).toBe("");
    await waitFor(() => expect(eventLists().length).toBeGreaterThan(0));
    expect(groupOf(eventLists()[0]?.body.filter, "kind")).toBeUndefined();
  });

  it("toggling an entry off sends `in` without that value; on again drops it", async () => {
    const { eventLists } = renderCalendar([ev({ kind: "work" })], BY_KIND);
    fireEvent.click(await entry("home"));
    await waitFor(() =>
      expect(groupOf(eventLists().at(-1)?.body.filter, "kind")).toEqual({
        field: "kind",
        op: "in",
        value: ["work", "sport"],
      }),
    );
    expect(await entry("home")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("cal-legend-all")).toBeInTheDocument();
    fireEvent.click(await entry("home"));
    await waitFor(() => expect(groupOf(eventLists().at(-1)?.body.filter, "kind")).toBeUndefined());
  });

  it("the toggles survive a reload: `?hide=` is read before the first list", async () => {
    const { eventLists } = renderCalendar(
      [ev({ kind: "work" })],
      BY_KIND,
      "date=2026-10-27&hide=home&hide=sport",
    );
    await waitFor(() => expect(eventLists().length).toBeGreaterThan(0));
    expect(eventLists()).toHaveLength(1);
    expect(groupOf(eventLists()[0]?.body.filter, "kind")).toEqual({
      field: "kind",
      op: "in",
      value: ["work"],
    });
    expect(await entry("home")).toHaveAttribute("aria-pressed", "false");
    expect(await entry("sport")).toHaveAttribute("aria-pressed", "false");
    expect(await entry("work")).toHaveAttribute("aria-pressed", "true");
    // "Show all" brings every one back.
    fireEvent.click(screen.getByTestId("cal-legend-all"));
    await waitFor(() => expect(groupOf(eventLists().at(-1)?.body.filter, "kind")).toBeUndefined());
  });

  it("every value hidden: nothing is asked and nothing is drawn", async () => {
    const { eventLists } = renderCalendar(
      [ev({ kind: "work" })],
      BY_KIND,
      "date=2026-10-27&hide=work&hide=home&hide=sport",
    );
    expect(await entry("work")).toHaveAttribute("aria-pressed", "false");
    expect(eventLists()).toHaveLength(0);
    expect(screen.queryAllByTestId("cal-event")).toHaveLength(0);
  });
});

describe("the legend over a lookup", () => {
  it("names each target by label_field; the swatch is the first event's own colour", async () => {
    renderCalendar(
      [ev({ owner: "p2", tint: "#e11d48" }), ev({ owner: "p2", tint: "#000000" })],
      BY_OWNER,
    );
    expect(await entry("p1")).toHaveTextContent("Ana");
    await waitFor(async () => expect((await entry("p2")).dataset.color).toBe("#e11d48"));
    expect((await entry("p2")).textContent).toContain("Boris");
    expect((await entry("p3")).dataset.color).toBe("");
  });

  it("hiding a target sends `in` with the keys of the others, and keeps its swatch", async () => {
    const { eventLists } = renderCalendar([ev({ owner: "p2", tint: "#e11d48" })], BY_OWNER);
    await waitFor(async () => expect((await entry("p2")).dataset.color).toBe("#e11d48"));
    fireEvent.click(await entry("p2"));
    await waitFor(() =>
      expect(groupOf(eventLists().at(-1)?.body.filter, "owner")).toEqual({
        field: "owner",
        op: "in",
        value: ["p1", "p3"],
      }),
    );
    expect((await entry("p2")).dataset.color).toBe("#e11d48");
  });

  it("a reload with a target hidden waits for the targets and asks once", async () => {
    const { eventLists } = renderCalendar([], BY_OWNER, "date=2026-10-27&hide=p1");
    await waitFor(() => expect(eventLists().length).toBeGreaterThan(0));
    expect(eventLists()).toHaveLength(1);
    expect(groupOf(eventLists()[0]?.body.filter, "owner")).toEqual({
      field: "owner",
      op: "in",
      value: ["p2", "p3"],
    });
  });
});
