// The folder listing's remembered folder and the file preview's read (React Native 16/19).
import {
  createMemoryUrlStateAdapter,
  decodeFilterParam,
  encodeFilterParam,
  setUdcStorage,
  type UdcStorage,
} from "@jsudc/react/headless";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { folderOfParams, folderStorageKey, rememberFolder } from "../../src/data-view/folder";
import { bytesToBase64, PreviewError, previewKind, readPreview } from "../../src/data-view/preview";

let data: Map<string, string>;
beforeEach(() => {
  data = new Map();
  const storage: UdcStorage = {
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      data.set(k, v);
    },
  };
  setUdcStorage(storage);
});

const KEY = folderStorageKey("files");
const f = (tree: unknown) => encodeFilterParam(tree as never) ?? "";

describe("rememberFolder", () => {
  it("passes the state through while the folder field is unknown", () => {
    data.set(KEY, "images");
    const inner = createMemoryUrlStateAdapter("tab=table");
    const field = { current: null as string | null };
    const a = rememberFolder(inner, KEY, field);
    expect(a.get().toString()).toBe("tab=table");
    a.set(new URLSearchParams(`f=${f({ field: "path", op: "eq", value: "docs" })}`));
    expect(data.get(KEY)).toBe("images");
  });

  it("opens the remembered folder when the state names none, under the user's own filter", () => {
    data.set(KEY, "docs/archive");
    const ext = { field: "ext", op: "in", value: ["md"] };
    const inner = createMemoryUrlStateAdapter({ f: f(ext) });
    const a = rememberFolder(inner, KEY, { current: "path" });
    expect(decodeFilterParam(a.get().get("f"))).toEqual({
      and: [{ field: "path", op: "eq", value: "docs/archive" }, ext],
    });
    expect(folderOfParams(a.get(), "path")).toBe("docs/archive");
  });

  it("keeps a folder the state names, and remembers what a write opens", () => {
    data.set(KEY, "docs");
    const inner = createMemoryUrlStateAdapter({ f: f({ field: "path", op: "eq", value: "data" }) });
    const a = rememberFolder(inner, KEY, { current: "path" });
    expect(folderOfParams(a.get(), "path")).toBe("data");
    a.set(new URLSearchParams({ f: f({ field: "path", op: "eq", value: "images" }) }));
    expect(data.get(KEY)).toBe("images");
    expect(folderOfParams(inner.get(), "path")).toBe("images");
  });

  it("forgets the folder when a write goes back to the root", () => {
    data.set(KEY, "images");
    const inner = createMemoryUrlStateAdapter("");
    const a = rememberFolder(inner, KEY, { current: "path" });
    a.set(new URLSearchParams("tab=cards"));
    expect(data.get(KEY)).toBe("");
    expect(a.get().get("f")).toBeNull();
  });
});

describe("previewKind", () => {
  it("goes by the content type, else by the name", () => {
    expect(previewKind("a.bin", "image/png")).toBe("image");
    expect(previewKind("a.txt", "image/svg+xml; charset=utf-8")).toBe("svg");
    expect(previewKind("logo.png", "text/plain")).toBe("text");
    expect(previewKind("logo.PNG", null)).toBe("image");
    expect(previewKind("x.svg", null)).toBe("svg");
    expect(previewKind("notes.md", null)).toBe("text");
  });
});

describe("bytesToBase64", () => {
  it("matches Node's encoder, padding included", () => {
    for (const s of ["", "f", "fo", "foo", "foob", "fooba", "foobar"]) {
      const bytes = new TextEncoder().encode(s);
      expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
    }
    const all = Uint8Array.from({ length: 256 * 3 + 1 }, (_, i) => (i * 37) % 256);
    expect(bytesToBase64(all)).toBe(Buffer.from(all).toString("base64"));
  });
});

describe("readPreview", () => {
  function client(res: () => Response | Promise<Response>) {
    const getRaw = vi.fn(async (_url: string, _opts?: { signal?: AbortSignal }) => res());
    return { client: { httpUrl: "http://udc.test", getRaw }, getRaw };
  }

  it("reads through the client's getRaw, at the blob URL", async () => {
    const { client: c, getRaw } = client(
      () => new Response("# Notes\n", { headers: { "content-type": "text/markdown" } }),
    );
    await expect(readPreview(c, "files", "docs/notes.md")).resolves.toEqual({
      kind: "text",
      text: "# Notes\n",
    });
    expect(getRaw.mock.calls[0]?.[0]).toBe(
      "http://udc.test/udc/files/blob?collection=files&path=docs%2Fnotes.md",
    );
  });

  it("gives an image as a data URI of its bytes, an SVG as its markup", async () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const img = client(() => new Response(png, { headers: { "content-type": "image/png" } }));
    await expect(readPreview(img.client, "files", "logo.png")).resolves.toEqual({
      kind: "image",
      uri: `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
    });
    const svg = client(
      () => new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } }),
    );
    await expect(readPreview(svg.client, "files", "a.svg")).resolves.toEqual({
      kind: "svg",
      xml: "<svg/>",
    });
  });

  it("tells a file over the limit from one with no preview", async () => {
    const reason = async (res: () => Response | Promise<Response>) => {
      try {
        await readPreview(client(res).client, "files", "x");
      } catch (e) {
        return e instanceof PreviewError ? e.reason : "other";
      }
      return "none";
    };
    expect(await reason(() => new Response("", { status: 413 }))).toBe("too_large");
    expect(await reason(() => new Response("", { status: 415 }))).toBe("unavailable");
    expect(await reason(() => new Response("", { status: 404 }))).toBe("unavailable");
    expect(
      await reason(() => {
        throw new TypeError("Network request failed");
      }),
    ).toBe("unavailable");
  });
});
