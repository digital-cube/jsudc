import { MIN_TOUCH, type UdcTheme, useUdcTheme } from "@jsudc/react-native";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

/*
 * The app's own small pieces, drawn from the theme: a scrolling page, a titled section and a
 * hint. The library's controls come from the kit.
 */

export function Page({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors: c } = useUdcTheme();
  return (
    <ScrollView
      testID={testID}
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Section({
  title,
  children,
  testID,
}: {
  title: string;
  children: ReactNode;
  testID?: string;
}) {
  const theme = useUdcTheme();
  const s = sectionStyles(theme);
  return (
    <View style={s.section} testID={testID}>
      <Text style={s.title} accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      <View style={s.body}>{children}</View>
    </View>
  );
}

export function Hint({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors: c } = useUdcTheme();
  return (
    <Text testID={testID} style={{ color: c.mutedForeground, fontSize: 13, lineHeight: 18 }}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 20, paddingBottom: 40 },
});

function sectionStyles(theme: UdcTheme) {
  const c = theme.colors;
  return StyleSheet.create({
    section: { gap: 8 },
    title: {
      color: c.mutedForeground,
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 0.6,
      paddingHorizontal: 4,
    },
    body: {
      backgroundColor: c.surface,
      borderColor: c.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: theme.radius + 4,
      padding: 12,
      gap: 12,
      minHeight: MIN_TOUCH,
    },
  });
}
