// CellValue (spec 2026-11-30 §8.2): every render kind, blank values, string arrays, the
// transforms, a column's `color` / `bg` / `align`, the row's `row_color`, a registered cell and a
// lookup's key, then its label — in the light and the dark theme.
import type { ColumnConfig, FieldDef, Row } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import {
  type CellProps,
  createCellRegistry,
  UdcCellsProvider,
  UdcClientContext,
} from "@jsudc/react/headless";
import { UdcI18nProvider } from "@jsudc/react/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { StyleSheet, Text } from "react-native";
import { CellValue } from "../../src/cells/CellValue";
import type { UdcTheme } from "../../src/theme/css";
import { UdcThemeProvider } from "../../src/theme/theme";
import { darkTheme, lightTheme } from "../../src/theme/themes.generated";

const row: Row = { __meta: { id: "r1", version: 1 } };

async function cell(
  value: unknown,
  column: ColumnConfig,
  def?: FieldDef,
  extra: Partial<Parameters<typeof CellValue>[0]> = {},
  theme: UdcTheme = lightTheme,
) {
  const ui: ReactElement = (
    <QueryClientProvider client={queries()}>
      <UdcClientContext.Provider value={lookupClient}>
        <UdcThemeProvider theme={theme}>
          <UdcI18nProvider locale="en" htmlLang={false}>
            <CellValue value={value} column={column} def={def} testID="cell" {...extra} />
          </UdcI18nProvider>
        </UdcThemeProvider>
      </UdcClientContext.Provider>
    </QueryClientProvider>
  );
  return render(ui);
}

const queries = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
  });

/** A lookup target answering after 50 ms: `org-7` is "Ana". */
const lookupClient = new UdcClient({
  httpUrl: "http://udc.test",
  fetch: (async () => {
    await new Promise((r) => setTimeout(r, 50));
    const row = { __meta: { id: "org-7", version: 1 }, id: "org-7", name: "Ana" };
    return new Response(
      JSON.stringify({
        kind: "udc.list.ok",
        id: "",
        payload: { rows: [row], next_cursor: null, total: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as unknown as typeof fetch,
});

function style(testID: string): Record<string, unknown> {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style as never) ?? {};
}

function textStyle(text: string): Record<string, unknown> {
  return StyleSheet.flatten(screen.getByText(text).props.style as never) ?? {};
}

describe.each([
  ["light", lightTheme],
  ["dark", darkTheme],
] as const)("CellValue in the %s theme", (_, theme) => {
  const c = theme.colors;
  const draw = (value: unknown, column: ColumnConfig, def?: FieldDef, extra = {}) =>
    cell(value, column, def, extra, theme);

  it("text, and a string array as a joined list", async () => {
    await draw("Acme", { field: "name" }, { type: "string" });
    expect(screen.getByText("Acme")).toBeTruthy();
    expect(textStyle("Acme").color).toBe(c.foreground);
    await draw(["a", "b", "c"], { field: "tags" }, { type: "string_array" } as FieldDef);
    expect(screen.getByText("a, b, c")).toBeTruthy();
  });

  it("number_format with precision and suffix; a plain number; bytes", async () => {
    await draw(1234.5, {
      field: "alt",
      render: "number_format",
      render_options: { precision: 2, suffix: " m" },
    });
    expect(screen.getByText("1,234.50 m")).toBeTruthy();
    expect(textStyle("1,234.50 m").fontVariant).toEqual(["tabular-nums"]);
    // An integer field implies number_format (the locale's grouping).
    await draw(4850, { field: "employees" }, { type: "integer" });
    expect(screen.getByText("4,850")).toBeTruthy();
    // A year is a number without grouping.
    await draw(2024, { field: "year" }, { type: "year" });
    expect(screen.getByText("2024")).toBeTruthy();
    await draw(1536, { field: "size", render: "bytes" });
    expect(screen.getByText("1.5 KB")).toBeTruthy();
  });

  it("bool as check_x and as badge", async () => {
    await draw(true, { field: "active", render: "bool", render_options: { style: "check_x" } });
    expect(screen.getByTestId("bool-true").props.accessibilityLabel).toBe("Yes");
    expect(style("bool-true").backgroundColor).toBe(c.semSuccessBg);
    await draw(false, { field: "active" }, { type: "bool" });
    expect(screen.getByTestId("bool-false").props.accessibilityLabel).toBe("No");
    await draw(true, { field: "active", render: "bool", render_options: { style: "badge" } });
    expect(screen.getByText("✓")).toBeTruthy();
    await draw(false, { field: "active", render: "bool", render_options: { style: "badge" } });
    expect(screen.getByText("–")).toBeTruthy();
  });

  it("date (a calendar day, no zone) and datetime", async () => {
    await draw("2024-03-05", { field: "founded" }, { type: "date" });
    expect(screen.getByText("Mar 5, 2024")).toBeTruthy();
    await draw("2024-03-05T10:30:00Z", { field: "at" }, { type: "datetime" });
    expect(screen.getByText(/Mar 5, 2024/)).toBeTruthy();
  });

  it("datetime with datetime_offset: always writes the zone's offset after the wall time", async () => {
    await draw(
      "2024-03-05T10:30:00Z",
      { field: "at", datetime_offset: "always" },
      {
        type: "datetime",
      },
    );
    expect(screen.getByText(/^Mar 5, 2024, .+ UTC([+−]\d+(:\d\d)?)?$/)).toBeTruthy();
    await draw(
      "2024-03-05T10:30:00Z",
      { field: "at", datetime_offset: "never" },
      {
        type: "datetime",
      },
    );
    expect(screen.queryByText(/UTC/)).toBeNull();
  });

  it("badge toned by render_options.map, a string array as one badge each", async () => {
    await draw("open", {
      field: "status",
      render: "badge",
      render_options: { map: { open: "success" }, default: "warning" },
    });
    expect(style("badge-success").backgroundColor).toBe(c.semSuccessBg);
    expect(textStyle("open").color).toBe(c.semSuccess);
    await draw(["react", "udc"], {
      field: "topics",
      render: "badge",
      render_options: { default: "info" },
    });
    expect(screen.getAllByTestId("badge-info")).toHaveLength(2);
    expect(screen.getByText("react")).toBeTruthy();
    expect(screen.getByText("udc")).toBeTruthy();
    // No map, no default: muted.
    await draw("x", { field: "status", render: "badge" });
    expect(style("badge-muted").backgroundColor).toBe(c.muted);
  });

  it("icon, sparkline and heading_glyph", async () => {
    await draw("lucide:table", { field: "icon", render: "icon" });
    expect(screen.getByTestId("icon-value").props.accessibilityLabel).toBe("lucide:table");
    await draw([3, 1, 4, 1, 5], {
      field: "h",
      render: "sparkline",
      render_options: { width: 80, height: 20 },
    });
    const spark = screen.getByTestId("sparkline");
    expect(spark.props.accessibilityLabel).toBe("1 – 5 · 5");
    expect(StyleSheet.flatten(spark.props.style)).toMatchObject({ width: 80, height: 20 });
    await draw(450, { field: "track", render: "heading_glyph" });
    expect(screen.getByTestId("heading-glyph").props.accessibilityLabel).toBe("90°");
  });

  it("a blank value is —, as is an empty array, a sparkline without numbers and no heading", async () => {
    for (const v of [null, undefined, "", []]) {
      await draw(v, { field: "x" }, { type: "string" });
      expect(screen.getByText("—")).toBeTruthy();
    }
    await draw(["a"], { field: "h", render: "sparkline" });
    expect(screen.getByText("—")).toBeTruthy();
    await draw("north", { field: "h", render: "heading_glyph" });
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("the transforms: titlecase, truncate, date_format, a list of them", async () => {
    await draw("acme corp", { field: "name", transform: "titlecase" });
    expect(screen.getByText("Acme Corp")).toBeTruthy();
    await draw("abcdefghij", { field: "name", transform: "truncate:5" });
    expect(screen.getByText(/^abcde/)).toBeTruthy();
    await draw("2024-03-05", { field: "founded", transform: "date_format:DD.MM.YYYY" });
    expect(screen.getByText("05.03.2024")).toBeTruthy();
    await draw("acme corp ltd", { field: "name", transform: ["titlecase", "truncate:4"] });
    expect(screen.getByText(/^Acme/)).toBeTruthy();
  });

  it("the column's color, bg and align; the row's tone where the column has none", async () => {
    await draw("Acme", { field: "name", color: "info", bg: "success", align: "right" });
    expect(textStyle("Acme").color).toBe(c.semInfo);
    expect(textStyle("Acme").fontWeight).toBe("500");
    expect(style("cell").backgroundColor).toBe(c.semSuccessBg);
    expect(style("cell").justifyContent).toBe("flex-end");
    await draw("Muted", { field: "name" }, undefined, {
      rowTone: { color: "muted", bg: "warning" },
    });
    expect(textStyle("Muted").color).toBe(c.semMuted);
    expect(style("cell").backgroundColor).toBe(c.semWarningBg);
    // The column wins over the row.
    await draw("Mine", { field: "name", color: "danger" }, undefined, {
      rowTone: { color: "muted" },
    });
    expect(textStyle("Mine").color).toBe(c.semDanger);
    await draw("Mid", { field: "name", align: "center" });
    expect(style("cell").justifyContent).toBe("center");
  });

  it("a lookup draws its key until the label arrives, then the label", async () => {
    await draw("org-7", { field: "owner" }, {
      type: "lookup",
      lookup: { collection: "org", label_field: "name" },
    } as FieldDef);
    expect(screen.getByText("org-7")).toBeTruthy();
    expect(screen.getByTestId("lookup-link").props["data-resolved"]).toBe(false);
    expect(await screen.findByText("Ana")).toBeTruthy();
    expect(screen.getByTestId("lookup-link").props["data-resolved"]).toBe(true);
    expect(screen.queryByText("org-7")).toBeNull();
  });
});

function Unread({ value, surface, collection }: CellProps) {
  return <Text testID="unread">{`${value ? "●" : "○"} ${surface} ${collection}`}</Text>;
}

describe("a registered cell", () => {
  const cells = createCellRegistry({ name: "unread_dot", component: Unread });

  it("draws the column whose render names it, with the row, collection and surface", async () => {
    await render(
      <UdcThemeProvider theme={lightTheme}>
        <UdcI18nProvider locale="en" htmlLang={false}>
          <UdcCellsProvider cells={cells}>
            <CellValue
              value={true}
              column={{ field: "seen", render: "unread_dot" }}
              def={{ type: "bool" }}
              row={row}
              collection="mail"
              surface="card"
            />
          </UdcCellsProvider>
        </UdcI18nProvider>
      </UdcThemeProvider>,
    );
    expect(screen.getByTestId("unread").props.children).toBe("● card mail");
  });

  it("is not used without the row (a header preview has none)", async () => {
    await render(
      <UdcThemeProvider theme={lightTheme}>
        <UdcI18nProvider locale="en" htmlLang={false}>
          <UdcCellsProvider cells={cells}>
            <CellValue
              value={true}
              column={{ field: "seen", render: "unread_dot" }}
              def={{ type: "bool" }}
            />
          </UdcCellsProvider>
        </UdcI18nProvider>
      </UdcThemeProvider>,
    );
    expect(screen.queryByTestId("unread")).toBeNull();
  });
});
