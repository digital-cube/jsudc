// Live updates, freshness and time zones (spec 2026-11-30 §5.5, §7.2, §8.1): the live dot follows
// the change feed (live, reconnecting, offline); a change from another client appears without a
// reload over a stream, and, with a `fetch` that cannot stream, within the fallback poll; the
// feed reopens for another identity; the freshness pill says how old a fetched copy is, marks a
// stale one and tells its source on a tap; every date and time is drawn in the chosen zone,
// kept in the storage.
import type { Row } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import {
  BROWSER_TZ,
  TZ_STORAGE_KEY,
  UdcChangeFeedContext,
  useTimezone,
} from "@jsudc/react/headless";
import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { useContext } from "react";
import { Pressable, Text } from "react-native";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import { NATIVE_FALLBACK_POLL_MS, UdcProvider } from "../../src/provider/UdcProvider";
import { BOTH, describeOf, fakeServer, renderServer } from "./backend";
import { memoryStorage } from "./harness";

function tasks(): Row[] {
  return ["Fix the bathroom tap", "Book the dentist", "Water the plants"].map((title, i) => ({
    __meta: { id: `k${i + 1}`, version: 1 },
    id: `k${i + 1}`,
    title,
    due: "2026-10-27T10:00:00Z",
  }));
}

function tasksCollection(rows = tasks(), live = true) {
  return {
    tasks: {
      rows,
      describe: describeOf(
        "tasks",
        { id: { type: "string" }, title: { type: "string" }, due: { type: "datetime" } },
        {
          columns: [
            { field: "title", width: 200 },
            { field: "due", width: 200 },
          ],
        },
        { live },
      ),
    },
  };
}

let probed = -1;
/** Reads the provider's change feed's fallback poll. */
function Probe() {
  probed = useContext(UdcChangeFeedContext)?.fallbackPollMs ?? -1;
  return null;
}

/** The zone in effect, and two buttons that pick another. */
function ZoneSwitch() {
  const tz = useTimezone();
  return (
    <>
      <Text testID="zone">{tz.timeZone}</Text>
      <Pressable testID="to-utc" onPress={() => tz.setTimeZone("UTC")} />
      <Pressable testID="to-device" onPress={() => tz.setTimeZone(BROWSER_TZ)} />
    </>
  );
}

const status = () => screen.getByTestId("feed-status").props.accessibilityValue?.text as string;

describe("the live dot and the change feed", () => {
  it("is live over a stream, and a write from another client appears without a reload", async () => {
    const data = tasksCollection();
    const server = fakeServer(data, { changes: "stream" });
    await renderServer(<UdcDataView collection="tasks" />, server, { changes: true });
    await screen.findByText("Fix the bathroom tap");
    await waitFor(() => expect(status()).toBe("live"));
    expect(screen.getByTestId("feed-status-live").props.children).toBe("live");
    const lists = () => server.calls.filter((c) => c.action === "list").length;
    const before = lists();
    // Another client renames the task; the server announces it.
    (data.tasks.rows[0] as Row).title = "Renamed by another client";
    await act(async () => server.emit("tasks"));
    await screen.findByText("Renamed by another client", {}, { timeout: 3000 });
    expect(lists()).toBe(before + 1);
    // A tap says what the dot means.
    await fireEvent.press(screen.getByTestId("feed-status"));
    expect(
      await screen.findByText("Rows refresh as soon as they change on the server"),
    ).toBeTruthy();
  });

  it("with a fetch that cannot stream: reconnecting, and the change appears on the fallback poll", async () => {
    const data = tasksCollection();
    const server = fakeServer(data, { changes: "no-stream" });
    await renderServer(<UdcDataView collection="tasks" />, server, {
      changes: { fallbackPollMs: 400, minDelayMs: 60_000, maxDelayMs: 60_000 },
    });
    await screen.findByText("Fix the bathroom tap");
    await waitFor(() => expect(status()).toBe("reconnecting"));
    expect(screen.getByTestId("feed-status-reconnecting").props.children).toBe("reconnecting");
    (data.tasks.rows[1] as Row).title = "Changed while not streaming";
    // No event comes: the poll finds it within the interval.
    await screen.findByText("Changed while not streaming", {}, { timeout: 2000 });
  });

  it("polls every 15 s by default on native", async () => {
    await renderServer(<Probe />, fakeServer(tasksCollection()), { changes: true });
    expect(NATIVE_FALLBACK_POLL_MS).toBe(15_000);
    expect(probed).toBe(15_000);
  });

  it("says offline when the server refuses the stream, and draws nothing without a feed", async () => {
    await renderServer(
      <UdcDataView collection="tasks" />,
      fakeServer(tasksCollection(), { changes: "refused" }),
      { changes: true },
    );
    await screen.findByText("Fix the bathroom tap");
    await waitFor(() => expect(status()).toBe("down"));
    expect(screen.getByTestId("feed-status-down").props.children).toBe("offline");

    await renderServer(<UdcDataView collection="tasks" />, fakeServer(tasksCollection()));
    await screen.findByText("Fix the bathroom tap");
    expect(screen.queryByTestId("feed-status")).toBeNull();
    // liveIndicator={false} hides it with a feed.
    await renderServer(
      <UdcDataView collection="tasks" liveIndicator={false} />,
      fakeServer(tasksCollection(), { changes: "stream" }),
      { changes: true },
    );
    await screen.findByText("Fix the bathroom tap");
    expect(screen.queryByTestId("feed-status")).toBeNull();
  });

  it("reopens the stream for another identity", async () => {
    const server = fakeServer(tasksCollection(), { changes: "stream" });
    const client = new UdcClient({ httpUrl: "http://udc.test", fetch: server.fetch });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
    });
    const storage = memoryStorage();
    const ui = (identity: string) => (
      <UdcProvider
        client={client}
        queryClient={queryClient}
        storage={storage}
        renderers={BOTH}
        changes={{ identity }}
      >
        <UdcDataView collection="tasks" />
      </UdcProvider>
    );
    const r = await render(ui("ana"));
    await waitFor(() => expect(status()).toBe("live"));
    const opened = () => server.calls.filter((c) => c.action === "changes").length;
    const before = opened();
    await r.rerender(ui("ana"));
    expect(opened()).toBe(before);
    await r.rerender(ui("marko"));
    await waitFor(() => expect(opened()).toBe(before + 1));
    await waitFor(() => expect(status()).toBe("live"));
  });
});

describe("the freshness pill", () => {
  it("says how old a fetched copy is, marks it stale, and tells its source on a tap", async () => {
    const data = {
      flights: {
        rows: tasks(),
        listExtra: { fetched_at: new Date(Date.now() - 125_000).toISOString(), stale: true },
        describe: describeOf(
          "flights",
          { id: { type: "string" }, title: { type: "string" } },
          { columns: [{ field: "title" }] },
          { source: { auth: "anonymous", cache_ttl_ms: 1000 } },
        ),
      },
    };
    await renderServer(<UdcDataView collection="flights" />, fakeServer(data));
    const ago = await screen.findByTestId("updated-ago");
    expect(ago.props.accessibilityLabel).toMatch(/^updated 2 min\.? ago$/);
    expect(screen.getByTestId("stale-pill").props.accessibilityLabel).toBe("stale");
    await fireEvent.press(ago);
    const sheet = await screen.findByTestId("freshness-detail");
    expect(within(sheet).getByTestId("freshness-auth").props.children).toBe(
      "Upstream access: anonymous",
    );
    expect(within(sheet).getByTestId("freshness-cache").props.children).toBe(
      "Server cache: 1 sec (the source is asked at most that often)",
    );
    expect(within(sheet).getByTestId("freshness-stale")).toBeTruthy();
  });

  it("draws nothing for a live source", async () => {
    await renderServer(<UdcDataView collection="tasks" />, fakeServer(tasksCollection()));
    await screen.findByText("Fix the bathroom tap");
    expect(screen.queryByTestId("updated-ago")).toBeNull();
    expect(screen.queryByTestId("stale-pill")).toBeNull();
  });
});

describe("time zones", () => {
  it("draws every time in the stored zone, and a pick moves them and is kept", async () => {
    const storage = memoryStorage({ [TZ_STORAGE_KEY]: "Asia/Tokyo" });
    await renderServer(
      <>
        <ZoneSwitch />
        <UdcDataView collection="tasks" />
      </>,
      fakeServer(tasksCollection()),
      { storage },
    );
    await screen.findByText("Fix the bathroom tap");
    expect(screen.getByTestId("zone").props.children).toBe("Asia/Tokyo");
    // 10:00 UTC is 19:00 in Tokyo.
    expect(screen.getAllByText(/Oct 27, 2026,? 7:00\s?PM/).length).toBe(3);
    await fireEvent.press(screen.getByTestId("to-utc"));
    expect(await screen.findAllByText(/Oct 27, 2026,? 10:00\s?AM/)).toHaveLength(3);
    expect(storage.get(TZ_STORAGE_KEY)).toBe("UTC");
    await fireEvent.press(screen.getByTestId("to-device"));
    expect(storage.get(TZ_STORAGE_KEY)).toBe(BROWSER_TZ);
  });
});
