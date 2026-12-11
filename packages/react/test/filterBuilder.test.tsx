// The filter builder's panel and pills (TCK2EEND37): groups, negation, widgets, unfinished
// rows, the text mode and the pills, with the stub kit (plain HTML controls) so the test drives
// what a user does; one block renders the default kit to check its accessible names.

import {
  type Condition,
  type FieldType,
  type FilterableField,
  type FilterNode,
  filterableForType,
} from "@jsudc/core";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  FilterBuilder,
  type FilterBuilderProps,
  FilterPills,
} from "../src/data-view/FilterBuilder";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcUiProvider } from "../src/ui-kit/context";
import { pickDate } from "./datePick";
import { stubKit } from "./stubKit";

const field = (name: string, type: FieldType, label?: string): FilterableField => ({
  field: name,
  type,
  ...filterableForType(type),
  ops: [...filterableForType(type).ops],
  ...(label ? { label } : {}),
});

const FIELDS: FilterableField[] = [
  field("subject", "string"),
  field("from", "string"),
  field("is_starred", "bool"),
  field("has_attachments", "bool"),
  field("label", "enum"),
  field("size_kb", "integer"),
  field("date", "date"),
];
const LABELS: Record<string, string> = {
  subject: "Subject",
  from: "From",
  is_starred: "★",
  has_attachments: "Has attachment",
  label: "Label",
  size_kb: "Size",
  date: "Received",
};
const SCHEMA = {
  fields: {
    label: { type: "enum" as const, values: ["Invoices", "Bank", "Work", "Newsletter"] },
  },
};

const ci = (f: string, op: Condition["op"], value: unknown): Condition => ({
  field: f,
  op,
  value,
  case_insensitive: true,
});
const c = (f: string, op: Condition["op"], value?: unknown): Condition =>
  value === undefined ? { field: f, op } : { field: f, op, value };

const A = c("has_attachments", "eq", true);
const B = ci("subject", "contains", "invoice");
const C = ci("from", "contains", "bank");
const D = c("label", "in", ["Work"]);
const E = c("is_starred", "eq", true);
const F = c("label", "in", ["Newsletter"]);
const G = c("date", "lt", "2026-10-01");
const NESTED: FilterNode = { and: [A, { or: [B, C, { and: [D, E] }] }, { not: { or: [F, G] } }] };

function Harness({
  initial = null,
  onChange,
  props,
  kit = true,
  locale = "en",
}: {
  initial?: FilterNode | null;
  onChange?: (t: FilterNode | null) => void;
  props?: Partial<FilterBuilderProps>;
  kit?: boolean;
  locale?: string;
}) {
  const [tree, setTree] = useState<FilterNode | null>(initial);
  const change = (t: FilterNode | null) => {
    onChange?.(t);
    setTree(t);
  };
  const body: ReactNode = (
    <>
      <FilterBuilder
        fields={FIELDS}
        tree={tree}
        onChange={change}
        fieldLabel={(f) => LABELS[f] ?? f}
        schema={SCHEMA}
        {...props}
      />
      <div data-testid="pills">
        <FilterPills
          fields={FIELDS}
          tree={tree}
          onChange={change}
          fieldLabel={(f) => LABELS[f] ?? f}
          schema={SCHEMA}
        />
      </div>
    </>
  );
  return (
    <UdcI18nProvider locale={locale}>
      {kit ? <UdcUiProvider kit={stubKit}>{body}</UdcUiProvider> : body}
    </UdcI18nProvider>
  );
}

const panel = () => screen.getByTestId("fb-panel");
const select = (id: string) => screen.getByTestId(id) as HTMLSelectElement;

describe("the panel edits any tree", () => {
  it("opens the nested tree as groups, and Apply returns the same tree", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={NESTED} onChange={onChange} />);
    expect(screen.getByTestId("fb-count")).toHaveTextContent("3");
    await user.click(screen.getByTestId("fb-open"));
    expect(screen.getByTestId("fb-group-0")).toHaveAttribute("data-mode", "or");
    expect(screen.getByTestId("fb-group-1")).toHaveAttribute("data-mode", "and");
    expect(screen.getByTestId("fb-group-2")).toHaveAttribute("data-not", "true");
    expect(select("fb-group-2-not").value).toBe("1");
    expect(screen.getByTestId("fb-reads-expr")).toHaveTextContent(
      "Has attachment is Yes AND (Subject contains “invoice” OR From contains “bank” OR (Label is any of Work AND ★ Is starred is Yes)) AND NOT (Label is any of Newsletter OR Received is before 2026-10-01)",
    );
    await user.click(screen.getByTestId("fb-apply"));
    expect(onChange).toHaveBeenLastCalledWith(NESTED);
  });

  it("can be built from empty with the mouse alone", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    expect(within(panel()).getByText(/No conditions yet/)).toBeInTheDocument();

    // a: Has attachment is Yes
    await user.click(screen.getByTestId("fb-add"));
    await user.selectOptions(select("fb-field-0"), "has_attachments");
    expect(screen.queryByTestId("fb-op-0")).toBeNull();
    await user.click(screen.getByTestId("fb-value-0-yes"));

    // ( b or c or (d and e) )
    await user.click(screen.getByTestId("fb-add-group"));
    expect(screen.getByTestId("fb-group-0")).toHaveAttribute("data-mode", "or");
    await user.type(screen.getByTestId("fb-value-1"), "invoice");
    await user.click(screen.getByTestId("fb-add-0"));
    await user.selectOptions(select("fb-field-2"), "from");
    await user.type(screen.getByTestId("fb-value-2"), "bank");
    await user.click(screen.getByTestId("fb-add-group-0"));
    await user.selectOptions(select("fb-field-3"), "label");
    await user.click(screen.getByTestId("fb-value-3"));
    await user.click(within(screen.getByTestId("fb-value-3-panel")).getByLabelText("Work"));
    await user.click(screen.getByTestId("fb-add-1"));
    await user.selectOptions(select("fb-field-4"), "is_starred");
    await user.click(screen.getByTestId("fb-value-4-yes"));

    // not ( f or g )
    await user.click(screen.getByTestId("fb-add-group"));
    await user.selectOptions(select("fb-group-2-not"), "1");
    await user.selectOptions(select("fb-field-5"), "label");
    await user.click(screen.getByTestId("fb-value-5"));
    await user.click(within(screen.getByTestId("fb-value-5-panel")).getByLabelText("Newsletter"));
    await user.click(screen.getByTestId("fb-add-2"));
    await user.selectOptions(select("fb-field-6"), "date");
    await user.selectOptions(select("fb-op-6"), "lt");
    await pickDate(user, "fb-value-6", "2026-10-01");

    expect(screen.queryByTestId("fb-unfinished")).toBeNull();
    await user.click(screen.getByTestId("fb-apply"));
    expect(onChange).toHaveBeenLastCalledWith(NESTED);
    expect(screen.getAllByTestId(/^fb-pill-\d+$/)).toHaveLength(3);
  });

  it("applies with Enter in a value and closes with Esc", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-add"));
    await user.type(screen.getByTestId("fb-value-0"), "invoice{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({ and: [ci("subject", "contains", "invoice")] });
    expect(screen.queryByTestId("fb-panel")).toBeNull();

    await user.click(screen.getByTestId("fb-open"));
    await user.type(screen.getByTestId("fb-value-0"), "x");
    fireEvent.keyDown(panel(), { key: "Escape" });
    expect(screen.queryByTestId("fb-panel")).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("keeps a flat list as { and: [...] }, as 0.8.0 links have it", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const flat: FilterNode = { and: [c("size_kb", "between", [100, 200]), B] };
    render(<Harness initial={flat} onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    expect(screen.getByTestId("fb-value-0")).toHaveValue(100);
    expect(screen.getByTestId("fb-value2-0")).toHaveValue(200);
    await user.click(screen.getByTestId("fb-apply"));
    expect(onChange).toHaveBeenLastCalledWith(flat);
  });

  it("sends 'does not contain' as { not: contains } and opens it as such again", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-add"));
    expect([...select("fb-op-0").options].map((o) => o.text)).toEqual(
      expect.arrayContaining(["does not contain", "does not start with", "does not end with"]),
    );
    await user.selectOptions(select("fb-op-0"), "!contains");
    await user.type(screen.getByTestId("fb-value-0"), "newsletter");
    await user.click(screen.getByTestId("fb-apply"));
    expect(onChange).toHaveBeenLastCalledWith({
      and: [{ not: ci("subject", "contains", "newsletter") }],
    });
    expect(screen.getByTestId("fb-pill-0")).toHaveTextContent(
      "Subject does not contain “newsletter”",
    );
    await user.click(screen.getByTestId("fb-open"));
    expect(select("fb-op-0").value).toBe("!contains");
  });

  it("makes a group around a row and ungroups it", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={{ and: [B, A] }} onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-wrap-0"));
    expect(screen.getByTestId("fb-group-0")).toHaveAttribute("data-mode", "or");
    expect(screen.getByTestId("fb-unfinished")).toHaveTextContent(
      "1 unfinished condition is left out",
    );
    await user.click(screen.getByTestId("fb-ungroup-0"));
    expect(screen.queryByTestId("fb-group-0")).toBeNull();
    await user.click(screen.getByTestId("fb-remove-1"));
    await user.click(screen.getByTestId("fb-apply"));
    expect(onChange).toHaveBeenLastCalledWith({ and: [B, A] });
  });

  it("caps groups at maxDepth", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ and: [B] }} props={{ maxDepth: 1 }} />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-wrap-0"));
    expect(screen.queryByTestId("fb-add-group-0")).toBeNull();
    expect(screen.queryByTestId("fb-wrap-1")).toBeNull();
  });
});

describe("a row's widgets", () => {
  it("a yes/no field is one switch, an enum a multi-select, a field never an icon", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-add"));
    expect([...select("fb-field-0").options].map((o) => o.text)).toContain("★ Is starred");
    await user.selectOptions(select("fb-field-0"), "is_starred");
    expect(screen.queryByTestId("fb-op-0")).toBeNull();
    expect(screen.getByTestId("fb-value-0").tagName).toBe("FIELDSET");
    await user.selectOptions(select("fb-field-0"), "label");
    expect([...select("fb-op-0").options].map((o) => o.value).filter(Boolean)).toEqual([
      "in",
      "not_in",
      "is_null",
      "is_not_null",
    ]);
    await user.click(screen.getByTestId("fb-value-0"));
    expect(within(screen.getByTestId("fb-value-0-panel")).getAllByRole("checkbox")).toHaveLength(4);
    await user.selectOptions(select("fb-op-0"), "is_null");
    expect(screen.queryByTestId("fb-value-0")).toBeNull();
  });

  it("an unfinished row is marked, counted and left out of Apply", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={{ and: [B] }} onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-add"));
    await user.click(screen.getByTestId("fb-add"));
    expect(screen.getByTestId("fb-value-1")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("fb-unfinished")).toHaveTextContent(
      "2 unfinished conditions are left out",
    );
    await user.click(screen.getByTestId("fb-apply"));
    expect(onChange).toHaveBeenLastCalledWith({ and: [B] });
  });
});

describe("pills", () => {
  it("one per root member; a group is one pill in parentheses; no Custom filter", () => {
    render(<Harness initial={NESTED} />);
    const pills = screen.getAllByTestId(/^fb-pill-\d+$/);
    expect(pills).toHaveLength(3);
    expect(pills[1]).toHaveTextContent(
      "(Subject contains “invoice” or From contains “bank” or (Label is any of Work and ★ Is starred is Yes))",
    );
    expect(pills[2]).toHaveAttribute("data-neg", "true");
    expect(pills[2]).toHaveTextContent(
      /^not \(Label is any of Newsletter or Received is before 2026-10-01\)$/,
    );
    expect(screen.queryByText("Custom filter")).toBeNull();
  });

  it("× removes that member", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={NESTED} onChange={onChange} />);
    await user.click(screen.getByTestId("fb-pill-remove-1"));
    expect(onChange).toHaveBeenLastCalledWith({ and: [A, { not: { or: [F, G] } }] });
    expect(screen.getByTestId("fb-count")).toHaveTextContent("2");
  });

  it("an any-root joins its pills with or; a negated root is one pill", () => {
    const { unmount } = render(<Harness initial={{ or: [A, B] }} />);
    expect(screen.getByTestId("pills")).toHaveTextContent(
      /Has attachment is Yes.*or.*Subject contains/,
    );
    unmount();
    render(<Harness initial={{ not: { and: [A, B] } }} />);
    expect(screen.getAllByTestId(/^fb-pill-\d+$/)).toHaveLength(1);
    expect(screen.getByTestId("fb-pill-0")).toHaveAttribute("data-neg", "true");
    expect(screen.getByTestId("fb-count")).toHaveTextContent("1");
  });
});

describe("the text mode", () => {
  it("writes the draft out and reads it back as groups", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={NESTED} onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-mode-text"));
    const text = screen.getByTestId("fb-text") as HTMLTextAreaElement;
    expect(text.value).toBe(
      'has_attachments and (subject contains "invoice" or from contains "bank" or (label in (Work) and is_starred)) and not (label in (Newsletter) or date < 2026-10-01)',
    );
    fireEvent.change(text, { target: { value: "is_read and is_starred or has_attachments" } });
    expect(screen.getByTestId("fb-text-error")).toHaveTextContent(
      "“is_read” is not a field · position 1",
    );
    fireEvent.change(text, { target: { value: "is_starred and size_kb > 5 or has_attachments" } });
    expect(screen.queryByTestId("fb-text-error")).toBeNull();
    await user.click(screen.getByTestId("fb-mode-builder"));
    // `a and b or c` is `(a and b) or c`: the builder shows it with that group.
    expect(select("fb-root-mode").value).toBe("or");
    expect(screen.getByTestId("fb-group-0")).toHaveAttribute("data-mode", "and");
    await user.click(screen.getByTestId("fb-apply"));
    expect(onChange).toHaveBeenLastCalledWith({
      or: [{ and: [E, c("size_kb", "gt", 5)] }, A],
    });
  });

  it("with an error: Apply and Builder are disabled, the applied filter stays", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={{ and: [B] }} onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-mode-text"));
    fireEvent.change(screen.getByTestId("fb-text"), {
      target: { value: 'subject contains "a" and (from = )' },
    });
    expect(screen.getByTestId("fb-text-error")).toHaveTextContent(
      "Expected a value, found “)” · position 34",
    );
    expect(screen.getByTestId("fb-apply")).toBeDisabled();
    expect(screen.getByTestId("fb-mode-builder")).toBeDisabled();
    fireEvent.keyDown(screen.getByTestId("fb-text"), { key: "Enter", ctrlKey: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("fb-pill-0")).toHaveTextContent("Subject contains “invoice”");
  });

  it("offers what may come next; Tab takes the first; Ctrl+Enter applies", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByTestId("fb-open"));
    await user.click(screen.getByTestId("fb-mode-text"));
    const text = screen.getByTestId("fb-text") as HTMLTextAreaElement;
    await user.click(text);
    await user.keyboard("lab");
    expect(screen.getByTestId("fb-sugg-0")).toHaveTextContent("label");
    await user.keyboard("{Tab}");
    expect(text.value).toBe("label ");
    expect(screen.getByTestId("fb-sugg-0")).toHaveTextContent("in (");
    await user.keyboard("{Tab}");
    expect(text.value).toBe("label in (");
    await user.keyboard("wo{Tab}");
    expect(text.value).toBe("label in (Work ");
    await user.keyboard("){Control>}{Enter}{/Control}");
    expect(onChange).toHaveBeenLastCalledWith({ and: [c("label", "in", ["Work"])] });
  });

  it("can be turned off", async () => {
    const user = userEvent.setup();
    render(<Harness props={{ textMode: false }} />);
    await user.click(screen.getByTestId("fb-open"));
    expect(screen.queryByTestId("fb-mode-text")).toBeNull();
  });
});

describe("the footer's count", () => {
  it("asks for the draft, debounced, only when turned on", async () => {
    const countMatches = vi.fn(async (tree: FilterNode | null) => ({
      count: tree ? 4 : 12,
      total: 12,
    }));
    const user = userEvent.setup();
    render(<Harness initial={{ and: [B] }} props={{ countMatches }} />);
    await user.click(screen.getByTestId("fb-open"));
    await waitFor(() =>
      expect(screen.getByTestId("fb-match-count")).toHaveTextContent("4 of 12 rows match"),
    );
    expect(countMatches).toHaveBeenCalledWith({ and: [B] }, expect.any(AbortSignal));
    await user.click(screen.getByTestId("fb-remove-0"));
    await waitFor(() => expect(screen.getByTestId("fb-match-count")).toHaveTextContent("12 of 12"));
  });

  it("is absent without the prop", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ and: [B] }} />);
    await user.click(screen.getByTestId("fb-open"));
    await act(() => new Promise((r) => setTimeout(r, 400)));
    expect(screen.queryByTestId("fb-match-count")).toBeNull();
  });
});

describe("with the default kit", () => {
  it("every select, input and icon button has an accessible name", async () => {
    const user = userEvent.setup();
    render(<Harness initial={NESTED} kit={false} />);
    await user.click(screen.getByTestId("fb-open"));
    const p = panel();
    for (const el of p.querySelectorAll("select, input, textarea, button")) {
      const name =
        el.getAttribute("aria-label") ?? el.getAttribute("title") ?? (el.textContent ?? "").trim();
      expect(name, el.outerHTML.slice(0, 120)).not.toBe("");
    }
  });

  it("speaks Serbian", async () => {
    const user = userEvent.setup();
    render(<Harness initial={NESTED} kit={false} locale="sr" />);
    await user.click(screen.getByTestId("fb-open"));
    expect(panel()).toHaveTextContent("Prikaži redove koji");
    expect(screen.getByTestId("fb-reads")).toHaveTextContent("Glasi");
    expect(screen.getByTestId("fb-reads-expr")).toHaveTextContent("ILI");
  });
});
