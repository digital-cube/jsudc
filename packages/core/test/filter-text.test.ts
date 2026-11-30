import { describe, expect, it } from "vitest";
import {
  type Condition,
  evaluateFilter,
  type FilterNode,
  type FilterTextField,
  filterableForType,
  filterTextSuggestions,
  formatFilterText,
  normalizeFilter,
  parseFilterText,
} from "../src/index.js";

// The mail list of the prototype (jsudc-filter-builder-prototype.html), with the ops the core
// gives each type.
const ops = (t: Parameters<typeof filterableForType>[0]) => filterableForType(t).ops;
const FIELDS: FilterTextField[] = [
  { field: "is_starred", label: "★ Starred", widget: "bool", ops: ops("bool") },
  { field: "is_read", label: "Read", widget: "bool", ops: ops("bool") },
  { field: "has_attachments", label: "Has attachment", widget: "bool", ops: ops("bool") },
  { field: "from", label: "From", widget: "text", ops: ops("string") },
  { field: "subject", label: "Subject", widget: "text", ops: ops("string") },
  {
    field: "label",
    label: "Label",
    widget: "select",
    ops: ops("enum"),
    options: ["Invoices", "Bank", "Work", "Newsletter"],
  },
  { field: "date", label: "Received", widget: "date", ops: ops("date") },
  { field: "size_kb", label: "Size (KB)", widget: "number", ops: ops("integer") },
  {
    field: "owner",
    label: "Owner",
    widget: "lookup",
    ops: filterableForType("lookup").ops,
  },
];

const ci = (field: string, op: Condition["op"], value: unknown): Condition => ({
  field,
  op,
  value,
  case_insensitive: true,
});
const c = (field: string, op: Condition["op"], value?: unknown): Condition =>
  value === undefined ? { field, op } : { field, op, value };

function parse(text: string): FilterNode | null {
  const r = parseFilterText(text, FIELDS);
  if (!r.ok) throw new Error(`${text}: ${r.error.message} @${r.error.pos}`);
  return r.tree;
}

describe("normalizeFilter", () => {
  const a = c("is_read", "eq", true);
  const b = c("size_kb", "gt", 5);
  it("drops empty groups, unwraps one-member groups, flattens same connectives", () => {
    expect(normalizeFilter({ and: [] })).toBeNull();
    expect(normalizeFilter({ and: [{ or: [] }, { not: { and: [] } }] })).toBeNull();
    expect(normalizeFilter({ and: [a, { and: [b, { or: [a] }] }] })).toEqual({ and: [a, b, a] });
    expect(normalizeFilter({ or: [{ and: [a, b] }, { or: [a, b] }] })).toEqual({
      or: [{ and: [a, b] }, a, b],
    });
  });
  it("cancels not (not x), keeps not x as it is", () => {
    expect(normalizeFilter({ not: { not: { or: [a, b] } } })).toEqual({ or: [a, b] });
    expect(normalizeFilter({ not: b })).toEqual({ and: [{ not: b }] });
    expect(normalizeFilter({ not: { or: [a, b] } })).toEqual({ not: { or: [a, b] } });
  });
  it("keeps a lone condition in { and: [...] }, the shape of a flat list", () => {
    expect(normalizeFilter(a)).toEqual({ and: [a] });
    expect(normalizeFilter({ and: [a] })).toEqual({ and: [a] });
    expect(normalizeFilter({ or: [a] })).toEqual({ and: [a] });
    expect(normalizeFilter(null)).toBeNull();
  });
});

describe("parseFilterText: the prototype's selftest expressions", () => {
  const cases: [string, FilterNode | null][] = [
    ["", null],
    ['subject contains "invoice"', { and: [ci("subject", "contains", "invoice")] }],
    ["is_starred", { and: [c("is_starred", "eq", true)] }],
    ["not is_starred", { and: [c("is_starred", "eq", false)] }],
    ["is_starred = no", { and: [c("is_starred", "eq", false)] }],
    ["is_read != yes", { and: [c("is_read", "eq", false)] }],
    [
      'has_attachments and (subject contains "invoice" or from ~ bank)',
      {
        and: [
          c("has_attachments", "eq", true),
          { or: [ci("subject", "contains", "invoice"), ci("from", "contains", "bank")] },
        ],
      },
    ],
    [
      "subject ~ x and from ~ y or label in (Work, Bank)",
      {
        or: [
          { and: [ci("subject", "contains", "x"), ci("from", "contains", "y")] },
          c("label", "in", ["Work", "Bank"]),
        ],
      },
    ],
    [
      "not (label in (Newsletter) or date before 2026-10-01)",
      { not: { or: [c("label", "in", ["Newsletter"]), c("date", "lt", "2026-10-01")] } },
    ],
    [
      "size_kb between 10 and 200 and date not between 2026-01-01 and 2026-02-01",
      {
        and: [
          c("size_kb", "between", [10, 200]),
          { not: c("date", "between", ["2026-01-01", "2026-02-01"]) },
        ],
      },
    ],
    ["label = work", { and: [c("label", "in", ["Work"])] }],
    ["label != Bank", { and: [c("label", "not_in", ["Bank"])] }],
    [
      "label is empty or subject is not empty",
      { or: [c("label", "is_null"), c("subject", "is_not_null")] },
    ],
    ['not (subject contains "a")', { and: [{ not: ci("subject", "contains", "a") }] }],
    ["not size_kb > 5", { and: [{ not: c("size_kb", "gt", 5) }] }],
    ["not not is_read", { and: [c("is_read", "eq", true)] }],
    ['((subject = "a"))', { and: [c("subject", "eq", "a")] }],
    [
      'subject starts with "Re:" and not subject ends with "?"',
      {
        and: [ci("subject", "starts_with", "Re:"), { not: ci("subject", "ends_with", "?") }],
      },
    ],
    [
      'Subject !~ "x" and starred and received > 2026-01-01',
      {
        and: [
          { not: ci("subject", "contains", "x") },
          c("is_starred", "eq", true),
          c("date", "gt", "2026-01-01"),
        ],
      },
    ],
    [
      "is_read and (is_starred or (has_attachments and (size_kb >= 100 or (label in (Work) and not is_read))))",
      {
        and: [
          c("is_read", "eq", true),
          {
            or: [
              c("is_starred", "eq", true),
              {
                and: [
                  c("has_attachments", "eq", true),
                  {
                    or: [
                      c("size_kb", "gte", 100),
                      { and: [c("label", "in", ["Work"]), c("is_read", "eq", false)] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    // `a and b or c` is `(a and b) or c`.
    [
      "is_read and is_starred or has_attachments",
      {
        or: [
          { and: [c("is_read", "eq", true), c("is_starred", "eq", true)] },
          c("has_attachments", "eq", true),
        ],
      },
    ],
    [
      "label NOT IN (bank) AND owner In (12, abc)",
      {
        and: [c("label", "not_in", ["Bank"]), c("owner", "in", [12, "abc"])],
      },
    ],
    ["not label in (Work)", { and: [c("label", "not_in", ["Work"])] }],
    ['owner = "12"', { and: [c("owner", "in", ["12"])] }],
  ];
  for (const [text, tree] of cases) {
    it(text || "(empty)", () => expect(parse(text)).toEqual(tree));
  }

  it("reads the prototype's presets written out", () => {
    const nested = parse(
      'has_attachments and (subject contains "invoice" or from contains "bank" or (label in (Work) and is_starred)) and not (label in (Newsletter) or date < 2026-10-01)',
    );
    expect(nested).toEqual({
      and: [
        c("has_attachments", "eq", true),
        {
          or: [
            ci("subject", "contains", "invoice"),
            ci("from", "contains", "bank"),
            { and: [c("label", "in", ["Work"]), c("is_starred", "eq", true)] },
          ],
        },
        { not: { or: [c("label", "in", ["Newsletter"]), c("date", "lt", "2026-10-01")] } },
      ],
    });
  });
});

describe("parseFilterText: refusals say what was expected and where", () => {
  const bad: [string, string, number][] = [
    ["subject", "expected_op", 7],
    ["subject contains", "expected_value", 16],
    ["nope = 1", "unknown_field", 0],
    ["size_kb > abc", "not_number", 10],
    ["date before yesterday", "not_date", 12],
    ["label in (Work", "expected_list_next", 14],
    ["label in (Other)", "not_option", 10],
    ["subject > 5", "op_not_allowed", 8],
    ["(is_read and", "expected_field", 12],
    ["is_read is_starred", "expected_op", 8],
    ['subject contains "open', "unclosed_quote", 17],
    ["is_read and", "expected_field", 11],
    ["size_kb between 1", "expected_word", 17],
    ["subject not", "expected_op_after_not", 11],
    ["a ! b", "unexpected_char", 2],
    ["is_read or )", "expected_field", 11],
    ["(is_read", "expected_close", 8],
    ["is_read is_read", "expected_op", 8],
    ["is_read and is_starred )", "expected_join", 23],
    ["size (KB) > 1", "unknown_field", 0],
    ["is_starred = maybe", "not_bool", 13],
  ];
  for (const [text, code, pos] of bad) {
    it(text, () => {
      const r = parseFilterText(text, FIELDS);
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.error.code).toBe(code);
      expect(r.error.pos).toBe(pos);
      expect(r.error.message.length).toBeGreaterThan(5);
    });
  }

  it("names the operator a field does not take", () => {
    const r = parseFilterText("subject > 5", FIELDS);
    expect(!r.ok && r.error.message).toBe("“>” does not apply to “subject”");
  });

  it("says what it found", () => {
    const r = parseFilterText('subject contains "a" and (from = )', FIELDS);
    expect(!r.ok && r.error).toMatchObject({
      code: "expected_value",
      message: "Expected a value, found “)”",
      pos: 33,
      end: 34,
    });
  });

  it("refuses a label that names two fields", () => {
    const two: FilterTextField[] = [
      { field: "a", label: "Name", widget: "text", ops: ["eq"] },
      { field: "b", label: "Name", widget: "text", ops: ["eq"] },
    ];
    const r = parseFilterText('name = "x"', two);
    expect(!r.ok && r.error.code).toBe("unknown_field");
  });
});

describe("formatFilterText", () => {
  it("writes ids, quotes text, parentheses around every group", () => {
    const tree = parse(
      'has_attachments and (subject contains "invoice" or from ~ bank) and not (label in (Newsletter) or not is_read)',
    );
    expect(formatFilterText(tree, FIELDS)).toBe(
      'has_attachments and (subject contains "invoice" or from contains "bank") and not (label in (Newsletter) or not is_read)',
    );
  });
  it("writes the negated operators inline and a negated other op in parentheses", () => {
    expect(
      formatFilterText(
        {
          and: [
            { not: ci("subject", "contains", 'say "hi"') },
            { not: c("size_kb", "gt", 5) },
            { not: c("date", "between", ["2026-01-01", "2026-02-01"]) },
            { not: c("label", "in", ["Work"]) },
          ],
        },
        FIELDS,
      ),
    ).toBe(
      'subject not contains "say \\"hi\\"" and not (size_kb > 5) and date not between 2026-01-01 and 2026-02-01 and not (label in (Work))',
    );
  });
  it("writes nothing for no filter", () => {
    expect(formatFilterText(null, FIELDS)).toBe("");
  });
});

// ---- property: parse(format(tree)) is tree, for trees a builder makes -----------------------

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEXTS = [
  "invoice",
  "two words",
  'quote " in',
  "back\\slash",
  "and",
  "Re:",
  "ünïcødé",
  "“x”",
  "(",
];

function genCondition(r: () => number): FilterNode {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
  const f = pick(FIELDS);
  switch (f.widget) {
    case "bool":
      return r() < 0.8 ? c(f.field, "eq", r() < 0.5) : c(f.field, pick(["is_null", "is_not_null"]));
    case "text": {
      const op = pick([
        "contains",
        "starts_with",
        "ends_with",
        "eq",
        "neq",
        "in",
        "is_null",
      ] as const);
      if (op === "is_null") return c(f.field, op);
      if (op === "in") return c(f.field, "in", [pick(TEXTS), pick(TEXTS)]);
      if (op === "eq" || op === "neq") return c(f.field, op, pick(TEXTS));
      const cond = ci(f.field, op, pick(TEXTS));
      return r() < 0.4 ? { not: cond } : cond;
    }
    case "select":
      return c(f.field, pick(["in", "not_in"] as const), [
        pick(f.options ?? []),
        pick(f.options ?? []),
      ]);
    case "lookup":
      return c(f.field, pick(["in", "not_in"] as const), [pick([1, 42, "abc", "12", "x y"])]);
    case "date": {
      const op = pick(["eq", "lt", "gt", "between", "is_not_null"] as const);
      if (op === "is_not_null") return c(f.field, op);
      if (op === "between") {
        const cond = c(f.field, op, ["2026-01-01", "2026-12-31"]);
        return r() < 0.5 ? { not: cond } : cond;
      }
      return c(f.field, op, "2026-11-30");
    }
    default: {
      const op = pick(["eq", "neq", "gt", "gte", "lt", "lte", "between"] as const);
      if (op === "between") return c(f.field, op, [-1.5, 200]);
      return c(f.field, op, pick([0, 5, -3, 1.25, 1e21]));
    }
  }
}

function genGroup(r: () => number, depth: number): FilterNode {
  const n = 1 + Math.floor(r() * 4);
  const kids: FilterNode[] = [];
  for (let i = 0; i < n; i++) {
    kids.push(depth < 4 && r() < 0.35 ? genGroup(r, depth + 1) : genCondition(r));
  }
  const g: FilterNode = r() < 0.5 ? { and: kids } : { or: kids };
  return r() < 0.25 ? { not: g } : g;
}

describe("parse(format(tree)) is tree", () => {
  it("for 500 generated trees up to five levels deep", () => {
    const r = rng(20261130);
    for (let i = 0; i < 500; i++) {
      const tree = normalizeFilter(genGroup(r, 0));
      if (i < 3) expect(formatFilterText(tree, FIELDS).length).toBeGreaterThan(0);
      const text = formatFilterText(tree, FIELDS);
      const back = parseFilterText(text, FIELDS);
      if (!back.ok) throw new Error(`${text}\n${back.error.message} @${back.error.pos}`);
      expect(back.tree, text).toEqual(tree);
    }
  });

  it("a bare not keeps what the evaluator says about a missing value", () => {
    const rows = [
      { is_read: null, label: null },
      { is_read: true, label: "Work" },
      { is_read: false, label: "Bank" },
    ];
    for (const [a, b] of [
      ["not is_read", "not (is_read)"],
      ["not label in (Work)", "not (label in (Work))"],
    ] as const) {
      for (const row of rows) {
        expect(evaluateFilter(parse(a) as FilterNode, row)).toBe(
          evaluateFilter(parse(b) as FilterNode, row),
        );
      }
    }
  });
});

describe("filterTextSuggestions", () => {
  const items = (text: string, caret = text.length) =>
    filterTextSuggestions(text, caret, FIELDS).items;
  it("offers fields, not and ( at the start of a condition", () => {
    expect(items("")).toEqual([...FIELDS.map((f) => f.field), "not", "("]);
    expect(items("su")).toEqual(["subject"]);
    expect(items("is_read and (")).toContain("has_attachments");
  });
  it("offers the field's operators after it", () => {
    expect(items("subject ")).toEqual([
      "=",
      "!=",
      "contains",
      "not contains",
      "starts with",
      "not starts with",
      "ends with",
      "not ends with",
      "in (",
      "not in (",
      "is empty",
      "is not empty",
    ]);
    expect(items("subject not ")).toEqual(["contains", "starts with", "ends with", "in ("]);
    expect(items("label ")).toEqual(["in (", "not in (", "is empty", "is not empty"]);
    expect(items("date ")).toContain("before");
    expect(items("subject starts ")).toEqual(["with"]);
  });
  it("offers the options or yes / no where a value goes", () => {
    expect(items("label in (")).toEqual(["Invoices", "Bank", "Work", "Newsletter"]);
    expect(items("label in (Work, n")).toEqual(["Newsletter"]);
    expect(items("is_read = ")).toEqual(["yes", "no"]);
    expect(items("label in (Work")).toEqual(["Work"]);
    expect(items("label in (Work ")).toEqual([",", ")"]);
  });
  it("offers and / or / ) after a condition", () => {
    expect(items("is_read ")).toEqual(["and", "or"]);
    expect(items("(is_read ")).toEqual(["and", "or", ")"]);
    expect(items("is_read o")).toEqual(["or"]);
  });
  it("offers nothing inside quotes or after an error", () => {
    expect(items('subject contains "inv')).toEqual([]);
    expect(items("nope ")).toEqual([]);
  });
  it("says where the word being typed starts", () => {
    expect(filterTextSuggestions("is_read and su", 14, FIELDS)).toMatchObject({
      prefix: "su",
      from: 12,
    });
  });
});
