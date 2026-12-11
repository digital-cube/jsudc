// A draft's words drawn with native text (spec 2026-11-30 §5.6): the "Reads as" sentence and a
// pill's label. The tokens are headless' (`filterWordTokens`), the same the web draws; a group's
// tokens sit in one nested `Text`, so the group being pointed at is lit as one stretch.
import type { FieldDef } from "@jsudc/core";
import {
  type DraftNode,
  type FilterWords,
  type FilterWordToken,
  filterWordsText,
  filterWordTokens,
  useLookupLabels,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import type { ReactNode } from "react";
import { Text } from "react-native";
import type { UdcTheme } from "../../theme/css.js";
import { useUdcTheme } from "../../theme/theme.js";

/** A lookup value's labels as they resolve (the keys until then). */
function LookupLabels({ def, keys }: { def: FieldDef; keys: readonly unknown[] }) {
  return <Text>{useLookupLabels(def, keys).join(", ")}</Text>;
}

function keywordStyle(theme: UdcTheme, keyword: FilterWordToken["keyword"]) {
  const c = theme.colors;
  if (keyword === "or") return { color: c.semWarning, backgroundColor: c.semWarningBg };
  if (keyword === "not") return { color: c.semDanger, backgroundColor: c.semDangerBg };
  return { color: c.primary, backgroundColor: c.semAccentBg };
}

function Token({ tok, keywords }: { tok: FilterWordToken; keywords: boolean }) {
  const theme = useUdcTheme();
  const c = theme.colors;
  switch (tok.kind) {
    case "field":
      return <Text style={{ fontWeight: "600" }}>{tok.text}</Text>;
    case "operator":
      return <Text style={{ color: c.mutedForeground }}>{tok.text}</Text>;
    case "value":
      return (
        <Text style={{ color: c.primary, fontWeight: "500" }}>
          {tok.lookup ? <LookupLabels def={tok.lookup.def} keys={tok.lookup.keys} /> : tok.text}
        </Text>
      );
    case "paren":
      return <Text style={{ color: c.mutedForeground, fontWeight: "700" }}>{tok.text}</Text>;
    default:
      return keywords ? (
        <Text style={[{ fontWeight: "700", fontSize: 12 }, keywordStyle(theme, tok.keyword)]}>
          {` ${tok.text.toLocaleUpperCase()} `}
        </Text>
      ) : (
        <Text style={{ color: tok.keyword === "not" ? c.semDanger : c.mutedForeground }}>
          {tok.text}
        </Text>
      );
  }
}

/**
 * Tokens as nested text: each group's tokens inside one `Text` (`highlight` lights the group of
 * that id), the spaces where the model puts them.
 */
export function WordTokens({
  list,
  keywords,
  highlight,
}: {
  list: readonly FilterWordToken[];
  keywords: boolean;
  highlight?: string | null | undefined;
}): ReactNode {
  const theme = useUdcTheme();
  interface Frame {
    id: string;
    children: ReactNode[];
  }
  const root: Frame = { id: "", children: [] };
  const stack: Frame[] = [root];
  const top = () => stack[stack.length - 1] as Frame;
  const close = () => {
    const f = stack.pop() as Frame;
    top().children.push(
      <Text
        key={`g-${f.id}-${top().children.length}`}
        testID={highlight === f.id ? "fb-reads-lit" : undefined}
        style={highlight === f.id ? { backgroundColor: theme.colors.semWarningBg } : undefined}
      >
        {f.children}
      </Text>,
    );
  };
  list.forEach((tok, i) => {
    let common = 0;
    while (
      common < stack.length - 1 &&
      common < tok.groups.length &&
      stack[common + 1]?.id === tok.groups[common]
    ) {
      common++;
    }
    while (stack.length - 1 > common) close();
    if (tok.space) top().children.push(" ");
    for (const id of tok.groups.slice(common)) stack.push({ id, children: [] });
    // biome-ignore lint/suspicious/noArrayIndexKey: a sentence's tokens have no id of their own
    top().children.push(<Token key={`t-${i}`} tok={tok} keywords={keywords} />);
  });
  while (stack.length > 1) close();
  return root.children;
}

/** The tokens of a node, in the locale in effect. */
export function useNodeTokens(
  node: DraftNode,
  words: FilterWords,
  opts: { top: boolean; all?: boolean },
): FilterWordToken[] {
  const { t, intlLocale, datePatterns: dates } = useI18n();
  return filterWordTokens(node, { words, t, intlLocale, top: opts.top, all: opts.all, dates });
}

export { filterWordsText };
