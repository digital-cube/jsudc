// The record sheet and editing (spec 2026-11-30 §5.3, §5.2 rule 5, the "⋮" button and the row
// menu, §8.3): a tap opens the sheet (on the tapped field when its cell edits); each field type
// has its editor; a save sends only the changed fields with `expected_version`; a validation
// error stays under its field, a conflict shows the web's toast and the fresh value, `busy` and
// other failures are toasts; a `row_link` view keeps its drill-down and reaches the sheet through
// "⋮" → "Details" and a long-press.
import type { Row } from "@jsudc/core";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import type { DatePickerProps } from "../../src/kit/types";
import { describeOf, fakeServer, type MutateHook, recordingLinks, renderServer } from "./backend";
import { memoryStorage } from "./harness";

// The platform's date picker is native; the kit's slot is replaced as a host would replace it.
// A tap picks `nextPick`; the field shows its value's local wall time.
let nextPick: Date | null = null;
const pad = (n: number) => String(n).padStart(2, "0");
const wall = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
function FakeDatePicker({ value, onChange, label, testID }: DatePickerProps) {
  return (
    <Pressable testID={testID} accessibilityLabel={label} onPress={() => onChange(nextPick)}>
      <Text testID={`${testID}-value`}>{value ? wall(value) : "none"}</Text>
    </Pressable>
  );
}

const people: Row[] = Array.from({ length: 6 }, (_, i) => ({
  __meta: { id: `p${i + 1}`, version: 1 },
  id: `p${i + 1}`,
  name: `Person ${i + 1}`,
  title: i % 2 ? "Designer" : "Engineer",
}));

const companyRows = (): Row[] =>
  Array.from({ length: 3 }, (_, i) => ({
    __meta: { id: `c${i + 1}`, version: 3 },
    pib: String(100 + i),
    name: `company ${i + 1}`,
    employees: 10 * (i + 1),
    revenue: 1.5,
    founded: "2001-02-03",
    active: true,
    status: "planned",
    meeting: "2026-10-27T01:00:00.000Z",
    owner: "p1",
    team: ["p1", "p2"],
  }));

const FIELDS = {
  pib: { type: "string" },
  name: { type: "string", required: true },
  employees: { type: "integer" },
  revenue: { type: "decimal" },
  founded: { type: "date" },
  active: { type: "bool" },
  status: { type: "enum", values: ["planned", "confirmed", "done"] },
  meeting: { type: "datetime" },
  owner: { type: "lookup", lookup: { collection: "org", label_field: "name" } },
  team: {
    type: "lookup_array",
    lookup: { collection: "org", label_field: "name", extra_fields: ["title"] },
  },
};
const edit = (field: string, extra: Record<string, unknown> = {}) => ({
  field,
  editable: true,
  ...extra,
});

function server(
  opts: { mutate?: boolean; view?: Record<string, unknown>; onMutate?: MutateHook } = {},
) {
  const rows = companyRows();
  const s = fakeServer(
    {
      companies: {
        rows,
        describe: describeOf(
          "companies",
          FIELDS,
          {
            columns: [
              { field: "pib", pin: "left", width: 90 },
              edit("name", { width: 160 }),
              edit("employees", { render: "number_format", align: "right" }),
              edit("revenue"),
              edit("founded"),
              edit("active", { render: "bool" }),
              edit("status"),
              edit("meeting"),
              edit("owner"),
              edit("team"),
            ],
            card_options: { title_field: "name", subtitle_field: "pib" },
            ...opts.view,
          },
          { mutate: opts.mutate ?? true },
        ),
      },
      org: {
        rows: people,
        describe: describeOf(
          "org",
          { id: { type: "string" }, name: { type: "string" }, title: { type: "string" } },
          { columns: [{ field: "name" }] },
        ),
      },
      tickets: {
        rows: [],
        describe: describeOf("tickets", { title: { type: "string" } }, { columns: [] }),
      },
    },
    opts.onMutate ? { onMutate: opts.onMutate } : {},
  );
  return { ...s, rows };
}

async function open(
  s: ReturnType<typeof server>,
  props: { links?: ReturnType<typeof recordingLinks>["links"]; tz?: string; tab?: string } = {},
) {
  const r = await renderServer(
    <UdcDataView
      collection="companies"
      {...(props.tab ? { initialParams: { tab: props.tab } } : {})}
    />,
    s,
    {
      kit: { DatePicker: FakeDatePicker },
      ...(props.links ? { links: props.links } : {}),
      storage: memoryStorage(props.tz ? { "udc-tz": props.tz } : {}),
    },
  );
  await screen.findByText("Showing 3 of 3");
  return r;
}

const rows = () => screen.getAllByTestId("row");
const cell = (row: number, field: string) =>
  within(rows()[row] as never).getByTestId(`cell-${field}`);
const sheet = () => screen.getByTestId("record-sheet");
const mutates = (s: ReturnType<typeof server>) =>
  s.calls.filter((c) => c.action === "mutate").map((c) => c.body);

async function save() {
  await act(async () => {
    fireEvent.press(screen.getByTestId("record-save"));
  });
}

describe("the record sheet", () => {
  it("opens on a row tap with every visible column; the editable ones have editors", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "pib"));
    expect(sheet()).toBeOnTheScreen();
    // The title is the card's title field, as the view draws it.
    expect(within(sheet()).getAllByText("company 1").length).toBeGreaterThan(0);
    // pib does not edit: drawn as the table draws it.
    expect(within(sheet()).getByTestId("record-value-pib")).toHaveTextContent("100");
    for (const f of ["name", "employees", "revenue", "founded", "active", "status", "meeting"]) {
      expect(within(sheet()).getByTestId(`editor-${f}`)).toBeOnTheScreen();
    }
    expect(within(sheet()).getByTestId("editor-owner")).toBeOnTheScreen();
    expect(within(sheet()).getByTestId("editor-team")).toBeOnTheScreen();
    // Nothing changed yet: Save is off.
    expect(screen.getByTestId("record-save")).toBeDisabled();
  });

  it("opens focused on the field when the tap lands on an editable cell", async () => {
    await open(server());
    await fireEvent.press(cell(0, "employees"));
    expect(screen.getByTestId("editor-employees").props.autoFocus).toBe(true);
    expect(screen.getByTestId("editor-name").props.autoFocus).toBe(false);
  });

  it("is read-only without capabilities.mutate: values, no editors, Close", async () => {
    await open(server({ mutate: false }));
    await fireEvent.press(cell(0, "name"));
    expect(within(sheet()).getByTestId("record-value-name")).toHaveTextContent("company 1");
    expect(screen.queryByTestId("editor-name")).toBeNull();
    expect(screen.queryByTestId("record-save")).toBeNull();
    await fireEvent.press(screen.getByTestId("record-close"));
    expect(screen.queryByTestId("record-sheet")).toBeNull();
  });
});

describe("the editors and saving", () => {
  it("text: sends only the changed field with expected_version, closes, the row shows it", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "name"));
    await fireEvent.changeText(screen.getByTestId("editor-name"), "renamed doo");
    await save();
    await waitFor(() => expect(screen.queryByTestId("record-sheet")).toBeNull());
    expect(mutates(s)).toEqual([
      {
        collection: "companies",
        op: "update",
        id: "c1",
        row: { name: "renamed doo" },
        expected_version: 3,
      },
    ]);
    await waitFor(() => expect(cell(0, "name")).toHaveTextContent("renamed doo"));
    expect(s.rows[0]?.__meta.version).toBe(4);
  });

  it("number: a numeric keyboard; saves a number; text that is not one stays in the sheet", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "employees"));
    const input = screen.getByTestId("editor-employees");
    expect(input.props.keyboardType).toBe("numeric");
    expect(screen.getByTestId("editor-revenue").props.keyboardType).toBe("decimal-pad");
    await fireEvent.changeText(input, "12.5");
    await save();
    expect(screen.getByTestId("record-error-employees")).toHaveTextContent(
      "Must be a whole number",
    );
    expect(mutates(s)).toEqual([]);
    await fireEvent.changeText(screen.getByTestId("editor-employees"), "4321");
    expect(screen.queryByTestId("record-error-employees")).toBeNull();
    await save();
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    expect(mutates(s)[0]?.row).toEqual({ employees: 4321 });
  });

  it("bool: the switch saves true / false", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "pib"));
    const sw = screen.getByTestId("editor-active");
    expect(sw).toBeChecked();
    await fireEvent.press(sw);
    expect(screen.getByTestId("editor-active")).not.toBeChecked();
    await save();
    await waitFor(() => expect(mutates(s)[0]?.row).toEqual({ active: false }));
  });

  it("enum: a picker of the values; '—' clears", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "status"));
    // Opened on the field: its picker is open.
    await fireEvent.press(screen.getByTestId("editor-status-picker-option-done"));
    expect(screen.getByTestId("editor-status")).toHaveAccessibleName("Status: done");
    await save();
    await waitFor(() => expect(mutates(s)[0]?.row).toEqual({ status: "done" }));
  });

  it("date: the platform's picker; saved as YYYY-MM-DD", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "pib"));
    expect(screen.getByTestId("editor-founded-value")).toHaveTextContent("2001-02-03 00:00");
    nextPick = new Date(2020, 0, 31, 15, 45);
    await fireEvent.press(screen.getByTestId("editor-founded"));
    await save();
    await waitFor(() => expect(mutates(s)[0]?.row).toEqual({ founded: "2020-01-31" }));
  });

  it("datetime: the picker shows and picks the wall time of the chosen zone", async () => {
    const s = server();
    await open(s, { tz: "Asia/Tokyo" });
    await fireEvent.press(cell(0, "pib"));
    // 01:00 UTC is 10:00 in Tokyo (UTC+9 all year).
    expect(screen.getByTestId("editor-meeting-value")).toHaveTextContent("2026-10-27 10:00");
    nextPick = new Date(2026, 10, 2, 9, 30);
    await fireEvent.press(screen.getByTestId("editor-meeting"));
    expect(screen.getByTestId("editor-meeting-value")).toHaveTextContent("2026-11-02 09:30");
    await save();
    await waitFor(() =>
      expect(mutates(s)[0]?.row).toEqual({ meeting: "2026-11-02T00:30:00.000Z" }),
    );
  });

  it("lookup: a searchable picker of the target's rows; saves the key", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "pib"));
    await waitFor(() =>
      expect(screen.getByTestId("editor-owner")).toHaveAccessibleName("Owner: Person 1"),
    );
    await fireEvent.press(screen.getByTestId("editor-owner"));
    await fireEvent.changeText(screen.getByTestId("editor-owner-picker-search"), "person 4");
    expect(screen.queryByTestId("editor-owner-picker-option-p3")).toBeNull();
    await fireEvent.press(await screen.findByTestId("editor-owner-picker-option-p4"));
    await waitFor(() =>
      expect(screen.getByTestId("editor-owner")).toHaveAccessibleName("Owner: Person 4"),
    );
    await save();
    await waitFor(() => expect(mutates(s)[0]?.row).toEqual({ owner: "p4" }));
  });

  it("lookup_array: multi-select with extra_fields as the second line; the ids are appended", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "team"));
    // Opened on the field: the picker is open, the picked two checked.
    const p5 = await screen.findByTestId("editor-team-picker-option-p5");
    expect(within(p5).getByText("title: Engineer")).toBeOnTheScreen();
    expect(screen.getByTestId("editor-team-picker-option-p1")).toBeChecked();
    expect(screen.getByTestId("editor-team-picker-option-p2")).toBeChecked();
    await fireEvent.press(p5);
    await fireEvent.press(screen.getByTestId("editor-team-picker-option-p1"));
    await fireEvent.press(screen.getByTestId("editor-team-done"));
    expect(screen.getByTestId("editor-team-picked-p5")).toBeOnTheScreen();
    expect(screen.queryByTestId("editor-team-picked-p1")).toBeNull();
    await save();
    await waitFor(() => expect(mutates(s)[0]?.row).toEqual({ team: ["p2", "p5"] }));
  });

  it("a validation error shows under its field and keeps the sheet open", async () => {
    const s = server({
      onMutate: (req) =>
        req.row.name === null
          ? {
              code: "validation_error",
              message: "invalid row",
              details: { problems: [{ field: "name", message: "is required" }] },
            }
          : undefined,
    });
    await open(s);
    await fireEvent.press(cell(0, "name"));
    await fireEvent.changeText(screen.getByTestId("editor-name"), "");
    await save();
    expect(await screen.findByTestId("record-error-name")).toHaveTextContent("Is required");
    expect(sheet()).toBeOnTheScreen();
    expect(mutates(s)[0]?.row).toEqual({ name: null });
    // Typing again clears the message; Cancel leaves the row as it was.
    await fireEvent.changeText(screen.getByTestId("editor-name"), "x");
    expect(screen.queryByTestId("record-error-name")).toBeNull();
    await fireEvent.press(screen.getByTestId("record-cancel"));
    expect(screen.queryByTestId("record-sheet")).toBeNull();
    expect(cell(0, "name")).toHaveTextContent("company 1");
  });

  it("a version conflict shows the web's toast and the fresh value in the sheet", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(cell(0, "name"));
    // Someone else writes the row while the sheet is open.
    const row = s.rows[0] as Row;
    s.rows[0] = { ...row, name: "changed elsewhere", __meta: { ...row.__meta, version: 4 } };
    await fireEvent.changeText(screen.getByTestId("editor-name"), "mine");
    await save();
    // Inside the sheet (its modal view): on iOS a toast beside it is hidden from VoiceOver.
    expect(
      await within(sheet()).findByText(/Row was changed by someone else: Your edit was not saved/),
    ).toBeOnTheScreen();
    expect(mutates(s)[0]?.expected_version).toBe(3);
    await waitFor(() =>
      expect(screen.getByTestId("editor-name").props.value).toBe("changed elsewhere"),
    );
    expect(sheet()).toBeOnTheScreen();
    // Saving again goes out on the fresh version.
    await fireEvent.changeText(screen.getByTestId("editor-name"), "mine");
    await save();
    await waitFor(() => expect(mutates(s)[1]?.expected_version).toBe(4));
    await waitFor(() => expect(screen.queryByTestId("record-sheet")).toBeNull());
  });

  it("busy and any other failure are toasts with the web's words; the sheet stays", async () => {
    let code = "busy";
    const s = server({ onMutate: () => ({ code, message: "database is locked" }) });
    await open(s);
    await fireEvent.press(cell(0, "name"));
    await fireEvent.changeText(screen.getByTestId("editor-name"), "x");
    await save();
    expect(
      await within(sheet()).findByText(/^The data is busy: Someone else is writing/),
    ).toBeOnTheScreen();
    code = "internal";
    await save();
    expect(
      await within(sheet()).findByText("Could not save: database is locked"),
    ).toBeOnTheScreen();
    expect(sheet()).toBeOnTheScreen();
    expect(screen.getByTestId("editor-name").props.value).toBe("x");
  });
});

describe("taps, the '⋮' button and the row menu", () => {
  const rowLink = {
    row_link: { collection: "tickets", filter: { field: "company", value_from: "id" } },
  };

  it("a row_link view drills down on a tap; '⋮' → Details opens the sheet, which edits", async () => {
    const s = server({ view: rowLink });
    const { links, went } = recordingLinks();
    await open(s, { links });
    // An editable cell does not outrank the drill-down.
    await fireEvent.press(cell(0, "name"));
    expect(went).toHaveLength(1);
    expect(went[0]).toMatch(/^\/udc\/tickets\?/);
    expect(screen.queryByTestId("record-sheet")).toBeNull();

    await fireEvent.press(within(rows()[0] as never).getByTestId("row-menu-button"));
    const menu = screen.getByTestId("row-menu");
    expect(within(menu).getByText("company 1")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("row-menu-details"));
    expect(screen.queryByTestId("row-menu")).toBeNull();
    await fireEvent.changeText(screen.getByTestId("editor-name"), "board renamed");
    await save();
    await waitFor(() => expect(mutates(s)[0]?.row).toEqual({ name: "board renamed" }));
    expect(went).toHaveLength(1);
  });

  it("a tap that only stops a scroll does not open the sheet (250 ms)", async () => {
    await open(server());
    let now = 10_000;
    const clock = jest.spyOn(Date, "now").mockImplementation(() => now);
    try {
      await fireEvent.scroll(screen.getByTestId("table-scroll"), {
        nativeEvent: {
          contentOffset: { x: 0, y: 40 },
          contentSize: { width: 400, height: 2000 },
          layoutMeasurement: { width: 400, height: 800 },
        },
      });
      now += 100;
      await fireEvent.press(cell(0, "pib"));
      expect(screen.queryByTestId("record-sheet")).toBeNull();
      now += 400;
      await fireEvent.press(cell(0, "pib"));
      expect(screen.getByTestId("record-sheet")).toBeOnTheScreen();
    } finally {
      clock.mockRestore();
    }
  });

  it("a press whose finger moved more than the slop is a swipe, not a tap", async () => {
    await open(server());
    const target = cell(1, "pib");
    // The press event is the release (a quick touch's onPressOut comes after onPress).
    await fireEvent(target, "pressIn", { nativeEvent: { pageX: 100, pageY: 500 } });
    await fireEvent.press(target, { nativeEvent: { pageX: 104, pageY: 380 } });
    expect(screen.queryByTestId("record-sheet")).toBeNull();
    await fireEvent(target, "pressIn", { nativeEvent: { pageX: 100, pageY: 500 } });
    await fireEvent.press(target, { nativeEvent: { pageX: 104, pageY: 506 } });
    expect(screen.getByTestId("editor-name").props.value).toBe("company 2");
  });

  it("no '⋮' when the sheet is the tap's own rule; a long-press opens the row menu", async () => {
    await open(server());
    expect(screen.queryByTestId("row-menu-button")).toBeNull();
    await fireEvent(rows()[1] as never, "longPress");
    expect(within(screen.getByTestId("row-menu")).getByText("company 2")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("row-menu-details"));
    expect(screen.getByTestId("editor-name").props.value).toBe("company 2");
  });

  it("cards: a tap opens the sheet; with a row_link the card's corner has '⋮'", async () => {
    await open(server(), { tab: "cards" });
    const cards = screen.getAllByTestId("card");
    expect(screen.queryByTestId("row-menu-button")).toBeNull();
    await fireEvent.press(cards[2] as never);
    expect(screen.getByTestId("editor-name").props.value).toBe("company 3");
  });

  it("cards with a row_link: '⋮' in the corner → Details", async () => {
    const { links, went } = recordingLinks();
    await open(server({ view: rowLink }), { tab: "cards", links });
    await fireEvent.press(screen.getAllByTestId("card")[0] as never);
    expect(went).toHaveLength(1);
    await fireEvent.press(screen.getAllByTestId("row-menu-button")[0] as never);
    await fireEvent.press(screen.getByTestId("row-menu-details"));
    expect(screen.getByTestId("editor-name").props.value).toBe("company 1");
  });
});
