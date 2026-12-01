import { XIcon } from "lucide-react-native";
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
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { useNativeUiKit } from "./context.js";
import { toneColors } from "./styles.js";
import {
  MIN_TOUCH,
  type SkeletonProps,
  type SpinnerProps,
  type Toast,
  type ToasterProps,
} from "./types.js";

/** The platform's activity indicator in the primary colour, announced as "Loading". */
export function Spinner({ size = "small", label, testID }: SpinnerProps) {
  const theme = useUdcTheme();
  const t = useKitT();
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t("LOADING")}
      accessibilityState={{ busy: true }}
      style={styles.spinner}
    >
      <ActivityIndicator size={size} color={theme.colors.primary} />
    </View>
  );
}

/** A pulsing placeholder block while content loads; hidden from screen readers. */
export function Skeleton({ width = "100%", height = 16, radius, testID }: SkeletonProps) {
  const theme = useUdcTheme();
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius: radius ?? theme.radius / 2,
        backgroundColor: theme.colors.muted,
        opacity: pulse,
      }}
    />
  );
}

/** The toasts, stacked at the bottom; each is a polite live region with a dismiss button. */
export function Toaster({ toasts, onDismiss, testID }: ToasterProps) {
  const theme = useUdcTheme();
  const t = useKitT();
  const c = theme.colors;
  if (toasts.length === 0) return null;
  return (
    <View
      pointerEvents="box-none"
      style={styles.toaster}
      testID={testID}
      accessibilityLabel={t("NOTIFICATIONS")}
    >
      {toasts.map((toast) => {
        const tone = toast.tone ? toneColors(theme, toast.tone) : null;
        return (
          <View
            key={toast.id}
            style={[
              styles.toast,
              {
                backgroundColor: c.surfaceRaised,
                borderColor: tone?.fg ?? c.border,
                borderRadius: theme.radius,
                shadowColor: c.shadowPin.slice(0, 7),
              },
            ]}
          >
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.toastText,
                { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") },
              ]}
            >
              {toast.message}
            </Text>
            {toast.action ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={toast.action.label}
                onPress={() => {
                  toast.action?.onPress();
                  onDismiss(toast.id);
                }}
                style={styles.toastButton}
              >
                <Text style={[styles.toastAction, { color: c.primary }]}>{toast.action.label}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("DISMISS")}
              onPress={() => onDismiss(toast.id)}
              style={styles.toastButton}
            >
              <XIcon size={16} color={c.mutedForeground} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/** What `useToast()` gives: show a toast (its id comes back) and dismiss one. */
export interface ToastApi {
  show(toast: Omit<Toast, "id"> & { id?: string }): string;
  dismiss(id: string): void;
}

const ToastContext = createContext<ToastApi | null>(null);
/** The toasts on show, for an outlet inside a `Modal` (a window of its own, over the app's). */
const ToastListContext = createContext<{
  toasts: readonly Toast[];
  dismiss: (id: string) => void;
} | null>(null);
let seq = 0;

/**
 * Holds the toasts and draws them with the kit's `Toaster` over `children`. `UdcProvider` mounts
 * one.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function UdcToastProvider({ children }: { children?: ReactNode }) {
  const { Toaster: KitToaster } = useNativeUiKit();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((all) => all.filter((x) => x.id !== id));
  }, []);
  const show = useCallback(
    (toast: Omit<Toast, "id"> & { id?: string }) => {
      const id = toast.id ?? `toast-${++seq}`;
      setToasts((all) => [...all.filter((x) => x.id !== id), { ...toast, id }].slice(-3));
      const ms = toast.durationMs ?? 4000;
      const old = timers.current.get(id);
      if (old) clearTimeout(old);
      if (ms > 0)
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), ms),
        );
      return id;
    },
    [dismiss],
  );
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const timer of all.values()) clearTimeout(timer);
      all.clear();
    };
  }, []);
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  const list = useMemo(() => ({ toasts, dismiss }), [toasts, dismiss]);
  return (
    <ToastContext.Provider value={api}>
      <ToastListContext.Provider value={list}>
        {children}
        <KitToaster toasts={toasts} onDismiss={dismiss} />
      </ToastListContext.Provider>
    </ToastContext.Provider>
  );
}

/**
 * The provider's toasts drawn again where it stands: inside a `Modal`, which is a window over the
 * app's and would hide them (a conflict's toast while the record sheet is open). The kit's
 * `Sheet` has one; a host's own modal screen may add one. Nothing outside a provider.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function UdcToastOutlet() {
  const { Toaster: KitToaster } = useNativeUiKit();
  const list = useContext(ToastListContext);
  if (!list || list.toasts.length === 0) return null;
  return <KitToaster toasts={list.toasts} onDismiss={list.dismiss} />;
}

/** Show and dismiss toasts; outside a provider the calls do nothing. */
export function useToast(): ToastApi {
  return useContext(ToastContext) ?? NO_TOASTS;
}

const NO_TOASTS: ToastApi = { show: () => "", dismiss: () => {} };

const styles = StyleSheet.create({
  spinner: { minHeight: MIN_TOUCH, alignItems: "center", justifyContent: "center" },
  toaster: { position: "absolute", left: 12, right: 12, bottom: 24, gap: 8 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 14,
    borderWidth: 1,
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  toastText: { flex: 1, fontSize: 15, paddingVertical: 12 },
  toastButton: {
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  toastAction: { fontSize: 15, fontWeight: "600" },
});
