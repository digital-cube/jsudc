import { useI18n, useUdcTheme } from "@jsudc/react-native";
import { Tabs } from "expo-router/tabs";
import { Layers, Mail, Settings } from "lucide-react-native";

/** Bottom tabs (spec 2026-11-30 §9.2): Browse, Mail, Settings. */
export default function TabsLayout() {
  const { t } = useI18n();
  const { colors: c } = useUdcTheme();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.mutedForeground,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.foreground,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("MOBILE", "TAB_BROWSE"),
          headerTitle: t("APP", "NAME"),
          tabBarButtonTestID: "tab-browse",
          tabBarIcon: ({ color, size }) => <Layers color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="mail"
        options={{
          title: t("MOBILE", "TAB_MAIL"),
          // The Mail stack draws its own headers (folders, messages, the message).
          headerShown: false,
          tabBarButtonTestID: "tab-mail",
          tabBarIcon: ({ color, size }) => <Mail color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t("MOBILE", "TAB_SETTINGS"),
          tabBarButtonTestID: "tab-settings",
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
