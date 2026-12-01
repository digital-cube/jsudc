import { Markdown, useI18n, useUdcTheme } from "@jsudc/react-native";
import { Text } from "react-native";
import { README_INTRO } from "../src/about.generated";
import { Page } from "../src/ui";

/*
 * `/about` (spec 2026-11-30 §9.2): what this application is, from the README, as the web's
 * /about shows it (frontend/src/shell/AboutPage.tsx): the first section of examples/app/
 * README.md in English (src/about.generated.ts, `npm run about`), the translation of it in
 * another language when the dictionary has one.
 */
export default function About() {
  const { t, tMaybe, locale } = useI18n();
  const { colors: c } = useUdcTheme();
  const markdown = locale === "en" ? README_INTRO : (tMaybe("ABOUT", "README") ?? README_INTRO);
  return (
    <Page testID="about">
      <Text testID="about-lead" style={{ color: c.mutedForeground, fontSize: 14, lineHeight: 20 }}>
        {t("ABOUT", "LEAD")}
      </Text>
      <Markdown markdown={markdown} testID="about-readme" />
    </Page>
  );
}
