// The cards renderer on React Native (spec 2026-11-30 §5.4): one column under 600 dp, then as
// many as fit the web's minimum card widths (`card_options.size`); an image or initials avatar,
// the title, the subtitle, the meta fields, the metric, the sparkline and the `row_color` edge.
// Slots, initials, avatar tones and the metric's text are headless' card model; every value is
// drawn by `CellValue`, so a card shows it as the table does. Both paging modes: `infinite`
// loads the next page near the end and refreshes on a pull; `pages` shows the page the data view's
// pager picked. Lookups read their labels from one batch per field for the cards loaded. The row
// gesture rules (`useRowGestures`, §5.2): a tap activates, drills down, or opens the record
// sheet; a long-press opens the row menu, and so does the "⋮" in the card's corner when
// activation or a drill-down claims the tap.
//
// A recycling `FlashList`, as the table's: a card that scrolls out is reused for the one that
// scrolls in. A `FlatList` mounts every card's views anew and unmounts them behind the window;
// on Android that left native memory behind which the garbage collectors gave back late or not
// at all (a Java GC freed part of it; the rest stayed with the list unmounted), about 0.45 MB per
// card scrolled past, so flinging through a long folder (mailbox-050's 5,000 newsletters) grew
// the app until the system killed it. Recycled, the same fling stays flat (TCKXEHF5DD).
import { type DescribeResponse, lookupOf, type Row } from "@jsudc/core";
import {
  avatarTone,
  CARD_MIN_WIDTH,
  type CardSlots,
  cardSlots,
  displayText,
  initials,
  isBlank,
  LookupBatchContext,
  metricText,
  type RowTone,
  renderKind,
  resolveRowColor,
  useLookupBatch,
  useLookupLabels,
  useTimezone,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { FlashList, type FlashListRef, type ListRenderItemInfo } from "@shopify/flash-list";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  type LayoutChangeEvent,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { CellValue } from "../cells/CellValue.js";
import { Sparkline } from "../cells/Sparkline.js";
import { toneFill } from "../cells/tone.js";
import { FolderLabel } from "../data-view/FolderBar.js";
import { EmptyState, ErrorState } from "../data-view/states.js";
import { useNativeUiKit } from "../kit/context.js";
import type { RendererProps } from "../renderers/types.js";
import { RowCheckbox, RowEndActions, SwipeRow } from "../rows/RowActionParts.js";
import { type RowGestures, useRowGestures } from "../rows/rowTap.js";
import { type ScrollTapGuard, useScrollTapGuard } from "../rows/scrollGuard.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

/** Under this width the cards are one column, dp (the spec's phone breakpoint). */
export const CARDS_ONE_COLUMN_BELOW = 600;
/** The padding around the grid and the gap between cards, dp. */
const PAD = 12;
const GAP = 12;
const SKELETON_CARDS = 6;

/**
 * How many columns of cards fit `width` dp: one under 600 dp, else as many as the web's minimum
 * card width for `size` allows (at least one).
 */
export function cardColumns(width: number, size: CardSlots["size"]): number {
  if (width < CARDS_ONE_COLUMN_BELOW) return 1;
  const inner = width - 2 * PAD;
  return Math.max(1, Math.floor((inner + GAP) / (CARD_MIN_WIDTH[size] + GAP)));
}

/**
 * The rows as cards, from `view.card_options`.
 */
export function CardsRenderer(props: RendererProps) {
  const { collection, describe, data, mode } = props;
  const { view } = describe;
  const { Spinner } = useNativeUiKit();
  const { t, intlLocale } = useI18n();
  const theme = useUdcTheme();
  const slots = useMemo(() => cardSlots(view), [view]);
  // A tap that only stops a scroll does not reach the card.
  const scrollGuard = useScrollTapGuard();
  const gestures = useRowGestures(props);
  // One lookup batch per field a card shows, for the cards loaded.
  const lookupFields = useMemo(
    () =>
      [slots.title, slots.subtitle, ...slots.meta]
        .filter((c): c is NonNullable<typeof c> => c !== undefined && c !== null)
        .map((c) => c.field),
    [slots],
  );
  const lookups = useLookupBatch(data.rows, describe.schema, lookupFields);
  // The window's width until the pane is measured (the first layout refines it).
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width);
  const [pulled, setPulled] = useState(false);
  const list = useRef<FlashListRef<Row | number>>(null);
  const cols = width > 0 ? cardColumns(width, slots.size) : 1;
  const cardWidth = width > 0 ? (width - 2 * PAD - GAP * (cols - 1)) / cols : 0;

  // A different query or (pages mode) another page starts at the top.
  useEffect(() => {
    if (props.resetKey) list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [props.resetKey]);
  useEffect(() => {
    if (pulled && !data.isFetching) setPulled(false);
  }, [pulled, data.isFetching]);

  const showSkeleton = data.isLoading && data.rows.length === 0;
  const showError = data.error !== null && data.rows.length === 0;
  const showEmpty = !showSkeleton && !showError && data.rows.length === 0;
  const total = data.total ?? data.rows.length;
  const items: (Row | number)[] = showSkeleton
    ? Array.from({ length: SKELETON_CARDS }, (_, i) => i)
    : data.rows;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };
  const folder = props.folder;
  const rowColor = view.row_color;
  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Row | number>) => (
      // The gaps are the cell's own: FlashList has no `columnWrapperStyle` or `gap`.
      <View style={styles.cell}>
        {typeof item === "number" ? (
          <SkeletonCard width={cardWidth} meta={slots.meta.length} seed={item} />
        ) : (
          <Card
            row={item}
            slots={slots}
            describe={describe}
            collection={collection}
            width={cardWidth}
            tone={resolveRowColor(item, rowColor)}
            gestures={gestures}
            press={scrollGuard}
            folder={folder}
          />
        )}
      </View>
    ),
    [cardWidth, slots, describe, collection, rowColor, gestures, scrollGuard, folder],
  );

  return (
    <LookupBatchContext.Provider value={lookups}>
      <View testID="cards" style={styles.root} onLayout={onLayout}>
        {showError && data.error ? (
          <ErrorState error={data.error} onRetry={() => void data.refetch()} />
        ) : showEmpty ? (
          <EmptyState
            collection={collection}
            filtered={props.filtered}
            onClear={props.onClearFilters}
          />
        ) : (
          <FlashList
            ref={list}
            testID="cards-scroll"
            // A new column count is a new list.
            key={`cols-${cols}`}
            data={items}
            numColumns={cols}
            // The rows draw the selection, the active row and the running actions: a new
            // `gestures` re-renders them (FlashList re-renders on `data` alone otherwise).
            extraData={gestures}
            keyExtractor={(item) =>
              typeof item === "number" ? `skeleton-${item}` : item.__meta.id
            }
            // Skeleton cards are not recycled into data cards, nor the other way round.
            getItemType={(item) => (typeof item === "number" ? "skeleton" : "card")}
            contentContainerStyle={styles.content}
            onScroll={scrollGuard.onScroll}
            scrollEventThrottle={16}
            // Cards drawn ahead of a fling: about a screen and a half each way.
            drawDistance={Math.round(window.height * 1.5)}
            // A refetch replaces the rows; the list does not hold a scroll anchor in them.
            maintainVisibleContentPosition={{ disabled: true }}
            renderItem={renderItem}
            onEndReachedThreshold={0.6}
            onEndReached={() => {
              if (mode === "infinite" && data.hasNextPage && !data.isFetchingNextPage) {
                void data.fetchNextPage();
              }
            }}
            refreshControl={
              <RefreshControl
                refreshing={pulled && data.isFetching && !data.isFetchingNextPage}
                onRefresh={() => {
                  setPulled(true);
                  void data.refetch();
                }}
                colors={[theme.colors.primary]}
                tintColor={theme.colors.primary}
              />
            }
            ListFooterComponent={
              mode === "infinite" && data.rows.length > 0 ? (
                <View testID="infinite-footer" style={styles.infinite}>
                  {data.isFetchingNextPage ? (
                    <>
                      <Spinner />
                      <Text style={[styles.infiniteText, { color: theme.colors.mutedForeground }]}>
                        {t("APP", "LOADING_MORE")}
                      </Text>
                    </>
                  ) : data.hasNextPage ? null : (
                    <Text style={[styles.infiniteText, { color: theme.colors.mutedForeground }]}>
                      {t("APP", "ALL_LOADED", {
                        total: new Intl.NumberFormat(intlLocale).format(total),
                      })}
                    </Text>
                  )}
                </View>
              ) : undefined
            }
          />
        )}
      </View>
    </LookupBatchContext.Provider>
  );
}

function Card({
  row,
  slots,
  describe,
  collection,
  width,
  tone,
  gestures,
  press,
  folder,
}: {
  row: Row;
  slots: CardSlots;
  describe: DescribeResponse;
  collection: string;
  width: number;
  tone: RowTone | null;
  gestures: RowGestures;
  press: Pick<ScrollTapGuard, "pressIn" | "isTap">;
  /** A folder listing: the title carries the folder or file icon (React Native 16/19). */
  folder?: RendererProps["folder"];
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t, locale, intlLocale, datePatterns } = useI18n();
  const { timeZone } = useTimezone();
  const { schema } = describe;
  const section = `TBL_${collection.toUpperCase()}`;
  // A title or subtitle that is a lookup reads as its target's label.
  const titleLabels = useLookupLabels(
    schema.fields[slots.title.field],
    row[slots.title.field],
    slots.title.field,
  );
  const subtitleField = slots.subtitle?.field;
  const subtitleLabels = useLookupLabels(
    subtitleField ? schema.fields[subtitleField] : undefined,
    subtitleField ? row[subtitleField] : undefined,
    subtitleField,
  );
  const text = (col: CardSlots["title"]) => {
    const v = row[col.field];
    if (isBlank(v)) return "";
    if (lookupOf(schema.fields[col.field])) {
      return (col.field === slots.title.field ? titleLabels : subtitleLabels).join(", ");
    }
    return displayText(
      v,
      col,
      renderKind(col, schema.fields[col.field]),
      locale,
      intlLocale,
      timeZone,
      datePatterns,
    );
  };
  const title = text(slots.title);
  const subtitle = slots.subtitle ? text(slots.subtitle) : "";
  const image = slots.image ? row[slots.image] : null;
  const hasImage = typeof image === "string" && image !== "";
  const cover = hasImage && slots.imageStyle === "cover";
  const edge = tone?.color ?? tone?.bg;
  const avatar = toneFill(theme, avatarTone(title));
  const sans = fontFamilyOf(theme, "sans");
  const titleText = (
    <Text
      testID="card-title"
      numberOfLines={1}
      style={[styles.title, { color: title ? c.foreground : c.mutedForeground, fontFamily: sans }]}
    >
      {title || "—"}
    </Text>
  );
  // Two meta fields side by side once the card is wide enough for both.
  const metaHalf = width >= 300;
  const sparkWidth = slots.sparkline
    ? Math.max(40, Math.min(slots.sparkline.width, width - 32))
    : 0;

  // The corner: the checkbox while selecting, else the `inline` buttons and the "⋮".
  const cornerSlots = gestures.selecting
    ? 1
    : gestures.inlineSlots + (gestures.menuButton && gestures.openMenu !== null ? 1 : 0);
  const id = row.__meta.id;
  const active = gestures.activeRowId === id;
  const selected = gestures.selecting && gestures.isSelected(id);
  const cardStyle = [
    styles.card,
    {
      width,
      backgroundColor: active || selected ? c.selected : c.surface,
      borderColor: active || selected ? c.primary : c.border,
      borderRadius: theme.radius * 1.5,
    },
  ];
  const state = {
    selected: active || selected,
    ...(gestures.selecting ? { checked: selected } : {}),
  };
  const content = (
    <>
      {edge && edge !== "default" ? (
        <View
          testID={`card-accent-${edge}`}
          style={[styles.accent, { backgroundColor: toneFill(theme, edge).fg }]}
        />
      ) : null}
      {cover ? (
        <Image
          testID="card-cover"
          source={{ uri: image as string }}
          style={[styles.cover, { backgroundColor: c.muted, borderBottomColor: c.border }]}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View style={[styles.head, cornerSlots ? { paddingRight: 44 * cornerSlots - 8 } : null]}>
        {hasImage && !cover ? (
          <Image
            testID="card-image-avatar"
            source={{ uri: image as string }}
            style={[styles.imageAvatar, { backgroundColor: c.muted, borderColor: c.border }]}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        {/* A folder listing's card carries its folder or file icon instead of initials. */}
        {hasImage || folder ? null : (
          <View
            testID="card-avatar"
            style={[styles.avatar, { backgroundColor: avatar.bg, borderRadius: theme.radius }]}
          >
            <Text style={[styles.avatarText, { color: avatar.fg, fontFamily: sans }]}>
              {initials(title)}
            </Text>
          </View>
        )}
        <View style={styles.titles}>
          {folder ? (
            <FolderLabel row={row} nav={folder}>
              {titleText}
            </FolderLabel>
          ) : (
            titleText
          )}
          {slots.subtitle ? (
            <Text
              testID="card-subtitle"
              numberOfLines={1}
              style={[styles.subtitle, { color: c.mutedForeground }]}
            >
              {subtitle ? `${t(section, slots.subtitle.field)} ${subtitle}` : "—"}
            </Text>
          ) : null}
        </View>
      </View>
      {slots.metric ? (
        <View testID="card-metric" style={[styles.metric, { borderTopColor: c.border }]}>
          <Text style={[styles.metaLabel, { color: c.mutedForeground }]}>
            {slots.metric.label ?? t(section, slots.metric.field)}
          </Text>
          <Text
            testID="card-metric-value"
            style={[styles.metricValue, { color: c.foreground, fontFamily: sans }]}
          >
            {metricText(row[slots.metric.field], slots.metric, intlLocale) ?? "—"}
          </Text>
        </View>
      ) : null}
      {slots.meta.length ? (
        <View style={[styles.meta, { borderTopColor: c.border }]}>
          {slots.meta.map((col) => (
            <View
              key={col.field}
              testID={`card-meta-${col.field}`}
              style={[styles.metaItem, metaHalf ? styles.metaHalf : null]}
            >
              <Text numberOfLines={1} style={[styles.metaLabel, { color: c.mutedForeground }]}>
                {t(section, col.field).toLocaleUpperCase(locale)}
              </Text>
              <CellValue
                value={row[col.field]}
                column={{ ...col, align: undefined }}
                def={schema.fields[col.field]}
                row={row}
                collection={collection}
                surface="card"
              />
            </View>
          ))}
        </View>
      ) : null}
      {slots.sparkline ? (
        <View testID="card-sparkline" style={[styles.spark, { borderTopColor: c.border }]}>
          <Sparkline
            value={row[slots.sparkline.field]}
            width={sparkWidth}
            height={slots.sparkline.height}
            format={(n) =>
              slots.metric ? (metricText(n, slots.metric, intlLocale) ?? "") : String(n)
            }
          />
        </View>
      ) : null}
    </>
  );
  const { tap, longPress } = gestures;
  const corner = cornerSlots ? (
    <View style={styles.menu}>
      {gestures.selecting ? (
        <RowCheckbox row={row} gestures={gestures} />
      ) : (
        <RowEndActions row={row} gestures={gestures} />
      )}
    </View>
  ) : null;
  const body =
    !tap && !longPress ? (
      <View testID="card" accessibilityState={state} style={cardStyle}>
        {content}
        {corner}
      </View>
    ) : (
      <Pressable
        testID="card"
        accessibilityRole="button"
        accessibilityState={state}
        {...(tap ? { onPress: (e) => press.isTap(e) && tap(row) } : {})}
        {...(longPress ? { onLongPress: () => longPress(row) } : {})}
        onPressIn={press.pressIn}
        style={({ pressed }) => [cardStyle, pressed ? { backgroundColor: c.hover } : null]}
      >
        {content}
        {corner}
      </Pressable>
    );
  return (
    <SwipeRow row={row} gestures={gestures} style={{ width, borderRadius: theme.radius * 1.5 }}>
      {body}
    </SwipeRow>
  );
}

function SkeletonCard({ width, meta, seed }: { width: number; meta: number; seed: number }) {
  const { Skeleton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <View
      testID="skeleton-card"
      style={[
        styles.card,
        {
          width,
          backgroundColor: c.surface,
          borderColor: c.border,
          borderRadius: theme.radius * 1.5,
        },
      ]}
    >
      <View style={styles.head}>
        <Skeleton width={36} height={36} radius={theme.radius} />
        <View style={[styles.titles, { gap: 6 }]}>
          <Skeleton height={14} width={`${55 + ((seed * 17) % 35)}%`} />
          <Skeleton height={10} width="33%" />
        </View>
      </View>
      <View style={[styles.meta, { borderTopColor: c.border, gap: 10 }]}>
        {Array.from({ length: Math.max(2, meta) }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
          <Skeleton key={i} height={12} width={`${30 + ((seed + i * 11) % 40)}%`} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // With the cells' half gap on each side and a full one below: PAD around the grid, GAP between.
  content: {
    paddingHorizontal: PAD - GAP / 2,
    paddingTop: PAD,
    paddingBottom: PAD - GAP,
  },
  cell: { paddingHorizontal: GAP / 2, paddingBottom: GAP },
  card: { borderWidth: 1, overflow: "hidden" },
  accent: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3, zIndex: 1 },
  cover: { width: "100%", aspectRatio: 16 / 9, borderBottomWidth: 1 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  avatar: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 13, fontWeight: "600" },
  imageAvatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 1 },
  titles: { flex: 1, minWidth: 0 },
  menu: { position: "absolute", top: 2, right: 2 },
  title: { fontSize: 15, fontWeight: "600", letterSpacing: -0.1 },
  subtitle: { fontSize: 12, marginTop: 1, fontVariant: ["tabular-nums"] },
  metric: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  metricValue: { fontSize: 20, fontWeight: "600", fontVariant: ["tabular-nums"] },
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 10,
    rowGap: 8,
  },
  metaItem: { width: "100%", gap: 2, paddingRight: 8 },
  metaHalf: { width: "50%" },
  metaLabel: { fontSize: 10.5, fontWeight: "500", letterSpacing: 0.3 },
  spark: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingVertical: 10 },
  infinite: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
  },
  infiniteText: { fontSize: 12 },
});
