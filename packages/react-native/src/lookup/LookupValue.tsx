// A lookup value on a phone (spec 2026-11-30 §5.5): the target row's `label_field` instead of the
// key, from the batch the renderer resolved for the rows it shows (`useLookupBatch`) or, outside
// one, from a lookup of its own (`useLookupRows`). A `lookup_array` is a row of chips, each
// coloured by `lookup.color_field`. With the host's `links` a value is tappable and opens the
// target collection filtered by its key; without them, or when `links.href` has no view of the
// target, it is plain text.
import { type FieldDef, type LookupDef, lookupKeyField, ROW_ID, type Row } from "@jsudc/core";
import {
  filterHref,
  isTone,
  keyString,
  lookupColor,
  lookupExtras,
  lookupLabel,
  useLookupRows,
} from "@jsudc/react/headless";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { toneFill } from "../cells/tone.js";
import { useUdcLinks } from "../provider/links.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

export interface LookupValueProps {
  def: FieldDef;
  value: unknown;
  /** The field, so the batch around the cell (if any) answers for it. */
  field?: string | undefined;
  /**
   * The target's `extra_fields` (the web's tooltip) as a second line, where there is room (a
   * picker, the record sheet). Default `false`: a table row has one line.
   */
  extras?: boolean | undefined;
  /** The text colour of a plain label. Default the foreground. */
  color?: string | undefined;
}

/**
 * The address a lookup value links to: its target collection filtered by the key (`?f=` with
 * `{field: <key field>, op: eq}`), `null` without links or a view of the target.
 */
export function lookupHref(
  links: ReturnType<typeof useUdcLinks>,
  lookup: LookupDef,
  key: string,
): string | null {
  if (!links) return null;
  const field = lookupKeyField(lookup);
  return filterHref(links, lookup.collection, {
    field: field === ROW_ID ? ROW_ID : field,
    op: "eq",
    value: key,
  });
}

/**
 * A `lookup` or `lookup_array` value: labels, chips and links.
 */
export function LookupValue({ def, value, field, extras = false, color }: LookupValueProps) {
  const { lookup, keys, row } = useLookupRows(def, value, field);
  const theme = useUdcTheme();
  if (!lookup) {
    return (
      <Text numberOfLines={1} style={[styles.text, { color: color ?? theme.colors.foreground }]}>
        {keys.join(", ")}
      </Text>
    );
  }
  if (def.type === "lookup_array") {
    return (
      <View testID="lookup-chips" style={styles.chips}>
        {keys.map((k) => (
          <LookupLink key={k} lookup={lookup} keyValue={k} row={row(k)} chip extras={false} />
        ))}
      </View>
    );
  }
  const key = keys[0];
  return key === undefined ? null : (
    <LookupLink
      lookup={lookup}
      keyValue={keyString(key)}
      row={row(key)}
      chip={false}
      extras={extras}
      color={color}
    />
  );
}

function LookupLink({
  lookup,
  keyValue,
  row,
  chip,
  extras,
  color,
}: {
  lookup: LookupDef;
  keyValue: string;
  row: Row | undefined;
  chip: boolean;
  extras: boolean;
  color?: string | undefined;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const links = useUdcLinks();
  const label = lookupLabel(row, lookup);
  const href = lookupHref(links, lookup, keyValue);
  // A chip takes the colour of its row (`lookup.color_field`): a tone draws as that tone's
  // badge, another name as the theme maps it (`theme.chips`), else as the default chip.
  const named = chip ? lookupColor(row, lookup) : undefined;
  const fill = !chip
    ? null
    : isTone(named)
      ? toneFill(theme, named)
      : ((named !== undefined ? theme.chips?.[named] : undefined) ?? toneFill(theme, "default"));
  const second = extras ? lookupExtras(row, lookup)?.split("\n").join(" · ") : undefined;
  const text = (
    <Text
      numberOfLines={1}
      style={[
        chip ? styles.chipText : styles.text,
        {
          color: fill ? fill.fg : label === undefined ? c.mutedForeground : (color ?? c.foreground),
          fontFamily: fontFamilyOf(theme, label === undefined ? "mono" : "sans"),
        },
        href !== null && !chip ? { color: c.primary } : null,
      ]}
    >
      {label ?? keyValue}
    </Text>
  );
  const body = second ? (
    <View style={styles.twoLines}>
      {text}
      <Text
        testID="lookup-extras"
        numberOfLines={1}
        style={[styles.extras, { color: c.mutedForeground }]}
      >
        {second}
      </Text>
    </View>
  ) : (
    text
  );
  const frame = [chip ? styles.chip : styles.plain, fill ? { backgroundColor: fill.bg } : null];
  const testProps = {
    testID: "lookup-link",
    // What a test reads: the key, whether the label arrived, the chip's colour.
    "data-key": keyValue,
    "data-resolved": label !== undefined,
    ...(named ? { "data-color": named } : {}),
  };
  if (href === null) {
    return (
      <View {...testProps} style={frame}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      {...testProps}
      accessibilityRole="link"
      accessibilityHint={lookup.collection}
      hitSlop={chip ? 4 : 8}
      // A link inside a row with a `row_link` of its own: the inner press wins.
      onPress={() => links?.navigate(href)}
      style={({ pressed }) => [...frame, pressed ? styles.pressed : null]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 13, flexShrink: 1 },
  plain: { flexShrink: 1, minWidth: 0 },
  twoLines: { flexShrink: 1, minWidth: 0 },
  extras: { fontSize: 11, marginTop: 1 },
  chips: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    overflow: "hidden",
    flexShrink: 1,
    minWidth: 0,
  },
  chip: {
    height: 20,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 1,
    minWidth: 28,
    maxWidth: 160,
  },
  chipText: { fontSize: 11, fontWeight: "500" },
  pressed: { opacity: 0.6 },
});
