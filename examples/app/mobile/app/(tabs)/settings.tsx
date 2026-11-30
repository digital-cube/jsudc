import {
  MIN_TOUCH,
  type UdcScheme,
  useI18n,
  useNativeUiKit,
  useUdcScheme,
  useUdcTheme,
} from "@jsudc/react-native";
import Constants from "expo-constants";
import { type Href, useRouter } from "expo-router";
import { ChevronRight, LayoutGrid, Stethoscope } from "lucide-react-native";
import { type ComponentType, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  DEMO_USER_CHOICES,
  type DemoUserChoice,
  getDefaultBackendUrl,
  normalizeBackendUrl,
  setBackendUrl,
  useBackendUrl,
  useDemoUser,
} from "../../src/session";
import { Hint, Page, Section } from "../../src/ui";

const USER_TERM: Record<DemoUserChoice, string> = {
  ana: "USER_ANA",
  marko: "USER_MARKO",
  jelena: "USER_JELENA",
  none: "USER_NONE",
};

/**
 * Settings (spec 2026-11-30 §9.2): the demo user (a switch resets the queries), language,
 * theme, the backend URL, and the two device screens: the smoke test and the kit gallery. The
 * time zone is ticket 7's, the brand ticket 18's.
 */
export default function Settings() {
  const { t, locale, locales, setLocale } = useI18n();
  const { scheme, setScheme } = useUdcScheme();
  const kit = useNativeUiKit();
  const [user, setUser] = useDemoUser();
  return (
    <Page testID="settings">
      <Section title={t("MOBILE", "DEMO_USER")}>
        <kit.Segmented
          testID="demo-user"
          label={t("MOBILE", "DEMO_USER")}
          value={user}
          options={DEMO_USER_CHOICES.map((u) => ({ value: u, label: t("APP", USER_TERM[u]) }))}
          onChange={(u) => setUser(u as DemoUserChoice)}
        />
      </Section>
      <Section title={t("MOBILE", "LANGUAGE")}>
        <kit.Segmented
          testID="locale"
          label={t("MOBILE", "LANGUAGE")}
          value={locale}
          options={locales.map((l) => ({ value: l, label: l.toUpperCase() }))}
          onChange={setLocale}
        />
      </Section>
      <Section title={t("MOBILE", "THEME")}>
        <kit.Segmented
          testID="scheme"
          label={t("MOBILE", "THEME")}
          value={scheme}
          options={(["system", "light", "dark"] as const).map((s) => ({
            value: s,
            label: t("MOBILE", `THEME_${s.toUpperCase()}`),
          }))}
          onChange={(s) => setScheme(s as UdcScheme)}
        />
      </Section>
      <BackendSection />
      <Section title={t("MOBILE", "DEVICE")}>
        <NavRow testID="open-smoke" icon={Stethoscope} label={t("MOBILE", "SMOKE")} href="/smoke" />
        <NavRow
          testID="open-gallery"
          icon={LayoutGrid}
          label={t("MOBILE", "GALLERY")}
          hint={t("MOBILE", "GALLERY_HINT")}
          href="/gallery"
        />
      </Section>
      <Hint>{versionLine()}</Hint>
    </Page>
  );
}

function versionLine(): string {
  const cfg = Constants.expoConfig;
  return `${cfg?.name ?? "jsudc"} ${cfg?.version ?? ""} · Expo SDK ${cfg?.sdkVersion ?? "58"}`;
}

function BackendSection() {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const current = useBackendUrl();
  const [draft, setDraft] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const apply = () => {
    const url = normalizeBackendUrl(draft);
    if (!url) {
      setError("http(s)://host[:port]");
      return;
    }
    setError(null);
    setDraft(url);
    setBackendUrl(url);
  };
  return (
    <Section title={t("MOBILE", "BACKEND")}>
      <kit.TextField
        testID="backend-url"
        label={t("MOBILE", "BACKEND_URL")}
        value={draft}
        onChangeText={setDraft}
        keyboardType="url"
        error={error}
        onSubmitEditing={apply}
      />
      <Hint>{t("MOBILE", "BACKEND_DEFAULT", { url: getDefaultBackendUrl() })}</Hint>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <kit.Button
          testID="backend-apply"
          label={t("MOBILE", "BACKEND_APPLY")}
          variant="primary"
          onPress={apply}
          disabled={draft === current}
        />
        <kit.Button
          testID="backend-reset"
          label={t("MOBILE", "BACKEND_RESET")}
          variant="outline"
          onPress={() => {
            setError(null);
            setDraft(getDefaultBackendUrl());
            setBackendUrl(null);
          }}
        />
      </View>
    </Section>
  );
}

function NavRow({
  icon: Icon,
  label,
  hint,
  href,
  testID,
}: {
  icon: ComponentType<{ size?: number; color?: string }>;
  label: string;
  hint?: string;
  href: Href;
  testID: string;
}) {
  const router = useRouter();
  const { colors: c } = useUdcTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={() => router.push(href)}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon size={20} color={c.primary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.foreground, fontSize: 16 }}>{label}</Text>
        {hint ? <Text style={{ color: c.mutedForeground, fontSize: 13 }}>{hint}</Text> : null}
      </View>
      <ChevronRight size={16} color={c.mutedForeground} />
    </Pressable>
  );
}
