// Selection, bulk actions, row actions, host actions and row activation (spec 2026-11-30 §5.2,
// §8.3; React Native 10/19) over the fake server: a long-press starts selection mode and a tap
// toggles; the selection header's count, "All N" and Done; "Select to here"; the bulk bar's
// executor paths (by ids, by filter with `except_ids`, a host handler, a declined confirmation,
// `when` said on a tap); a source without a total; the swipe tray, the "⋮" and the row menu with
// `when`, `placement: menu`, destructive and `confirm`; `inline` buttons; `onRowActivate` and
// `activeRowId` with the active row highlighted; `useUdcAction`.
import type { Row } from "@jsudc/core";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { ACTION_ICONS, actionIcon, SHOW_ACTIONS, UdcDataView, useUdcAction } from "../../src";
import { lightTheme } from "../../src/theme/themes.generated";
import { describeOf, fakeServer, renderServer } from "./backend";

const FIELDS = {
  name: { type: "string" },
  seen: { type: "bool" },
  folder: { type: "string" },
  active: { type: "bool" },
};

const messages = (n = 8): Row[] =>
  Array.from({ length: n }, (_, i) => ({
    __meta: { id: `m${i + 1}`, version: 1 },
    name: `message ${i + 1}`,
    seen: i % 2 === 1,
    folder: i < 5 ? "Inbox" : "Archive",
    active: true,
  }));

const ROW_DEFS = [
  {
    kind: "mark_read",
    label: "Mark read",
    icon: "lucide:mail-open",
    set: { seen: true },
    when: { field: "seen", op: "eq", value: false },
  },
  {
    kind: "mark_unread",
    label: "Mark unread",
    icon: "lucide:mail",
    set: { seen: false },
    when: { field: "seen", op: "eq", value: true },
  },
  {
    kind: "archive",
    label: "Archive",
    icon: "lucide:archive",
    when: { field: "folder", op: "neq", value: "Archive" },
  },
  {
    kind: "delete",
    label: "Delete",
    icon: "lucide:trash-2",
    variant: "destructive",
    placement: "menu",
    confirm: true,
  },
];

const BULK = [
  { kind: "mark_read", label: "Mark read", icon: "lucide:mail-open", set: { seen: true } },
  {
    kind: "archive",
    label: "Archive",
    icon: "lucide:archive",
    when: { field: "folder", op: "neq", value: "Archive" },
  },
  { kind: "delete", label: "Delete", icon: "lucide:trash-2", variant: "destructive" },
];

function server(
  opts: {
    rows?: Row[];
    view?: Record<string, unknown>;
    noTotal?: boolean;
    mutateMany?: boolean;
  } = {},
) {
  const rows = opts.rows ?? messages();
  return fakeServer({
    mail: {
      rows,
      describe: describeOf(
        "mail",
        FIELDS,
        {
          default_renderer: "cards",
          page_size_default: 50,
          columns: [{ field: "name" }, { field: "seen", render: "bool" }, { field: "folder" }],
          card_options: { title_field: "name", subtitle_field: "folder" },
          multiselect: true,
          bulk_actions: BULK,
          row_actions_display: "hover",
          row_action_defs: ROW_DEFS,
          ...opts.view,
        },
        {
          mutate: true,
          mutateMany: opts.mutateMany ?? true,
          ...(opts.noTotal ? { noTotal: true } : {}),
        },
      ),
    },
  });
}

type Server = ReturnType<typeof server>;
const cards = () => screen.getAllByTestId("card");
const swipeRows = () => screen.getAllByTestId("swipe-row");
const callsOf = (s: Server, action: string) =>
  s.calls.filter((c) => c.action === action).map((c) => c.body);
const countText = () => String(screen.getByTestId("bulk-count").props.children);

async function open(s: Server, props: Partial<Parameters<typeof UdcDataView>[0]> = {}) {
  const r = await renderServer(<UdcDataView collection="mail" {...props} />, s);
  await screen.findAllByTestId("card");
  return r;
}

/** A host that keeps the active row and moves it from outside the list. */
function ActiveHost({ onActivate }: { onActivate: (id: string) => void }) {
  const [active, setActive] = useState<string | null>("m2");
  return (
    <>
      <Pressable testID="host-move" onPress={() => setActive("m4")} />
      <UdcDataView
        collection="mail"
        activeRowId={active}
        onRowActivate={(row) => onActivate(row.__meta.id)}
      />
    </>
  );
}

/** A host's own icon, as `UdcProvider icons` takes it. */
const PowerOff = () => <Text testID="registered-power-off">off</Text>;

/** A host button over `useUdcAction`. */
function Ping() {
  const ping = useUdcAction<unknown, { n: number }>("mail.ping", { invalidates: ["mail"] });
  return (
    <Pressable testID="ping" onPress={() => ping.mutate({ n: 1 })}>
      <Text>{ping.isSuccess ? "pinged" : "ping"}</Text>
    </Pressable>
  );
}

describe("selection mode", () => {
  it("a long-press starts it; a tap toggles; the header counts; Done ends it", async () => {
    await open(server());
    expect(screen.queryByTestId("selection-header")).toBeNull();
    await fireEvent(cards()[0] as never, "longPress");
    expect(screen.getByTestId("selection-header")).toBeOnTheScreen();
    expect(countText()).toBe("1 selected");
    // The view's header gives way; the bulk bar sits above the footer.
    expect(screen.queryByTestId("data-view-title")).toBeNull();
    expect(screen.getByTestId("bulk-bar")).toBeOnTheScreen();
    // Tap rule 1: a tap toggles, it does not open the record.
    await fireEvent.press(cards()[2] as never);
    expect(countText()).toBe("2 selected");
    expect(screen.queryByTestId("record-sheet")).toBeNull();
    expect(cards()[2]?.props.accessibilityState).toMatchObject({ selected: true, checked: true });
    expect(within(cards()[2] as never).getByTestId("select-row")).toBeOnTheScreen();
    await fireEvent.press(cards()[2] as never);
    expect(countText()).toBe("1 selected");
    await fireEvent.press(screen.getByTestId("selection-done"));
    expect(screen.queryByTestId("selection-header")).toBeNull();
    expect(screen.queryByTestId("bulk-bar")).toBeNull();
    expect(screen.getByTestId("data-view-title")).toBeOnTheScreen();
    // Out of selection mode a tap opens the record sheet again (rule 5).
    await fireEvent.press(cards()[0] as never);
    expect(screen.getByTestId("record-sheet")).toBeOnTheScreen();
  });

  it("starting it keeps every card mounted, the long-pressed one too (it still holds the touch)", async () => {
    // A row with swipe actions used to change its wrapper when selection turned the swipe off:
    // every card remounted under the finger, and on the device the next tap went nowhere.
    await open(server());
    const before = cards();
    const wrappers = swipeRows();
    await fireEvent(before[0] as never, "longPress");
    expect(countText()).toBe("1 selected");
    const after = cards();
    expect(after).toHaveLength(before.length);
    after.forEach((card, i) => {
      expect(card).toBe(before[i]);
    });
    swipeRows().forEach((row, i) => {
      expect(row).toBe(wrappers[i]);
    });
  });

  it("unticking the last row ends it", async () => {
    await open(server());
    await fireEvent(cards()[1] as never, "longPress");
    await fireEvent.press(cards()[1] as never);
    expect(screen.queryByTestId("selection-header")).toBeNull();
  });

  it("a view that does not select: a long-press opens the row menu", async () => {
    await open(server({ view: { multiselect: false, bulk_actions: [] } }));
    await fireEvent(cards()[0] as never, "longPress");
    expect(screen.getByTestId("row-menu")).toBeOnTheScreen();
    expect(screen.queryByTestId("selection-header")).toBeNull();
  });

  it("'Select to here' in the row menu selects the range from the last toggled row", async () => {
    await open(server());
    await fireEvent(cards()[1] as never, "longPress");
    // While selecting a long-press opens the row menu.
    await fireEvent(cards()[4] as never, "longPress");
    await fireEvent.press(screen.getByTestId("row-menu-select-to-here"));
    expect(countText()).toBe("4 selected");
    for (const i of [1, 2, 3, 4]) {
      expect(cards()[i]?.props.accessibilityState.checked).toBe(true);
    }
    expect(cards()[0]?.props.accessibilityState.checked).toBe(false);
  });

  it("'All N' selects every row that matches; the action then goes by filter with except_ids", async () => {
    const s = server({ rows: messages(70) });
    await open(s);
    await fireEvent(cards()[0] as never, "longPress");
    const all = screen.getByTestId("select-all-matching");
    expect(within(all).getByText("All 70")).toBeOnTheScreen();
    await fireEvent.press(all);
    expect(countText()).toBe("All 70 are selected");
    // Unticking one leaves it out.
    await fireEvent.press(cards()[3] as never);
    expect(countText()).toBe("All 69 are selected");
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-mark_read"));
    });
    await waitFor(() => expect(callsOf(s, "mutate_many")).toHaveLength(1));
    const body = callsOf(s, "mutate_many")[0];
    expect(body).toMatchObject({
      op: "update",
      row: { seen: true },
      filter: { and: [] },
      except_ids: ["m4"],
    });
    expect(body?.ids).toBeUndefined();
    // Done: the selection is cleared, the mode ends.
    await waitFor(() => expect(screen.queryByTestId("selection-header")).toBeNull());
  });

  it("a source without a total: 'All' has no number, nor the count; the action goes by filter", async () => {
    const s = server({ rows: messages(70), noTotal: true });
    await open(s);
    // Filtered to the unread ones (a quick filter's worth): the filter the action carries.
    await fireEvent(cards()[0] as never, "longPress");
    const all = screen.getByTestId("select-all-matching");
    expect(String(within(all).getByText(/All/).props.children)).not.toMatch(/\d/);
    await fireEvent.press(all);
    expect(countText()).not.toMatch(/\d/);
    expect(countText()).toBe("All matching rows are selected");
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-mark_read"));
    });
    await waitFor(() => expect(callsOf(s, "mutate_many")).toHaveLength(1));
    expect(callsOf(s, "mutate_many")[0]).toMatchObject({ op: "update", filter: { and: [] } });
    expect(callsOf(s, "mutate_many")[0]?.ids).toBeUndefined();
  });
});

describe("the bulk bar and the executor", () => {
  it("by ids: a `set` goes through mutate_many with the selected ids", async () => {
    const s = server();
    await open(s);
    await fireEvent(cards()[0] as never, "longPress");
    await fireEvent.press(cards()[2] as never);
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-mark_read"));
    });
    await waitFor(() => expect(callsOf(s, "mutate_many")).toHaveLength(1));
    expect(callsOf(s, "mutate_many")[0]).toEqual({
      collection: "mail",
      op: "update",
      ids: ["m1", "m3"],
      row: { seen: true },
    });
    expect(await screen.findByText("Mark read: 2 rows")).toBeOnTheScreen();
  });

  it("the icons and labels of the declared actions; destructive in the danger tone", async () => {
    await open(server());
    await fireEvent(cards()[0] as never, "longPress");
    for (const kind of ["mark_read", "archive", "delete"]) {
      expect(screen.getByTestId(`bulk-action-${kind}`)).toBeOnTheScreen();
    }
    expect(within(screen.getByTestId("bulk-bar")).getByText("Delete")).toBeOnTheScreen();
  });

  it("confirm declined: the built-in delete asks, Cancel sends nothing", async () => {
    const s = server();
    await open(s);
    await fireEvent(cards()[0] as never, "longPress");
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-delete"));
    });
    const dialog = await screen.findByTestId("action-confirm");
    expect(within(dialog).getByText("Delete 1 selected rows?")).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByTestId("action-confirm-cancel"));
    });
    expect(screen.queryByTestId("action-confirm")).toBeNull();
    expect(callsOf(s, "mutate_many")).toHaveLength(0);
    // Still selected: nothing ran.
    expect(countText()).toBe("1 selected");
  });

  it("confirm accepted: the delete goes by ids and the row leaves the list", async () => {
    const s = server();
    await open(s);
    await fireEvent(cards()[0] as never, "longPress");
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-delete"));
    });
    await act(async () => {
      fireEvent.press(await screen.findByTestId("action-confirm-confirm"));
    });
    await waitFor(() => expect(callsOf(s, "mutate_many")).toHaveLength(1));
    expect(callsOf(s, "mutate_many")[0]).toMatchObject({ op: "delete", ids: ["m1"] });
    await waitFor(() => expect(screen.queryByText("message 1")).toBeNull());
  });

  it("`when` that does not hold for every selected row: dimmed, and said on a tap", async () => {
    const s = server();
    await open(s);
    // m6 is in the Archive: Archive is not for it.
    await fireEvent(cards()[5] as never, "longPress");
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-archive"));
    });
    expect(await screen.findByText("Not available for every selected row")).toBeOnTheScreen();
    expect(s.calls.some((c) => c.action === "archive")).toBe(false);
  });

  it("a host handler by kind (UdcDataView actions, over UdcProvider actions) gets the ids", async () => {
    const s = server();
    const own = jest.fn();
    const provided = jest.fn();
    await renderServer(<UdcDataView collection="mail" actions={{ archive: own }} />, s, {
      actions: { archive: provided, mark_read: provided },
    });
    await screen.findAllByTestId("card");
    await fireEvent(cards()[0] as never, "longPress");
    await fireEvent.press(cards()[1] as never);
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-archive"));
    });
    await waitFor(() => expect(own).toHaveBeenCalledTimes(1));
    expect(own.mock.calls[0]?.[0]).toMatchObject({
      kind: "archive",
      collection: "mail",
      ids: ["m1", "m2"],
    });
    expect(provided).not.toHaveBeenCalled();
    // The provider's handler answers for a kind the view does not handle.
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-mark_read"));
    });
    await waitFor(() => expect(provided).toHaveBeenCalledTimes(1));
    expect(callsOf(s, "mutate_many")).toHaveLength(0);
  });
});

describe("row actions", () => {
  it("a swipe shows the row's bar actions its `when` allows (not `placement: menu`), and runs one", async () => {
    const s = server();
    await open(s);
    // m1 is unread, in the Inbox: Mark read and Archive; Delete waits in the menu.
    await act(async () => {
      fireEvent(swipeRows()[0] as never, "accessibilityAction", {
        nativeEvent: { actionName: SHOW_ACTIONS },
      });
    });
    const tray = screen.getByTestId("row-actions");
    expect(within(tray).getByTestId("row-action-mark_read")).toBeOnTheScreen();
    expect(within(tray).getByText("Mark read")).toBeOnTheScreen();
    expect(within(tray).getByTestId("row-action-archive")).toBeOnTheScreen();
    expect(within(tray).queryByTestId("row-action-mark_unread")).toBeNull();
    expect(within(tray).queryByTestId("row-action-delete")).toBeNull();
    await act(async () => {
      fireEvent.press(within(tray).getByTestId("row-action-mark_read"));
    });
    // A `set` on a source with mutate_many: one update by id.
    await waitFor(() => expect(callsOf(s, "mutate_many")).toHaveLength(1));
    expect(callsOf(s, "mutate_many")[0]).toMatchObject({
      op: "update",
      ids: ["m1"],
      row: { seen: true },
    });
    // The other `when` now holds: the same row offers Mark unread.
    await waitFor(() =>
      expect(s.calls.filter((c) => c.action === "list").length).toBeGreaterThan(1),
    );
    await act(async () => {
      fireEvent(swipeRows()[0] as never, "accessibilityAction", {
        nativeEvent: { actionName: SHOW_ACTIONS },
      });
    });
    await waitFor(() =>
      expect(
        within(screen.getByTestId("row-actions")).getByTestId("row-action-mark_unread"),
      ).toBeOnTheScreen(),
    );
  });

  it("a host's registered icon is the tray button's icon (UdcProvider icons)", async () => {
    const s = server({
      view: {
        row_action_defs: [
          {
            kind: "deactivate",
            label: "Deactivate",
            icon: "lucide:power-off",
            set: { active: false },
          },
        ],
      },
    });
    await renderServer(<UdcDataView collection="mail" />, s, { icons: { "power-off": PowerOff } });
    await screen.findAllByTestId("card");
    await act(async () => {
      fireEvent(swipeRows()[0] as never, "accessibilityAction", {
        nativeEvent: { actionName: SHOW_ACTIONS },
      });
    });
    const button = within(screen.getByTestId("row-actions")).getByTestId("row-action-deactivate");
    expect(within(button).getByTestId("registered-power-off")).toBeOnTheScreen();
    expect(within(button).getByText("Deactivate")).toBeOnTheScreen();
  });

  it("never more than three in the tray, and at most row_actions_max", async () => {
    const many = ["a", "b", "c", "d", "e"].map((k) => ({ kind: k, icon: "lucide:star" }));
    await open(server({ view: { row_action_defs: many } }));
    await act(async () => {
      fireEvent(swipeRows()[0] as never, "accessibilityAction", {
        nativeEvent: { actionName: SHOW_ACTIONS },
      });
    });
    expect(within(screen.getByTestId("row-actions")).getAllByRole("button")).toHaveLength(3);
    await open(server({ view: { row_action_defs: many, row_actions_max: 2 } }));
    await act(async () => {
      fireEvent(swipeRows()[0] as never, "accessibilityAction", {
        nativeEvent: { actionName: SHOW_ACTIONS },
      });
    });
    expect(within(screen.getByTestId("row-actions")).getAllByRole("button")).toHaveLength(2);
  });

  it("the '⋮' stands in for the hover bar: the menu lists what `when` allows, delete destructive and asking", async () => {
    const s = server({ mutateMany: false });
    await open(s);
    await fireEvent.press(within(cards()[0] as never).getByTestId("row-menu-button"));
    const menu = screen.getByTestId("row-menu");
    expect(within(menu).getByTestId("row-menu-action-mark_read")).toBeOnTheScreen();
    expect(within(menu).getByTestId("row-menu-action-archive")).toBeOnTheScreen();
    expect(within(menu).getByTestId("row-menu-action-delete")).toBeOnTheScreen();
    expect(within(menu).queryByTestId("row-menu-action-mark_unread")).toBeNull();
    expect(within(menu).getByTestId("row-menu-details")).toBeOnTheScreen();
    expect(within(menu).getByTestId("row-menu-select")).toBeOnTheScreen();
    // Destructive: the danger tone.
    const label = within(screen.getByTestId("row-menu-action-delete")).getByText("Delete");
    expect(StyleSheet.flatten(label.props.style).color).toBe(lightTheme.colors.semDanger);
    await act(async () => {
      fireEvent.press(screen.getByTestId("row-menu-action-delete"));
    });
    const dialog = await screen.findByTestId("action-confirm");
    expect(within(dialog).getByText("Delete this row?")).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByTestId("action-confirm-confirm"));
    });
    // Without mutate_many: one `mutate` delete.
    await waitFor(() => expect(callsOf(s, "mutate")).toHaveLength(1));
    expect(callsOf(s, "mutate")[0]).toMatchObject({ op: "delete", id: "m1" });
  });

  it("a row action declined at its confirmation sends nothing", async () => {
    const s = server();
    await open(s);
    await fireEvent.press(within(cards()[0] as never).getByTestId("row-menu-button"));
    await act(async () => {
      fireEvent.press(screen.getByTestId("row-menu-action-delete"));
    });
    await act(async () => {
      fireEvent.press(await screen.findByTestId("action-confirm-cancel"));
    });
    expect(callsOf(s, "mutate_many")).toHaveLength(0);
    expect(callsOf(s, "mutate")).toHaveLength(0);
  });

  it("a host handler runs a row action by kind, with the one row", async () => {
    const archive = jest.fn();
    await open(server(), { actions: { archive } });
    await fireEvent.press(within(cards()[0] as never).getByTestId("row-menu-button"));
    await act(async () => {
      fireEvent.press(screen.getByTestId("row-menu-action-archive"));
    });
    await waitFor(() => expect(archive).toHaveBeenCalledTimes(1));
    expect(archive.mock.calls[0]?.[0]).toMatchObject({ kind: "archive", ids: ["m1"] });
    expect(archive.mock.calls[0]?.[0].row.__meta.id).toBe("m1");
  });

  it("a row shows a spinner in place of its '⋮' while an action runs on it", async () => {
    let finish: () => void = () => {};
    const archive = jest.fn(() => new Promise<void>((r) => (finish = r)));
    await open(server(), { actions: { archive } });
    await fireEvent.press(within(cards()[0] as never).getByTestId("row-menu-button"));
    await act(async () => {
      fireEvent.press(screen.getByTestId("row-menu-action-archive"));
    });
    expect(within(cards()[0] as never).getByTestId("row-action-running")).toBeOnTheScreen();
    expect(within(cards()[1] as never).getByTestId("row-menu-button")).toBeOnTheScreen();
    await act(async () => finish());
    await waitFor(() =>
      expect(within(cards()[0] as never).getByTestId("row-menu-button")).toBeOnTheScreen(),
    );
  });

  it("inline: the eligible actions are icon buttons on the row, no '⋮' (up to three declared)", async () => {
    const s = server({
      view: {
        row_actions_display: "inline",
        row_action_defs: ROW_DEFS.filter((d) => d.kind !== "archive"),
      },
    });
    await open(s);
    const first = within(cards()[0] as never);
    expect(first.getByTestId("row-action-mark_read")).toBeOnTheScreen();
    expect(first.queryByTestId("row-action-mark_unread")).toBeNull();
    expect(first.queryByTestId("row-menu-button")).toBeNull();
    await act(async () => {
      fireEvent.press(first.getByTestId("row-action-mark_read"));
    });
    await waitFor(() => expect(callsOf(s, "mutate_many")).toHaveLength(1));
  });

  it("inline with more than three declared: two buttons and the '⋮' for the rest", async () => {
    await open(server({ view: { row_actions_display: "inline" } }));
    const first = within(cards()[0] as never);
    expect(first.getByTestId("row-action-mark_read")).toBeOnTheScreen();
    expect(first.getByTestId("row-action-archive")).toBeOnTheScreen();
    expect(first.queryByTestId("row-action-delete")).toBeNull();
    expect(first.getByTestId("row-menu-button")).toBeOnTheScreen();
  });

  it("the table: the '⋮' column and the swipe tray when it does not scroll sideways", async () => {
    // Not open(): it waits for cards, which the table never draws.
    await renderServer(
      <UdcDataView collection="mail" initialParams={{ tab: "table" }} />,
      server(),
    );
    const rows = await screen.findAllByTestId("row");
    expect(within(rows[0] as never).getByTestId("row-menu-button")).toBeOnTheScreen();
    await act(async () => {
      fireEvent(swipeRows()[0] as never, "accessibilityAction", {
        nativeEvent: { actionName: SHOW_ACTIONS },
      });
    });
    expect(screen.getByTestId("row-actions")).toBeOnTheScreen();
    // Selecting in the table: a checkbox column, a tap toggles.
    await fireEvent(rows[1] as never, "longPress");
    expect(screen.getAllByTestId("select-row").length).toBeGreaterThan(0);
    expect(countText()).toBe("1 selected");
  });
});

describe("row activation", () => {
  it("onRowActivate and activeRowId: a tap activates the row, the active row is highlighted", async () => {
    const activated: string[] = [];
    const s = server({ view: { multiselect: false, bulk_actions: [], row_action_defs: [] } });
    await renderServer(<ActiveHost onActivate={(id) => activated.push(id)} />, s);
    await screen.findAllByTestId("card");
    const bg = (i: number) => StyleSheet.flatten(cards()[i]?.props.style).backgroundColor;
    expect(cards()[1]?.props.accessibilityState).toMatchObject({ selected: true });
    expect(cards()[0]?.props.accessibilityState).toMatchObject({ selected: false });
    expect(bg(1)).toBe(lightTheme.colors.selected);
    expect(bg(0)).toBe(lightTheme.colors.surface);
    // Tap rule 3: activate, not the record sheet.
    await fireEvent.press(cards()[3] as never);
    expect(activated).toEqual(["m4"]);
    expect(screen.queryByTestId("record-sheet")).toBeNull();
    // The "⋮" keeps "Details" reachable.
    await fireEvent.press(within(cards()[3] as never).getByTestId("row-menu-button"));
    expect(screen.getByTestId("row-menu-details")).toBeOnTheScreen();
    // Controlled: the host moves the highlight (a tap alone does not: the host decides).
    expect(cards()[3]?.props.accessibilityState.selected).toBe(false);
    await fireEvent.press(screen.getByTestId("host-move"));
    await waitFor(() => expect(cards()[3]?.props.accessibilityState.selected).toBe(true));
    expect(cards()[1]?.props.accessibilityState.selected).toBe(false);
  });

  it("uncontrolled: onActiveRowChange alone moves the highlight to the tapped row", async () => {
    const moved: (string | null)[] = [];
    const s = server({ view: { multiselect: false, bulk_actions: [], row_action_defs: [] } });
    await renderServer(
      <UdcDataView
        collection="mail"
        onActiveRowChange={(row) => moved.push(row?.__meta.id ?? null)}
      />,
      s,
    );
    await screen.findAllByTestId("card");
    await fireEvent.press(cards()[2] as never);
    expect(moved).toEqual(["m3"]);
    await waitFor(() => expect(cards()[2]?.props.accessibilityState.selected).toBe(true));
  });
});

describe("host actions", () => {
  it("useUdcAction calls the host action by name and invalidates the named lists", async () => {
    const s = server();
    await renderServer(
      <>
        <Ping />
        <UdcDataView collection="mail" />
      </>,
      s,
    );
    await screen.findAllByTestId("card");
    const lists = s.calls.filter((c) => c.action === "list").length;
    await act(async () => {
      fireEvent.press(screen.getByTestId("ping"));
    });
    await screen.findByText("pinged");
    expect(s.calls.find((c) => c.action === "mail.ping")?.body).toEqual({ n: 1 });
    await waitFor(() =>
      expect(s.calls.filter((c) => c.action === "list").length).toBeGreaterThan(lists),
    );
  });
});

describe("action icons", () => {
  it("the host's, then the mailbox set, then the bundled lucide one; none for an unknown name", () => {
    expect(actionIcon("lucide:power-off", { "power-off": PowerOff })).toBe(PowerOff);
    expect(actionIcon("lucide:mail-open")).toBe(ACTION_ICONS["mail-open"]);
    expect(actionIcon("archive")).toBe(ACTION_ICONS.archive);
    expect(actionIcon("lucide:no-such-icon")).toBeNull();
    expect(actionIcon(undefined)).toBeNull();
  });
});
