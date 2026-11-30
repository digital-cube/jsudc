// React Native 2/19: the action executor from the headless entry, with `confirm` and `notify`
// injected as a native host would (no kit, no dialog, no toast).
import type { ActionDef, Row } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  type ActionConfirmRequest,
  type ActionNotice,
  type BulkActionHandlers,
  type RowSelection,
  rowActionHasIconBy,
  useActionExecutor,
  useRowActions,
} from "../src/headless";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { type Call, listOf, mockUdcFetch, row } from "./fetchMock";

type Reply = { ok: unknown } | { err: unknown };

const ROWS = [row("a", 1, { read: false }), row("b", 1, { read: false }), row("c", 1, {})];

const t = (_s: string, term: string, vars?: Record<string, string | number>) =>
  vars
    ? `${term}(${Object.entries(vars)
        .map(([k, v]) => `${k}=${v}`)
        .join(",")})`
    : term;
const tMaybe = () => null;

function setup(
  handlers: Record<string, (b: Record<string, unknown>) => Reply> = {},
  answer = true,
) {
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(ROWS) }), ...handlers });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <UdcProvider client={client}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </UdcProvider>
  );
  const asked: ActionConfirmRequest[] = [];
  const notices: ActionNotice[] = [];
  const confirm = vi.fn(async (r: ActionConfirmRequest) => {
    asked.push(r);
    return answer;
  });
  const notify = vi.fn((n: ActionNotice) => {
    notices.push(n);
  });
  const base = {
    collection: "messages",
    section: "TBL_MESSAGES",
    t,
    tMaybe,
    intlLocale: "en-US",
    confirm,
    notify,
  };
  return { wrapper, calls: mock.calls as Call[], asked, notices, confirm, notify, base };
}

function selectionOf(over: Partial<RowSelection>): RowSelection {
  return {
    mode: "ids",
    ids: [],
    exceptIds: [],
    count: 0,
    isEmpty: true,
    rows: [],
    pageState: "none",
    isSelected: () => false,
    toggle: vi.fn(),
    setPage: vi.fn(),
    selectAllMatching: vi.fn(),
    setIds: vi.fn(),
    clear: vi.fn(),
    ...over,
  } as RowSelection;
}

describe("useActionExecutor: bulk", () => {
  it("asks before a confirmed delete, then sends mutate_many by ids and reports", async () => {
    const s = setup({ mutate_many: () => ({ ok: { updated: 2, failed: [] } }) });
    const { result } = renderHook(() => useActionExecutor(s.base), { wrapper: s.wrapper });
    const sel = selectionOf({ ids: ["a", "b"], count: 2, rows: ROWS.slice(0, 2) });
    const del: ActionDef = { kind: "delete", confirm: true };
    await act(() => result.current.runBulk(del, sel, undefined));
    expect(s.asked).toEqual([
      expect.objectContaining({
        scope: "bulk",
        destructive: true,
        title: "BULK_CONFIRM_DELETE_COUNT(count=2)",
        body: "BULK_CONFIRM_DELETE_BODY",
        confirmLabel: "BULK_DELETE",
        cancelLabel: "CANCEL",
      }),
    ]);
    const sent = s.calls.filter((c) => c.action === "mutate_many");
    expect(sent.map((c) => c.body)).toEqual([
      expect.objectContaining({ collection: "messages", op: "delete", ids: ["a", "b"] }),
    ]);
    expect(s.notices).toEqual([{ variant: "success", title: "BULK_DELETED_COUNT(count=2)" }]);
    expect(sel.clear).toHaveBeenCalled();
    expect(result.current.running).toBeNull();
  });

  it("does nothing when the confirmation is declined", async () => {
    const s = setup({}, false);
    const { result } = renderHook(() => useActionExecutor(s.base), { wrapper: s.wrapper });
    const sel = selectionOf({ ids: ["a"], count: 1 });
    await act(() => result.current.runBulk({ kind: "delete", confirm: true }, sel, undefined));
    expect(s.confirm).toHaveBeenCalledTimes(1);
    expect(s.calls.filter((c) => c.action !== "list")).toEqual([]);
    expect(s.notices).toEqual([]);
  });

  it("a `set` on all that match: by filter with except_ids; failed rows reported as a warning", async () => {
    const s = setup({
      mutate_many: () => ({ ok: { updated: 4, failed: [{ id: "z", code: "conflict" }] } }),
    });
    const { result } = renderHook(() => useActionExecutor(s.base), { wrapper: s.wrapper });
    const sel = selectionOf({ mode: "matching", exceptIds: ["c"], count: null });
    const filter = { field: "read", op: "eq", value: false } as const;
    await act(() =>
      result.current.runBulk({ kind: "mark_read", set: { read: true } }, sel, filter),
    );
    expect(s.confirm).not.toHaveBeenCalled();
    const body = s.calls.find((c) => c.action === "mutate_many")?.body;
    expect(body).toMatchObject({
      op: "update",
      row: { read: true },
      filter,
      except_ids: ["c"],
    });
    expect(s.notices).toEqual([
      {
        variant: "warning",
        title: "BULK_FAILED_COUNT(count=1)",
        description: "BULK_DONE_COUNT(action=Mark read,count=4)",
      },
    ]);
    expect(sel.clear).toHaveBeenCalled();
  });

  it("a host handler runs without a confirmation and gets the target", async () => {
    const archive = vi.fn();
    const handlers: BulkActionHandlers = { archive };
    const s = setup();
    const { result } = renderHook(() => useActionExecutor({ ...s.base, handlers }), {
      wrapper: s.wrapper,
    });
    const sel = selectionOf({ ids: ["a"], count: 1, rows: [ROWS[0] as Row] });
    await act(() => result.current.runBulk({ kind: "archive", confirm: true }, sel, undefined));
    expect(s.confirm).not.toHaveBeenCalled();
    expect(archive).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "archive", collection: "messages", ids: ["a"] }),
    );
  });

  it("an error is a notice, the server's unsupported op names the action", async () => {
    const s = setup({
      mutate_many: () => ({ err: { code: "unsupported_op", message: "no mutate_many" } }),
    });
    const { result } = renderHook(() => useActionExecutor(s.base), { wrapper: s.wrapper });
    const sel = selectionOf({ ids: ["a"], count: 1 });
    await act(() => result.current.runBulk({ kind: "delete" }, sel, undefined));
    expect(s.notices).toEqual([
      {
        variant: "danger",
        title: "BULK_UNSUPPORTED(action=BULK_DELETE)",
        description: "no mutate_many",
      },
    ]);
  });
});

describe("useActionExecutor: one row", () => {
  it("a confirmed row delete asks in row words, mutates the row and leaves the selection", async () => {
    const s = setup({ mutate: () => ({ ok: { row: ROWS[0] } }) });
    const { result } = renderHook(() => useActionExecutor(s.base), { wrapper: s.wrapper });
    const sel = selectionOf({ ids: ["a", "b"], count: 2 });
    await act(() => result.current.runRow({ kind: "delete", confirm: true }, ROWS[0] as Row, sel));
    expect(s.asked[0]).toMatchObject({ scope: "row", title: "ROW_CONFIRM_DELETE" });
    expect(s.calls.find((c) => c.action === "mutate")?.body).toMatchObject({
      op: "delete",
      id: "a",
    });
    expect(sel.setIds).toHaveBeenCalledWith(["b"]);
  });

  it("with mutate_many, a row the answer names as failed is a danger notice", async () => {
    const s = setup({
      mutate_many: () => ({
        ok: { updated: 0, failed: [{ id: "a", code: "x", message: "locked" }] },
      }),
    });
    const { result } = renderHook(
      () => useActionExecutor({ ...s.base, capabilities: { mutate_many: true } }),
      { wrapper: s.wrapper },
    );
    await act(() => result.current.runRow({ kind: "flag", set: { flag: 1 } }, ROWS[1] as Row));
    expect(s.calls.find((c) => c.action === "mutate_many")?.body).toMatchObject({
      op: "update",
      ids: ["b"],
      row: { flag: 1 },
    });
    expect(s.notices).toEqual([
      { variant: "danger", title: "BULK_FAILED(action=Flag)", description: "locked" },
    ]);
  });
});

describe("useRowActions", () => {
  it("is undefined without defs; otherwise eligible, split by `hasIcon(name)`, labelled", () => {
    const s = setup();
    const none = renderHook(
      () =>
        useRowActions({
          ...s.base,
          defs: [],
          display: "hover",
          capabilities: undefined,
          hasIcon: () => true,
        }),
      { wrapper: s.wrapper },
    );
    expect(none.result.current).toBeUndefined();
    const defs: ActionDef[] = [
      { kind: "star", icon: "lucide:star" },
      { kind: "odd", icon: "lucide:nope" },
      { kind: "delete" },
      { kind: "plain" },
    ];
    const hasIcon = (name: string) => name === "lucide:star";
    const { result } = renderHook(
      () => useRowActions({ ...s.base, defs, display: "hover", capabilities: undefined, hasIcon }),
      { wrapper: s.wrapper },
    );
    const ra = result.current;
    expect(ra?.display).toBe("hover");
    const split = ra?.split(ROWS[0] as Row);
    expect(split?.bar.map((d) => d.kind)).toEqual(["star", "delete"]);
    expect(split?.overflow.map((d) => d.kind)).toEqual(["odd", "plain"]);
    expect(ra?.label({ kind: "mark_read" })).toBe("Mark read");
    expect(ra?.runningOn("a")).toBeNull();
  });

  it("rowActionHasIconBy: a known icon, else the bin of delete", () => {
    const known = (n: string) => n === "lucide:star";
    expect(rowActionHasIconBy({ kind: "x", icon: "lucide:star" }, known)).toBe(true);
    expect(rowActionHasIconBy({ kind: "x", icon: "lucide:nope" }, known)).toBe(false);
    expect(rowActionHasIconBy({ kind: "delete" }, known)).toBe(true);
    expect(rowActionHasIconBy({ kind: "x" }, known)).toBe(false);
  });
});
