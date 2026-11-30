// @jsudc/react-native/expo-router (spec 2026-11-30 §7.6): the links push `/udc/<collection>?…`;
// the URL-state adapter reads a screen's state from its route parameters (a drill-down's `f`, a
// menu link's `tab`) and writes every change back with `setParams`, removing what is gone.
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import {
  createExpoRouterLinks,
  paramsPatch,
  paramsToSearch,
  UdcExpoRouterUrlState,
} from "../../src/expo-router";
import { decodeF } from "./backend";
import { companies, describeCompanies, lists, renderWith } from "./harness";

let mockRouteParams: Record<string, string | string[] | undefined> = {};
const mockSetParams = jest.fn((patch: Record<string, string | undefined>) => {
  const next = { ...mockRouteParams };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete next[k];
    else next[k] = v;
  }
  mockRouteParams = next;
});

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    setParams: (p: Record<string, string | undefined>) => mockSetParams(p),
  },
  useLocalSearchParams: () => mockRouteParams,
}));

beforeEach(() => {
  mockRouteParams = {};
  mockSetParams.mockClear();
});

describe("createExpoRouterLinks", () => {
  it("addresses /udc/<collection>?<search> and pushes it", () => {
    const push = jest.fn();
    const links = createExpoRouterLinks({ router: { push } });
    const search = new URLSearchParams({ f: "abc", tab: "table" });
    expect(links.href("tickets", search)).toBe("/udc/tickets?f=abc&tab=table");
    expect(links.href("mail messages", new URLSearchParams())).toBe("/udc/mail%20messages");
    links.navigate("/udc/boards?f=x");
    expect(push).toHaveBeenCalledWith("/udc/boards?f=x");
  });

  it("a collection without a screen has no address", () => {
    const links = createExpoRouterLinks({
      path: (c) => (c === "org" ? null : `/c/${c}`),
      router: { push: jest.fn() },
    });
    expect(links.href("org", new URLSearchParams())).toBeNull();
    expect(links.href("boards", new URLSearchParams({ q: "x" }))).toBe("/c/boards?q=x");
  });

  it("defaults to Expo Router's router", () => {
    const { router } = jest.requireMock("expo-router") as { router: { push: jest.Mock } };
    createExpoRouterLinks().navigate("/udc/boards");
    expect(router.push).toHaveBeenCalledWith("/udc/boards");
  });
});

describe("route parameters as URL state", () => {
  it("reads the parameters without the route's own, and patches the difference", () => {
    const search = paramsToSearch({ collection: "tickets", tab: "table", q: "", x: ["a", "b"] }, [
      "collection",
    ]);
    expect(search.toString()).toBe("tab=table&x=a&x=b");
    expect(
      paramsPatch(new URLSearchParams("tab=table&q=old"), new URLSearchParams("tab=cards&p=2")),
    ).toEqual({ tab: "cards", q: undefined, p: "2" });
  });

  it("opens with the route's state and writes changes back to it", async () => {
    // A drill-down's filter and a tab, as a link pushes them.
    const f = Buffer.from(JSON.stringify({ field: "city", op: "eq", value: "Niš" }))
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    mockRouteParams = { collection: "companies", f };
    const r = await renderWith(
      <UdcExpoRouterUrlState>
        <UdcDataView collection="companies" />
      </UdcExpoRouterUrlState>,
      { rows: companies(), describe: describeCompanies() },
    );
    await screen.findByText("Showing 40 of 40");
    expect(lists(r.backend.calls).at(-1)?.filter).toEqual({
      field: "city",
      op: "eq",
      value: "Niš",
    });
    expect(decodeF(`/x?f=${f}`)).toEqual({ field: "city", op: "eq", value: "Niš" });
    // A search is written to the route; the route's own parameter is left alone.
    await fireEvent.changeText(screen.getByTestId("search-input"), "company 00");
    await waitFor(() => expect(mockRouteParams.q).toBe("company 00"));
    expect(mockRouteParams.collection).toBe("companies");
    expect(mockRouteParams.f).toBe(f);
  });
});
