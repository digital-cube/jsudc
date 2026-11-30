import {
  runDeviceSmokeTest,
  type SmokeCheck,
  useI18n,
  useNativeUiKit,
  useUdcTheme,
} from "@jsudc/react-native";
import { CircleCheck, CircleX } from "lucide-react-native";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { Page, Section } from "../src/ui";

/**
 * The device smoke test (spec 2026-11-30 §7.2): the web-platform globals headless relies on,
 * each exercised on this device. The Maestro flow `smoke.yaml` asserts `smoke-all-passed`.
 */
export default function Smoke() {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const { colors: c } = useUdcTheme();
  const [checks, setChecks] = useState<SmokeCheck[]>(() => runDeviceSmokeTest());
  const failed = checks.filter((ch) => !ch.ok);
  const allPassed = failed.length === 0;
  const engine = (globalThis as { HermesInternal?: unknown }).HermesInternal ? "Hermes" : "JSC";
  return (
    <Page testID="smoke">
      <View
        testID={allPassed ? "smoke-all-passed" : "smoke-failed"}
        accessibilityLabel={allPassed ? "smoke: all passed" : `smoke: ${failed.length} failed`}
        style={{
          padding: 16,
          borderRadius: 12,
          backgroundColor: allPassed ? c.semSuccessBg : c.semDangerBg,
          gap: 4,
        }}
      >
        <Text
          style={{ color: allPassed ? c.semSuccess : c.semDanger, fontSize: 18, fontWeight: "700" }}
        >
          {allPassed
            ? t("MOBILE", "SMOKE_ALL_PASSED", { n: checks.length })
            : t("MOBILE", "SMOKE_FAILED", { failed: failed.length, n: checks.length })}
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: 13 }}>
          {Platform.OS} {String(Platform.Version)} · {engine}
        </Text>
      </View>
      <Section title={t("MOBILE", "SMOKE")}>
        {checks.map((ch) => (
          <View
            key={ch.name}
            testID={`smoke-${ch.ok ? "pass" : "fail"}`}
            accessibilityLabel={`${ch.name}: ${ch.ok ? "pass" : "fail"}`}
            style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}
          >
            {ch.ok ? (
              <CircleCheck size={18} color={c.semSuccess} />
            ) : (
              <CircleX size={18} color={c.semDanger} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.foreground, fontSize: 14 }}>{ch.name}</Text>
              {ch.detail ? (
                <Text
                  style={{ color: ch.ok ? c.mutedForeground : c.semDanger, fontSize: 12 }}
                  selectable
                >
                  {ch.detail}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
      </Section>
      <View style={{ alignSelf: "flex-start" }}>
        <kit.Button
          testID="smoke-run"
          label={t("MOBILE", "SMOKE_RUN_AGAIN")}
          variant="outline"
          onPress={() => setChecks(runDeviceSmokeTest())}
        />
      </View>
    </Page>
  );
}
