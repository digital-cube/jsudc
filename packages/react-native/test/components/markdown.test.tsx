// The markdown renderer (React Native 16/19, spec 2026-11-30 §7.7): `marked`'s lexer drawn with
// native text and views, each block kind, no HTML.
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { Linking, Platform } from "react-native";
import { decodeEntities, isOpenableHref, Markdown } from "../../src/data-view/Markdown";
import { UdcThemeProvider } from "../../src/theme/theme";

/** The theme's monospaced face on the platform the test runs as. */
const MONO = Platform.select({ ios: "Menlo", default: "monospace" });

async function md(markdown: string) {
  return render(
    <UdcThemeProvider scheme="light">
      <Markdown testID="md" markdown={markdown} />
    </UdcThemeProvider>,
  );
}

describe("Markdown", () => {
  it("draws the six heading levels as headers", async () => {
    await md("# One\n\n## Two\n\n### Three\n\n#### Four\n\n##### Five\n\n###### Six\n");
    const words = ["One", "Two", "Three", "Four", "Five", "Six"];
    words.forEach((w, i) => {
      const h = screen.getByTestId(`md-h${i + 1}`);
      expect(h).toHaveTextContent(w);
      expect(h.props.accessibilityRole).toBe("header");
    });
    // Sizes fall with the level.
    const size = (i: number) =>
      [screen.getByTestId(`md-h${i}`).props.style].flat(3).find((s) => s?.fontSize)?.fontSize;
    expect(size(1)).toBeGreaterThan(size(2));
    expect(size(2)).toBeGreaterThan(size(6));
  });

  it("draws a paragraph with its inline marks", async () => {
    await md("Plain **bold** *em* ~~gone~~ `code &amp; more` a  \nbreak &amp; &#39;q&#39;.\n");
    const p = screen.getByTestId("md-p");
    expect(p).toHaveTextContent("Plain bold em gone code & more a\nbreak & 'q'.");
    const styleOf = (text: string) =>
      Object.assign({}, ...[within(p).getByText(text).props.style].flat(3).filter(Boolean));
    expect(styleOf("bold").fontWeight).toBe("700");
    expect(styleOf("em").fontStyle).toBe("italic");
    expect(styleOf("gone").textDecorationLine).toBe("line-through");
    expect(styleOf("code & more").fontFamily).toBe(MONO);
  });

  it("reads a soft line break of the source as a space", async () => {
    await md(
      "Every earthquake of magnitude **4.5 and up**,\nworldwide, as `geometry.\ncoordinates`.\n",
    );
    expect(screen.getByTestId("md-p")).toHaveTextContent(
      "Every earthquake of magnitude 4.5 and up, worldwide, as geometry. coordinates.",
      { normalizer: (text: string) => text },
    );
  });

  it("opens an absolute link through Linking; a relative one stays text", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await md("See [the feed](https://earthquake.usgs.gov/feed) and [a file](./README.md).\n");
    const link = screen.getByRole("link");
    expect(link).toHaveTextContent("the feed");
    await fireEvent.press(link);
    expect(open).toHaveBeenCalledWith("https://earthquake.usgs.gov/feed");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByTestId("md-p")).toHaveTextContent("See the feed and a file.");
    open.mockRestore();
  });

  it("draws lists: unordered, ordered from their start, tasks, nested", async () => {
    await md(
      [
        "- one",
        "- two",
        "  - two.a",
        "",
        "3. three",
        "4. four",
        "",
        "- [x] done",
        "- [ ] open",
        "",
      ].join("\n"),
    );
    const lists = screen.getAllByTestId("md-list");
    // The nested list counts as one more.
    expect(lists).toHaveLength(4);
    const items = screen.getAllByTestId("md-li");
    expect(items.map((i) => i.props.accessibilityLabel ?? null).slice(-2)).toEqual([
      "☑ done",
      "☐ open",
    ]);
    expect(within(lists[0] as never).getAllByText("•").length).toBeGreaterThanOrEqual(2);
    expect(within(lists[0] as never).getByText("two.a")).toBeTruthy();
    expect(screen.getByText("3.")).toBeTruthy();
    expect(screen.getByText("4.")).toBeTruthy();
    expect(screen.getByText("three")).toBeTruthy();
  });

  it("draws a code block in a monospaced view that scrolls sideways", async () => {
    await md("```yaml\nkind: filesystem\noptions:\n  root: sample\n```\n");
    const code = screen.getByTestId("md-code");
    expect(code.props.horizontal).toBe(true);
    const text = within(code).getByText(/kind: filesystem/);
    expect(text).toHaveTextContent("kind: filesystem\noptions:\n  root: sample");
    expect([text.props.style].flat(3).find((s) => s?.fontFamily)?.fontFamily).toBe(MONO);
  });

  it("draws a block quote and a rule", async () => {
    await md("> quoted **text**\n\n---\n\nafter\n");
    expect(within(screen.getByTestId("md-quote")).getByTestId("md-p")).toHaveTextContent(
      "quoted text",
    );
    expect(screen.getByTestId("md-hr")).toBeTruthy();
  });

  it("draws a table as simple rows, the header first", async () => {
    await md("| Field | Type |\n|:--|--:|\n| `name` | string |\n| size | integer |\n");
    const rows = within(screen.getByTestId("md-table")).getAllByTestId("md-tr");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("FieldType");
    expect(rows[1]).toHaveTextContent("namestring");
    const cell = within(rows[2] as never).getByText("integer");
    expect([cell.props.style].flat(3).find((s) => s?.textAlign)?.textAlign).toBe("right");
  });

  it("draws an image on its own line; a relative one as its description", async () => {
    await md("![USGS map](https://example.test/map.png)\n\n![local](./a.png)\n");
    const images = screen.getAllByTestId("md-img");
    expect(images[0]?.props.source).toEqual({ uri: "https://example.test/map.png" });
    expect(images[0]?.props.accessibilityLabel).toBe("USGS map");
    expect(images[1]).toHaveTextContent("[local]");
  });

  it("renders no HTML: a tag's text without the tag", async () => {
    await md('<div class="x">Hello <b>there</b></div>\n\nText with <em>inline</em> tag.\n');
    expect(screen.getByText("Hello there")).toBeTruthy();
    expect(screen.getByTestId("md-p")).toHaveTextContent("Text with inline tag.");
    expect(screen.queryByText(/<div/)).toBeNull();
  });
});

describe("decodeEntities and isOpenableHref", () => {
  it("resolves named and numeric references, leaves unknown ones", () => {
    expect(decodeEntities("a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#x27; &bogus;")).toBe(
      "a & b <c> \"d\" 'e' &bogus;",
    );
  });

  it("opens absolute URLs only", () => {
    expect(isOpenableHref("https://x.test")).toBe(true);
    expect(isOpenableHref("mailto:a@b.test")).toBe(true);
    expect(isOpenableHref("./README.md")).toBe(false);
    expect(isOpenableHref("javascript:alert(1)")).toBe(false);
  });
});
