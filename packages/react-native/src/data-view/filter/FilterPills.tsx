// The applied filter tree as pills in the chips row (spec 2026-11-30 §5.6): one per member of the
// root group; a group is one pill in its parentheses, cut to the pill's width, its whole text on
// a long-press; a negated group or root starts with "not" and is drawn apart; an *any* root joins
// its pills with "or"; a negated root is one pill. "✕" removes that member. No "Custom filter".
import type { FilterableField, FilterNode, SchemaDoc } from "@jsudc/core";
import {
  type DraftNode,
  type FilterWords,
  fieldName,
  filterWordsText,
  treeToDraft,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { XIcon } from "lucide-react-native";
import { Fragment, useCallback, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MIN_TOUCH } from "../../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../../theme/theme.js";
import { withoutRootMember } from "./model.js";
import { useNodeTokens, WordTokens } from "./words.js";

/**
 * The pills' props: the web `FilterPills`'s, and what a long-press shows (the whole text).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export interface FilterPillsProps {
  fields: readonly FilterableField[];
  tree: FilterNode | null;
  onChange: (tree: FilterNode | null) => void;
  fieldLabel: (field: string) => string;
  /** With it, a condition on a lookup field shows the target's labels, not the keys. */
  schema?: Pick<SchemaDoc, "fields"> | undefined;
  /** A long-press: the pill's whole text (a toast, a tooltip of the host's). */
  onReveal?: ((text: string) => void) | undefined;
  /** A tap on a pill (open the builder). */
  onPress?: (() => void) | undefined;
}

/**
 * The applied tree as pills.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function FilterPills({
  fields,
  tree,
  onChange,
  fieldLabel,
  schema,
  onReveal,
  onPress,
}: FilterPillsProps) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const name = useCallback((f: string) => fieldName(f, fields, fieldLabel), [fields, fieldLabel]);
  const words = useMemo<FilterWords>(() => ({ fields, name, schema }), [fields, name, schema]);
  const root = useMemo(() => treeToDraft(tree, fields), [tree, fields]);
  if (!tree) return null;
  const common = { words, onReveal, onPress };
  if (root.not) {
    return <Pill index={0} node={root} top neg onRemove={() => onChange(null)} {...common} />;
  }
  return (
    <>
      {root.children.map((k, i) => (
        <Fragment key={k.id}>
          {i > 0 && root.mode === "or" ? (
            <Text
              testID="fb-pill-or"
              accessibilityLabel={t("APP", "OR")}
              style={[
                styles.or,
                { color: theme.colors.semWarning, fontFamily: fontFamilyOf(theme, "sans") },
              ]}
            >
              {t("APP", "OR")}
            </Text>
          ) : null}
          <Pill
            index={i}
            node={k}
            top={false}
            neg={k.kind === "group" && k.not}
            onRemove={() => onChange(withoutRootMember(tree, root, i))}
            {...common}
          />
        </Fragment>
      ))}
    </>
  );
}

function Pill({
  index,
  node,
  top,
  neg,
  words,
  onRemove,
  onReveal,
  onPress,
}: {
  index: number;
  node: DraftNode;
  top: boolean;
  neg: boolean;
  words: FilterWords;
  onRemove: () => void;
  onReveal?: ((text: string) => void) | undefined;
  onPress?: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const tokens = useNodeTokens(node, words, { top, all: true });
  const whole = filterWordsText(tokens);
  const fg = neg ? c.semDanger : c.primary;
  return (
    <View
      testID={`fb-pill-${index}`}
      style={[
        styles.pill,
        {
          backgroundColor: neg ? c.semDangerBg : c.selected,
          borderColor: neg ? c.semDanger : c.primary,
          borderStyle: neg ? "dashed" : "solid",
        },
      ]}
    >
      <Pressable
        testID={`fb-pill-text-${index}`}
        accessibilityRole="button"
        accessibilityLabel={whole}
        {...(neg ? { accessibilityHint: t("APP", "NOT") } : {})}
        onPress={onPress}
        onLongPress={() => onReveal?.(whole)}
        hitSlop={6}
        style={styles.pillMain}
      >
        <Text
          numberOfLines={1}
          style={[styles.pillText, { color: fg, fontFamily: fontFamilyOf(theme, "sans") }]}
        >
          <WordTokens list={tokens} keywords={false} />
        </Text>
      </Pressable>
      <Pressable
        testID={`fb-pill-remove-${index}`}
        accessibilityRole="button"
        accessibilityLabel={`${t("APP", "FILTER_REMOVE")}: ${whole}`}
        onPress={onRemove}
        hitSlop={{ top: 6, bottom: 6, left: 2, right: 8 }}
        style={styles.pillRemove}
      >
        <XIcon size={14} color={fg} />
      </Pressable>
    </View>
  );
}

const PILL_HEIGHT = 32;

const styles = StyleSheet.create({
  or: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    borderWidth: 1,
  },
  pillMain: {
    height: PILL_HEIGHT - 2,
    justifyContent: "center",
    paddingLeft: 12,
    paddingRight: 4,
    maxWidth: 260,
  },
  pillText: { fontSize: 14 },
  pillRemove: {
    height: PILL_HEIGHT - 2,
    width: MIN_TOUCH - 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
