import { useI18n } from "@jsudc/react-native";
import { Placeholder } from "../src/ui";

/** `/about` from the menu: a placeholder until React Native 18/19. */
export default function About() {
  const { t } = useI18n();
  return (
    <Placeholder testID="about" title={t("MENU", "ABOUT")} lines={[t("MOBILE", "SCREEN_SOON")]} />
  );
}
