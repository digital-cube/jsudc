// Markdown drawn with native text and views (React Native 16/19, spec 2026-11-30 §5.5, §7.7): the
// tokens of `marked`'s lexer (GFM), never its HTML, and no WebView. Headings, paragraphs with their
// inline marks (strong, emphasis, strike-through, code spans, links, line breaks), lists (ordered,
// unordered, tasks, nested), fenced and indented code, block quotes, rules, tables as simple rows,
// and images. A link opens through `Linking` (an absolute URL; a relative one stays text). Raw
// HTML is not rendered: its text is shown without its tags.
import { marked, type Token, type Tokens } from "marked";
import { Fragment, type ReactNode, useMemo } from "react";
import { Image, Linking, ScrollView, StyleSheet, Text, type TextStyle, View } from "react-native";
import type { UdcTheme } from "../theme/css.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

/** The block tokens of `markdown` (GFM), as the renderer draws them. @experimental */
export function markdownTokens(markdown: string): Token[] {
  return marked.lexer(markdown, { gfm: true });
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** `text` with its character references resolved (`&amp;`, `&#39;`, `&#x27;`). @experimental */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, ref: string) => {
    if (ref[0] === "#") {
      const code =
        ref[1] === "x" || ref[1] === "X" ? Number.parseInt(ref.slice(2), 16) : Number(ref.slice(1));
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[ref.toLowerCase()] ?? m;
  });
}

/** Whether `href` may be opened by `Linking` (an absolute URL with a scheme). @experimental */
export function isOpenableHref(href: string): boolean {
  return /^(https?|mailto|tel):/i.test(href);
}

const HEADING_SIZE = [26, 21, 18, 16, 15, 14] as const;

interface Ctx {
  theme: UdcTheme;
  mono: string | undefined;
  sans: string | undefined;
}

/**
 * `markdown` drawn as native views. `testID` names the root; each block names its kind for a test
 * and a flow (`md-h1`…`md-h6`, `md-p`, `md-li`, `md-code`, `md-quote`, `md-hr`, `md-table`,
 * `md-tr`, `md-img`).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function Markdown({ markdown, testID }: { markdown: string; testID?: string }) {
  const theme = useUdcTheme();
  const tokens = useMemo(() => markdownTokens(markdown), [markdown]);
  const ctx: Ctx = {
    theme,
    mono: fontFamilyOf(theme, "mono"),
    sans: fontFamilyOf(theme, "sans"),
  };
  return (
    <View testID={testID} style={styles.root}>
      {blocks(tokens, ctx, "b")}
    </View>
  );
}

function blocks(tokens: Token[], ctx: Ctx, key: string): ReactNode[] {
  return tokens.map((t, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a token is its place in the document
    <Fragment key={`${key}.${i}`}>{block(t, ctx, `${key}.${i}`)}</Fragment>
  ));
}

function block(token: Token, ctx: Ctx, key: string): ReactNode {
  const c = ctx.theme.colors;
  const body: TextStyle = { color: c.foreground, fontFamily: ctx.sans };
  switch (token.type) {
    case "space":
    case "def":
      return null;
    case "heading": {
      const t = token as Tokens.Heading;
      const depth = Math.min(Math.max(t.depth, 1), 6);
      const size = HEADING_SIZE[depth - 1] ?? 15;
      return (
        <Text
          testID={`md-h${depth}`}
          accessibilityRole="header"
          style={[
            styles.heading,
            body,
            { fontSize: size, lineHeight: size * 1.3 },
            depth <= 2 ? [styles.headingRule, { borderBottomColor: c.border }] : null,
          ]}
        >
          {inlines(t.tokens, ctx, key)}
        </Text>
      );
    }
    case "paragraph": {
      const t = token as Tokens.Paragraph;
      const images = t.tokens.filter((x) => x.type === "image") as Tokens.Image[];
      const onlyImages =
        images.length > 0 &&
        t.tokens.every((x) => x.type === "image" || (x.type === "text" && !x.raw.trim()));
      if (onlyImages) {
        // biome-ignore lint/suspicious/noArrayIndexKey: an image is its place in the paragraph
        return images.map((img, i) => <BlockImage key={`${key}.${i}`} token={img} ctx={ctx} />);
      }
      return (
        <Text testID="md-p" style={[styles.paragraph, body]}>
          {inlines(t.tokens, ctx, key)}
        </Text>
      );
    }
    case "text": {
      // A tight list item's text, or text at the top level: a paragraph without its margins.
      const t = token as Tokens.Text;
      return (
        <Text style={[styles.text, body]}>
          {t.tokens ? inlines(t.tokens, ctx, key) : softBreaks(decodeEntities(t.text))}
        </Text>
      );
    }
    case "list": {
      const t = token as Tokens.List;
      const start = typeof t.start === "number" ? t.start : 1;
      return (
        <View testID="md-list" style={styles.list}>
          {t.items.map((item, i) => {
            const marker = item.task
              ? item.checked
                ? "☑"
                : "☐"
              : t.ordered
                ? `${start + i}.`
                : "•";
            return (
              <View
                // biome-ignore lint/suspicious/noArrayIndexKey: an item is its place in the list
                key={i}
                testID="md-li"
                accessibilityLabel={
                  item.task ? `${item.checked ? "☑" : "☐"} ${item.text}` : undefined
                }
                style={styles.item}
              >
                <Text
                  style={[
                    styles.marker,
                    body,
                    { color: c.mutedForeground },
                    t.ordered ? { fontVariant: ["tabular-nums"] } : null,
                  ]}
                >
                  {marker}
                </Text>
                <View style={styles.itemBody}>
                  {blocks(
                    item.tokens.filter((x) => x.type !== "checkbox"),
                    ctx,
                    `${key}.${i}`,
                  )}
                </View>
              </View>
            );
          })}
        </View>
      );
    }
    case "code": {
      const t = token as Tokens.Code;
      return (
        <ScrollView
          horizontal
          testID="md-code"
          style={[styles.code, { backgroundColor: c.muted, borderRadius: ctx.theme.radius }]}
          contentContainerStyle={styles.codeInner}
        >
          <Text selectable style={[styles.codeText, { color: c.foreground, fontFamily: ctx.mono }]}>
            {t.text.replace(/\n$/, "")}
          </Text>
        </ScrollView>
      );
    }
    case "blockquote": {
      const t = token as Tokens.Blockquote;
      return (
        <View testID="md-quote" style={[styles.quote, { borderLeftColor: c.borderStrong }]}>
          {blocks(t.tokens, ctx, key)}
        </View>
      );
    }
    case "hr":
      return <View testID="md-hr" style={[styles.hr, { backgroundColor: c.border }]} />;
    case "table": {
      const t = token as Tokens.Table;
      const row = (cells: Tokens.TableCell[], header: boolean, k: string) => (
        <View
          key={k}
          testID="md-tr"
          style={[
            styles.tr,
            { borderBottomColor: c.border },
            header ? { backgroundColor: c.muted } : null,
          ]}
        >
          {cells.map((cell, j) => (
            <Text
              // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its column
              key={j}
              style={[
                styles.td,
                body,
                header ? styles.th : null,
                { textAlign: cell.align ?? t.align[j] ?? "left" },
              ]}
            >
              {inlines(cell.tokens, ctx, `${k}.${j}`)}
            </Text>
          ))}
        </View>
      );
      return (
        <View
          testID="md-table"
          style={[styles.table, { borderColor: c.border, borderRadius: ctx.theme.radius }]}
        >
          {row(t.header, true, `${key}.h`)}
          {t.rows.map((cells, i) => row(cells, false, `${key}.${i}`))}
        </View>
      );
    }
    case "html": {
      const text = stripTags((token as Tokens.HTML).text).trim();
      return text ? <Text style={[styles.paragraph, body]}>{text}</Text> : null;
    }
    default: {
      const g = token as Tokens.Generic;
      if (g.tokens)
        return <Text style={[styles.paragraph, body]}>{inlines(g.tokens, ctx, key)}</Text>;
      return typeof g.text === "string" ? (
        <Text style={[styles.paragraph, body]}>{decodeEntities(g.text)}</Text>
      ) : null;
    }
  }
}

/** A soft line break of the source reads as a space, as a browser shows it (`br` is a hard one). */
function softBreaks(text: string): string {
  return text.replace(/[ \t]*\n[ \t]*/g, " ");
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ""));
}

function inlines(tokens: Token[], ctx: Ctx, key: string): ReactNode[] {
  return tokens.map((t, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a token is its place in the document
    <Fragment key={`${key}.${i}`}>{inline(t, ctx, `${key}.${i}`)}</Fragment>
  ));
}

function inline(token: Token, ctx: Ctx, key: string): ReactNode {
  const c = ctx.theme.colors;
  switch (token.type) {
    case "text":
    case "escape": {
      const t = token as Tokens.Text;
      return t.tokens ? inlines(t.tokens, ctx, key) : softBreaks(decodeEntities(t.text));
    }
    case "strong":
      return (
        <Text style={styles.strong}>{inlines((token as Tokens.Strong).tokens, ctx, key)}</Text>
      );
    case "em":
      return <Text style={styles.em}>{inlines((token as Tokens.Em).tokens, ctx, key)}</Text>;
    case "del":
      return <Text style={styles.del}>{inlines((token as Tokens.Del).tokens, ctx, key)}</Text>;
    case "codespan":
      return (
        <Text
          style={[
            styles.codespan,
            { backgroundColor: c.muted, color: c.foreground, fontFamily: ctx.mono },
          ]}
        >
          {softBreaks(decodeEntities((token as Tokens.Codespan).text))}
        </Text>
      );
    case "br":
      return "\n";
    case "link": {
      const t = token as Tokens.Link;
      const label = inlines(t.tokens, ctx, key);
      if (!isOpenableHref(t.href)) return label;
      return (
        <Text
          accessibilityRole="link"
          style={[styles.link, { color: c.primary }]}
          onPress={() => void Linking.openURL(t.href).catch(() => undefined)}
        >
          {label}
        </Text>
      );
    }
    case "image": {
      // An image inside running text reads as its description; one on its own line is drawn.
      const t = token as Tokens.Image;
      return t.text ? `[${decodeEntities(t.text)}]` : null;
    }
    case "html":
      return stripTags((token as Tokens.HTML).text);
    case "checkbox":
      return null;
    default: {
      const g = token as Tokens.Generic;
      if (g.tokens) return inlines(g.tokens, ctx, key);
      return typeof g.text === "string" ? decodeEntities(g.text) : g.raw;
    }
  }
}

/** An image on its own line: the address when it is absolute, else its description. */
function BlockImage({ token, ctx }: { token: Tokens.Image; ctx: Ctx }) {
  const c = ctx.theme.colors;
  const alt = decodeEntities(token.text);
  if (!/^(https?:|data:)/i.test(token.href)) {
    return (
      <Text testID="md-img" style={[styles.paragraph, { color: c.mutedForeground }]}>
        {alt ? `[${alt}]` : ""}
      </Text>
    );
  }
  return (
    <Image
      testID="md-img"
      accessible
      accessibilityRole="image"
      accessibilityLabel={alt}
      source={{ uri: token.href }}
      resizeMode="contain"
      style={[styles.image, { backgroundColor: c.muted, borderRadius: ctx.theme.radius }]}
    />
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  heading: { fontWeight: "700", letterSpacing: -0.2, marginTop: 6 },
  headingRule: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 6 },
  paragraph: { fontSize: 15, lineHeight: 23 },
  text: { fontSize: 15, lineHeight: 23 },
  list: { gap: 6 },
  item: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  marker: { fontSize: 15, lineHeight: 23, minWidth: 16, textAlign: "right" },
  itemBody: { flex: 1, minWidth: 0, gap: 6 },
  code: { flexGrow: 0 },
  codeInner: { padding: 12 },
  codeText: { fontSize: 12.5, lineHeight: 19 },
  quote: { borderLeftWidth: 3, paddingLeft: 12, gap: 8 },
  hr: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  table: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  tr: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth },
  td: { flex: 1, fontSize: 13, lineHeight: 19, paddingHorizontal: 8, paddingVertical: 6 },
  th: { fontWeight: "600" },
  strong: { fontWeight: "700" },
  em: { fontStyle: "italic" },
  del: { textDecorationLine: "line-through" },
  codespan: { fontSize: 13 },
  link: { textDecorationLine: "underline" },
  image: { width: "100%", aspectRatio: 16 / 9 },
});
