// The table renderer on React Native (spec 2026-11-30 §5.4, §8.2). One vertical, recycling
// `FlashList` of fixed-height rows inside one horizontal `ScrollView`, so the header and the body
// move sideways together. The pinned columns are translated by the horizontal offset (an
// `Animated.event` on the native driver), so they stay where they are while the rest scrolls
// under them, without a second list to keep in step; once something is scrolled under them, an
// edge shadow shows. Widths, `hide_below` and the pinned share are `tableLayout` against the
// measured pane. Every value is drawn by `CellValue`; a sortable header cycles asc → desc → none
// on a tap (`onSort`, headless' `cycleSort`; asc → desc → asc with the view's `sort_cycle:
// toggle`), multi-sort stays in the sort sheet. Both paging
// modes, skeleton rows, the empty and error states of the shell. Lookup cells read their labels
// from one batch per lookup column for the rows loaded (`useLookupBatch`). The row gesture rules
// (`useRowGestures`, §5.2): a tap activates, drills down, or opens the record sheet, on the
// tapped field when that cell edits; a long-press opens the row menu; a narrow pinned-right "⋮"
// column opens it too when activation or a drill-down claims the tap, or the view's row actions
// are `menu` or `hover`. Selection, actions and activation (React Native 10/19): while selecting a
// pinned-left checkbox column shows and a tap toggles; `inline` row actions are icon buttons in
// the pinned-right column; a swipe left shows the row's tray when the table does not scroll
// sideways (it would be the table's scroll otherwise; the "⋮" carries the same actions); the
// active and the selected rows are drawn in the `selected` tone.
import { type Row, resolveTableHeader, type SortKey } from "@jsudc/core";
import {
  columnSortable,
  LookupBatchContext,
  type RowTone,
  resolveCellTone,
  resolveRowColor,
  sourceSortable,
  useLookupBatch,
} from "@jsudc/react/headless";
import { tableSection, useI18n } from "@jsudc/react/i18n";
import { FlashList, type FlashListRef, type ListRenderItemInfo } from "@shopify/flash-list";
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from "lucide-react-native";
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  type LayoutChangeEvent,
  PixelRatio,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Defs, LinearGradient, Rect, Stop, Svg } from "react-native-svg";
import { CellValue } from "../cells/CellValue.js";
import { toneFill } from "../cells/tone.js";
import { FolderLabel } from "../data-view/FolderBar.js";
import { EmptyState, ErrorState } from "../data-view/states.js";
import { useNativeUiKit } from "../kit/context.js";
import type { RendererProps } from "../renderers/types.js";
import { RowCheckbox, RowEndActions, SwipeRow } from "../rows/RowActionParts.js";
import { type RowGestures, useRowGestures } from "../rows/rowTap.js";
import { type ScrollTapGuard, useScrollTapGuard } from "../rows/scrollGuard.js";
import type { UdcTheme } from "../theme/css.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { type TableColumn, type TableLayout, tableLayout } from "./layout.js";

/** The header row's height, dp. */
export const TABLE_HEADER_HEIGHT = 40;
const SKELETON_ROWS = 12;
/** A cell's side padding, dp. */
const CELL_PAD = 12;
/** How far the edge shadow reaches over the scrolled columns, dp. */
const SHADOW = 10;
/** The "⋮" column's width, dp (a touch target); an `inline` action button takes as much. */
export const ROW_MENU_COLUMN_WIDTH = 44;
/** The checkbox column's width while selecting, dp. */
export const SELECT_COLUMN_WIDTH = 44;

type Item = Row | number;
type AnimatedX = Animated.AnimatedInterpolation<number> | number;

/** What every row of one render shares (memoised, so a row re-renders only when it changes). */
interface RowContext {
  layout: TableLayout;
  /** `layout.rowHeight` rounded to whole device pixels. */
  rowHeight: number;
  leftX: AnimatedX;
  rightX: AnimatedX;
  collection: string;
  rowColor: RendererProps["describe"]["view"]["row_color"];
  theme: UdcTheme;
  contentWidth: number;
  /** What a tap, a long-press and the "⋮" button do. */
  gestures: RowGestures;
  /** The "⋮" column's width (and the `inline` buttons'); 0 without it. */
  menuWidth: number;
  /** The checkbox column's width; 0 unless selecting. */
  selectWidth: number;
  /** A swipe left shows the row's tray (the table does not scroll sideways). */
  swipes: boolean;
  /** Where a press went down and came up (a swipe is not a tap). */
  press: Pick<ScrollTapGuard, "pressIn" | "isTap">;
  /** A folder listing: the label column draws the folder or file icon (React Native 16/19). */
  folder: RendererProps["folder"];
}

/**
 * The rows as a table, from `view.columns`.
 */
export function TableRenderer(props: RendererProps) {
  const { collection, describe, data, mode, sort } = props;
  const { Spinner } = useNativeUiKit();
  const { t, intlLocale } = useI18n();
  const theme = useUdcTheme();
  const window = useWindowDimensions();
  // The window's width until the pane is measured (the first layout refines it).
  const [paneWidth, setPaneWidth] = useState(window.width);
  const [pulled, setPulled] = useState(false);
  const list = useRef<FlashListRef<Item>>(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  // A tap that only stops a scroll (vertical or sideways) does not reach the row.
  const scrollGuard = useScrollTapGuard();
  const gestures = useRowGestures(props);
  const menuWidth = ((gestures.menuButton ? 1 : 0) + gestures.inlineSlots) * ROW_MENU_COLUMN_WIDTH;
  const selectWidth = gestures.selecting ? SELECT_COLUMN_WIDTH : 0;
  const layout = useMemo(
    () => tableLayout(describe, paneWidth, menuWidth + selectWidth),
    [describe, paneWidth, menuWidth, selectWidth],
  );
  // One lookup batch per lookup column for the rows loaded, not one call per cell.
  const lookupFields = useMemo(
    () => describe.view.columns.map((c) => c.field),
    [describe.view.columns],
  );
  const lookups = useLookupBatch(data.rows, describe.schema, lookupFields);
  const totalWidth = layout.totalWidth + menuWidth + selectWidth;
  const contentWidth = Math.max(totalWidth, paneWidth);
  const maxScroll = Math.max(0, totalWidth - paneWidth);
  const { leftX, rightX, leftShadow, rightShadow } = useMemo(() => {
    if (maxScroll <= 0) return { leftX: 0, rightX: 0, leftShadow: 0, rightShadow: 0 };
    const range = [0, maxScroll];
    const fade = Math.min(SHADOW, maxScroll);
    return {
      leftX: scrollX.interpolate({ inputRange: range, outputRange: range, extrapolate: "clamp" }),
      rightX: scrollX.interpolate({
        inputRange: range,
        outputRange: [-maxScroll, 0],
        extrapolate: "clamp",
      }),
      leftShadow: scrollX.interpolate({
        inputRange: [0, fade],
        outputRange: [0, 1],
        extrapolate: "clamp",
      }),
      rightShadow: scrollX.interpolate({
        inputRange: [maxScroll - fade, maxScroll],
        outputRange: [1, 0],
        extrapolate: "clamp",
      }),
    };
  }, [scrollX, maxScroll]);
  const onScrollX = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
        listener: scrollGuard.onScroll,
      }),
    [scrollX, scrollGuard],
  );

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
  const items: Item[] = useMemo(
    () =>
      showSkeleton ? Array.from({ length: SKELETON_ROWS }, (_, i) => i) : (data.rows as Item[]),
    [showSkeleton, data.rows],
  );

  // Whole device pixels, so every row starts on a pixel and its hairline is drawn (36 dp is
  // 94.5 px at 2.625).
  const rowHeight = PixelRatio.roundToNearestPixel(layout.rowHeight);
  const ctx = useMemo<RowContext>(
    () => ({
      layout,
      rowHeight,
      leftX,
      rightX,
      collection,
      rowColor: describe.view.row_color,
      theme,
      contentWidth,
      gestures,
      menuWidth,
      selectWidth,
      swipes: maxScroll <= 0,
      press: scrollGuard,
      folder: props.folder,
    }),
    [
      props.folder,
      layout,
      rowHeight,
      leftX,
      rightX,
      collection,
      describe.view.row_color,
      theme,
      contentWidth,
      gestures,
      menuWidth,
      selectWidth,
      maxScroll,
      scrollGuard,
    ],
  );
  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Item>) =>
      typeof item === "number" ? (
        <SkeletonRow ctx={ctx} seed={item} />
      ) : (
        <TableRow row={item} ctx={ctx} />
      ),
    [ctx],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== paneWidth) setPaneWidth(w);
  };

  if (showError && data.error) {
    return (
      <View testID="table" style={styles.root} onLayout={onLayout}>
        <ErrorState error={data.error} onRetry={() => void data.refetch()} />
      </View>
    );
  }
  if (showEmpty) {
    return (
      <View testID="table" style={styles.root} onLayout={onLayout}>
        <EmptyState
          collection={collection}
          filtered={props.filtered}
          onClear={props.onClearFilters}
        />
      </View>
    );
  }

  const muted = theme.colors.mutedForeground;
  return (
    <LookupBatchContext.Provider value={lookups}>
      <View
        testID="table"
        style={[styles.root, { backgroundColor: theme.colors.surface }]}
        onLayout={onLayout}
      >
        <Animated.ScrollView
          testID="table-hscroll"
          horizontal
          bounces={false}
          overScrollMode="never"
          directionalLockEnabled
          // Nothing to scroll sideways: a sideways drag is the row's swipe.
          scrollEnabled={maxScroll > 0}
          scrollEventThrottle={16}
          onScroll={onScrollX}
          showsHorizontalScrollIndicator={maxScroll > 0}
        >
          <View style={[styles.content, { width: contentWidth }]}>
            <HeaderRow
              ctx={ctx}
              sort={sort}
              onSort={props.onSort}
              sortable={sourceSortable(describe)}
              markers={resolveTableHeader(describe.view).required_markers}
            />
            <FlashList
              ref={list}
              testID="table-scroll"
              style={styles.body}
              data={items}
              keyExtractor={(item) =>
                typeof item === "number" ? `skeleton-${item}` : item.__meta.id
              }
              renderItem={renderItem}
              // The rows draw the selection, the active row and the running actions.
              extraData={ctx}
              onScroll={scrollGuard.onScroll}
              scrollEventThrottle={16}
              // Skeleton rows are not recycled into data rows, nor the other way round.
              getItemType={(item) => (typeof item === "number" ? "skeleton" : "row")}
              // Rows drawn ahead of a fling: about a screen and a half each way.
              drawDistance={Math.round(window.height * 1.5)}
              // A refetch replaces the rows; the list does not hold a scroll anchor in them.
              maintainVisibleContentPosition={{ disabled: true }}
              onEndReachedThreshold={0.8}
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
                  // The width of the pane and held in it, so the text stays centred while the
                  // table is scrolled sideways.
                  <Animated.View
                    testID="infinite-footer"
                    style={[
                      styles.infinite,
                      { width: paneWidth, transform: [{ translateX: leftX }] },
                    ]}
                  >
                    {data.isFetchingNextPage ? (
                      <>
                        <Spinner />
                        <Text style={[styles.infiniteText, { color: muted }]}>
                          {t("APP", "LOADING_MORE")}
                        </Text>
                      </>
                    ) : data.hasNextPage ? null : (
                      <Text style={[styles.infiniteText, { color: muted }]}>
                        {t("APP", "ALL_LOADED", {
                          total: new Intl.NumberFormat(intlLocale).format(total),
                        })}
                      </Text>
                    )}
                  </Animated.View>
                ) : undefined
              }
            />
          </View>
        </Animated.ScrollView>
        {layout.leftWidth + selectWidth > 0 && maxScroll > 0 ? (
          <EdgeShadow
            side="left"
            at={layout.leftWidth + selectWidth}
            opacity={leftShadow}
            theme={theme}
          />
        ) : null}
        {layout.rightWidth + menuWidth > 0 && maxScroll > 0 ? (
          <EdgeShadow
            side="right"
            at={layout.rightWidth + menuWidth}
            opacity={rightShadow}
            theme={theme}
          />
        ) : null}
      </View>
    </LookupBatchContext.Provider>
  );
}

/** The groups of a row, each column at its width; the pinned groups ride the scroll offset. */
function Groups({
  ctx,
  cell,
  background,
  menu,
  select,
}: {
  ctx: RowContext;
  cell: (c: TableColumn) => ReactNode;
  background: string;
  /** What the "⋮" column holds in this row (the button, or the header's blank). */
  menu?: ReactNode;
  /** What the checkbox column holds in this row while selecting. */
  select?: ReactNode;
}) {
  const { layout, menuWidth, selectWidth } = ctx;
  return (
    <>
      {layout.left.length || selectWidth ? (
        <Animated.View
          testID="pinned-left"
          style={[
            styles.group,
            styles.pinned,
            { width: layout.leftWidth + selectWidth, backgroundColor: background },
            { transform: [{ translateX: ctx.leftX }] },
          ]}
        >
          {selectWidth ? (
            <View style={[styles.menuCell, { width: selectWidth }]}>{select ?? null}</View>
          ) : null}
          {layout.left.map(cell)}
        </Animated.View>
      ) : null}
      <View style={styles.group}>{layout.center.map(cell)}</View>
      {/* Narrower than the pane, the pinned-right group still sits at its right edge. */}
      <View style={styles.spacer} />
      {layout.right.length || menuWidth ? (
        <Animated.View
          testID="pinned-right"
          style={[
            styles.group,
            styles.pinned,
            { width: layout.rightWidth + menuWidth, backgroundColor: background },
            { transform: [{ translateX: ctx.rightX }] },
          ]}
        >
          {layout.right.map(cell)}
          {menuWidth ? (
            <View style={[styles.menuCell, { width: menuWidth }]}>{menu ?? null}</View>
          ) : null}
        </Animated.View>
      ) : null}
    </>
  );
}

function HeaderRow({
  ctx,
  sort,
  onSort,
  sortable,
  markers,
}: {
  ctx: RowContext;
  sort: SortKey[];
  onSort: RendererProps["onSort"];
  sortable: ReadonlySet<string> | null;
  /** The `*` after a required field's label: the view's `required_markers` (M6). */
  markers: boolean;
}) {
  const { theme } = ctx;
  const c = theme.colors;
  const { t } = useI18n();
  const section = tableSection(ctx.collection);
  const sans = fontFamilyOf(theme, "sans");
  const cell = (col: TableColumn) => {
    const label = t(section, col.field);
    const at = sort.findIndex((k) => k.field === col.field);
    const dir = at >= 0 ? (sort[at]?.dir ?? "asc") : null;
    const canSort = columnSortable(col.config, col.def, sortable);
    const justify = justifyOf(col);
    const text = (
      <View style={[styles.headText, { justifyContent: justify }]}>
        <Text
          numberOfLines={1}
          style={[styles.head, { color: dir ? c.foreground : c.mutedForeground, fontFamily: sans }]}
        >
          {label}
        </Text>
        {markers && col.def?.required ? (
          <Text testID="required-marker" style={[styles.head, { color: c.semDanger }]}>
            *
          </Text>
        ) : null}
      </View>
    );
    const Icon = dir === "asc" ? ArrowUpIcon : dir === "desc" ? ArrowDownIcon : ChevronsUpDownIcon;
    return (
      <View
        key={col.id}
        testID={`th-${col.field}`}
        style={[styles.th, { width: col.width, borderRightColor: c.border }]}
      >
        {canSort ? (
          <Pressable
            testID={`sort-${col.field}`}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityValue={
              dir ? { text: t("APP", dir === "asc" ? "SORT_ASC" : "SORT_DESC") } : undefined
            }
            onPress={() => onSort(col.field, false)}
            style={({ pressed }) => [
              styles.thInner,
              { justifyContent: justify },
              pressed ? { backgroundColor: c.hover } : null,
            ]}
          >
            {text}
            <View
              testID={dir ? `sort-${dir}-${col.field}` : undefined}
              style={[styles.sortMark, dir ? null : styles.sortIdle]}
            >
              <Icon size={14} color={dir ? c.primary : c.mutedForeground} />
              {dir && sort.length > 1 ? (
                <Text style={[styles.sortIndex, { color: c.primary }]}>{at + 1}</Text>
              ) : null}
            </View>
          </Pressable>
        ) : (
          <View style={[styles.thInner, { justifyContent: justify }]}>{text}</View>
        )}
      </View>
    );
  };
  return (
    <View
      testID="table-header"
      style={[
        styles.row,
        { height: TABLE_HEADER_HEIGHT, backgroundColor: c.muted, borderBottomColor: c.border },
        { width: ctx.contentWidth },
      ]}
    >
      <Groups ctx={ctx} cell={cell} background={c.muted} />
    </View>
  );
}

const TableRow = memo(function TableRow({ row, ctx }: { row: Row; ctx: RowContext }) {
  const { theme, gestures } = ctx;
  const c = theme.colors;
  const tone = resolveRowColor(row, ctx.rowColor);
  const cell = (col: TableColumn) => (
    <BodyCell key={col.id} row={row} col={col} tone={tone} ctx={ctx} />
  );
  const id = row.__meta.id;
  const active = gestures.activeRowId === id;
  const selected = gestures.selecting && gestures.isSelected(id);
  const background = active || selected ? c.selected : c.surface;
  const style = [
    styles.row,
    {
      height: ctx.rowHeight,
      width: ctx.contentWidth,
      backgroundColor: background,
      borderBottomColor: c.border,
    },
  ];
  const state = {
    selected: active || selected,
    ...(gestures.selecting ? { checked: selected } : {}),
  };
  const { tap, longPress } = gestures;
  const menu = ctx.menuWidth ? <RowEndActions row={row} gestures={gestures} /> : null;
  const select = ctx.selectWidth ? <RowCheckbox row={row} gestures={gestures} /> : null;
  const body =
    !tap && !longPress ? (
      <View testID="row" accessibilityState={state} style={style}>
        <Groups ctx={ctx} cell={cell} background={background} menu={menu} select={select} />
      </View>
    ) : (
      <Pressable
        testID="row"
        accessibilityRole="button"
        accessibilityState={state}
        {...(tap ? { onPress: (e) => ctx.press.isTap(e) && tap(row) } : {})}
        {...(longPress ? { onLongPress: () => longPress(row) } : {})}
        onPressIn={ctx.press.pressIn}
        style={({ pressed }) => [style, pressed ? { backgroundColor: c.hover } : null]}
      >
        {({ pressed }) => (
          <Groups
            ctx={ctx}
            cell={cell}
            background={pressed ? c.hover : background}
            menu={menu}
            select={select}
          />
        )}
      </Pressable>
    );
  return (
    <SwipeRow
      row={row}
      gestures={gestures}
      enabled={ctx.swipes}
      style={{ height: ctx.rowHeight, width: ctx.contentWidth }}
    >
      {body}
    </SwipeRow>
  );
});

function BodyCell({
  row,
  col,
  tone,
  ctx,
}: {
  row: Row;
  col: TableColumn;
  tone: RowTone | null;
  ctx: RowContext;
}) {
  // The web paints a cell's `bg` over the whole cell, so the cell does, and CellValue only the
  // text colour. Most specific wins: the column's `cell_color` for this row (N10), its `color` /
  // `bg`, the row's `row_color`; worked out from the row's data on every render.
  const { color, bg } = resolveCellTone(row, col.config, tone);
  const fill = bg && bg !== "default" ? toneFill(ctx.theme, bg).bg : undefined;
  const { tap, longPress, editsOnTap } = ctx.gestures;
  const edits = tap !== null && editsOnTap(col.field);
  const cellValue = (
    <CellValue
      value={row[col.field]}
      column={{ ...col.config, color, bg: undefined }}
      def={col.def}
      row={row}
      collection={ctx.collection}
      rowTone={tone ? { ...tone, bg: undefined } : null}
      editable={edits}
    />
  );
  // A folder listing's label column: the folder, `..` or file icon before the name.
  const value =
    ctx.folder && col.field === ctx.folder.options.label_field ? (
      <FolderLabel row={row} nav={ctx.folder}>
        {cellValue}
      </FolderLabel>
    ) : (
      cellValue
    );
  const style = [styles.td, { width: col.width }, fill ? { backgroundColor: fill } : null];
  if (!edits) {
    return (
      <View testID={`cell-${col.field}`} style={style}>
        {value}
      </View>
    );
  }
  // Tap rule 5 on an editable cell: the record sheet, on this field.
  return (
    <Pressable
      testID={`cell-${col.field}`}
      accessibilityRole="button"
      onPress={(e) => ctx.press.isTap(e) && tap?.(row, col.field)}
      {...(longPress ? { onLongPress: () => longPress(row) } : {})}
      onPressIn={ctx.press.pressIn}
      style={({ pressed }) => [style, pressed ? { backgroundColor: ctx.theme.colors.hover } : null]}
    >
      {value}
    </Pressable>
  );
}

function SkeletonRow({ ctx, seed }: { ctx: RowContext; seed: number }) {
  const { Skeleton } = useNativeUiKit();
  const { theme } = ctx;
  const cell = (col: TableColumn, i: number) => (
    <View key={col.id} style={[styles.td, { width: col.width }]}>
      <Skeleton height={12} width={`${35 + ((seed * 13 + i * 29) % 50)}%`} />
    </View>
  );
  let i = 0;
  return (
    <View
      testID="skeleton-row"
      style={[
        styles.row,
        {
          height: ctx.rowHeight,
          width: ctx.contentWidth,
          backgroundColor: theme.colors.surface,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      <Groups ctx={ctx} cell={(col) => cell(col, i++)} background={theme.colors.surface} />
    </View>
  );
}

/** The shadow along a pinned group's inner edge, faded in once something is under it. */
function EdgeShadow({
  side,
  at,
  opacity,
  theme,
}: {
  side: "left" | "right";
  at: number;
  opacity: AnimatedX;
  theme: UdcTheme;
}) {
  // `#rrggbbaa`: the colour, and its alpha doubled at the edge (the web's gradient is 12 px wide).
  const pin = theme.colors.shadowPin;
  const color = pin.slice(0, 7);
  const alpha = Math.min(
    1,
    (pin.length === 9 ? Number.parseInt(pin.slice(7), 16) / 255 : 0.12) * 2,
  );
  const id = `pin-shadow-${side}`;
  return (
    <Animated.View
      testID={`table-edge-${side}`}
      pointerEvents="none"
      style={[styles.shadow, side === "left" ? { left: at } : { right: at }, { opacity }]}
    >
      <Svg width={SHADOW} height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={side === "left" ? alpha : 0} />
            <Stop offset="1" stopColor={color} stopOpacity={side === "left" ? 0 : alpha} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={SHADOW} height="100%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const justifyOf = (col: TableColumn) =>
  col.config.align === "right"
    ? "flex-end"
    : col.config.align === "center"
      ? "center"
      : "flex-start";

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden" },
  content: { flex: 1 },
  body: { flex: 1 },
  row: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth },
  group: { flexDirection: "row", height: "100%" },
  spacer: { flex: 1 },
  menuCell: { height: "100%", alignItems: "center", justifyContent: "center" },
  pinned: { zIndex: 2 },
  th: { height: "100%" },
  thInner: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: CELL_PAD,
  },
  headText: { flexDirection: "row", alignItems: "baseline", flexShrink: 1, minWidth: 0 },
  head: { fontSize: 12, fontWeight: "500", flexShrink: 1 },
  sortMark: { flexDirection: "row", alignItems: "center", flexShrink: 0 },
  sortIdle: { opacity: 0.45 },
  sortIndex: { fontSize: 10, fontWeight: "600", marginLeft: 1 },
  td: { height: "100%", justifyContent: "center", paddingHorizontal: CELL_PAD, overflow: "hidden" },
  shadow: { position: "absolute", top: 0, bottom: 0, width: SHADOW },
  infinite: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
  },
  infiniteText: { fontSize: 12 },
});
