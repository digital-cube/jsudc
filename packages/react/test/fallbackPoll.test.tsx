// `changes.fallbackPollMs` (React Native ticket 1, spec §6.1.9): while the change feed is not
// live, the lists of a collection with `capabilities.changes` refetch on that timer. Off by
// default. The case it is for: a `fetch` that cannot stream a body, so the feed never opens.
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import type { UdcChangeFeedOptions } from "../src/udc/changeFeed";
import { useUdcChanges } from "../src/udc/changes";
import { listPollInterval, useUdcCollection } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { fakeChanges } from "./fakeStream";
import { type Call, listOf, mockUdcFetch, row } from "./fetchMock";

const ROWS = [row("m1", 1, { subject: "Alpha" }), row("m2", 1, { subject: "Bravo" })];
const FAST: UdcChangeFeedOptions = { debounceMs: 20, batchMs: 5 };

const sleep = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
const lists = (calls: Call[]) => calls.filter((c) => c.action === "list").length;

/** A list through the public hook; `changes` is the collection's capability. */
function Pane({ changes = true, refresh }: { changes?: boolean; refresh?: number }) {
  const list = useUdcCollection({
    collection: "messages",
    mode: "pages",
    pageLimit: 10,
    capabilities: { changes },
    refetchInterval: refresh,
  });
  const feed = useUdcChanges("messages", undefined, { capabilities: { changes } });
  return (
    <div data-testid="pane" data-status={feed.status} data-poll={String(feed.fallbackPollMs)}>
      {list.rows.length}
    </div>
  );
}

function mount(ui: ReactNode, changes: UdcChangeFeedOptions, opts: { stream?: boolean } = {}) {
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(ROWS) }) });
  // Without `stream`: a fetch whose responses have no readable body for the change feed, as
  // React Native's own fetch. The client then never opens the stream and keeps retrying.
  const fetch: typeof globalThis.fetch = async (input, init) =>
    String(input).includes("/udc/changes")
      ? new Response(null, { status: 200 })
      : mock.fetch(input, init);
  const client = new UdcClient({ httpUrl: "http://api", fetch });
  const fake = opts.stream ? fakeChanges(client) : null;
  const qc = createUdcQueryClient();
  render(
    <UdcProvider client={client} changes={changes}>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </UdcProvider>,
  );
  return { calls: mock.calls, fake };
}

const pane = () => screen.getByTestId("pane");

describe("listPollInterval", () => {
  it("is the view's own timer while live, else the shorter of it and the fallback", () => {
    // Live: the fallback is off, the view's refresh_interval_ms stays (a source whose upstream
    // never pushes, as an http_api one, is still polled; TCKDF362WN, answer A).
    expect(listPollInterval({ live: true, fallbackPollMs: false }, 500)).toBe(500);
    expect(listPollInterval({ live: true, fallbackPollMs: false }, undefined)).toBe(false);
    expect(listPollInterval({ live: true, fallbackPollMs: 200 }, 500)).toBe(500);
    expect(listPollInterval({ live: false, fallbackPollMs: false }, 500)).toBe(500);
    expect(listPollInterval({ live: false, fallbackPollMs: 200 }, undefined)).toBe(200);
    expect(listPollInterval({ live: false, fallbackPollMs: 200 }, 500)).toBe(200);
    expect(listPollInterval({ live: false, fallbackPollMs: 900 }, 500)).toBe(500);
    expect(listPollInterval({ live: false, fallbackPollMs: false }, undefined)).toBe(false);
  });
});

describe("changes.fallbackPollMs", () => {
  it("with a fetch that cannot stream, the list polls on the fallback timer", async () => {
    const { calls } = mount(<Pane />, {
      ...FAST,
      minDelayMs: 50,
      maxDelayMs: 100,
      fallbackPollMs: 40,
    });
    await screen.findByText("2");
    expect(pane().getAttribute("data-poll")).toBe("40");
    await waitFor(() => expect(lists(calls)).toBeGreaterThanOrEqual(4), { timeout: 2000 });
    // The first attempt failed and is retried: reconnecting, not connecting (React Native 7/19).
    expect(pane().getAttribute("data-status")).toBe("reconnecting");
  });

  it("is off by default: without it, nothing polls while the feed is not live", async () => {
    const { calls } = mount(<Pane />, { ...FAST, minDelayMs: 50, maxDelayMs: 100 });
    await screen.findByText("2");
    expect(pane().getAttribute("data-poll")).toBe("false");
    const first = lists(calls);
    await sleep(300);
    expect(lists(calls)).toBe(first);
  });

  it("stops while the stream is live and resumes when it drops", async () => {
    const { calls, fake } = mount(<Pane />, { ...FAST, fallbackPollMs: 40 }, { stream: true });
    await screen.findByText("2");
    await waitFor(() => expect(lists(calls)).toBeGreaterThanOrEqual(3), { timeout: 2000 });

    await waitFor(() => expect(fake?.open).toHaveLength(1));
    fake?.last.open();
    expect(pane().getAttribute("data-status")).toBe("live");
    expect(pane().getAttribute("data-poll")).toBe("false");
    await sleep(100);
    const live = lists(calls);
    await sleep(300);
    expect(lists(calls)).toBe(live);

    fake?.last.fail();
    expect(pane().getAttribute("data-status")).toBe("reconnecting");
    await waitFor(() => expect(lists(calls)).toBeGreaterThanOrEqual(live + 2), { timeout: 2000 });
  });

  it("while live, a view with its own refresh interval keeps polling on it", async () => {
    const { calls, fake } = mount(
      <Pane refresh={60} />,
      { ...FAST, fallbackPollMs: 40 },
      { stream: true },
    );
    await screen.findByText("2");
    await waitFor(() => expect(fake?.open).toHaveLength(1));
    fake?.last.open();
    expect(pane().getAttribute("data-status")).toBe("live");
    await sleep(100);
    const live = lists(calls);
    await waitFor(() => expect(lists(calls)).toBeGreaterThanOrEqual(live + 3), { timeout: 2000 });
  });

  it("a collection without capabilities.changes is not subscribed and does not poll on it", async () => {
    const { calls } = mount(<Pane changes={false} />, { ...FAST, fallbackPollMs: 40 });
    await screen.findByText("2");
    expect(pane().getAttribute("data-status")).toBe("off");
    expect(pane().getAttribute("data-poll")).toBe("false");
    const first = lists(calls);
    await sleep(300);
    expect(lists(calls)).toBe(first);
  });

  it("the view's own refresh_interval_ms still polls when it is shorter", async () => {
    const { calls } = mount(<Pane refresh={40} />, {
      ...FAST,
      minDelayMs: 50,
      maxDelayMs: 100,
      fallbackPollMs: 60_000,
    });
    await screen.findByText("2");
    await waitFor(() => expect(lists(calls)).toBeGreaterThanOrEqual(4), { timeout: 2000 });
  });
});
