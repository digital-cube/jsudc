// The row actions as a row draws them (React Native 10/19, spec 2026-11-30 §5.2): the swipe tray
// (`SwipeRow`, the phone's hover bar), the icon buttons of `row_actions_display: inline`, the "⋮"
// button with the per-row spinner, the selection checkbox. The table and the cards both use them.
//
// The swipe is the platform's responder system (`PanResponder` and `Animated` on the native
// driver), not a gesture-handler `Swipeable`: a row lives in a vertical list, and a horizontal
// drag past a slop claims the touch from the row's `Pressable` and from nothing else, so the
// list still scrolls and the row still taps. The tray's buttons are mounted only while the tray
// shows, so a hidden button is never found, pressed or read out.
import type { ActionDef, Row } from "@jsudc/core";
import { bareIconName, type RowActions, registeredByName } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import {
  ArchiveIcon,
  CheckIcon,
  ClockIcon,
  EllipsisVerticalIcon,
  FlagIcon,
  FolderInputIcon,
  MailIcon,
  MailOpenIcon,
  StarIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react-native";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { FALLBACK_ICON } from "../icons/lucide.js";
import { resolveIcon, useIconRegistry } from "../icons/registry.js";
import { useNativeUiKit } from "../kit/context.js";
import type { NativeIcon } from "../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import {
  inlineActionsOf,
  isDestructiveAction,
  type RowGestures,
  swipeActionsOf,
} from "./rowTap.js";

/** One tray button's width, dp. */
export const SWIPE_BUTTON_WIDTH = 76;
/** How far a finger moves sideways before the row takes the swipe, dp. */
export const SWIPE_SLOP = 12;
/** The accessibility action that shows a row's tray (what a screen reader offers for a swipe). */
export const SHOW_ACTIONS = "showActions";

/**
 * The icons a mailbox's actions name most, beyond the bundled `LUCIDE_ICONS`: the web's
 * `ACTION_ICONS` (its `BulkBar`), by bare name.
 */
export const ACTION_ICONS: Readonly<Record<string, NativeIcon>> = {
  archive: ArchiveIcon,
  check: CheckIcon,
  clock: ClockIcon,
  flag: FlagIcon,
  "folder-input": FolderInputIcon,
  mail: MailIcon,
  "mail-open": MailOpenIcon,
  star: StarIcon,
  tag: TagIcon,
  "trash-2": Trash2Icon,
};

/**
 * The icon of an action's `icon` name: the host's registered icon (`UdcProvider icons`), then
 * `ACTION_ICONS`, then the bundled `lucide:` one; `null` for a name none of them knows (a button
 * draws no fallback circle).
 */
export function actionIcon(
  name: string | undefined,
  icons?: Readonly<Record<string, NativeIcon>>,
): NativeIcon | null {
  if (!name) return null;
  const own = registeredByName(icons, name.trim());
  if (own) return own;
  const bare = bareIconName(name.trim());
  const action = Object.hasOwn(ACTION_ICONS, bare) ? ACTION_ICONS[bare] : undefined;
  if (action) return action;
  const bundled = resolveIcon(name);
  return bundled && bundled !== FALLBACK_ICON ? bundled : null;
}

/**
 * The icon a row or bulk action is drawn with (`actionIcon` with the host's icons); the bin for
 * the kind `delete` without one.
 */
export function useActionIcon(): (def: ActionDef) => NativeIcon | null {
  const icons = useIconRegistry();
  return useCallback(
    (def: ActionDef) => actionIcon(def.icon, icons) ?? (def.kind === "delete" ? Trash2Icon : null),
    [icons],
  );
}

/** Closes the one open tray of a list when another opens. */
interface SwipeGroup {
  opened: (close: () => void) => void;
  closed: (close: () => void) => void;
}

const SwipeGroupContext = createContext<SwipeGroup | null>(null);

/**
 * One open tray per list: a renderer mounts it around its rows.
 */
export function SwipeGroup({ children }: { children?: ReactNode }) {
  const open = useRef<(() => void) | null>(null);
  const group = useMemo<SwipeGroup>(
    () => ({
      opened: (close) => {
        if (open.current && open.current !== close) open.current();
        open.current = close;
      },
      closed: (close) => {
        if (open.current === close) open.current = null;
      },
    }),
    [],
  );
  return <SwipeGroupContext.Provider value={group}>{children}</SwipeGroupContext.Provider>;
}

export interface SwipeRowProps {
  row: Row;
  gestures: RowGestures;
  /** Off: the row does not swipe (the table while it scrolls sideways). Default on. */
  enabled?: boolean;
  /** The outer box (its size and radius: the tray is clipped to it). */
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/**
 * A row that shows its swipe actions when swiped left: icon and label buttons under the row,
 * destructive ones in the danger tone. A tap on a button runs it and closes the tray; a tap on the
 * row while the tray shows only closes it.
 */
export function SwipeRow({ row, gestures, enabled = true, style, children }: SwipeRowProps) {
  const actions = gestures.actions;
  const defs = gestures.swipes && enabled ? swipeActionsOf(actions, row) : [];
  // One wrapper for the row's whole life while the view has row actions, the tray empty when
  // there is nothing to swipe (selecting, a `when` that no longer holds, a table scrolling
  // sideways): another wrapper would remount the row, and a long-press that starts selection
  // still holds the touch on it; the next tap then went nowhere on the device.
  if (!actions) {
    return (
      <View testID="swipe-row" style={style}>
        {children}
      </View>
    );
  }
  return (
    <SwipeTrayRow row={row} actions={actions} defs={defs} style={style}>
      {children}
    </SwipeTrayRow>
  );
}

function SwipeTrayRow({
  row,
  actions,
  defs,
  style,
  children,
}: {
  row: Row;
  actions: RowActions;
  defs: ActionDef[];
  style: StyleProp<ViewStyle> | undefined;
  children?: ReactNode;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const kt = useKitT();
  const iconOf = useActionIcon();
  const group = useContext(SwipeGroupContext);
  const tray = defs.length * SWIPE_BUTTON_WIDTH;
  const x = useRef(new Animated.Value(0)).current;
  const offset = useRef(0);
  /** Where the drag has the row now (what a taken-over drag settles by). */
  const dragged = useRef(0);
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(false);
  const latest = useRef({ tray, group });
  latest.current = { tray, group };

  const settle = useCallback(
    (to: "open" | "closed") => {
      const { tray: width, group: g } = latest.current;
      const target = to === "open" ? -width : 0;
      offset.current = target;
      setOpen(to === "open");
      if (to === "open") {
        setShown(true);
        g?.opened(closeRef.current);
      } else g?.closed(closeRef.current);
      Animated.spring(x, {
        toValue: target,
        useNativeDriver: true,
        bounciness: 0,
        speed: 20,
      }).start(({ finished }) => {
        if (finished && to === "closed" && offset.current === 0) setShown(false);
      });
    },
    [x],
  );
  // One function for this row's whole life: the group tells rows apart by it.
  const settleRef = useRef(settle);
  settleRef.current = settle;
  const closeRef = useRef(() => settleRef.current("closed"));
  // A tray left open when the row's actions change (a `when` no longer holds) closes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the tray's width is the trigger
  useEffect(() => {
    if (offset.current !== 0) settle("closed");
  }, [tray]);
  // A recycling list (the table, the cards) hands this row another record: it starts closed, at
  // once, whatever the record it showed before had open.
  const rowId = row.__meta.id;
  const shownFor = useRef(rowId);
  useEffect(() => {
    if (shownFor.current === rowId) return;
    shownFor.current = rowId;
    if (offset.current === 0 && !open) return;
    x.stopAnimation();
    x.setValue(0);
    offset.current = 0;
    dragged.current = 0;
    setOpen(false);
    setShown(false);
    latest.current.group?.closed(closeRef.current);
  }, [rowId, open, x]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          latest.current.tray > 0 &&
          Math.abs(g.dx) > SWIPE_SLOP &&
          Math.abs(g.dx) > Math.abs(g.dy) * 1.5 &&
          (g.dx < 0 || offset.current < 0),
        onPanResponderGrant: () => {
          setShown(true);
          x.stopAnimation();
          dragged.current = offset.current;
        },
        onPanResponderMove: (_, g) => {
          const width = latest.current.tray;
          dragged.current = Math.max(-width, Math.min(0, offset.current + g.dx));
          x.setValue(dragged.current);
        },
        onPanResponderRelease: (_, g) => {
          const width = latest.current.tray;
          const at = offset.current + g.dx;
          const fling = g.vx < -0.3 ? "open" : g.vx > 0.3 ? "closed" : null;
          settle(fling ?? (at < -width / 2 ? "open" : "closed"));
        },
        // The list took the touch over (Android's scroll view can, whatever the row answers): the
        // row settles by how far it was dragged, as a release without a fling would.
        onPanResponderTerminate: () =>
          settle(dragged.current < -latest.current.tray / 2 ? "open" : "closed"),
        onPanResponderTerminationRequest: () => false,
      }),
    [x, settle],
  );

  const running = actions.runningOn(row.__meta.id);
  return (
    <View
      testID="swipe-row"
      style={[style, styles.clip]}
      accessibilityActions={tray > 0 ? [{ name: SHOW_ACTIONS, label: kt("SHOW_ACTIONS") }] : []}
      onAccessibilityAction={(e) => {
        if (tray > 0 && e.nativeEvent.actionName === SHOW_ACTIONS) settle("open");
      }}
    >
      {shown && tray > 0 ? (
        <View testID="row-actions" style={[styles.tray, { width: tray }]}>
          {defs.map((def, i) => {
            const Icon = iconOf(def);
            const danger = isDestructiveAction(def);
            const bg = danger ? c.semDanger : i % 2 === 0 ? c.primary : c.semInfo;
            const fg = danger ? "#ffffff" : c.primaryForeground;
            const label = actions.label(def);
            return (
              <Pressable
                key={def.kind}
                testID={`row-action-${def.kind}`}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ disabled: running !== null, busy: running === def.kind }}
                disabled={running !== null}
                onPress={() => {
                  settle("closed");
                  void actions.run(def, row);
                }}
                style={({ pressed }) => [
                  styles.trayButton,
                  { backgroundColor: bg, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                {running === def.kind ? (
                  <ActivityIndicator size="small" color={fg} />
                ) : Icon ? (
                  <Icon size={20} color={fg} />
                ) : null}
                <Text
                  numberOfLines={2}
                  style={[styles.trayLabel, { color: fg, fontFamily: fontFamilyOf(theme, "sans") }]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
        {open ? (
          <Pressable
            testID="swipe-close"
            accessibilityRole="button"
            accessibilityLabel={kt("CLOSE")}
            onPress={() => settle("closed")}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

/**
 * The controls at a row's end: the `inline` icon buttons, and the "⋮" button (a spinner while an
 * action runs on the row). Nothing when the row has neither.
 */
export function RowEndActions({ row, gestures }: { row: Row; gestures: RowGestures }) {
  const { IconButton } = useNativeUiKit();
  const theme = useUdcTheme();
  const kt = useKitT();
  const iconOf = useActionIcon();
  const { actions, openMenu } = gestures;
  const running = actions?.runningOn(row.__meta.id) ?? null;
  const inline = gestures.inline ? inlineActionsOf(actions, row) : { buttons: [], more: false };
  const menu = gestures.menuButton && openMenu !== null;
  if (!menu && inline.buttons.length === 0) return null;
  // While selecting, the row's end is the checkbox's business: the actions wait.
  if (gestures.selecting) return null;
  return (
    <View style={styles.end}>
      {actions
        ? inline.buttons.map((def) =>
            running === def.kind ? (
              <View key={def.kind} testID={`row-action-${def.kind}`} style={styles.endSlot}>
                <ActivityIndicator size="small" color={theme.colors.primary} />
              </View>
            ) : (
              <IconButton
                key={def.kind}
                testID={`row-action-${def.kind}`}
                icon={iconOf(def) ?? EllipsisVerticalIcon}
                label={actions.label(def)}
                variant={isDestructiveAction(def) ? "danger" : "ghost"}
                disabled={running !== null}
                onPress={() => void actions.run(def, row)}
              />
            ),
          )
        : null}
      {menu ? (
        running !== null && !gestures.inline ? (
          <View testID="row-action-running" style={styles.endSlot}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
          </View>
        ) : (
          <IconButton
            testID="row-menu-button"
            icon={EllipsisVerticalIcon}
            label={kt("ROW_MENU")}
            variant="ghost"
            onPress={() => openMenu?.(row)}
          />
        )
      ) : null}
    </View>
  );
}

/**
 * The checkbox of a row in selection mode.
 */
export function RowCheckbox({ row, gestures }: { row: Row; gestures: RowGestures }) {
  const { Checkbox } = useNativeUiKit();
  const { t } = useI18n();
  if (!gestures.selecting) return null;
  return (
    <Checkbox
      testID="select-row"
      checked={gestures.isSelected(row.__meta.id)}
      onChange={() => gestures.toggle(row)}
      label={t("APP", "SELECT_ROW")}
      hideLabel
    />
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  tray: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    flexDirection: "row",
  },
  trayButton: {
    width: SWIPE_BUTTON_WIDTH,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  trayLabel: { fontSize: 12, fontWeight: "600", textAlign: "center" },
  end: { flexDirection: "row", alignItems: "center" },
  endSlot: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
