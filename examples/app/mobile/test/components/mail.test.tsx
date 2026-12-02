// The Mail tab's three screens (spec 2026-11-30 §9.2) over the fake example backend, case by case
// as the ticket's "Done when" and the web's mail.cy.ts, mail-050.cy.ts and mail-051.cy.ts list
// them. The device flows (e2e/mail-*.yaml) prove the same on the emulator on top of these.

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Row } from "@jsudc/core";
import { UdcDataView } from "@jsudc/react-native";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { Folders } from "../../src/mail/Folders";
import { Message } from "../../src/mail/Message";
import { Messages } from "../../src/mail/Messages";
import { formatInstant } from "../../src/mail/model";
import { markSignedOut, setDemoUser, useSignedOut } from "../../src/session";
import { callsOf, type MailServer, mailServer, mailWorld, renderApp } from "./mailServer";

type Host = { props: { style?: unknown }; parent: Host | null };
/**
 * Where the list put an element: its cell's place, top then left. The cards are a recycling
 * FlashList, so the order of the tree is not the list's (a message that arrives on top is drawn
 * in a new cell, after the others).
 */
function placeOf(el: Host): [number, number] {
  for (let e: Host | null = el; e; e = e.parent) {
    const s = StyleSheet.flatten(e.props.style as never) as {
      position?: string;
      top?: number;
      left?: number;
    };
    if (s?.position === "absolute" && typeof s.top === "number") return [s.top, s.left ?? 0];
  }
  return [0, 0];
}
const inListOrder = <T,>(els: T[]) =>
  [...els].sort((a, b) => {
    const [ta, la] = placeOf(a as unknown as Host);
    const [tb, lb] = placeOf(b as unknown as Host);
    return ta - tb || la - lb;
  });
const cards = () => inListOrder(screen.getAllByTestId("card"));
const titles = () =>
  inListOrder(screen.getAllByTestId("card-title")).map((t) => String(t.props.children));
const folderOf = (s: MailServer, user: string, role: string) =>
  s.world.folders.find((f) => f.owner === user && f.role === role) as Row;
const messagesIn = (s: MailServer, folder: Row) =>
  s.world.messages.filter((m) => m.folder_id === folder.__meta.id);
const lists = (s: MailServer) =>
  callsOf(s, "list")
    .filter((c) => c.body.collection === "mail_messages")
    .map((c) => c.body);

/** The Messages screen as its route draws it: the state of `?folder`, `?unread`, `?select`. */
function MessagesHost({
  folderId,
  onOpen = () => {},
}: {
  folderId?: string;
  onOpen?: (row: Row) => void;
}) {
  const [unread, setUnread] = useState(false);
  const [selecting, setSelecting] = useState(false);
  return (
    <Messages
      folderId={folderId}
      unreadOnly={unread}
      onUnreadOnly={setUnread}
      selecting={selecting}
      onSelecting={setSelecting}
      defaultRenderer="cards"
      onOpen={onOpen}
    />
  );
}

/** What Settings reads to say "signed out" beside Nobody. */
function SignedOut() {
  return <Text testID="signed-out-flag">{String(useSignedOut())}</Text>;
}

beforeEach(async () => {
  // The session is module state: every test starts as Ana.
  jest.useRealTimers();
});

afterEach(async () => {
  await act(async () => setDemoUser("ana"));
});

describe("Folders", () => {
  it("the user's folders by position, role icons, the Inbox's unread badge; a tap opens one", async () => {
    const s = mailServer();
    const opened: string[] = [];
    await renderApp(<Folders onOpen={(f) => opened.push(String(f.role))} />, s);
    await screen.findByTestId("mail-folder-inbox");
    const order = ["inbox", "sent", "archive", "newsletters", "custom"];
    for (const role of order) expect(screen.getByTestId(`mail-folder-${role}`)).toBeOnTheScreen();
    // Ana's own folder, not Marko's.
    expect(screen.getByText("Projects")).toBeOnTheScreen();
    expect(screen.queryByText("Travel")).toBeNull();
    const inbox = screen.getByTestId("mail-folder-inbox");
    const unread = messagesIn(s, folderOf(s, "ana", "inbox")).filter((m) => !m.seen).length;
    expect(within(inbox).getByTestId("mail-folder-unread").props.children).toBe(unread);
    // `position` order is the request's sort.
    const req = callsOf(s, "list").find((c) => c.body.collection === "mail_folders");
    expect(req?.body.sort).toEqual([{ field: "position", dir: "asc" }]);
    await fireEvent.press(screen.getByTestId("mail-folder-archive"));
    expect(opened).toEqual(["archive"]);
  });

  it("Nobody: the mailbox is signed out (onUnauthenticated), the other collections still answer", async () => {
    const s = mailServer();
    const { queryClient } = await renderApp(
      <>
        <SignedOut />
        <Folders onOpen={() => {}} />
        <UdcDataView collection="companies" />
      </>,
      s,
    );
    await screen.findByTestId("mail-folder-inbox");
    await act(async () => setDemoUser("none"));
    await act(async () => void queryClient.resetQueries());
    expect(await screen.findByTestId("signed-out")).toBeOnTheScreen();
    const refused = callsOf(s, "list").filter(
      (c) => c.user === null && c.body.collection === "mail_folders",
    );
    expect(refused.length).toBeGreaterThan(0);
    // The companies answer without a user.
    await waitFor(() => expect(screen.getAllByTestId("card-title").length).toBeGreaterThan(0));
    expect(screen.getByText("company 1")).toBeOnTheScreen();
    // What the query client's onUnauthenticated calls lights Settings' hint; a user clears it.
    await act(async () => markSignedOut());
    expect(screen.getByTestId("signed-out-flag").props.children).toBe("true");
    await act(async () => setDemoUser("ana"));
    expect(screen.getByTestId("signed-out-flag").props.children).toBe("false");
  });
});

describe("Messages: the embedded view", () => {
  it("opens on the Inbox newest first; another folder filters the list; Unread only ANDs in", async () => {
    const s = mailServer();
    const { rerenderApp } = await renderApp(<MessagesHost />, s);
    await screen.findAllByTestId("card");
    expect(titles()[0]).toBe("Welcome to the jsudc mailbox, Ana");
    const inbox = folderOf(s, "ana", "inbox");
    const first = lists(s)[0];
    expect(first?.filter).toEqual({ field: "folder_id", op: "eq", value: inbox.__meta.id });
    // Newest first is the view's default_sort, on the very first request.
    expect(first?.sort).toEqual([{ field: "received_at", dir: "desc" }]);
    // Embedded: no title, no tabs.
    expect(screen.queryByTestId("data-view-title")).toBeNull();
    expect(screen.queryByTestId("renderer-tabs")).toBeNull();

    const archive = folderOf(s, "ana", "archive");
    await rerenderApp(<MessagesHost folderId={archive.__meta.id} />);
    await waitFor(() => expect(titles()[0]).toBe("Archive message 1"));
    for (const t of titles()) expect(t).toMatch(/^Archive/);

    await fireEvent.press(screen.getByTestId("mail-unread-only"));
    await waitFor(() =>
      expect(lists(s).at(-1)?.filter).toEqual({
        and: [
          { field: "folder_id", op: "eq", value: archive.__meta.id },
          { field: "seen", op: "eq", value: false },
        ],
      }),
    );
    await waitFor(() => expect(screen.queryAllByTestId("read-dot")).toHaveLength(0));
    expect(screen.getAllByTestId("unread-dot").length).toBeGreaterThan(1);
  });

  it("a tap opens the message (onRowActivate)", async () => {
    const s = mailServer();
    const opened: string[] = [];
    await renderApp(<MessagesHost onOpen={(r) => opened.push(r.__meta.id)} />, s);
    await screen.findAllByTestId("card");
    await fireEvent.press(cards()[1] as never);
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatch(/^ana-m/);
  });

  it("the other user's rows are not there; switching to Marko changes them", async () => {
    const s = mailServer();
    await renderApp(<MessagesHost key="ana" />, s);
    await screen.findAllByTestId("card");
    expect(titles()).toContain("Welcome to the jsudc mailbox, Ana");
    expect(titles()).not.toContain("Welcome to the jsudc mailbox, Marko");
    const { queryClient } = await renderApp(<MessagesHost key="marko" />, s);
    await act(async () => setDemoUser("marko"));
    await act(async () => void queryClient.resetQueries());
    await waitFor(() => expect(titles()[0]).toBe("Welcome to the jsudc mailbox, Marko"));
    expect(titles()).not.toContain("Welcome to the jsudc mailbox, Ana");
  });

  it("Select: three selected messages leave the Inbox in one host action, by ids; a toast counts them", async () => {
    const s = mailServer();
    await renderApp(<MessagesHost />, s);
    await screen.findAllByTestId("card");
    // Without "Select" a long-press selects nothing: it opens the row's menu, closed again (as
    // mailbox-050.yaml does) before "Select". Left open, its sheet draws the toast below over
    // itself (TCKE6XNXJN) as well as the app does under it: two "Archived: 3".
    await fireEvent(cards()[0] as never, "longPress");
    expect(screen.queryByTestId("selection-header")).toBeNull();
    await fireEvent.press(screen.getByTestId("sheet-handle"));
    await waitFor(() => expect(screen.queryByTestId("row-menu")).toBeNull());
    await fireEvent.press(screen.getByTestId("mail-select-mode"));
    const ids = s.world.messages
      .filter((m) => m.folder_id === folderOf(s, "ana", "inbox").__meta.id)
      .slice(1, 4)
      .map((m) => m.__meta.id);
    await fireEvent(cards()[1] as never, "longPress");
    await fireEvent.press(cards()[2] as never);
    await fireEvent.press(cards()[3] as never);
    expect(String(screen.getByTestId("bulk-count").props.children)).toBe("3 selected");
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-archive"));
    });
    await waitFor(() => expect(callsOf(s, "mail.move_to_folder")).toHaveLength(1));
    const move = callsOf(s, "mail.move_to_folder")[0]?.body;
    expect(move?.ids).toEqual(ids);
    expect(move?.folder_id).toBe(folderOf(s, "ana", "archive").__meta.id);
    expect(await screen.findByText("Archived: 3")).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId("selection-header")).toBeNull());
    for (const id of ids) {
      expect(s.world.messages.find((m) => m.__meta.id === id)?.folder_name).toBe("Archive");
    }
    await waitFor(() => expect(titles()).not.toContain("Inbox message 2"));
  });

  it("select all that match in a folder without a total: no number; archive goes by filter", async () => {
    const s = mailServer();
    // More than a page: "all that match" is more than what is loaded.
    const custom = folderOf(s, "ana", "newsletters");
    await renderApp(<MessagesHost folderId={custom.__meta.id} />, s);
    await screen.findAllByTestId("card");
    await fireEvent.press(screen.getByTestId("mail-select-mode"));
    await fireEvent(cards()[0] as never, "longPress");
    const all = screen.getByTestId("select-all-matching");
    expect(within(all).queryByText(/\d/)).toBeNull();
    await fireEvent.press(all);
    expect(String(screen.getByTestId("bulk-count").props.children)).not.toMatch(/\d/);
    await act(async () => {
      fireEvent.press(screen.getByTestId("bulk-action-archive"));
    });
    await waitFor(() => expect(callsOf(s, "mail.move_to_folder")).toHaveLength(1));
    const move = callsOf(s, "mail.move_to_folder")[0]?.body;
    expect(move?.ids).toBeUndefined();
    expect(JSON.stringify(move?.filter)).toContain(custom.__meta.id);
    expect(move?.except_ids).toBeUndefined();
    expect(await screen.findByText("Archived: 300")).toBeOnTheScreen();
  });

  it("incoming mail appears by itself in the owner's list, never in the other user's", async () => {
    const s = mailServer();
    await renderApp(<MessagesHost />, s);
    await screen.findAllByTestId("card");
    await waitFor(() => expect(s.streams.size).toBeGreaterThan(0));
    // Marko gets mail (another client): Ana's list does not change.
    const before = lists(s).length;
    await act(async () => {
      await s.fetch("http://udc.test/udc/mail.simulate_incoming", {
        method: "POST",
        headers: { "x-demo-user": "marko" },
        body: "{}",
      });
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(lists(s).length).toBe(before);
    // Ana gets mail from the toolbar: at the top, unread, without a reload of the screen.
    await act(async () => {
      fireEvent.press(screen.getByTestId("mail-simulate-incoming"));
    });
    await waitFor(() => expect(titles()[0]).toBe("Incoming message 2"));
    expect(screen.getByText("A new message arrived: Incoming message 2")).toBeOnTheScreen();
    expect(within(cards()[0] as never).getByTestId("unread-dot")).toBeOnTheScreen();
  });

  it("the search box is answered by the source: `search`, no sort, best match first", async () => {
    const s = mailServer();
    await renderApp(<MessagesHost />, s);
    await screen.findAllByTestId("card");
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("search-input"), "invoices");
    });
    await waitFor(() => expect(lists(s).some((b) => b.search === "invoices")).toBe(true));
    const req = lists(s).find((b) => b.search === "invoices");
    expect(JSON.stringify(req?.filter ?? {})).not.toContain("contains");
    expect(req?.sort ?? []).toEqual([]);
    await waitFor(() => expect(titles()[0]).toBe("Your invoices for October"));
    expect(titles()).toHaveLength(2);
  });

  it("the long folder scrolls to its end, a page at a time; the count says when all are in", async () => {
    const s = mailServer(mailWorld({ newsletters: 300 }));
    await renderApp(<MessagesHost folderId={folderOf(s, "ana", "newsletters").__meta.id} />, s);
    await screen.findAllByTestId("card");
    expect(titles()[0]).toBe("Weekly digest #300");
    expect(screen.getByTestId("row-count").props.children).toBe("Showing 50+");
    for (let page = 2; page <= 6; page++) {
      await act(async () => {
        screen.getByTestId("cards-scroll").props.onEndReached();
      });
      await waitFor(() =>
        expect(screen.getByTestId("row-count").props.children).toBe(
          page < 6 ? `Showing ${page * 50}+` : "Showing 300",
        ),
      );
    }
    const pages = lists(s).filter((b) => (b.filter as { value?: string })?.value);
    expect(pages.length).toBeGreaterThanOrEqual(6);
  });

  it("the count shows in a full folder (50+) and in a short one (no +)", async () => {
    const s = mailServer();
    const { rerenderApp } = await renderApp(
      <MessagesHost folderId={folderOf(s, "ana", "archive").__meta.id} />,
      s,
    );
    await screen.findAllByTestId("card");
    await waitFor(() => expect(screen.getByTestId("row-count").props.children).toBe("Showing 50+"));
    await rerenderApp(<MessagesHost folderId={folderOf(s, "ana", "custom").__meta.id} />);
    await waitFor(() => expect(screen.getByTestId("row-count").props.children).toBe("Showing 7"));
  });
});

describe("Message", () => {
  it("opening an unread message marks it seen with expected_version; the server keeps it; the trail shows it", async () => {
    const s = mailServer();
    const unread = s.world.messages.find(
      (m) => m.owner === "ana" && m.seen === false && m.folder_name === "Inbox",
    ) as Row;
    await renderApp(<Message id={unread.__meta.id} user="ana" />, s);
    expect(await screen.findByTestId("mail-subject")).toHaveTextContent(String(unread.subject));
    expect(screen.getByTestId("mail-sender")).toHaveTextContent(String(unread.sender_name));
    expect(screen.getByTestId("mail-folder-name")).toHaveTextContent("Inbox");
    // The instant in the chosen zone, as the web's pane writes it (en-GB, medium date, short time).
    expect(screen.getByTestId("mail-received")).toHaveTextContent(
      /^\d{1,2} [A-Z][a-z]{2} 2026, \d\d:\d\d$/,
    );
    expect(formatInstant("2026-10-27T09:00:00Z", "Europe/Belgrade")).toBe("27 Oct 2026, 10:00");
    await waitFor(() => expect(callsOf(s, "mutate")).toHaveLength(1));
    const mutate = callsOf(s, "mutate")[0]?.body;
    expect(mutate).toMatchObject({
      op: "update",
      id: unread.__meta.id,
      row: { seen: true },
      expected_version: 1,
    });
    expect(s.world.messages.find((m) => m.__meta.id === unread.__meta.id)?.seen).toBe(true);
    expect(await screen.findByTestId("mail-audit-row-update")).toHaveTextContent(
      /update \{"seen":true\}$/,
    );
    // Mark as unread: back, a second audit row, and it is not marked seen again.
    await act(async () => {
      fireEvent.press(await screen.findByTestId("mail-mark-unread"));
    });
    await waitFor(() => expect(screen.getAllByTestId("mail-audit-row-update")).toHaveLength(2));
    expect(await screen.findByTestId("mail-mark-read")).toBeOnTheScreen();
    expect(callsOf(s, "mutate")).toHaveLength(2);
    expect(s.world.messages.find((m) => m.__meta.id === unread.__meta.id)?.seen).toBe(false);
  });

  it("Move to…: the typed host action from the message, every folder but its own", async () => {
    const s = mailServer();
    const msg = s.world.messages.find(
      (m) => m.owner === "ana" && m.folder_name === "Inbox" && m.seen,
    ) as Row;
    await renderApp(<Message id={msg.__meta.id} user="ana" />, s);
    await screen.findByTestId("mail-subject");
    await fireEvent.press(screen.getByTestId("mail-move"));
    expect(screen.queryByTestId("mail-move-to-inbox")).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByTestId("mail-move-to-custom"));
    });
    await waitFor(() => expect(callsOf(s, "mail.move_to_folder")).toHaveLength(1));
    expect(callsOf(s, "mail.move_to_folder")[0]?.body).toEqual({
      folder_id: folderOf(s, "ana", "custom").__meta.id,
      ids: [msg.__meta.id],
    });
    await waitFor(() =>
      expect(screen.getByTestId("mail-folder-name")).toHaveTextContent("Projects"),
    );
  });

  it("another user's message is not found, as an id that does not exist; no id is none open", async () => {
    const s = mailServer();
    const markos = s.world.messages.find((m) => m.owner === "marko") as Row;
    await renderApp(<Message id={markos.__meta.id} user="ana" />, s);
    expect(await screen.findByTestId("mail-not-found")).toBeOnTheScreen();
    await renderApp(<Message id={null} user="ana" />, s);
    expect(screen.getByTestId("mail-none-open")).toBeOnTheScreen();
  });
});
