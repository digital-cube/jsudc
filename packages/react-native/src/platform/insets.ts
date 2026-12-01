// The safe-area insets a full-screen surface keeps clear of (the status bar, the gesture bar):
// the host's `SafeAreaProvider` when `react-native-safe-area-context` is installed; without it,
// Android's status bar height on top and nothing else.
import { createContext, useContext } from "react";
import { Platform, StatusBar } from "react-native";
import { type EdgeInsetsLike, optionalSafeAreaInsetsContext } from "./optional.js";

const NONE = createContext<EdgeInsetsLike | null>(null);
const InsetsContext = optionalSafeAreaInsetsContext() ?? NONE;

/** The insets in effect, in dp. */
export function useScreenInsets(): EdgeInsetsLike {
  const insets = useContext(InsetsContext);
  if (insets) return insets;
  return {
    top: Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0,
    bottom: 0,
    left: 0,
    right: 0,
  };
}
