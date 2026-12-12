// A kanban card on a phone (spec 2026-11-30 §5.4): the web's `KanbanCardBody` in native views —
// the title and the body clamped to `title_lines` / `body_lines`, the priority's tone as the left
// border (`show_priority_left_border`) and a pill, the tags up to `tags_max_visible` then "+N", the
// due date (red once overdue), the assignees' initials (a `lookup_array` reads as its labels),
// the footer fields, `density`. A tap opens the detail; a long-press lifts it for a drag; the "⋮"
// in the corner opens the card menu ("Details", "Move to…"). As on the web (TCKUMW3YPU) a scalar
// `tags_field` is one tag, `tags_color: field` colours a tag as its badge / lookup chip, and
// `body_icon` draws before the body; the web's `renderCardBody` has no native counterpart.
import {
  type ColumnColor,
  type ColumnConfig,
  type KanbanOptions,
  type LookupDef,
  lookupOf,
  type Row,
  type SchemaDoc,
} from "@jsudc/core";
import {
  avatarTone,
  bareIconName,
  type CardTag,
  fieldValueText,
  formatDate,
  initials,
  isOverdue,
  LEGACY_ICON_NAMES,
  lookupLabel,
  priorityTone,
  registeredByName,
  useCardTags,
  useLookupRows,
  useTimezone,
  useUdcClock,
  warnUnknownCardIcon,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { CalendarDaysIcon, EllipsisVerticalIcon } from "lucide-react-native";
import { createContext, type ReactNode, useContext } from "react";
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { toneFill } from "../cells/tone.js";
import { useKitT } from "../i18n/useKitT.js";
import { LEGACY_ICONS, LUCIDE_ICONS } from "../icons/lucide.js";
import { type NativeIconRegistry, useIconRegistry } from "../icons/registry.js";
import { useNativeUiKit } from "../kit/context.js";
import type { NativeIcon } from "../kit/types.js";
import type { UdcTheme } from "../theme/css.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

const MAX_AVATARS = 3;

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : [];

/** The view's columns (`describe.view.columns`): where `tags_color: field` finds a badge's map. */
const CardColumnsContext = createContext<readonly ColumnConfig[] | undefined>(undefined);
export const KanbanCardColumnsProvider = CardColumnsContext.Provider;

/**
 * A tag's fill: grey (no colour) as the tag always was; a tone as the native badge draws it (muted
 * is the muted fill, as the web's `BADGE_TONE`); a lookup's other colour as its chip (`theme.chips`,
 * else the default chip).
 */
function tagFill(theme: UdcTheme, tag: CardTag): { fg: string; bg: string; border: boolean } {
  const c = theme.colors;
  if (tag.tone === "muted") return { fg: c.mutedForeground, bg: c.muted, border: false };
  if (tag.tone) return { ...toneFill(theme, tag.tone), border: false };
  if (tag.color !== undefined) {
    return { ...(theme.chips?.[tag.color] ?? toneFill(theme, "default")), border: false };
  }
  return { fg: c.mutedForeground, bg: c.muted, border: true };
}

/**
 * The component `card.body_icon` names: the host's registered icon, else the bundled lucide icon
 * of that name (`building-2` and `lucide:building-2` alike; a legacy bare name as its lucide one),
 * else `null` — an unknown name draws nothing, not `resolveIcon`'s fallback circle.
 */
export function cardBodyIcon(
  name: string,
  icons: NativeIconRegistry | undefined,
): NativeIcon | null {
  const own = registeredByName(icons, name);
  if (own) return own;
  const bare = bareIconName(name);
  if (Object.hasOwn(LUCIDE_ICONS, bare)) return LUCIDE_ICONS[bare] ?? null;
  const legacy = LEGACY_ICON_NAMES[bare];
  return legacy && Object.hasOwn(LEGACY_ICON_NAMES, bare) ? (LEGACY_ICONS[legacy] ?? null) : null;
}

/** The card's priority tone, from its place in the field's enum (headless' `priorityTone`). */
export function cardTone(row: Row, opts: KanbanOptions, schema: SchemaDoc): ColumnColor | null {
  const f = opts.card.priority_field;
  return f ? priorityTone(row[f], schema.fields[f]) : null;
}

export interface KanbanCardBodyProps {
  row: Row;
  opts: KanbanOptions;
  schema: SchemaDoc;
  /** Room on the right of the title for the "⋮" button. */
  corner?: boolean;
}

/** What a card shows; the card in its column and the lifted copy under the finger both draw it. */
export function KanbanCardBody({ row, opts, schema, corner }: KanbanCardBodyProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t, locale, intlLocale, datePatterns } = useI18n();
  const { timeZone } = useTimezone();
  const { card, cards } = opts;
  const sans = fontFamilyOf(theme, "sans");
  const mono = fontFamilyOf(theme, "mono");
  const title = String(row[card.title_field] ?? "");
  const body = card.body_field ? row[card.body_field] : null;
  const priority = card.priority_field ? row[card.priority_field] : null;
  const tone = cardTone(row, opts, schema);
  const columns = useContext(CardColumnsContext);
  const icons = useIconRegistry();
  const tags = useCardTags(
    card.tags_field ? row[card.tags_field] : undefined,
    opts,
    schema,
    columns,
  );
  const BodyIcon = card.body_icon ? cardBodyIcon(card.body_icon, icons) : null;
  if (card.body_icon && !BodyIcon) warnUnknownCardIcon(card.body_icon);
  const shownTags = tags.slice(0, cards.tags_max_visible);
  const due = card.due_field ? row[card.due_field] : null;
  // Against the host's clock (`UdcProvider now`), read as the card draws.
  const clock = useUdcClock();
  const overdue = isOverdue(due, new Date(clock()));
  const assigneesDef = card.assignees_field ? schema.fields[card.assignees_field] : undefined;
  // A lookup's people by their labels; a key whose label has not arrived yet draws nothing (its
  // initials would be the id's).
  const assignees = useLookupRows(
    lookupOf(assigneesDef) ? assigneesDef : undefined,
    card.assignees_field ? row[card.assignees_field] : undefined,
    card.assignees_field,
  );
  const people = !card.assignees_field
    ? []
    : assignees.lookup
      ? assignees.keys
          .map((k) => lookupLabel(assignees.row(k), assignees.lookup as LookupDef))
          .filter((l): l is string => l !== undefined)
      : strings(row[card.assignees_field]);
  // A date field of the footer in the app's pattern (`dateFormat` / `dateTimeFormat`), when set.
  const footer = (card.footer_fields ?? [])
    .filter((f) => row[f] !== null && row[f] !== undefined && row[f] !== "")
    .map((f) =>
      fieldValueText(
        row[f],
        schema.fields[f],
        columns?.find((c) => c.field === f),
        locale,
        intlLocale,
        timeZone,
        datePatterns,
      ),
    );
  const compact = cards.density === "compact";
  const pill = tone ? toneFill(theme, tone) : null;

  return (
    <View style={[styles.body, compact ? styles.bodyCompact : null]}>
      <Text
        testID="kanban-card-title"
        numberOfLines={cards.title_lines}
        style={[
          styles.title,
          { color: title ? c.foreground : c.mutedForeground, fontFamily: sans },
          corner ? styles.titleCorner : null,
        ]}
      >
        {title || "—"}
      </Text>
      {typeof body === "string" && body && cards.body_lines > 0 ? (
        <View style={BodyIcon ? styles.bodyLine : null}>
          {BodyIcon ? (
            <View
              testID="kanban-card-body-icon"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.bodyIcon}
            >
              <BodyIcon size={14} color={c.mutedForeground} />
            </View>
          ) : null}
          <Text
            testID="kanban-card-body"
            numberOfLines={cards.body_lines}
            style={[
              styles.text,
              BodyIcon ? styles.flex : null,
              { color: c.mutedForeground, fontFamily: sans },
            ]}
          >
            {body}
          </Text>
        </View>
      ) : null}
      {shownTags.length ? (
        <View testID="kanban-card-tags" style={styles.wrap}>
          {shownTags.map((tag) => {
            const fill = tagFill(theme, tag);
            return (
              <View
                key={tag.key}
                testID={`kanban-card-tag:${tag.key}`}
                accessibilityLabel={tag.label}
                {...{ dataSet: { tone: tag.tone ?? undefined, color: tag.color } }}
                style={[
                  styles.tag,
                  fill.border
                    ? { borderColor: c.border, backgroundColor: fill.bg }
                    : { borderWidth: 0, backgroundColor: fill.bg },
                ]}
              >
                <Text numberOfLines={1} style={[styles.small, { color: fill.fg }]}>
                  {tag.label}
                </Text>
              </View>
            );
          })}
          {tags.length > shownTags.length ? (
            <Text
              testID="kanban-card-tags-more"
              style={[styles.small, { color: c.mutedForeground }]}
            >
              +{tags.length - shownTags.length}
            </Text>
          ) : null}
        </View>
      ) : null}
      {pill || due || people.length || footer.length ? (
        <View style={styles.foot}>
          {pill && typeof priority === "string" ? (
            <View
              testID={`kanban-card-priority-${tone}`}
              style={[styles.pill, { backgroundColor: pill.bg }]}
            >
              <Text style={[styles.pillText, { color: pill.fg }]}>{priority}</Text>
            </View>
          ) : null}
          {footer.length ? (
            <Text
              testID="kanban-card-footer"
              numberOfLines={1}
              style={[styles.small, styles.footer, { color: c.mutedForeground, fontFamily: mono }]}
            >
              {footer.join(" · ")}
            </Text>
          ) : null}
          {typeof due === "string" && due ? (
            <View
              testID={overdue ? "kanban-card-due-overdue" : "kanban-card-due"}
              accessibilityLabel={
                overdue
                  ? `${formatDate(due, intlLocale, datePatterns.date)}, ${t("APP", "KANBAN_OVERDUE")}`
                  : formatDate(due, intlLocale, datePatterns.date)
              }
              style={styles.due}
            >
              <CalendarDaysIcon size={12} color={overdue ? c.semDanger : c.mutedForeground} />
              <Text
                style={[
                  styles.small,
                  { color: overdue ? c.semDanger : c.mutedForeground },
                  overdue ? styles.strong : null,
                ]}
              >
                {formatDate(due, intlLocale, datePatterns.date)}
              </Text>
            </View>
          ) : null}
          <View style={styles.flex} />
          {people.length ? (
            <View
              testID="kanban-card-assignees"
              accessibilityLabel={people.join(", ")}
              style={styles.avatars}
            >
              {people.slice(0, MAX_AVATARS).map((name, i) => {
                const fill = toneFill(theme, avatarTone(name));
                return (
                  <View
                    key={name}
                    style={[
                      styles.avatar,
                      { backgroundColor: fill.bg, borderColor: c.surface },
                      i > 0 ? styles.overlap : null,
                    ]}
                  >
                    <Text style={[styles.avatarText, { color: fill.fg }]}>{initials(name)}</Text>
                  </View>
                );
              })}
              {people.length > MAX_AVATARS ? (
                <View
                  style={[
                    styles.avatar,
                    styles.overlap,
                    { backgroundColor: c.muted, borderColor: c.surface },
                  ]}
                >
                  <Text style={[styles.avatarText, { color: c.mutedForeground }]}>
                    +{people.length - MAX_AVATARS}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** The card's frame: the surface, the border, the priority's left border. */
export function useCardShell(tone: ColumnColor | null, opts: KanbanOptions) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const edge = opts.cards.show_priority_left_border && tone ? toneFill(theme, tone).fg : null;
  return {
    backgroundColor: c.surface,
    borderColor: c.border,
    borderRadius: theme.radius * 1.25,
    ...(edge ? { borderLeftWidth: 3, borderLeftColor: edge } : {}),
  };
}

export interface KanbanCardProps {
  row: Row;
  opts: KanbanOptions;
  schema: SchemaDoc;
  /** Drawn faded: it is the card being dragged. */
  lifted: boolean;
  onOpen: (row: Row) => void;
  onMenu: (row: Row) => void;
  /** A long-press lifts the card (absent when the board is read-only). */
  onLift?: ((row: Row, e: GestureResponderEvent) => void) | undefined;
  /** The finger left without the board taking the drag. */
  onPressOut?: (() => void) | undefined;
  /** "Move to…" for a screen reader (an accessibility action). */
  onMoveTo?: ((row: Row) => void) | undefined;
  /** Where the card is drawn in its column's content (the board finds drop slots by it). */
  onLayout?: ((e: LayoutChangeEvent) => void) | undefined;
  children?: ReactNode;
}

/** A card in its column: tap → detail, long-press → lift, "⋮" → the card menu. */
export function KanbanCard(props: KanbanCardProps) {
  const { row, opts, schema, lifted, onLift, onMoveTo } = props;
  const { IconButton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const kt = useKitT();
  const shell = useCardShell(cardTone(row, opts, schema), opts);
  const id = row.__meta.id;
  const title = String(row[opts.card.title_field] ?? "");
  return (
    <View
      testID={`kanban-card:${id}`}
      onLayout={props.onLayout}
      style={[styles.card, shell, lifted ? styles.lifted : null]}
    >
      <Pressable
        testID="kanban-card-press"
        accessibilityRole="button"
        accessibilityLabel={title || "—"}
        accessibilityHint={onLift ? kt("KANBAN_DRAG_HINT") : undefined}
        {...(onMoveTo
          ? {
              accessibilityActions: [{ name: "move", label: kt("MOVE_TO") }],
              onAccessibilityAction: (e) => {
                if (e.nativeEvent.actionName === "move") onMoveTo(row);
              },
            }
          : {})}
        onPress={() => props.onOpen(row)}
        {...(onLift ? { onLongPress: (e: GestureResponderEvent) => onLift(row, e) } : {})}
        delayLongPress={300}
        {...(props.onPressOut ? { onPressOut: props.onPressOut } : {})}
        style={({ pressed }) => (pressed ? { backgroundColor: c.hover } : null)}
      >
        <KanbanCardBody row={row} opts={opts} schema={schema} corner />
      </Pressable>
      <View style={styles.corner}>
        <IconButton
          testID="kanban-card-menu"
          icon={EllipsisVerticalIcon}
          label={`${kt("CARD_MENU")}: ${title}`}
          variant="ghost"
          onPress={() => props.onMenu(row)}
        />
      </View>
    </View>
  );
}

/** A quick-added card until the server row arrives. */
export function PendingCard({ title }: { title: string }) {
  const { Spinner } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <View
      testID="kanban-pending-card"
      style={[
        styles.pending,
        { borderColor: c.borderStrong, backgroundColor: c.surface, borderRadius: theme.radius },
      ]}
    >
      <Spinner />
      <Text numberOfLines={1} style={[styles.text, styles.flex, { color: c.mutedForeground }]}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, overflow: "hidden" },
  lifted: { opacity: 0.35 },
  body: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  bodyCompact: { paddingHorizontal: 10, paddingVertical: 7, gap: 4 },
  title: { fontSize: 14, lineHeight: 19, fontWeight: "600" },
  titleCorner: { paddingRight: 32 },
  text: { fontSize: 12.5, lineHeight: 18 },
  small: { fontSize: 11.5 },
  bodyLine: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  // 14 px on the first line of an 18 px line height.
  bodyIcon: { paddingTop: 2 },
  strong: { fontWeight: "600" },
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  tag: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  foot: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 22 },
  pill: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  pillText: { fontSize: 11.5, fontWeight: "600" },
  footer: { flexShrink: 1, fontVariant: ["tabular-nums"] },
  due: { flexDirection: "row", alignItems: "center", gap: 3 },
  flex: { flex: 1 },
  avatars: { flexDirection: "row" },
  avatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  overlap: { marginLeft: -6 },
  avatarText: { fontSize: 9, fontWeight: "700" },
  corner: { position: "absolute", top: -2, right: -4 },
  pending: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
