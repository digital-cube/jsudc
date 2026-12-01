import { useI18n, useUdcTheme } from "@jsudc/react-native";
import { Stack } from "expo-router";

/**
 * The Mail tab (spec 2026-11-30 §9.2): the web's three panes as a stack. Folders → the folder's
 * messages → the message. A deep link or a menu leaf to `/mail/messages` or `/mail/message`
 * keeps the folders under it, so "back" walks up as on a phone's mail app.
 */
export const unstable_settings = { initialRouteName: "index" };

export default function MailLayout() {
  const { t } = useI18n();
  const { colors: c } = useUdcTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.foreground,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: t("MAIL", "FOLDERS") }} />
      <Stack.Screen name="messages" options={{ title: t("MAIL", "MESSAGES") }} />
      <Stack.Screen name="message" options={{ title: t("MAIL", "READING_PANE") }} />
    </Stack>
  );
}
