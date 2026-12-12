// J6 (TCKXEY7M9N): one default date and datetime pattern for a whole app,
// `<UdcI18nProvider dateFormat dateTimeFormat>`. A column's own `date_format` transform wins,
// then the app's pattern, then `Intl`; a date never moves, a datetime follows the display zone,
// and the ambiguous-offset suffix still follows a patterned datetime.
import {
  type ColumnConfig,
  type DescribeResponse,
  type FieldType,
  type FilterableField,
  filterableForType,
  KanbanOptionsSchema,
  SchemaDocSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { DatePicker, useDateFormat } from "../src";
import { RENDERERS } from "../src/all";
import { NodeWords } from "../src/data-view/filterParts";
import {
  type FilterWords,
  fieldValueText,
  filterWordsText,
  filterWordTokens,
  treeToDraft,
} from "../src/headless";
import { type I18nDatePatterns, UdcI18nProvider, useDatePatterns, useI18n } from "../src/i18n/i18n";
import { CardDetailDialog } from "../src/kanban/CardDetailDialog";
import { KanbanCardBody, KanbanCardLookProvider } from "../src/kanban/KanbanCard";
import { CellValue } from "../src/table/cells";
import { displayText, formatDate, formatDateTime } from "../src/table/format";
import { TimezoneProvider } from "../src/time/timezone";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { mockUdcFetch, row } from "./fetchMock";

const BG = "Europe/Belgrade";
const NY = "America/New_York";
const DATE = "DD/MM/YYYY";
const DATETIME = "DD/MM/YYYY, HH:mm";
const PATTERNS: I18nDatePatterns = { date: DATE, dateTime: DATETIME };

/** The provider with both patterns; `plain` leaves them out (today's behaviour). */
function Wrap({
  children,
  zone = BG,
  plain = false,
}: {
  children: ReactNode;
  zone?: string;
  plain?: boolean;
}) {
  return (
    <UdcI18nProvider
      locale="en"
      htmlLang={false}
      {...(plain ? {} : { dateFormat: DATE, dateTimeFormat: DATETIME })}
    >
      <TimezoneProvider zone={zone}>{children}</TimezoneProvider>
    </UdcI18nProvider>
  );
}

/** The provider, a client with no answers and the card look: what a kanban card needs. */
function CardWrap({ children, patterns = true }: { children: ReactNode; patterns?: boolean }) {
  const client = new UdcClient({ httpUrl: "http://api", fetch: mockUdcFetch({}).fetch });
  return (
    <Wrap plain={!patterns}>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={createUdcQueryClient()}>
          <KanbanCardLookProvider>{children}</KanbanCardLookProvider>
        </QueryClientProvider>
      </UdcProvider>
    </Wrap>
  );
}

describe("formatDate / formatDateTime with a pattern", () => {
  it("a date in the pattern; without one, Intl's medium date as before", () => {
    expect(formatDate("2022-04-13", "en-US", DATE)).toBe("13/04/2022");
    expect(formatDate("2022-04-13", "en-US")).toBe("Apr 13, 2022");
    expect(formatDate("2022-04-13", "en-US", undefined)).toBe("Apr 13, 2022");
    expect(formatDate("2022-04-13", "de-DE", "DD. MMM YYYY")).toBe("13. Apr 2022");
    expect(formatDate("not a date", "en-US", DATE)).toBe("not a date");
  });

  it("a datetime on the display zone's clock", () => {
    const at = "2026-12-07T00:23:00Z";
    expect(formatDateTime(at, "en-US", "UTC", "ambiguous", DATETIME)).toBe("07/12/2026, 00:23");
    expect(formatDateTime(at, "en-US", BG, "ambiguous", DATETIME)).toBe("07/12/2026, 01:23");
    expect(formatDateTime(at, "en-US", NY, "ambiguous", DATETIME)).toBe("06/12/2026, 19:23");
    expect(formatDateTime(at, "en-US", BG)).toBe("Dec 7, 2026, 1:23 AM");
    expect(formatDateTime("soon", "en-US", BG, "ambiguous", DATETIME)).toBe("soon");
  });

  it("the ambiguous-offset suffix still follows the patterned wall time", () => {
    expect(formatDateTime("2027-10-31T00:30:00Z", "en-GB", BG, "ambiguous", DATETIME)).toBe(
      "31/10/2027, 02:30 UTC+2",
    );
    expect(formatDateTime("2027-10-31T01:30:00Z", "en-GB", BG, "ambiguous", DATETIME)).toBe(
      "31/10/2027, 02:30 UTC+1",
    );
    expect(formatDateTime("2027-10-30T08:00:00Z", "en-GB", BG, "always", DATETIME)).toBe(
      "30/10/2027, 10:00 UTC+2",
    );
    expect(formatDateTime("2027-10-31T00:30:00Z", "en-GB", BG, "never", DATETIME)).toBe(
      "31/10/2027, 02:30",
    );
  });
});

describe("displayText: the column's transform, then the app's pattern, then Intl", () => {
  const col = (transform?: string): ColumnConfig =>
    (transform ? { field: "f", transform } : { field: "f" }) as ColumnConfig;

  it("the app's pattern formats a date and a datetime a column does not", () => {
    expect(displayText("2022-04-13", col(), "date", "en", "en-US", BG, PATTERNS)).toBe(
      "13/04/2022",
    );
    expect(
      displayText("2026-12-07T00:23:00Z", col(), "datetime", "en", "en-US", BG, PATTERNS),
    ).toBe("07/12/2026, 01:23");
  });

  it("a column's own date_format wins over the app's pattern", () => {
    const own = col("date_format:YYYY-MM-DD");
    expect(displayText("2022-04-13", own, "date", "en", "en-US", BG, PATTERNS)).toBe("2022-04-13");
    expect(
      displayText(
        "2026-12-07T00:23:00Z",
        col("date_format:HH:mm"),
        "datetime",
        "en",
        "en-US",
        BG,
        PATTERNS,
      ),
    ).toBe("01:23");
  });

  it("without patterns (or with empty ones) the text is byte-identical to before", () => {
    for (const p of [undefined, {}, { date: undefined, dateTime: undefined }]) {
      expect(displayText("2022-04-13", col(), "date", "en", "en-US", BG, p)).toBe("Apr 13, 2022");
      expect(displayText("2026-12-07T00:23:00Z", col(), "datetime", "en", "en-US", BG, p)).toBe(
        "Dec 7, 2026, 1:23 AM",
      );
    }
  });

  it("each kind takes its own pattern only", () => {
    expect(
      displayText("2022-04-13", col(), "date", "en", "en-US", BG, { dateTime: DATETIME }),
    ).toBe("Apr 13, 2022");
    expect(
      displayText("2026-12-07T00:23:00Z", col(), "datetime", "en", "en-US", BG, { date: DATE }),
    ).toBe("Dec 7, 2026, 1:23 AM");
  });

  it("a date never moves, whatever the display zone; a datetime does", () => {
    for (const zone of ["Pacific/Kiritimati", "Pacific/Pago_Pago", BG, "UTC"]) {
      expect(displayText("2022-04-13", col(), "date", "en", "en-US", zone, PATTERNS)).toBe(
        "13/04/2022",
      );
    }
    expect(
      displayText("2026-12-07T00:23:00Z", col(), "datetime", "en", "en-US", NY, PATTERNS),
    ).toBe("06/12/2026, 19:23");
  });

  it("numbers and text ignore the patterns", () => {
    expect(displayText(1234.5, col(), "number_format", "en", "en-US", BG, PATTERNS)).toBe(
      "1,234.5",
    );
    expect(displayText("2022-04-13", col(), "text", "en", "en-US", BG, PATTERNS)).toBe(
      "2022-04-13",
    );
  });
});

describe("fieldValueText: a footer's value", () => {
  it("a date / datetime field in the app's pattern, anything else as it is", () => {
    const d = { type: "date" as const };
    const dt = { type: "datetime" as const };
    expect(fieldValueText("2022-04-13", d, undefined, "en", "en-US", BG, PATTERNS)).toBe(
      "13/04/2022",
    );
    expect(fieldValueText("2026-12-07T00:23:00Z", dt, undefined, "en", "en-US", BG, PATTERNS)).toBe(
      "07/12/2026, 01:23",
    );
    expect(
      fieldValueText("INV-7", { type: "string" }, undefined, "en", "en-US", BG, PATTERNS),
    ).toBe("INV-7");
    expect(fieldValueText(42, { type: "integer" }, undefined, "en", "en-US", BG, PATTERNS)).toBe(
      "42",
    );
  });

  it("without a pattern the raw value, as the footer always wrote it", () => {
    expect(fieldValueText("2022-04-13", { type: "date" }, undefined, "en", "en-US", BG, {})).toBe(
      "2022-04-13",
    );
    expect(
      fieldValueText("2022-04-13", { type: "date" }, undefined, "en", "en-US", BG, undefined),
    ).toBe("2022-04-13");
  });

  it("the field's column's own date_format wins", () => {
    const own = { field: "due", transform: "date_format:YYYY/MM/DD" } as ColumnConfig;
    expect(fieldValueText("2022-04-13", { type: "date" }, own, "en", "en-US", BG, PATTERNS)).toBe(
      "2022/04/13",
    );
  });
});

describe("the provider", () => {
  it("useI18n and useDatePatterns give the two patterns, undefined without them", () => {
    const set = renderHook(() => ({ i18n: useI18n(), p: useDatePatterns() }), {
      wrapper: ({ children }) => <Wrap>{children}</Wrap>,
    }).result.current;
    expect(set.i18n.dateFormat).toBe(DATE);
    expect(set.i18n.dateTimeFormat).toBe(DATETIME);
    expect(set.p).toEqual({ date: DATE, dateTime: DATETIME });
    expect(set.i18n.datePatterns).toBe(set.p);

    const unset = renderHook(() => ({ i18n: useI18n(), p: useDatePatterns() }), {
      wrapper: ({ children }) => (
        <UdcI18nProvider locale="en" htmlLang={false}>
          {children}
        </UdcI18nProvider>
      ),
    }).result.current;
    expect(unset.i18n.dateFormat).toBeUndefined();
    expect(unset.i18n.dateTimeFormat).toBeUndefined();
    expect(unset.p).toEqual({ date: undefined, dateTime: undefined });
  });

  it("useDatePatterns without a provider: none", () => {
    expect(renderHook(() => useDatePatterns()).result.current).toEqual({
      date: undefined,
      dateTime: undefined,
    });
  });

  it("the patterns object stays the same across renders", () => {
    const { result, rerender } = renderHook(() => useDatePatterns(), {
      wrapper: ({ children }) => <Wrap>{children}</Wrap>,
    });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it("useDateFormat: the formatters in the provider's locale and the display zone", () => {
    const set = renderHook(() => useDateFormat(), {
      wrapper: ({ children }) => <Wrap zone={NY}>{children}</Wrap>,
    }).result.current;
    expect(set.date("2022-04-13")).toBe("13/04/2022");
    expect(set.dateTime("2026-12-07T00:23:00Z")).toBe("06/12/2026, 19:23");
    expect(set.dateTime("2026-12-07T00:23:00Z", BG)).toBe("07/12/2026, 01:23");
    expect(set.dateTime("2027-10-31T00:30:00Z", BG)).toBe("31/10/2027, 02:30 UTC+2");
    expect(set.dateTime("2027-10-31T00:30:00Z", BG, "never")).toBe("31/10/2027, 02:30");
    expect(set.patterns).toEqual(PATTERNS);

    const unset = renderHook(() => useDateFormat(), {
      wrapper: ({ children }) => (
        <Wrap zone={BG} plain>
          {children}
        </Wrap>
      ),
    }).result.current;
    expect(unset.date("2022-04-13")).toBe("Apr 13, 2022");
    expect(unset.dateTime("2026-12-07T00:23:00Z")).toBe("Dec 7, 2026, 1:23 AM");
  });
});

describe("the call sites", () => {
  it("a table cell: the app's pattern; a column with its own date_format keeps it", () => {
    render(
      <Wrap>
        <span data-testid="d">
          <CellValue
            value="2022-04-13"
            column={{ field: "d" }}
            def={{ type: "date" }}
            locale="en"
            intlLocale="en-US"
          />
        </span>
        <span data-testid="dt">
          <CellValue
            value="2026-12-07T00:23:00Z"
            column={{ field: "dt" }}
            def={{ type: "datetime" }}
            locale="en"
            intlLocale="en-US"
          />
        </span>
        <span data-testid="own">
          <CellValue
            value="2022-04-13"
            column={{ field: "own", transform: "date_format:YYYY-MM-DD" } as ColumnConfig}
            def={{ type: "date" }}
            locale="en"
            intlLocale="en-US"
          />
        </span>
      </Wrap>,
    );
    expect(screen.getByTestId("d")).toHaveTextContent("13/04/2022");
    expect(screen.getByTestId("dt")).toHaveTextContent("07/12/2026, 01:23");
    expect(screen.getByTestId("own")).toHaveTextContent("2022-04-13");
  });

  it("a table cell without the props: Intl, as before", () => {
    render(
      <Wrap plain>
        <span data-testid="d">
          <CellValue
            value="2022-04-13"
            column={{ field: "d" }}
            def={{ type: "date" }}
            locale="en"
            intlLocale="en-US"
          />
        </span>
      </Wrap>,
    );
    expect(screen.getByTestId("d")).toHaveTextContent("Apr 13, 2022");
  });

  const cardSchema = SchemaDocSchema.parse({
    version: "v1",
    fields: {
      title: { type: "string" },
      due: { type: "date" },
      closed_at: { type: "datetime" },
      ref: { type: "string" },
    },
    field_order: ["title", "due", "closed_at", "ref"],
  });
  const cardOpts = KanbanOptionsSchema.parse({
    bucket_collection: "buckets",
    bucket_filter_field: "board_id",
    ticket_board_field: "board_id",
    ticket_bucket_field: "bucket_id",
    card: { title_field: "title", due_field: "due", footer_fields: ["ref", "closed_at"] },
  });
  const cardRow = row("c1", 1, {
    title: "Card",
    due: "2022-04-13",
    closed_at: "2026-12-07T00:23:00Z",
    ref: "INV-7",
  });

  it("a kanban card: the due date and a date field of the footer", () => {
    render(
      <CardWrap>
        <KanbanCardBody row={cardRow} opts={cardOpts} schema={cardSchema} />
      </CardWrap>,
    );
    expect(screen.getByTestId("kanban-card-due")).toHaveTextContent("13/04/2022");
    expect(screen.getByTestId("kanban-card-footer")).toHaveTextContent("INV-7 · 07/12/2026, 01:23");
  });

  it("a kanban card without the props: as before", () => {
    render(
      <CardWrap patterns={false}>
        <KanbanCardBody row={cardRow} opts={cardOpts} schema={cardSchema} />
      </CardWrap>,
    );
    expect(screen.getByTestId("kanban-card-due")).toHaveTextContent("Apr 13, 2022");
    expect(screen.getByTestId("kanban-card-footer")).toHaveTextContent(
      "INV-7 · 2026-12-07T00:23:00Z",
    );
  });

  it("the card detail dialog", () => {
    const describeDoc = {
      schema: cardSchema,
      view: { columns: [], kanban_options: cardOpts },
    } as unknown as DescribeResponse;
    render(
      <CardWrap>
        <CardDetailDialog
          row={cardRow}
          describe={describeDoc}
          collection="tickets"
          labels={{}}
          onClose={() => {}}
        />
      </CardWrap>,
    );
    expect(screen.getByTestId("kanban-detail-due")).toHaveTextContent("13/04/2022");
    expect(screen.getByTestId("kanban-detail-closed_at")).toHaveTextContent("07/12/2026, 01:23");
  });

  const field = (name: string, type: FieldType): FilterableField => ({
    field: name,
    type,
    ...filterableForType(type),
    ops: [...filterableForType(type).ops],
  });
  const FIELDS = [field("due", "date"), field("closed_at", "datetime"), field("ref", "string")];
  const words: FilterWords = { fields: FIELDS, name: (f) => f };
  const t = (_s: string, term: string) => term;

  it("filter words: a date operand in the app's pattern; a time in dateTime; else as stored", () => {
    const say = (tree: Parameters<typeof treeToDraft>[0], dates?: I18nDatePatterns) =>
      filterWordsText(
        filterWordTokens(treeToDraft(tree, FIELDS), {
          words,
          t,
          intlLocale: "en-US",
          top: true,
          dates,
        }),
      );
    const before = { field: "due", op: "lt", value: "2022-04-13" } as const;
    expect(say(before, PATTERNS)).toBe("due OP_DATE_lt 13/04/2022");
    expect(say(before)).toBe("due OP_DATE_lt 2022-04-13");
    expect(
      say({ field: "due", op: "between", value: ["2022-04-01", "2022-04-13"] }, PATTERNS),
    ).toBe("due OP_between 01/04/2022 AND 13/04/2022");
    expect(say({ field: "closed_at", op: "gte", value: "2026-12-07T01:23" }, PATTERNS)).toBe(
      "closed_at OP_DATE_gte 07/12/2026, 01:23",
    );
    expect(say({ field: "ref", op: "eq", value: "2022-04-13" }, PATTERNS)).toBe(
      "ref OP_eq “2022-04-13”",
    );
  });

  it("a filter pill's words under the provider", () => {
    render(
      <Wrap>
        <span data-testid="pill">
          <NodeWords
            node={treeToDraft({ field: "due", op: "gt", value: "2022-04-13" }, FIELDS)}
            top
            words={words}
            tokens={false}
          />
        </span>
      </Wrap>,
    );
    expect(screen.getByTestId("pill")).toHaveTextContent("13/04/2022");
  });

  it("the date picker shows its day in dateFormat unless given a format", () => {
    const { rerender } = render(
      <Wrap>
        <DatePicker data-testid="dp" value="2022-04-13" onChange={() => {}} />
      </Wrap>,
    );
    expect(screen.getByTestId("dp")).toHaveTextContent("13/04/2022");
    rerender(
      <Wrap>
        <DatePicker data-testid="dp" value="2022-04-13" format="YYYY.MM.DD" onChange={() => {}} />
      </Wrap>,
    );
    expect(screen.getByTestId("dp")).toHaveTextContent("2022.04.13");
  });
});
