// Optional peers, loaded only when installed. Metro and Jest compile every module to CommonJS,
// so `require` exists there; a `require` of a missing module inside try/catch is an optional
// dependency to Metro (`allowOptionalDependencies`, on in React Native's and Expo's configs).
// Under plain ESM (Vitest, Node) there is no `require`: the same catch answers `null`.

// biome-ignore lint/suspicious/noExplicitAny: the module's shape is checked by the caller.
declare const require: (id: string) => any;

/** What the provider uses of `@react-native-community/netinfo`. */
export interface NetInfoLike {
  addEventListener(
    listener: (state: {
      isConnected: boolean | null;
      isInternetReachable?: boolean | null;
    }) => void,
  ): () => void;
}

/** `@react-native-community/netinfo`'s default export, or `null` when it is not installed. */
export function optionalNetInfo(): NetInfoLike | null {
  try {
    const mod = require("@react-native-community/netinfo");
    const netInfo = (mod?.default ?? mod) as NetInfoLike | undefined;
    return typeof netInfo?.addEventListener === "function" ? netInfo : null;
  } catch {
    return null;
  }
}

/** `expo/fetch` (a `fetch` whose response body streams), or `null` without Expo. */
export function optionalExpoFetch(): typeof fetch | null {
  try {
    const mod = require("expo/fetch");
    return typeof mod?.fetch === "function" ? (mod.fetch as typeof fetch) : null;
  } catch {
    return null;
  }
}

/** What the kit uses of `@react-native-community/datetimepicker`. */
export interface DateTimePickerModule {
  // biome-ignore lint/suspicious/noExplicitAny: the component's props differ per platform.
  default: import("react").ComponentType<any>;
  DateTimePickerAndroid?: {
    open(options: {
      value: Date;
      mode: "date" | "time";
      minimumDate?: Date;
      maximumDate?: Date;
      onChange: (event: { type: string }, date?: Date) => void;
    }): void;
  };
}

/** `@react-native-community/datetimepicker`, or `null` when it is not installed. */
export function optionalDateTimePicker(): DateTimePickerModule | null {
  try {
    const mod = require("@react-native-community/datetimepicker");
    return mod?.default ? (mod as DateTimePickerModule) : null;
  } catch {
    return null;
  }
}

/** `@react-native-community/slider`'s component, or `null` when it is not installed. */
// biome-ignore lint/suspicious/noExplicitAny: the component's props are the slider's.
export function optionalSlider(): import("react").ComponentType<any> | null {
  try {
    const mod = require("@react-native-community/slider");
    return mod?.default ?? null;
  } catch {
    return null;
  }
}

/** The insets `react-native-safe-area-context` reports (its `EdgeInsets`). */
export interface EdgeInsetsLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * `react-native-safe-area-context`'s `SafeAreaInsetsContext` (filled by the host's
 * `SafeAreaProvider`, as every Expo Router app has), or `null` when it is not installed.
 */
export function optionalSafeAreaInsetsContext():
  | import("react").Context<EdgeInsetsLike | null>
  | null {
  try {
    const mod = require("react-native-safe-area-context");
    return mod?.SafeAreaInsetsContext ?? null;
  } catch {
    return null;
  }
}
