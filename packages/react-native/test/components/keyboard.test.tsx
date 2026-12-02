// The keyboard offset of a full-screen Modal's KeyboardAvoidingView (platform/keyboard.ts): on
// iOS a page sheet starts below the status bar and KeyboardAvoidingView measures the overlap from
// its own frame, y = 0, so it is lifted by the sheet's top as well; on Android, where the Modal's
// window resizes for the keyboard, by nothing more.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, KeyboardAvoidingView, Text } from "react-native";
import { sheetKeyboardOffset, useSheetKeyboardOffset } from "../../src/platform/keyboard";

describe("sheetKeyboardOffset", () => {
  it("is the page sheet's top on iOS: the screen's height less the root's", () => {
    // iPhone 17 Pro: 874 dp tall, a page sheet from 64 dp down.
    expect(sheetKeyboardOffset("ios", 874, 810)).toBe(64);
    expect(sheetKeyboardOffset("ios", 874, 809.6)).toBe(64);
  });

  it("is 0 on iOS when the root fills the screen (an overFullScreen Modal)", () => {
    expect(sheetKeyboardOffset("ios", 874, 874)).toBe(0);
    expect(sheetKeyboardOffset("ios", 874, 900)).toBe(0);
  });

  it("is 0 before the first layout", () => {
    expect(sheetKeyboardOffset("ios", 874, 0)).toBe(0);
  });

  it("is 0 on Android, whose Modal window resizes for the keyboard", () => {
    expect(sheetKeyboardOffset("android", 915, 851)).toBe(0);
  });
});

function Sheet() {
  const sheetKeyboard = useSheetKeyboardOffset();
  return (
    <KeyboardAvoidingView testID="root" behavior="padding" {...sheetKeyboard}>
      <Text testID="offset">{sheetKeyboard.keyboardVerticalOffset}</Text>
    </KeyboardAvoidingView>
  );
}

describe("useSheetKeyboardOffset", () => {
  it("hands the KeyboardAvoidingView the sheet's top once it is laid out (iOS)", async () => {
    const tall = Dimensions.get("screen").height;
    await render(<Sheet />);
    expect(screen.getByTestId("offset")).toHaveTextContent("0");
    await fireEvent(screen.getByTestId("root"), "layout", {
      persist: () => {},
      nativeEvent: { layout: { x: 0, y: 0, width: 400, height: tall - 64 } },
    });
    expect(screen.getByTestId("offset")).toHaveTextContent("64");
  });
});
