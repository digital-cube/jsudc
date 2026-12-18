// The kanban card's look (TCKUMW3YPU): a scalar `tags_field`, `tags_color: field` (a lookup's
// colour, a column's `render_options.map`, else grey), `body_icon`, and the host's
// `renderCardBody` drawn inside the card.
import {
  type ColumnConfig,
  type FilterNode,
  type KanbanOptionsInput,
  KanbanOptionsSchema,
  type Row,
  SchemaDocSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcIconsProvider } from "../src/icons/registry";
import { cardTagValues, tagColumnOptions } from "../src/kanban/cardTags";
import type { KanbanHostOptions } from "../src/kanban/host";
import {
  cardBodyIcon,
  KanbanCard,
  KanbanCardBody,
  KanbanCardLookProvider,
} from "../src/kanban/KanbanCard";
import { Badges } from "../src/table/cells";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string" },
    client: { type: "string" },
    type: { type: "enum", values: ["fault", "request", "question"] },
    tags: { type: "string_array" },
    kind: {
      type: "lookup",
      lookup: { collection: "kinds", label_field: "name", color_field: "color" },
    },
    kinds: {
      type: "lookup_array",
      lookup: { collection: "kinds", label_field: "name", color_field: "color" },
    },
  },
});

const KINDS: Row[] = [
  row("k1", 1, { name: "Fault", color: "danger" }),
  row("k2", 1, { name: "Install", color: "teal" }),
  row("k3", 1, { name: "Other" }),
];

const optsOf = (card: Partial<KanbanOptionsInput["card"]>, cards = {}) =>
  KanbanOptionsSchema.parse({
    bucket_collection: "buckets",
    bucket_filter_field: "board_id",
    ticket_board_field: "board_id",
    ticket_bucket_field: "bucket_id",
    card: { title_field: "title", ...card },
    cards,
  });

const TYPE_COLUMN: ColumnConfig = {
  field: "type",
  render: "badge",
  render_options: { map: { fault: "danger", request: "info" } },
} as ColumnConfig;

function wrapper(look: { columns?: ColumnConfig[]; host?: KanbanHostOptions } = {}) {
  const mock = mockUdcFetch({
    list: (b) => {
      const f = b.filter as FilterNode | undefined;
      const ids = f && "op" in f && f.op === "in" ? (f.value as string[]) : [];
      return { ok: listOf(KINDS.filter((k) => ids.includes(k.__meta.id))) };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  return ({ children }: { children: ReactNode }) => (
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={qc}>
          <UdcIconsProvider icons={{ star: Star }}>
            <KanbanCardLookProvider
              columns={look.columns}
              renderCardBody={look.host?.renderCardBody}
            >
              {children}
            </KanbanCardLookProvider>
          </UdcIconsProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
}

const card = (fields: Record<string, unknown>) => row("c1", 1, { title: "Card", ...fields });
const tags = () => screen.queryAllByTestId("kanban-card-tag") as HTMLElement[];

afterEach(() => vi.restoreAllMocks());

describe("card tags: values", () => {
  it("an array is its strings and numbers, a scalar is one tag, nothing else is a tag", () => {
    expect(cardTagValues(["ux", "", null, 3, true, "api"])).toEqual(["ux", "3", "api"]);
    expect(cardTagValues("fault")).toEqual(["fault"]);
    expect(cardTagValues(7)).toEqual(["7"]);
    expect(cardTagValues("")).toEqual([]);
    expect(cardTagValues(null)).toEqual([]);
    expect(cardTagValues(undefined)).toEqual([]);
    expect(cardTagValues(false)).toEqual([]);
    expect(cardTagValues({ a: 1 })).toEqual([]);
    expect(cardTagValues(Number.NaN)).toEqual([]);
  });

  it("the view's column for the field with a map is where the tone comes from", () => {
    const plain = { field: "type" } as ColumnConfig;
    expect(tagColumnOptions("type", [plain, TYPE_COLUMN])).toBe(TYPE_COLUMN.render_options);
    expect(tagColumnOptions("type", [plain])).toBeUndefined();
    expect(tagColumnOptions("tags", [TYPE_COLUMN])).toBeUndefined();
    expect(tagColumnOptions(undefined, [TYPE_COLUMN])).toBeUndefined();
    expect(tagColumnOptions("type", undefined)).toBeUndefined();
  });
});

describe("card tags: drawn", () => {
  it("a scalar field draws one tag (it drew nothing before)", () => {
    render(
      <KanbanCardBody
        row={card({ type: "fault" })}
        opts={optsOf({ tags_field: "type" })}
        schema={schema}
      />,
      {
        wrapper: wrapper(),
      },
    );
    expect(tags().map((t) => t.textContent)).toEqual(["fault"]);
  });

  it("an array keeps tags_max_visible and the +N", () => {
    render(
      <KanbanCardBody
        row={card({ tags: ["a", "b", "c", "d", "e"] })}
        opts={optsOf({ tags_field: "tags" }, { tags_max_visible: 2 })}
        schema={schema}
      />,
      { wrapper: wrapper() },
    );
    expect(tags().map((t) => t.textContent)).toEqual(["a", "b"]);
    expect(screen.getByTestId("kanban-card-tags-more")).toHaveTextContent("+3");
  });

  it("without tags_color every tag is today's grey one, even with a badge column", () => {
    render(
      <KanbanCardBody
        row={card({ type: "fault" })}
        opts={optsOf({ tags_field: "type" })}
        schema={schema}
      />,
      {
        wrapper: wrapper({ columns: [TYPE_COLUMN] }),
      },
    );
    const [tag] = tags();
    expect(tag).not.toHaveAttribute("data-tone");
    expect(tag?.className).toContain("udc:border-border");
    expect(tag?.className).toContain("udc:bg-muted/60");
    expect(tag?.className).toContain("udc:text-muted-foreground");
    // The old height and type, reachable through the chip's variables.
    expect(tag?.className).toContain("udc:h-[var(--udc-chip-height,1.25rem)]");
    expect(tag?.className).toContain("udc:text-[length:var(--udc-chip-font-size,11px)]");
  });

  it("tags_color: field takes the tone of the column's render_options.map, as the table's badge", () => {
    const opts = optsOf({ tags_field: "type", tags_color: "field" });
    render(
      <>
        <KanbanCardBody row={card({ type: "fault" })} opts={opts} schema={schema} />
        <KanbanCardBody
          row={row("c2", 1, { title: "B", type: "question" })}
          opts={opts}
          schema={schema}
        />
        <Badges value="fault" column={TYPE_COLUMN} />
      </>,
      { wrapper: wrapper({ columns: [{ field: "title" } as ColumnConfig, TYPE_COLUMN] }) },
    );
    const [fault, question] = tags();
    const badge = screen.getByTestId("badge");
    expect(fault).toHaveAttribute("data-tone", "danger");
    expect(badge).toHaveAttribute("data-tone", "danger");
    for (const cls of ["udc:bg-sem-danger-bg", "udc:text-sem-danger"]) {
      expect(fault?.className).toContain(cls);
      expect(badge.className).toContain(cls);
    }
    expect(fault?.className).not.toContain("udc:border");
    expect(fault?.className).toContain("udc:rounded-full");
    // Not in the map, no `default`: muted, as the badge.
    expect(question).toHaveAttribute("data-tone", "muted");
  });

  it("tags_color: field without a column with a map falls back to grey", () => {
    render(
      <KanbanCardBody
        row={card({ type: "fault" })}
        opts={optsOf({ tags_field: "type", tags_color: "field" })}
        schema={schema}
      />,
      { wrapper: wrapper({ columns: [{ field: "type" } as ColumnConfig] }) },
    );
    const [tag] = tags();
    expect(tag).not.toHaveAttribute("data-tone");
    expect(tag?.className).toContain("udc:bg-muted/60");
  });

  it("a lookup reads as its label; tags_color: field colours it from color_field, as the chip", async () => {
    render(
      <KanbanCardBody
        row={card({ kinds: ["k1", "k2", "k3"] })}
        opts={optsOf({ tags_field: "kinds", tags_color: "field" })}
        schema={schema}
      />,
      { wrapper: wrapper() },
    );
    await screen.findByText("Other");
    const [toned, named, plain] = tags();
    expect(toned).toHaveTextContent("Fault");
    expect(toned).toHaveAttribute("data-tone", "danger");
    expect(toned?.className).toContain("udc:bg-sem-danger-bg");
    expect(named).toHaveTextContent("Install");
    expect(named).toHaveAttribute("data-color", "teal");
    expect(named).not.toHaveAttribute("data-tone");
    expect(named?.className).toContain("udc-lookup-chip");
    expect(named?.getAttribute("style")).toContain("var(--udc-chip-bg, var(--muted))");
    expect(named?.getAttribute("style")).toContain("var(--udc-chip-fg, var(--foreground))");
    expect(plain).toHaveTextContent("Other");
    expect(plain?.className).toContain("udc:bg-muted/60");
  });

  it("a scalar lookup is one tag, its label; uncoloured without tags_color", async () => {
    render(
      <KanbanCardBody
        row={card({ kind: "k1" })}
        opts={optsOf({ tags_field: "kind" })}
        schema={schema}
      />,
      { wrapper: wrapper() },
    );
    await screen.findByText("Fault");
    const [tag] = tags();
    expect(tags()).toHaveLength(1);
    expect(tag).toHaveAttribute("data-tag", "k1");
    expect(tag).not.toHaveAttribute("data-tone");
  });
});

describe("card body icon", () => {
  it("resolves bundled, prefixed, legacy and registered names; an unknown one is null", () => {
    expect(cardBodyIcon("building-2", {})).not.toBeNull();
    expect(cardBodyIcon("lucide:building-2", {})).toBe(cardBodyIcon("building-2", {}));
    expect(cardBodyIcon("building", {})).toBe(cardBodyIcon("building-2", {}));
    expect(cardBodyIcon("star", { star: Star })).toBe(Star);
    expect(cardBodyIcon("no-such-icon", {})).toBeNull();
    expect(cardBodyIcon("toString", {})).toBeNull();
  });

  it("draws before the body text, aria-hidden", () => {
    render(
      <KanbanCardBody
        row={card({ client: "ACME" })}
        opts={optsOf({ body_field: "client", body_icon: "building-2" })}
        schema={schema}
      />,
      { wrapper: wrapper() },
    );
    const body = screen.getByTestId("kanban-card-body");
    const icon = within(body).getByTestId("kanban-card-body-icon");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(body.firstChild).toBe(icon);
    expect(body).toHaveTextContent("ACME");
  });

  it("draws a host-registered icon", () => {
    render(
      <KanbanCardBody
        row={card({ client: "ACME" })}
        opts={optsOf({ body_field: "client", body_icon: "star" })}
        schema={schema}
      />,
      { wrapper: wrapper() },
    );
    expect(screen.getByTestId("kanban-card-body-icon").getAttribute("class")).toContain(
      "lucide-star",
    );
  });

  it("is absent when the body is empty", () => {
    render(
      <KanbanCardBody
        row={card({ client: "" })}
        opts={optsOf({ body_field: "client", body_icon: "building-2" })}
        schema={schema}
      />,
      { wrapper: wrapper() },
    );
    expect(screen.queryByTestId("kanban-card-body")).toBeNull();
    expect(screen.queryByTestId("kanban-card-body-icon")).toBeNull();
  });

  it("an unknown name draws the body without an icon and warns once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const opts = optsOf({ body_field: "client", body_icon: "nope-icon" });
    render(
      <>
        <KanbanCardBody row={card({ client: "A" })} opts={opts} schema={schema} />
        <KanbanCardBody
          row={row("c2", 1, { title: "B", client: "B" })}
          opts={opts}
          schema={schema}
        />
      </>,
      { wrapper: wrapper() },
    );
    expect(screen.getAllByTestId("kanban-card-body")).toHaveLength(2);
    expect(screen.queryByTestId("kanban-card-body-icon")).toBeNull();
    expect(warn.mock.calls.filter(([m]) => String(m).includes('"nope-icon"'))).toHaveLength(1);
  });

  it("without body_icon the body is text only, as before", () => {
    render(
      <KanbanCardBody
        row={card({ client: "ACME" })}
        opts={optsOf({ body_field: "client" })}
        schema={schema}
      />,
      { wrapper: wrapper() },
    );
    expect(screen.getByTestId("kanban-card-body").children).toHaveLength(0);
  });
});

describe("renderCardBody", () => {
  it("draws the host's content in place of the body, with the row and the options", () => {
    const renderCardBody = vi.fn((r: Row) => <span data-testid="mine">{String(r.title)}!</span>);
    const opts = optsOf({ body_field: "client" });
    render(<KanbanCardBody row={card({ client: "ACME" })} opts={opts} schema={schema} />, {
      wrapper: wrapper({ host: { renderCardBody } }),
    });
    expect(screen.getByTestId("mine")).toHaveTextContent("Card!");
    expect(screen.queryByTestId("kanban-card-title")).toBeNull();
    // `menu` (M1): `null` without a card menu.
    expect(renderCardBody).toHaveBeenCalledWith(expect.objectContaining({ title: "Card" }), {
      opts,
      schema,
      menu: null,
    });
  });

  it("undefined falls back to the kanban's own body for that card", () => {
    render(
      <>
        <KanbanCardBody row={card({})} opts={optsOf({})} schema={schema} />
        <KanbanCardBody row={row("c2", 1, { title: "Own" })} opts={optsOf({})} schema={schema} />
      </>,
      {
        wrapper: wrapper({
          host: {
            renderCardBody: (r) => (r.__meta.id === "c1" ? <b data-testid="mine" /> : undefined),
          },
        }),
      },
    );
    expect(screen.getAllByTestId("mine")).toHaveLength(1);
    expect(screen.getByTestId("kanban-card-title")).toHaveTextContent("Own");
  });
});

describe("a field's own trigger on a card (J10)", () => {
  it('a click on a data-row-activate="false" element, or Enter on it, does not open the card', () => {
    const onOpen = vi.fn();
    const renderCardBody = (r: Row) => (
      <span>
        <span data-testid="rest">{String(r.title)}</span>
        {/* biome-ignore lint/a11y/useSemanticElements: the test's stand-in for a host trigger */}
        <span role="button" tabIndex={0} data-row-activate="false" data-testid="trigger">
          <b data-testid="trigger-inner">copy</b>
        </span>
      </span>
    );
    render(
      <KanbanCard
        row={card({})}
        bucketId="b1"
        opts={optsOf({})}
        schema={schema}
        readOnly
        onOpen={onOpen}
      />,
      { wrapper: wrapper({ host: { renderCardBody } }) },
    );
    fireEvent.click(screen.getByTestId("trigger"));
    fireEvent.click(screen.getByTestId("trigger-inner"));
    fireEvent.keyDown(screen.getByTestId("trigger"), { key: "Enter" });
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("rest"));
    fireEvent.keyDown(screen.getByTestId("kanban-card"), { key: "Enter" });
    expect(onOpen).toHaveBeenCalledTimes(2);
  });
});
