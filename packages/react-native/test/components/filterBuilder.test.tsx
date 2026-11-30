// The filter builder on a phone (spec 2026-11-30 §5.6, React Native 8/19) over a fake backend:
// a nested tree opens as groups and comes back unchanged, a tree built by touch, a flat list is
// still `{ and: [...] }`, a negated operator goes out as `{ not: … }` and opens again as itself,
// the text mode (an error keeps Apply, Builder and the applied filter; a chip inserts), the
// pills, the match count, `textMode={false}` and `maxDepth`.
import {
  type DescribeResponse,
  type FieldType,
  type FilterNode,
  filterableForType,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { encodeFilterParam } from "@jsudc/react/headless";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { FilterBuilderScreen } from "../../src/data-view/filter/FilterBuilderScreen";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import { lists, renderWith } from "./harness";

const FIELDS: Record<string, FieldType> = {
  subject: "string",
  from: "string",
  has_attachments: "bool",
  label: "enum",
  size: "integer",
  received: "date",
};
const LABELS = ["Inbox", "Newsletter", "Promo", "Work"];

function mails(n = 40): Row[] {
  return Array.from({ length: n }, (_, i) => ({
    __meta: { id: `m${i + 1}`, version: 1 },
    subject: i % 3 === 0 ? `Invoice ${i + 1}` : i % 5 === 0 ? `spam ${i + 1}` : `Hello ${i + 1}`,
    from: i % 2 ? "bank@example.com" : "ana@example.com",
    has_attachments: i % 4 === 0,
    label: LABELS[i % 4],
    size: i * 100,
    received: `2026-0${(i % 9) + 1}-15`,
  }));
}

function describeMail(view: Record<string, unknown> = {}): DescribeResponse {
  return {
    collection: "mail",
    capabilities: {
      mutate: false,
      subscribe: false,
      total_count: true,
      schema_edit: false,
      config_edit: false,
      reindex: false,
      tree_reparent: false,
      source_yaml: false,
      supported_filter_ops: [],
    },
    schema: SchemaDocSchema.parse({
      version: "v1",
      fields: Object.fromEntries(
        Object.entries(FIELDS).map(([f, type]) => [
          f,
          type === "enum" ? { type, values: LABELS } : { type },
        ]),
      ),
    }),
    view: ViewConfigSchema.parse({
      available_renderers: ["cards"],
      default_renderer: "cards",
      pagination: "infinite",
      page_size_default: 50,
      columns: Object.keys(FIELDS).map((field) => ({ field })),
      card_options: { title_field: "subject", subtitle_field: "from" },
      ...view,
    }),
    filterable: {
      fields: Object.entries(FIELDS).map(([field, type]) => ({
        field,
        type,
        ...filterableForType(type),
      })),
    },
  } as unknown as DescribeResponse;
}

const a: FilterNode = { field: "has_attachments", op: "eq", value: true };
const b: FilterNode = {
  field: "subject",
  op: "contains",
  value: "invoice",
  case_insensitive: true,
};
const c: FilterNode = { field: "from", op: "starts_with", value: "bank", case_insensitive: true };
const d: FilterNode = { field: "size", op: "gt", value: 1000 };
const e: FilterNode = { field: "received", op: "gte", value: "2026-03-01" };
const f: FilterNode = { field: "label", op: "in", value: ["Newsletter", "Promo"] };
const g: FilterNode = {
  not: { field: "subject", op: "contains", value: "spam", case_insensitive: true },
};
const NESTED: FilterNode = { and: [a, { or: [b, c, { and: [d, e] }] }, { not: { or: [f, g] } }] };

const lastFilter = (calls: Parameters<typeof lists>[0]) => lists(calls).at(-1)?.filter;

async function openView(initial?: FilterNode, props: Record<string, unknown> = {}) {
  const params: Record<string, string> = {};
  const enc = initial ? encodeFilterParam(initial) : null;
  if (enc) params.f = enc;
  const r = await renderWith(<UdcDataView collection="mail" initialParams={params} {...props} />, {
    rows: mails(),
    describe: describeMail(),
  });
  await screen.findByTestId("filters-chip");
  return r;
}

/** Picks an option of a condition's field or operator picker. */
async function pick(which: "field" | "op", n: number, value: string) {
  await fireEvent.press(screen.getByTestId(`fb-${which}-${n}`));
  await fireEvent.press(screen.getByTestId(`fb-${which}-${n}-picker-option-${value}`));
}

describe("the filter builder: groups", () => {
  it("a nested tree opens as groups, can be edited, and Apply sends the same tree", async () => {
    const r = await openView(NESTED);
    await waitFor(() => expect(lastFilter(r.backend.calls)).toEqual(NESTED));
    // No quick filters: the Filters chip opens the builder; it counts the root's members.
    expect(screen.getByTestId("filters-chip")).toBeTruthy();
    expect(screen.getByText("Filters · 3")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    const fb = await screen.findByTestId("fb-screen");
    // The root and three groups: the "any" group, the "all" group in it, the negated group.
    expect(within(fb).getByTestId("fb-root-all").props.accessibilityState.checked).toBe(true);
    expect(within(fb).getByTestId("fb-group-0-any").props.accessibilityState.checked).toBe(true);
    expect(within(fb).getByTestId("fb-group-1-all").props.accessibilityState.checked).toBe(true);
    expect(within(fb).getByTestId("fb-group-2-not").props.accessibilityState.checked).toBe(true);
    expect(within(fb).getByTestId("fb-group-2-any").props.accessibilityState.checked).toBe(true);
    // Seven conditions; the negated one reads as itself.
    expect(within(fb).getByTestId("fb-row-6")).toBeTruthy();
    expect(within(fb).getByTestId("fb-op-6").props.accessibilityLabel).toBe(
      "Operator: does not contain",
    );
    expect(within(fb).getByTestId("fb-value-0-yes").props.accessibilityState.checked).toBe(true);
    expect(within(fb).getByTestId("fb-value-5").props.accessibilityLabel).toBe(
      "Value: Newsletter, Promo",
    );
    // An edit and its undoing: the tree is unchanged.
    await fireEvent.press(within(fb).getByTestId("fb-group-0-all"));
    await fireEvent.changeText(within(fb).getByTestId("fb-value-3"), "2000");
    await fireEvent.press(within(fb).getByTestId("fb-group-0-any"));
    await fireEvent.changeText(within(fb).getByTestId("fb-value-3"), "1000");
    await fireEvent.press(within(fb).getByTestId("fb-apply"));
    expect(screen.queryByTestId("fb-screen")).toBeNull();
    expect(lastFilter(r.backend.calls)).toEqual(NESTED);
    // An edit that stays: the "all" group's size goes up.
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.changeText(screen.getByTestId("fb-value-3"), "1500");
    await fireEvent.press(screen.getByTestId("fb-apply"));
    await waitFor(() =>
      expect(JSON.stringify(lastFilter(r.backend.calls))).toContain(
        '{"field":"size","op":"gt","value":1500}',
      ),
    );
  });

  it("a tree built by touch from an empty builder", async () => {
    const r = await openView();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await screen.findByTestId("fb-empty");
    // has_attachments = Yes
    await fireEvent.press(screen.getByTestId("fb-add"));
    await pick("field", 0, "has_attachments");
    await fireEvent.press(screen.getByTestId("fb-value-0-yes"));
    // ( subject contains invoice or from starts with bank )
    await fireEvent.press(screen.getByTestId("fb-add-group"));
    expect(screen.getByTestId("fb-group-0-any").props.accessibilityState.checked).toBe(true);
    await fireEvent.changeText(screen.getByTestId("fb-value-1"), "invoice");
    await fireEvent.press(screen.getByTestId("fb-add-0"));
    await pick("field", 2, "from");
    await pick("op", 2, "starts_with");
    expect(screen.getByTestId("fb-unfinished")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("fb-value-2"), "bank");
    expect(screen.queryByTestId("fb-unfinished")).toBeNull();
    // and not ( label in Newsletter )
    await fireEvent.press(screen.getByTestId("fb-add-group"));
    await fireEvent.press(screen.getByTestId("fb-group-1-not"));
    await fireEvent.press(screen.getByTestId("fb-group-1-all"));
    await pick("field", 3, "label");
    await fireEvent.press(screen.getByTestId("fb-value-3"));
    await fireEvent.press(screen.getByTestId("fb-value-3-picker-option-Newsletter"));
    await fireEvent.press(screen.getByTestId("fb-value-3-done"));
    // The sentence says it, AND / OR / NOT and parentheses included.
    expect(screen.getByTestId("fb-reads-expr")).toHaveTextContent(
      /^Has attachments is Yes\s+AND\s+\(Subject contains “invoice”\s+OR\s+From starts with “bank”\)\s+AND\s+NOT\s+\(Label is any of Newsletter\)$/,
    );
    await fireEvent.press(screen.getByTestId("fb-apply"));
    await waitFor(() =>
      expect(lastFilter(r.backend.calls)).toEqual({
        and: [
          { field: "has_attachments", op: "eq", value: true },
          {
            or: [
              { field: "subject", op: "contains", value: "invoice", case_insensitive: true },
              { field: "from", op: "starts_with", value: "bank", case_insensitive: true },
            ],
          },
          { not: { field: "label", op: "in", value: ["Newsletter"] } },
        ],
      }),
    );
  });

  it("a flat list is still { and: [...] }; between takes two numbers", async () => {
    const r = await openView();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("fb-add"));
    await pick("field", 0, "size");
    await pick("op", 0, "between");
    await fireEvent.changeText(screen.getByTestId("fb-value-0"), "1000");
    expect(screen.getByTestId("fb-unfinished")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("fb-value2-0"), "2000");
    await fireEvent.press(screen.getByTestId("fb-add"));
    await fireEvent.changeText(screen.getByTestId("fb-value-1"), "invoice");
    // An unfinished third condition is left out.
    await fireEvent.press(screen.getByTestId("fb-add"));
    expect(screen.getByText("1 unfinished condition is left out")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fb-apply"));
    await waitFor(() =>
      expect(lastFilter(r.backend.calls)).toEqual({
        and: [
          { field: "size", op: "between", value: [1000, 2000] },
          { field: "subject", op: "contains", value: "invoice", case_insensitive: true },
        ],
      }),
    );
    // Reopened, the screen shows what is applied.
    await fireEvent.press(screen.getByTestId("filters-chip"));
    expect(screen.getByTestId("fb-op-0").props.accessibilityLabel).toBe("Operator: between");
    expect(screen.getByTestId("fb-value-0").props.value).toBe("1000");
    expect(screen.getByTestId("fb-value2-0").props.value).toBe("2000");
    expect(screen.queryByTestId("fb-row-2")).toBeNull();
  });

  it("does not contain goes out as { not: contains } and opens again as does not contain", async () => {
    const r = await openView();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("fb-add"));
    await pick("op", 0, "!contains");
    await fireEvent.changeText(screen.getByTestId("fb-value-0"), "spam");
    await fireEvent.press(screen.getByTestId("fb-apply"));
    await waitFor(() =>
      expect(lastFilter(r.backend.calls)).toEqual({
        and: [{ not: { field: "subject", op: "contains", value: "spam", case_insensitive: true } }],
      }),
    );
    // One pill, not a negated group: a condition with a negated operator.
    expect(screen.getByTestId("fb-pill-0")).toHaveTextContent("Subject does not contain “spam”");
    await fireEvent.press(screen.getByTestId("filters-chip"));
    expect(screen.getByTestId("fb-op-0").props.accessibilityLabel).toBe(
      "Operator: does not contain",
    );
  });

  it("the ⋯ actions: make a group, ungroup, remove", async () => {
    const r = await openView({ and: [a, b] });
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("fb-menu-row-1"));
    await fireEvent.press(screen.getByTestId("fb-menu-wrap"));
    // b in parentheses with an empty condition beside it, the other connective.
    expect(screen.getByTestId("fb-group-0-any").props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId("fb-unfinished")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fb-menu-row-2"));
    await fireEvent.press(screen.getByTestId("fb-menu-remove"));
    await fireEvent.press(screen.getByTestId("fb-menu-group-0"));
    await fireEvent.press(screen.getByTestId("fb-menu-ungroup"));
    expect(screen.queryByTestId("fb-group-0")).toBeNull();
    await fireEvent.press(screen.getByTestId("fb-menu-row-0"));
    await fireEvent.press(screen.getByTestId("fb-menu-remove"));
    await fireEvent.press(screen.getByTestId("fb-apply"));
    // A lone condition is a flat list of one, as it has always been sent.
    await waitFor(() => expect(lastFilter(r.backend.calls)).toEqual({ and: [b] }));
  });

  it("tapping a group lights its part of the sentence", async () => {
    await openView(NESTED);
    await fireEvent.press(screen.getByTestId("filters-chip"));
    expect(screen.queryByTestId("fb-reads-lit")).toBeNull();
    await fireEvent.press(screen.getByTestId("fb-group-2-head"));
    expect(screen.getByTestId("fb-reads-lit")).toHaveTextContent(
      /^NOT\s+\(Label is any of Newsletter, Promo\s+OR\s+Subject does not contain “spam”\)$/,
    );
    await fireEvent.press(screen.getByTestId("fb-group-2-head"));
    expect(screen.queryByTestId("fb-reads-lit")).toBeNull();
  });

  it("Cancel leaves the applied filter; Clear empties the draft", async () => {
    const r = await openView({ and: [a, b] });
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("fb-clear"));
    expect(screen.getByTestId("fb-empty")).toBeTruthy();
    expect(screen.getByTestId("fb-reads-expr")).toHaveTextContent("every row");
    await fireEvent.press(screen.getByTestId("fb-cancel"));
    expect(lastFilter(r.backend.calls)).toEqual({ and: [a, b] });
    await fireEvent.press(screen.getByTestId("filters-chip"));
    expect(screen.getByTestId("fb-row-1")).toBeTruthy();
  });
});

describe("the filter builder: text mode", () => {
  it("the draft as text; an error disables Apply and Builder and leaves the applied filter", async () => {
    const r = await openView({ and: [a, b] });
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("fb-mode-text"));
    const input = screen.getByTestId("fb-text");
    expect(input.props.value).toBe('has_attachments and subject contains "invoice"');
    const before = lists(r.backend.calls).length;
    await fireEvent.changeText(input, 'has_attachments and subject contains "invoice" or');
    const err = screen.getByTestId("fb-text-error");
    expect(err).toHaveTextContent("Expected a field", { exact: false });
    expect(err).toHaveTextContent("position 50", { exact: false });
    expect(screen.getByTestId("fb-apply").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("fb-mode-builder").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("fb-fix-first")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fb-mode-builder"));
    expect(screen.getByTestId("fb-text")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fb-apply"));
    expect(screen.getByTestId("fb-screen")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fb-cancel"));
    expect(lists(r.backend.calls).length).toBe(before);
    expect(lastFilter(r.backend.calls)).toEqual({ and: [a, b] });
  });

  it("a text that reads is applied, and the builder shows it", async () => {
    const r = await openView();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("fb-mode-text"));
    await fireEvent.changeText(
      screen.getByTestId("fb-text"),
      "size > 500 and not (label in (Promo, Work) or subject ~ spam)",
    );
    expect(screen.queryByTestId("fb-text-error")).toBeNull();
    await fireEvent.press(screen.getByTestId("fb-mode-builder"));
    expect(screen.getByTestId("fb-group-0-not").props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByTestId("fb-apply"));
    await waitFor(() =>
      expect(lastFilter(r.backend.calls)).toEqual({
        and: [
          { field: "size", op: "gt", value: 500 },
          {
            not: {
              or: [
                { field: "label", op: "in", value: ["Promo", "Work"] },
                { field: "subject", op: "contains", value: "spam", case_insensitive: true },
              ],
            },
          },
        ],
      }),
    );
  });

  it("a suggestion chip inserts its token at the caret", async () => {
    await openView();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("fb-mode-text"));
    // Empty: the fields come first.
    expect(screen.getByTestId("fb-sugg-0")).toHaveTextContent("subject");
    await fireEvent.press(screen.getByTestId("fb-sugg-0"));
    expect(screen.getByTestId("fb-text").props.value).toBe("subject ");
    // After a field: its operators.
    expect(screen.getByTestId("fb-sugg")).toHaveTextContent("contains", { exact: false });
    const ops = screen.getAllByTestId(/^fb-sugg-\d+$/);
    const notContains = ops.find((x) => x.props.accessibilityLabel === "not contains");
    expect(notContains).toBeTruthy();
    await fireEvent.press(notContains as never);
    expect(screen.getByTestId("fb-text").props.value).toBe("subject not contains ");
    // A typed word narrows them; the chip replaces it.
    await fireEvent.changeText(screen.getByTestId("fb-text"), "subject not contains x and has");
    await act(async () => {
      fireEvent(screen.getByTestId("fb-text"), "selectionChange", {
        nativeEvent: { selection: { start: 30, end: 30 } },
      });
    });
    expect(screen.getByTestId("fb-sugg-0")).toHaveTextContent("has_attachments");
    await fireEvent.press(screen.getByTestId("fb-sugg-0"));
    expect(screen.getByTestId("fb-text").props.value).toBe(
      "subject not contains x and has_attachments ",
    );
  });
});

describe("the pills", () => {
  it("a group is one pill in its parentheses, a negated group starts with not, × removes a member", async () => {
    const r = await openView(NESTED);
    await screen.findByTestId("fb-pill-2");
    expect(screen.getByTestId("fb-pill-0")).toHaveTextContent("Has attachments is Yes");
    expect(screen.getByTestId("fb-pill-1")).toHaveTextContent(
      "(Subject contains “invoice” or From starts with “bank” or (Size greater than 1,000 and",
      { exact: false },
    );
    expect(screen.getByTestId("fb-pill-2")).toHaveTextContent("not (Label is any of", {
      exact: false,
    });
    expect(screen.getByTestId("fb-pill-2").props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderStyle: "dashed" })]),
    );
    expect(screen.getByTestId("fb-pill-0").props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderStyle: "solid" })]),
    );
    expect(screen.queryByTestId("fb-pill-or")).toBeNull();
    expect(screen.queryByText(/Custom filter/)).toBeNull();
    // A long-press shows the whole text.
    await fireEvent(screen.getByTestId("fb-pill-text-1"), "longPress");
    expect(await screen.findAllByText(/Received is on or after/)).toHaveLength(2);
    await fireEvent.press(screen.getByTestId("fb-pill-remove-1"));
    await waitFor(() =>
      expect(lastFilter(r.backend.calls)).toEqual({ and: [a, { not: { or: [f, g] } }] }),
    );
    expect(screen.getByText("Filters · 2")).toBeTruthy();
  });

  it("an any root joins its pills with or; a negated root is one pill", async () => {
    await openView({ or: [a, b] });
    await screen.findByTestId("fb-pill-1");
    expect(screen.getByTestId("fb-pill-or")).toHaveTextContent("or");
    await renderWith(
      <UdcDataView
        collection="mail"
        initialParams={{ f: encodeFilterParam({ not: { or: [a, b] } }) as string }}
      />,
      { rows: mails(), describe: describeMail() },
    );
    await screen.findByTestId("fb-pill-0");
    expect(screen.queryByTestId("fb-pill-1")).toBeNull();
    expect(screen.getByTestId("fb-pill-0")).toHaveTextContent("not (Has attachments is Yes or", {
      exact: false,
    });
    expect(screen.getByText("Filters · 1")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fb-pill-remove-0"));
    await waitFor(() => expect(screen.queryByTestId("fb-pill-0")).toBeNull());
  });

  it("with quick filters, Advanced in the filter sheet opens the builder", async () => {
    await renderWith(<UdcDataView collection="mail" />, {
      rows: mails(),
      describe: describeMail({
        filters: [{ field: "has_attachments", kind: "bool", label: "Attachments" }],
      }),
    });
    await fireEvent.press(await screen.findByTestId("filters-chip"));
    expect(screen.getByTestId("filter-sheet")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("filter-advanced"));
    expect(await screen.findByTestId("fb-screen")).toBeTruthy();
    expect(screen.queryByTestId("filter-sheet")).toBeNull();
  });
});

describe("the builder's options", () => {
  it("filterMatchCount: the footer says how many rows the draft leaves", async () => {
    await openView(undefined, { filterMatchCount: true });
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("fb-add"));
    await pick("field", 0, "has_attachments");
    await fireEvent.press(screen.getByTestId("fb-value-0-yes"));
    expect(await screen.findByText("10 of 40 rows match", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("textMode={false} hides the switch; maxDepth stops groups", async () => {
    const onApply = jest.fn();
    const fields = describeMail().filterable.fields;
    await renderWith(
      <FilterBuilderScreen
        open
        onClose={() => undefined}
        fields={fields}
        tree={{ and: [a, { or: [b, c] }] }}
        onApply={onApply}
        fieldLabel={(x) => x}
        textMode={false}
        maxDepth={1}
      />,
    );
    expect(screen.queryByTestId("fb-mode")).toBeNull();
    expect(screen.getByTestId("fb-add-group")).toBeTruthy();
    // Inside the group (depth 1) no group may be added nor made.
    expect(screen.queryByTestId("fb-add-group-0")).toBeNull();
    await fireEvent.press(screen.getByTestId("fb-menu-row-1"));
    expect(screen.queryByTestId("fb-menu-wrap")).toBeNull();
    expect(screen.getByTestId("fb-menu-remove")).toBeTruthy();
  });

  it("speaks Serbian", async () => {
    await renderWith(<UdcDataView collection="mail" />, {
      rows: mails(),
      describe: describeMail(),
      locale: "sr",
    });
    await screen.findByTestId("filters-chip");
    await fireEvent.press(screen.getByTestId("filters-chip"));
    expect(screen.getByTestId("fb-apply")).toHaveTextContent("Primeni");
    expect(screen.getByTestId("fb-root-not")).toHaveTextContent(/./);
  });
});
