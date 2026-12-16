import { UdcError } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { RENDERERS } from "../src/all";
import { useUdcFieldValues } from "../src/udc/fieldValues";
import { useUdcMutate } from "../src/udc/hooks";
import { udcKeys } from "../src/udc/keys";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { type Call, listOf, mockUdcFetch, row } from "./fetchMock";

const CAPS = {
  mutate: true,
  subscribe: false,
  total_count: true,
  schema_edit: false,
  config_edit: false,
  reindex: false,
  tree_reparent: false,
  supported_filter_ops: ["eq", "in", "is_null"],
};

function describeOf(distinct: boolean | undefined) {
  return {
    collection: "deals",
    capabilities: distinct === undefined ? CAPS : { ...CAPS, distinct },
    source_kind: "memory",
    schema: {
      version: "v1",
      core_fields: [],
      field_order: ["stage", "owner"],
      fields: {
        stage: { type: "string" },
        owner: {
          type: "lookup",
          lookup: { collection: "users", label_field: "name", color_field: "tone" },
        },
      },
    },
    view: {},
    filterable: { fields: [] },
  };
}

function setup(handlers: Parameters<typeof mockUdcFetch>[0]) {
  const mock = mockUdcFetch(handlers);
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <UdcProvider client={client} renderers={RENDERERS}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </UdcProvider>
  );
  return { ...mock, qc, wrapper };
}

const distinctCalls = (calls: Call[]) => calls.filter((c) => c.action === "distinct");

describe("useUdcFieldValues", () => {
  it("is loading, then answers the values, truncated and hasNull", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const { wrapper, calls } = setup({
      describe: () => ({ ok: describeOf(true) }),
      distinct: async () => {
        await gate;
        return {
          ok: {
            values: [
              { value: "lead", count: 2 },
              { value: "won", count: 1 },
            ],
            has_null: true,
            null_count: 3,
            truncated: true,
          },
        };
      },
    });
    const filter = { field: "hot", op: "eq" as const, value: true };
    const { result } = renderHook(
      () =>
        useUdcFieldValues({
          collection: "deals",
          field: "stage",
          filter,
          search: "  le ",
          limit: 50,
          counts: true,
        }),
      { wrapper },
    );
    expect(result.current.isLoading).toBe(true);
    expect(result.current.values).toEqual([]);
    await waitFor(() => expect(distinctCalls(calls)).toHaveLength(1));
    expect(result.current.isLoading).toBe(true);
    release();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({
      values: [
        { value: "lead", count: 2 },
        { value: "won", count: 1 },
      ],
      truncated: true,
      hasNull: true,
      nullCount: 3,
      supported: true,
      error: null,
    });
    expect(distinctCalls(calls)[0]?.body).toEqual({
      collection: "deals",
      field: "stage",
      filter,
      limit: 50,
      counts: true,
      search: "le",
    });
  });

  it("asks nothing and says unsupported when the source has no distinct (an older server)", async () => {
    for (const distinct of [undefined, false]) {
      const { wrapper, calls } = setup({ describe: () => ({ ok: describeOf(distinct) }) });
      const { result } = renderHook(
        () => useUdcFieldValues({ collection: "deals", field: "stage" }),
        { wrapper },
      );
      expect(result.current.supported).toBeUndefined();
      await waitFor(() => expect(result.current.supported).toBe(false));
      expect(result.current).toMatchObject({ values: [], isLoading: false, error: null });
      expect(distinctCalls(calls)).toHaveLength(0);
    }
  });

  it("reads an unsupported_op answer as unsupported", async () => {
    const { wrapper } = setup({
      describe: () => ({ ok: describeOf(true) }),
      distinct: () => ({ err: new UdcError("unsupported_op", "no distinct").toPayload() }),
    });
    const { result } = renderHook(
      () => useUdcFieldValues({ collection: "deals", field: "stage" }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.supported).toBe(false));
    expect(result.current.error).toBeInstanceOf(UdcError);
  });

  it("asks nothing while disabled", async () => {
    const { wrapper, calls } = setup({ describe: () => ({ ok: describeOf(true) }) });
    const { result } = renderHook(
      () => useUdcFieldValues({ collection: "deals", field: "stage", enabled: false }),
      { wrapper },
    );
    expect(result.current.isLoading).toBe(false);
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toHaveLength(0);
  });

  it("is refetched after a mutation of the collection, as its lists are", async () => {
    let stages = ["lead"];
    const { wrapper, calls, qc } = setup({
      describe: () => ({ ok: describeOf(true) }),
      distinct: () => ({
        ok: { values: stages.map((value) => ({ value })), has_null: false, truncated: false },
      }),
      mutate: () => ({ ok: { row: row("r1", 2, { stage: "won" }) } }),
    });
    const { result } = renderHook(
      () => ({
        values: useUdcFieldValues({ collection: "deals", field: "stage" }),
        mutate: useUdcMutate("deals"),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.values.values).toEqual([{ value: "lead" }]));
    stages = ["lead", "won"];
    await act(() =>
      result.current.mutate.mutateAsync({ op: "update", id: "r1", row: { stage: "won" } }),
    );
    await waitFor(() =>
      expect(result.current.values.values).toEqual([{ value: "lead" }, { value: "won" }]),
    );
    expect(distinctCalls(calls)).toHaveLength(2);
    // The cache entry sits apart from the lists, under its own key.
    expect(qc.getQueryCache().findAll({ queryKey: udcKeys.fieldValues("deals") })).toHaveLength(1);
    expect(qc.getQueryCache().findAll({ queryKey: udcKeys.lists("deals") })).toHaveLength(0);
  });

  it("resolves a lookup field's labels and colours through the lookup batch", async () => {
    const { wrapper, calls } = setup({
      describe: () => ({ ok: describeOf(true) }),
      distinct: () => ({
        ok: { values: [{ value: "u1" }, { value: "u2" }], has_null: false, truncated: false },
      }),
      list: () => ({
        ok: listOf([row("u1", 1, { name: "Ana", tone: "accent" }), row("u2", 1, { name: "Bo" })]),
      }),
    });
    const { result } = renderHook(
      () => useUdcFieldValues({ collection: "deals", field: "owner" }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.values[1]?.label).toBe("Bo"));
    expect(
      result.current.values.map(({ value, label, color }) => ({ value, label, color })),
    ).toEqual([
      { value: "u1", label: "Ana", color: "accent" },
      { value: "u2", label: "Bo", color: undefined },
    ]);
    expect(result.current.values[0]?.row?.__meta.id).toBe("u1");
    const lookup = calls.find((c) => c.action === "list");
    expect(lookup?.body).toMatchObject({
      collection: "users",
      filter: { field: "id", op: "in", value: ["u1", "u2"] },
    });
  });
});
