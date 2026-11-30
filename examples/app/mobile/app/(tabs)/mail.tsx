import { useI18n } from "@jsudc/react-native";
import { Placeholder } from "../../src/ui";

/** The Mail tab: a placeholder until React Native 18/19 brings the mailbox. */
export default function Mail() {
  const { t } = useI18n();
  return (
    <Placeholder testID="mail" title={t("MOBILE", "TAB_MAIL")} lines={[t("MOBILE", "MAIL_SOON")]} />
  );
}
