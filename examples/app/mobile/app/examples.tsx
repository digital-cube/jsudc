import { useI18n } from "@jsudc/react-native";
import { Placeholder } from "../src/ui";

/** `/examples` from the menu: a placeholder until React Native 18/19. */
export default function Examples() {
  const { t } = useI18n();
  return (
    <Placeholder
      testID="examples"
      title={t("MENU", "EXAMPLES")}
      lines={[t("MOBILE", "SCREEN_SOON")]}
    />
  );
}
