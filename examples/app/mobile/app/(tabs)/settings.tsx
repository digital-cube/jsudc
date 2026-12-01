import { BROWSER_TZ, offsetLabel, offsetMinutes, useTimezone } from "@jsudc/react/headless";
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
import { ChevronRight, Globe, LayoutGrid, Stethoscope } from "lucide-react-native";
import { type ComponentType, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { BRANDS, type Brand, useBrand } from "../../src/brand";
import {
  DEMO_USER_CHOICES,
  type DemoUserChoice,
  getDefaultBackendUrl,
  normalizeBackendUrl,
  setBackendUrl,
  useBackendUrl,
  useDemoUser,
  useSignedOut,
} from "../../src/session";
import { Hint, Page, Section } from "../../src/ui";
import { zoneChoices } from "../../src/zones";

const USER_TERM: Record<DemoUserChoice, string> = {
  ana: "USER_ANA",
  marko: "USER_MARKO",
  jelena: "USER_JELENA",
  none: "USER_NONE",
};

/**
 * Settings (spec 2026-11-30 §9.2): the demo user (a switch resets the queries and reopens the
 * change feed), language, theme, the time zone, the backend URL, and the two device screens: the
 * smoke test and the kit gallery; the brand, Default or Acme (React Native 18/19), kept across
 * restarts.
 */
export default function Settings() {
  const { t, locale, locales, setLocale } = useI18n();
  const { scheme, setScheme } = useUdcScheme();
  const kit = useNativeUiKit();
  const [user, setUser] = useDemoUser();
  const [brand, setBrand] = useBrand();
  const signedOut = useSignedOut() && user === "none";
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
        {signedOut ? (
          <Hint testID="demo-user-signed-out">{t("APP", "SIGNED_OUT_TITLE")}</Hint>
        ) : null}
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
      <Section title={t("APP", "BRAND")}>
        <kit.Segmented
          testID="brand"
          label={t("APP", "BRAND")}
          value={brand}
          options={BRANDS.map((b) => ({ value: b, label: t("APP", `BRAND_${b.toUpperCase()}`) }))}
          onChange={(b) => setBrand(b as Brand)}
        />
      </Section>
      <TimezoneSection />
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

/**
 * The display zone: the active zone and its offset on a row; a tap opens a searchable list (the
 * device's zone first, then the common zones, then every zone), each with its offset now. A pick
 * redraws every date and time at once and is kept across restarts (the storage seam, `udc-tz`).
 */
function TimezoneSection() {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const tz = useTimezone();
  const { colors: c } = useUdcTheme();
  const [open, setOpen] = useState(false);
  const options = useMemo(() => {
    if (!open) return [];
    return zoneChoices(Date.now(), tz.browserZone).map((z) => ({
      value: z.value,
      label: z.group === "device" ? t("MOBILE", "TZ_DEVICE", { zone: z.zone }) : z.zone,
      description: z.group === "common" ? `${z.offset} · ${t("MOBILE", "TZ_COMMON")}` : z.offset,
    }));
  }, [open, tz.browserZone, t]);
  const offset = offsetLabel(offsetMinutes(Date.now(), tz.timeZone));
  return (
    <Section title={t("MOBILE", "TZ")}>
      <Pressable
        testID="tz-trigger"
        accessibilityRole="button"
        accessibilityLabel={`${t("MOBILE", "TZ")}: ${tz.timeZone}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          minHeight: MIN_TOUCH,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Globe size={20} color={c.primary} />
        <View style={{ flex: 1 }}>
          <Text testID="tz-current" style={{ color: c.foreground, fontSize: 16 }}>
            {tz.followsBrowser ? t("MOBILE", "TZ_DEVICE", { zone: tz.timeZone }) : tz.timeZone}
          </Text>
          <Text testID="tz-offset" style={{ color: c.mutedForeground, fontSize: 13 }}>
            {offset}
          </Text>
        </View>
        <ChevronRight size={16} color={c.mutedForeground} />
      </Pressable>
      <Hint>{t("MOBILE", "TZ_HINT")}</Hint>
      <kit.Picker
        testID="tz"
        open={open}
        onClose={() => setOpen(false)}
        title={t("MOBILE", "TZ")}
        options={options}
        value={tz.followsBrowser ? BROWSER_TZ : tz.timeZone}
        searchable
        onSelect={(zone: string) => tz.setTimeZone(zone)}
      />
    </Section>
  );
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
