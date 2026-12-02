// Lookups and drill-down (spec 2026-11-30 §5.5, §5.2 rule 4, §7.6): a lookup reads as its target's
// label from one batched list per field; a `lookup_array` is chips coloured by `color_field`;
// with the host's `links` a value opens its target filtered by the key and a `row_link` row
// drills down, without them both are plain; the quick-filter sheet lists a lookup's target rows
// and searches a large target on the server.
import type { Row } from "@jsudc/core";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import { lightTheme } from "../../src/theme/themes.generated";
import { decodeF, describeOf, fakeServer, recordingLinks, renderServer } from "./backend";

const boards: Row[] = [1, 2, 3].map((i) => ({
  __meta: { id: `b${i}`, version: 1 },
  id: `b${i}`,
  name: `Board ${i}`,
}));

const people: Row[] = Array.from({ length: 60 }, (_, i) => ({
  __meta: { id: `p${i + 1}`, version: 1 },
  id: `p${i + 1}`,
  name: `Person ${String(i + 1).padStart(2, "0")}`,
  title: i % 2 ? "Designer" : "Engineer",
  tone: i % 2 ? "success" : "danger",
}));

const tickets: Row[] = Array.from({ length: 8 }, (_, i) => ({
  __meta: { id: `t${i + 1}`, version: 1 },
  id: `t${i + 1}`,
  title: `Ticket ${i + 1}`,
  board_id: `b${(i % 3) + 1}`,
  assignees: [`p${i + 1}`, `p${i + 2}`],
}));

function collections(boardsView: Record<string, unknown> = {}) {
  return {
    tickets: {
      rows: tickets,
      describe: describeOf(
        "tickets",
        {
          id: { type: "string" },
          title: { type: "string" },
          board_id: { type: "lookup", lookup: { collection: "boards", label_field: "name" } },
          assignees: {
            type: "lookup_array",
            lookup: {
              collection: "org",
              label_field: "name",
              extra_fields: ["title"],
              color_field: "tone",
            },
          },
        },
        {
          columns: [
            { field: "title", pin: "left", width: 140 },
            { field: "board_id", width: 120 },
            { field: "assignees", width: 260 },
          ],
          filters: [
            { field: "board_id", kind: "select", label: "Board" },
            { field: "assignees", kind: "select", label: "Assignee" },
          ],
        },
      ),
    },
    boards: {
      rows: boards,
      describe: describeOf(
        "boards",
        { id: { type: "string" }, name: { type: "string" } },
        { columns: [{ field: "name" }], ...boardsView },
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
  };
}

const idLists = (calls: { action: string; body: Record<string, unknown> }[], collection: string) =>
  calls.filter(
    (c) =>
      c.action === "list" &&
      c.body.collection === collection &&
      (c.body.filter as { field?: string } | undefined)?.field === "id",
  );

const rows = () => screen.getAllByTestId("row");
const cell = (row: number, field: string) =>
  within(rows()[row] as never).getByTestId(`cell-${field}`);

describe("lookups in the table", () => {
  it("shows the board and the assignees by name, from one batched list per field", async () => {
    const server = fakeServer(collections());
    await renderServer(<UdcDataView collection="tickets" />, server);
    await screen.findByText("Showing 8 of 8");
    await waitFor(() => expect(within(cell(0, "board_id")).getByText("Board 1")).toBeTruthy());
    expect(within(cell(0, "assignees")).getByText("Person 01")).toBeTruthy();
    expect(within(cell(0, "assignees")).getByText("Person 02")).toBeTruthy();
    // No cell shows a bare key once the labels are in.
    expect(screen.queryByText("b1")).toBeNull();
    expect(screen.queryByText("p1")).toBeNull();
    // One batch per lookup field for the rows loaded, not one per cell.
    expect(idLists(server.calls, "boards")).toHaveLength(1);
    expect(idLists(server.calls, "org")).toHaveLength(1);
  });

  it("draws a lookup_array as chips coloured by color_field", async () => {
    const server = fakeServer(collections());
    await renderServer(<UdcDataView collection="tickets" />, server);
    await screen.findByText("Showing 8 of 8");
    await waitFor(() => expect(within(cell(0, "assignees")).getByText("Person 01")).toBeTruthy());
    const chips = within(cell(0, "assignees")).getAllByTestId("lookup-link");
    expect(chips.map((c) => c.props["data-key"])).toEqual(["p1", "p2"]);
    expect(chips.map((c) => c.props["data-color"])).toEqual(["danger", "success"]);
    expect(chips.every((c) => c.props["data-resolved"] === true)).toBe(true);
  });

  it("a colour name outside the palette is the theme's to map (theme.chips), else the default chip", async () => {
    const c = collections();
    c.org.rows = people.map((p, i) =>
      i === 0 ? { ...p, tone: "red" } : i === 1 ? { ...p, tone: "plum" } : p,
    );
    const server = fakeServer(c);
    const theme = { ...lightTheme, chips: { red: { bg: "#fde8e8", fg: "#9b1c1c" } } };
    await renderServer(<UdcDataView collection="tickets" />, server, { theme });
    await screen.findByText("Showing 8 of 8");
    await waitFor(() => expect(within(cell(0, "assignees")).getByText("Person 01")).toBeTruthy());
    const [red, plum] = within(cell(0, "assignees")).getAllByTestId("lookup-link");
    expect(red?.props["data-color"]).toBe("red");
    expect(StyleSheet.flatten(red?.props.style)).toMatchObject({ backgroundColor: "#fde8e8" });
    expect(
      StyleSheet.flatten(within(red as never).getByText("Person 01").props.style),
    ).toMatchObject({
      color: "#9b1c1c",
    });
    expect(plum?.props["data-color"]).toBe("plum");
    expect(StyleSheet.flatten(plum?.props.style)).toMatchObject({
      backgroundColor: lightTheme.colors.muted,
    });
  });

  it("without links a lookup is plain text and a row_link row is not pressable", async () => {
    const server = fakeServer(
      collections({
        row_link: { collection: "tickets", filter: { field: "board_id", value_from: "id" } },
      }),
    );
    await renderServer(<UdcDataView collection="tickets" />, server);
    await screen.findByText("Showing 8 of 8");
    await waitFor(() => expect(within(cell(0, "board_id")).getByText("Board 1")).toBeTruthy());
    const link = within(cell(0, "board_id")).getByTestId("lookup-link");
    expect(link.props.accessibilityRole).toBeUndefined();
    expect(link.props.onPress).toBeUndefined();
  });

  it("a lookup link opens the target collection filtered by the key", async () => {
    const server = fakeServer(collections());
    const { links, went } = recordingLinks();
    await renderServer(<UdcDataView collection="tickets" />, server, { links });
    await screen.findByText("Showing 8 of 8");
    await waitFor(() => expect(within(cell(1, "board_id")).getByText("Board 2")).toBeTruthy());
    const link = within(cell(1, "board_id")).getByTestId("lookup-link");
    expect(link.props.accessibilityRole).toBe("link");
    await fireEvent.press(link);
    expect(went).toHaveLength(1);
    expect(went[0]?.startsWith("/udc/boards?f=")).toBe(true);
    expect(decodeF(went[0] as string)).toEqual({ field: "id", op: "eq", value: "b2" });
    // A chip of the array links to its person.
    await fireEvent.press(within(cell(1, "assignees")).getAllByTestId("lookup-link")[1] as never);
    expect(decodeF(went[1] as string)).toEqual({ field: "id", op: "eq", value: "p3" });
  });

  it("a target the host has no view of stays plain text", async () => {
    const server = fakeServer(collections());
    const { links } = recordingLinks((c) => c !== "org");
    await renderServer(<UdcDataView collection="tickets" />, server, { links });
    await screen.findByText("Showing 8 of 8");
    await waitFor(() => expect(within(cell(0, "assignees")).getByText("Person 01")).toBeTruthy());
    expect(within(cell(0, "board_id")).getByTestId("lookup-link").props.accessibilityRole).toBe(
      "link",
    );
    const chip = within(cell(0, "assignees")).getAllByTestId("lookup-link")[0];
    expect(chip?.props.accessibilityRole).toBeUndefined();
  });
});

describe("row_link (tap rule 4)", () => {
  it("a tap on a board row opens that board's tickets", async () => {
    const server = fakeServer(
      collections({
        row_link: { collection: "tickets", filter: { field: "board_id", value_from: "id" } },
      }),
    );
    const { links, went } = recordingLinks();
    await renderServer(<UdcDataView collection="boards" />, server, { links });
    await screen.findByText("Showing 3 of 3");
    const row = rows()[2];
    expect(row?.props.accessibilityRole).toBe("button");
    await fireEvent.press(row as never);
    expect(went).toHaveLength(1);
    expect(went[0]?.startsWith("/udc/tickets?f=")).toBe(true);
    expect(decodeF(went[0] as string)).toEqual({ field: "board_id", op: "eq", value: "b3" });
  });

  it("the cards drill down too; a view without row_link opens the record sheet instead (rule 5)", async () => {
    const server = fakeServer(
      collections({
        row_link: { collection: "tickets", filter: { field: "board_id", value_from: "id" } },
        card_options: { title_field: "name" },
      }),
    );
    const { links, went } = recordingLinks();
    await renderServer(
      <UdcDataView collection="boards" initialParams={{ tab: "cards" }} />,
      server,
      {
        links,
      },
    );
    await screen.findByText("Showing 3 of 3");
    await fireEvent.press(screen.getAllByTestId("card")[0] as never);
    expect(decodeF(went[0] as string)).toEqual({ field: "board_id", op: "eq", value: "b1" });

    await renderServer(<UdcDataView collection="tickets" />, fakeServer(collections()), { links });
    await screen.findByText("Showing 8 of 8");
    await fireEvent.press(cell(0, "title"));
    expect(went).toHaveLength(1);
    expect(screen.getByTestId("record-sheet")).toBeOnTheScreen();
  });
});

describe("lookup chips in the filter sheet", () => {
  it("the board chip offers board names and filters tickets by board id", async () => {
    const server = fakeServer(collections());
    await renderServer(<UdcDataView collection="tickets" />, server);
    await screen.findByText("Showing 8 of 8");
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("filter-toggle-board_id"));
    const panel = await screen.findByTestId("chip-panel-board_id");
    await waitFor(() => expect(within(panel).getByText("Board 1")).toBeTruthy());
    expect(within(panel).getByText("Board 3")).toBeTruthy();
    // Three boards: no search field.
    expect(screen.queryByTestId("chip-search-board_id")).toBeNull();
    await fireEvent.press(screen.getByTestId("chip-option-b2"));
    await waitFor(() =>
      expect(screen.getByTestId("filter-summary-board_id").props.children).toBe("Board 2"),
    );
    await fireEvent.press(screen.getByTestId("chip-apply"));
    await screen.findByText("Showing 3 of 3");
    await waitFor(() =>
      expect(screen.getByTestId("chip-board_id").props.accessibilityLabel).toBe("Board: Board 2"),
    );
    const last = server.calls
      .filter((c) => c.action === "list" && c.body.collection === "tickets")
      .at(-1);
    expect(JSON.stringify(last?.body.filter)).toContain('"b2"');
  });

  it("the assignee chip searches people by name on the server (org has more than 50)", async () => {
    const server = fakeServer(collections());
    await renderServer(<UdcDataView collection="tickets" />, server);
    await screen.findByText("Showing 8 of 8");
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("filter-toggle-assignees"));
    const search = await screen.findByTestId("chip-search-assignees");
    expect(await screen.findByTestId("chip-more-assignees")).toBeTruthy();
    // The second line of an option: the target's extra_fields.
    expect(screen.getByTestId("chip-option-extras-p1").props.children).toBe("title: Engineer");
    await act(async () => {
      fireEvent.changeText(search, "Person 05");
    });
    await waitFor(() =>
      expect(
        server.calls.some(
          (c) =>
            c.action === "list" &&
            c.body.collection === "org" &&
            String(JSON.stringify(c.body.filter)).includes('"contains"') &&
            String(JSON.stringify(c.body.filter)).includes("Person 05"),
        ),
      ).toBe(true),
    );
    await waitFor(() => expect(screen.queryByTestId("chip-option-p1")).toBeNull());
    await fireEvent.press(screen.getByTestId("chip-option-p5"));
    await fireEvent.press(screen.getByTestId("chip-apply"));
    await waitFor(() =>
      expect(screen.getByTestId("chip-assignees").props.accessibilityLabel).toBe(
        "Assignee: Person 05",
      ),
    );
    await screen.findByText("Showing 2 of 2");
  });
});
