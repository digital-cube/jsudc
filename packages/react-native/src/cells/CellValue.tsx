// One native cell (spec 2026-11-30 §8.2): what a value looks like wherever the package draws one
// (the cards' meta fields now; the table, the record sheet, the map card and the calendar detail
// later). The kinds, formats, transforms and tones are headless' (`renderKind`, `displayText`,
// `badgeTone`, the formatters); only the drawing is native.
import { type ColumnConfig, type FieldDef, lookupOf, type Row } from "@jsudc/core";
import {
  badgeTone,
  cellComponent,
  displayText,
  formatNumber,
  isBlank,
  type RenderKind,
  type RowTone,
  renderKind,
  useCellRegistry,
  useTimezone,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { CheckIcon, XIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useResolveIcon } from "../icons/registry.js";
import { LookupValue } from "../lookup/LookupValue.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { Blank, HeadingGlyph, Sparkline } from "./Sparkline.js";
import { cellTone, toneFill } from "./tone.js";

export interface CellValueProps {
  value: unknown;
  column: ColumnConfig;
  /** The field's definition; `undefined` for a column naming no field of the schema. */
  def: FieldDef | undefined;
  /**
   * The row and the collection: with both, a column whose `render` names a registered cell
   * (`UdcProvider cells`, `UdcDataView cells`) is drawn by it.
   */
  row?: Row | undefined;
  collection?: string | undefined;
  /** Where the cell is drawn, as a registered cell sees it. Default `table`. */
  surface?: "table" | "card" | undefined;
  /** The cell edits (a registered cell may draw a hint). Default `false`. */
  editable?: boolean | undefined;
  /** The row's tone (`resolveRowColor`): the colour of a column without `color` / `bg`. */
  rowTone?: RowTone | null | undefined;
  /** A lookup shows its target's `extra_fields` as a second line (a sheet has the room). */
  lookupExtras?: boolean | undefined;
  testID?: string | undefined;
}

const NUMERIC: ReadonlySet<RenderKind> = new Set(["number_format", "number", "bytes"]);

/**
 * What one cell shows: a registered cell by the column's `render`, else the built-in kind
 * (`text`, `number_format`, `bool` as `badge` or `check_x`, `date`, `datetime`, `number`,
 * `bytes`, `badge`, `icon`, `sparkline`, `heading_glyph`), with the column's transforms, its
 * `color`, `bg` and `align` (the row's `row_color` where the column has none). A blank value is
 * "—". A lookup is its target's label (from the renderer's batch), a tappable link with the host's
 * `links`; a `lookup_array` is chips coloured by `lookup.color_field`.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function CellValue(props: CellValueProps): ReactNode {
  const { value, column, def, row, collection, surface = "table", editable = false } = props;
  const theme = useUdcTheme();
  const { locale, intlLocale, t } = useI18n();
  const { timeZone } = useTimezone();
  const cells = useCellRegistry();
  const resolveIcon = useResolveIcon();
  const Custom = row && collection !== undefined ? cellComponent(cells, column.render) : undefined;
  const tone = cellTone(column, props.rowTone);
  const fg = tone.color ? toneFill(theme, tone.color).fg : theme.colors.foreground;
  const bg = tone.bg && tone.bg !== "default" ? toneFill(theme, tone.bg).bg : undefined;
  const strong = tone.color === "info" || tone.color === "accent";
  const justify =
    column.align === "right" ? "flex-end" : column.align === "center" ? "center" : "flex-start";
  const frame = (content: ReactNode) => (
    <View
      testID={props.testID}
      style={[
        styles.frame,
        { justifyContent: justify },
        bg ? { backgroundColor: bg, borderRadius: theme.radius, paddingHorizontal: 6 } : null,
      ]}
    >
      {content}
    </View>
  );

  if (Custom && row && collection !== undefined) {
    return frame(
      <Custom
        value={value}
        row={row}
        column={column}
        def={def}
        collection={collection}
        locale={locale}
        intlLocale={intlLocale}
        editable={editable}
        surface={surface}
      />,
    );
  }
  const kind = renderKind(column, def);
  if (kind === "bool" && !isBlank(value)) {
    return frame(
      <BoolValue
        on={value === true}
        style={column.render_options?.style}
        label={t("APP", value === true ? "YES" : "NO")}
      />,
    );
  }
  if (isBlank(value) || (Array.isArray(value) && value.length === 0)) return frame(<Blank />);
  if (def && lookupOf(def)) {
    return frame(
      <LookupValue
        def={def}
        value={value}
        field={column.field}
        extras={props.lookupExtras}
        color={tone.color ? fg : undefined}
      />,
    );
  }
  if (kind === "badge") return frame(<Badges value={value} column={column} />);
  if (kind === "sparkline") {
    const o = column.render_options;
    return frame(
      <Sparkline
        value={value}
        width={typeof o?.width === "number" ? o.width : undefined}
        height={typeof o?.height === "number" ? o.height : undefined}
        format={(n) => formatNumber(n, intlLocale, 0)}
      />,
    );
  }
  if (kind === "heading_glyph") return frame(<HeadingGlyph value={value} />);
  if (kind === "icon") {
    const Icon = resolveIcon(value);
    return frame(
      Icon ? (
        <View
          testID="icon-value"
          accessible
          accessibilityRole="image"
          accessibilityLabel={String(value)}
        >
          <Icon size={16} color={theme.colors.mutedForeground} />
        </View>
      ) : null,
    );
  }
  const text = displayText(value, column, kind, locale, intlLocale, timeZone);
  return frame(
    <Text
      numberOfLines={1}
      style={[
        styles.text,
        {
          color: fg,
          fontFamily: fontFamilyOf(theme, "sans"),
          textAlign: column.align ?? "left",
        },
        strong ? styles.strong : null,
        NUMERIC.has(kind) ? styles.tabular : null,
      ]}
    >
      {text}
    </Text>,
  );
}

function BoolValue({ on, style, label }: { on: boolean; style: unknown; label: string }) {
  const theme = useUdcTheme();
  const success = toneFill(theme, "success");
  if (style === "badge") {
    return (
      <View
        testID={on ? "bool-true" : "bool-false"}
        accessible
        accessibilityLabel={label}
        style={[styles.pill, { backgroundColor: on ? success.bg : theme.colors.muted }]}
      >
        <Text style={[styles.pillText, { color: on ? success.fg : theme.colors.mutedForeground }]}>
          {on ? "✓" : "–"}
        </Text>
      </View>
    );
  }
  return (
    <View
      testID={on ? "bool-true" : "bool-false"}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.round, on ? { backgroundColor: success.bg } : null]}
    >
      {on ? (
        <CheckIcon size={14} strokeWidth={2.75} color={success.fg} />
      ) : (
        <XIcon size={14} strokeWidth={2.5} color={toneFill(theme, "muted").fg} />
      )}
    </View>
  );
}

/**
 * One pill per value (a `string_array` is several), toned by `render_options.map`, else
 * `render_options.default`, else muted.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function Badges({ value, column }: { value: unknown; column: ColumnConfig }) {
  const justify =
    column.align === "right" ? "flex-end" : column.align === "center" ? "center" : "flex-start";
  const theme = useUdcTheme();
  const values = (Array.isArray(value) ? value : [value]).filter((v) => !isBlank(v));
  return (
    <View style={[styles.badges, { justifyContent: justify }]}>
      {values.map((v, i) => {
        const tone = badgeTone(v, column.render_options);
        // As the web's `BADGE_TONE`: muted is the muted fill, not the semantic muted tone.
        const { fg, bg } =
          tone === "muted"
            ? { fg: theme.colors.mutedForeground, bg: theme.colors.muted }
            : toneFill(theme, tone);
        const text = typeof v === "object" ? JSON.stringify(v) : String(v);
        return (
          <View
            // biome-ignore lint/suspicious/noArrayIndexKey: values may repeat
            key={i}
            testID={`badge-${tone}`}
            style={[styles.pill, { backgroundColor: bg }]}
          >
            <Text numberOfLines={1} style={[styles.pillText, { color: fg }]}>
              {text}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flexDirection: "row", alignItems: "center", minWidth: 0, flexShrink: 1 },
  text: { fontSize: 13, flexShrink: 1 },
  strong: { fontWeight: "500" },
  tabular: { fontVariant: ["tabular-nums"] },
  pill: {
    height: 20,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  pillText: { fontSize: 11, fontWeight: "500" },
  round: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    flexShrink: 1,
  },
});
