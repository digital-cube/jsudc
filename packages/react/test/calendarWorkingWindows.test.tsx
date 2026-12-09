// Working windows per day from the host (TCKXF2PC3J): the data view's `calendar` prop may hand
// the time grid `workingWindows(day, timeZone)`, minutes of the display zone's wall clock; the
// grid shades everything outside them. Without it the shading is `business_hours`, as before.
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { CalendarRenderer } from "../src/calendar/CalendarRenderer";
import {
  type CalendarHostOptions,
  normalizeWindows,
  outsideWindows,
  shadedMinutes,
} from "../src/calendar/host";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import { TimezoneProvider } from "../src/time/timezone";
import { weekdayOf } from "../src/time/zoned";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch } from "./fetchMock";

const BG = "Europe/Belgrade";
const OPTS = {
  start_field: "start",
  end_field: "end",
  default_preset: "week",
  available_presets: ["day", "week"],
  business_hours: [8, 18],
};
const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    start: { type: "datetime", required: true },
    end: { type: "datetime", required: true },
  },
});

function describeOf(): DescribeResponse {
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
      calendar_options: OPTS,
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

/** The week of 2026-10-26 (Monday) to 2026-11-01 (Sunday), in Belgrade. */
function renderWeek(calendar?: CalendarHostOptions) {
  localStorage.setItem("udc-tz", BG);
  const rows: Row[] = [];
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(rows) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const props: RendererProps = {
    collection: "events",
    describe: describeOf(),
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
                <MemoryRouter initialEntries={["/udc/events?date=2026-10-28&preset=week"]}>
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
}

/** The shaded minute ranges of each day column, by its `YYYY-MM-DD`. */
async function shading(): Promise<Record<string, [number, number][]>> {
  const cols = await waitFor(() => {
    const found = screen.getAllByTestId("cal-day-column");
    expect(found).toHaveLength(7);
    return found;
  });
  return Object.fromEntries(
    cols.map((col) => [
      col.dataset.day,
      Array.from(col.querySelectorAll<HTMLElement>("[data-testid=cal-off-hours]")).map(
        (el): [number, number] => [Number(el.dataset.from), Number(el.dataset.to)],
      ),
    ]),
  );
}

describe("normalizeWindows / outsideWindows", () => {
  it("clamps to 0–1440, drops from >= to, sorts and merges", () => {
    expect(
      normalizeWindows([
        [840, 1020],
        [-60, 60],
        [600, 600],
        [700, 650],
        [540, 780],
        [1400, 2000],
        [770, 845],
        [Number.NaN, 100],
      ]),
    ).toEqual([
      [0, 60],
      [540, 1020],
      [1400, 1440],
    ]);
  });

  it("shades everything outside the windows; an empty list shades the whole day", () => {
    expect(
      outsideWindows([
        [540, 780],
        [840, 1020],
      ]),
    ).toEqual([
      [0, 540],
      [780, 840],
      [1020, 1440],
    ]);
    expect(outsideWindows([])).toEqual([[0, 1440]]);
    expect(outsideWindows([[0, 1440]])).toEqual([]);
  });

  it("without workingWindows the shading is business_hours", () => {
    const day = { y: 2026, m: 10, d: 31 };
    expect(shadedMinutes(undefined, day, BG, [9, 17])).toEqual([
      [0, 540],
      [1020, 1440],
    ]);
    expect(shadedMinutes({}, day, BG, [0, 24])).toEqual([]);
  });
});

describe("the time grid's working windows", () => {
  it("weekdays [[540, 1020]] and Saturday []: Saturday shaded whole, weekdays before 09:00 and after 17:00", async () => {
    const workingWindows = vi.fn((day: { y: number; m: number; d: number }) => {
      const wd = weekdayOf(day);
      return wd === 0 || wd === 6 ? [] : [[540, 1020] as const];
    });
    renderWeek({ workingWindows });
    const shaded = await shading();
    expect(shaded["2026-10-31"]).toEqual([[0, 1440]]);
    expect(shaded["2026-11-01"]).toEqual([[0, 1440]]);
    for (const d of ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30"]) {
      expect(shaded[d]).toEqual([
        [0, 540],
        [1020, 1440],
      ]);
    }
    // Asked with the display zone.
    expect(workingWindows).toHaveBeenCalledWith({ y: 2026, m: 10, d: 31 }, BG);
  });

  it("a lunch break between two windows stays shaded", async () => {
    renderWeek({
      workingWindows: () => [
        [540, 780],
        [840, 1020],
      ],
    });
    const shaded = await shading();
    expect(shaded["2026-10-28"]).toEqual([
      [0, 540],
      [780, 840],
      [1020, 1440],
    ]);
    const lunch = screen
      .getAllByTestId("cal-day-column")
      .find((c) => c.dataset.day === "2026-10-28")
      ?.querySelector<HTMLElement>("[data-from='780']");
    // 13:00 at 48 px an hour, an hour high.
    expect(lunch?.style.top).toBe(`${13 * 48}px`);
    expect(lunch?.style.height).toBe("48px");
  });

  it("without workingWindows the shading is business_hours, as before", async () => {
    renderWeek();
    const shaded = await shading();
    for (const ranges of Object.values(shaded)) {
      expect(ranges).toEqual([
        [0, 480],
        [1080, 1440],
      ]);
    }
  });
});
