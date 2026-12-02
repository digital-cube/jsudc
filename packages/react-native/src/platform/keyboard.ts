// The `keyboardVerticalOffset` of a `KeyboardAvoidingView` that fills a full-screen Modal.
//
// KeyboardAvoidingView lifts its content by `frame.y + frame.height - keyboard.screenY`, where
// `frame` is its onLayout frame: relative to its parent, so y = 0 at a Modal's root, while the
// keyboard's `screenY` is the screen's. On iOS a `pageSheet` Modal starts below the status bar,
// so the overlap is short by the sheet's top: the footer under the form stayed under the keyboard
// (FieldForm's submit, the filter builder's Apply). An iPhone page sheet reaches the bottom of the
// screen, so its top is the screen's height less the root's: known at the first layout, before any
// keyboard shows (KeyboardAvoidingView reads the offset only when the keyboard moves).
//
// On Android it is 0: the Modal is a window of its own with `adjustResize`, the root shrinks
// above the keyboard, and the keyboard's `screenY` is that resized window's bottom.
import { useCallback, useState } from "react";
import { Dimensions, type LayoutChangeEvent, Platform } from "react-native";

/** The sheet's top on the screen, dp: what the keyboard's overlap is short by. */
export function sheetKeyboardOffset(os: string, screenHeight: number, rootHeight: number): number {
  if (os !== "ios" || !(rootHeight > 0)) return 0;
  return Math.max(0, Math.round(screenHeight - rootHeight));
}

/**
 * `keyboardVerticalOffset` and `onLayout` for the KeyboardAvoidingView at the root of a
 * full-screen Modal (on iOS presented as a page sheet).
 */
export function useSheetKeyboardOffset(): {
  keyboardVerticalOffset: number;
  onLayout: (e: LayoutChangeEvent) => void;
} {
  const [offset, setOffset] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setOffset(
      sheetKeyboardOffset(
        Platform.OS,
        Dimensions.get("screen").height,
        e.nativeEvent.layout.height,
      ),
    );
  }, []);
  return { keyboardVerticalOffset: offset, onLayout };
}
