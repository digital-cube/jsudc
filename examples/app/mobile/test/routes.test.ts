import { describe, expect, it } from "vitest";
import { routeForMenuUrl } from "../src/routes";
import { defaultBackendUrl, normalizeBackendUrl } from "../src/session";

describe("routeForMenuUrl: a menu leaf's url as a route of the app", () => {
  it("/udc/<c>?tab=… opens the collection with its parameters", () => {
    expect(routeForMenuUrl("/udc/tickets?tab=kanban&board=b1", null)).toEqual({
      pathname: "/udc/[collection]",
      params: { collection: "tickets", tab: "kanban", board: "b1" },
    });
    expect(routeForMenuUrl("/udc/companies/", null)).toEqual({
      pathname: "/udc/[collection]",
      params: { collection: "companies" },
    });
  });

  it("a query cannot replace the route's collection", () => {
    expect(routeForMenuUrl("/udc/org?collection=x", null)).toEqual({
      pathname: "/udc/[collection]",
      params: { collection: "org" },
    });
  });

  it("/ is the first collection; nothing when there is none", () => {
    expect(routeForMenuUrl("/", "companies")).toEqual({
      pathname: "/udc/[collection]",
      params: { collection: "companies" },
    });
    expect(routeForMenuUrl("/", null)).toBeNull();
  });

  it("/mail, /examples, /about are their screens; anything else has none", () => {
    expect(routeForMenuUrl("/mail", null)).toEqual({ pathname: "/mail" });
    expect(routeForMenuUrl("/mail?folder=f1&m=m1&list.q=x", null)).toEqual({
      pathname: "/mail",
      params: { folder: "f1", m: "m1" },
    });
    expect(routeForMenuUrl("/examples", null)).toEqual({ pathname: "/examples" });
    expect(routeForMenuUrl("/about/", null)).toEqual({ pathname: "/about" });
    expect(routeForMenuUrl("/elsewhere", null)).toBeNull();
    expect(routeForMenuUrl("https://jsudc.dev", null)).toBeNull();
  });
});

describe("the backend URL", () => {
  it("EXPO_PUBLIC_UDC_URL first, then the local backend in development, else the public demo", () => {
    expect(defaultBackendUrl(" http://localhost:5110/ ", true)).toBe("http://localhost:5110");
    expect(defaultBackendUrl(undefined, true)).toBe("http://localhost:5100");
    expect(defaultBackendUrl("", false)).toBe("https://examples.jsudc.dev");
  });

  it("an origin as typed: trimmed, without trailing slashes, http(s) only", () => {
    expect(normalizeBackendUrl(" http://10.0.2.2:5100/ ")).toBe("http://10.0.2.2:5100");
    expect(normalizeBackendUrl("https://examples.jsudc.dev")).toBe("https://examples.jsudc.dev");
    expect(normalizeBackendUrl("localhost:5100")).toBeNull();
    expect(normalizeBackendUrl("ftp://x")).toBeNull();
  });
});
