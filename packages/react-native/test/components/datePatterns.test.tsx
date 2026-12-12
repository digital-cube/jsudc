// J6 (TCKXEY7M9N): the app's `dateFormat` / `dateTimeFormat` on the native side, the same
// provider (`@jsudc/react/i18n`, which `UdcProvider i18n` mounts) and the same meaning as the
// web's: a cell, a kanban card's due date and footer, the kit picker's text.
import {
  type ColumnConfig,
  type FieldDef,
  KanbanOptionsSchema,
  type Row,
  SchemaDocSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { TimezoneProvider, UdcClientContext } from "@jsudc/react/headless";
import { UdcI18nProvider } from "@jsudc/react/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { CellValue } from "../../src/cells/CellValue";
import { KanbanCardBody } from "../../src/kanban/KanbanCard";
import { formatPickerValue } from "../../src/kit/pickers";
import type { UdcProviderI18n } from "../../src/provider/UdcProvider";

const client = new UdcClient({
  httpUrl: "http://udc.test",
  fetch: (async () => new Response("{}", { status: 500 })) as unknown as typeof fetch,
});

function Wrap({ children, plain = false }: { children: ReactNode; plain?: boolean }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <UdcClientContext.Provider value={client}>
        <UdcI18nProvider
          locale="en"
          htmlLang={false}
          {...(plain ? {} : { dateFormat: "DD/MM/YYYY", dateTimeFormat: "DD/MM/YYYY, HH:mm" })}
        >
          <TimezoneProvider zone="Europe/Belgrade">{children}</TimezoneProvider>
        </UdcI18nProvider>
      </UdcClientContext.Provider>
    </QueryClientProvider>
  );
}

const cell = (value: unknown, column: ColumnConfig, def: FieldDef, plain = false) =>
  render(
    <Wrap plain={plain}>
      <CellValue value={value} column={column} def={def} testID="cell" />
    </Wrap>,
  );

describe("the app's date patterns, natively", () => {
  it("UdcProvider's i18n takes the two props", () => {
    const i18n: UdcProviderI18n = { dateFormat: "DD/MM/YYYY", dateTimeFormat: "DD/MM/YYYY, HH:mm" };
    expect(i18n).toBeTruthy();
  });

  it("a date cell in dateFormat", async () => {
    await cell("2022-04-13", { field: "d" }, { type: "date" });
    expect(screen.getByTestId("cell")).toHaveTextContent("13/04/2022");
  });

  it("a datetime cell in dateTimeFormat, on the display zone's clock", async () => {
    await cell("2026-12-07T00:23:00Z", { field: "at" }, { type: "datetime" });
    expect(screen.getByTestId("cell")).toHaveTextContent("07/12/2026, 01:23");
  });

  it("a column's own date_format wins", async () => {
    const own = { field: "d", transform: "date_format:YYYY-MM-DD" } as ColumnConfig;
    await cell("2022-04-13", own, { type: "date" });
    expect(screen.getByTestId("cell")).toHaveTextContent("2022-04-13");
  });

  it("without the props, Intl's medium date as before", async () => {
    await cell("2022-04-13", { field: "d" }, { type: "date" }, true);
    expect(screen.getByTestId("cell")).toHaveTextContent("Apr 13, 2022");
  });

  it("a kanban card: the due date and a date field of the footer", async () => {
    const schema = SchemaDocSchema.parse({
      version: "v1",
      fields: { title: { type: "string" }, due: { type: "date" }, at: { type: "datetime" } },
    });
    const opts = KanbanOptionsSchema.parse({
      bucket_collection: "buckets",
      bucket_filter_field: "board_id",
      ticket_board_field: "board_id",
      ticket_bucket_field: "bucket_id",
      card: { title_field: "title", due_field: "due", footer_fields: ["at"] },
    });
    const row: Row = {
      __meta: { id: "c1", version: 1 },
      title: "Card",
      due: "2099-04-13",
      at: "2026-12-07T00:23:00Z",
    };
    await render(
      <Wrap>
        <KanbanCardBody row={row} opts={opts} schema={schema} />
      </Wrap>,
    );
    expect(screen.getByTestId("kanban-card-due")).toHaveTextContent("13/04/2099");
    expect(screen.getByTestId("kanban-card-footer")).toHaveTextContent("07/12/2026, 01:23");
  });

  it("the kit picker's text: dateFormat for a date, dateTimeFormat for a datetime", () => {
    const d = new Date(2022, 3, 13, 9, 5);
    const patterns = { date: "DD/MM/YYYY", dateTime: "DD/MM/YYYY, HH:mm" };
    expect(formatPickerValue(d, "date", "en-US", patterns)).toBe("13/04/2022");
    expect(formatPickerValue(d, "datetime", "en-US", patterns)).toBe("13/04/2022, 09:05");
    expect(formatPickerValue(d, "date", "en-US")).toBe("Apr 13, 2022");
    expect(formatPickerValue(d, "time", "en-US", patterns)).toBe("9:05 AM");
  });
});
