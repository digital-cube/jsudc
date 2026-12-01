import { useI18n, useUdcTheme } from "@jsudc/react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { setFrozenNow } from "../src/clock";

/**
 * `jsudc://clock?now=2026-10-27T11:00:00Z`: the end-to-end flows' frozen clock (src/clock.ts),
 * the phone's `cy.clock`. Says which clock is in effect, for the flow to wait on.
 */
export default function Clock() {
  const { now } = useLocalSearchParams<{ now?: string }>();
  const { colors: c } = useUdcTheme();
  const { t } = useI18n();
  const [at, setAt] = useState<number | null | undefined>(undefined);
  useEffect(() => setAt(setFrozenNow(now)), [now]);
  const text =
    at === undefined
      ? "…"
      : at === null
        ? t("MOBILE", "CLOCK_REAL")
        : `${t("MOBILE", "CLOCK_FROZEN")} ${new Date(at).toISOString()}`;
  return (
    <View style={{ flex: 1, padding: 24, backgroundColor: c.background }}>
      <Stack.Screen options={{ title: t("MOBILE", "CLOCK") }} />
      <Text
        testID={at === undefined ? "clock-pending" : at === null ? "clock-real" : "clock-frozen"}
        style={{ color: c.foreground, fontSize: 16 }}
      >
        {text}
      </Text>
    </View>
  );
}
