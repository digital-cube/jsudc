import { type CellProps, createCellRegistry, useI18n, useUdcTheme } from "@jsudc/react-native";
import { View } from "react-native";

/**
 * `render: unread_dot` (backend/collections/mail_messages/view.yaml): the `seen` flag drawn as the
 * mailbox draws it, a dot for an unread message and nothing for a read one — the web example's
 * `UnreadDotCell` (frontend/src/mail/cells.tsx) in native components. Registered by name like a
 * renderer; the cards (and later the table) resolve it before the built-in kinds.
 */
export function UnreadDotCell({ value, surface }: CellProps) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const unread = value === false;
  const size = surface === "card" ? 8 : 10;
  return (
    <View
      testID={unread ? "unread-dot" : "read-dot"}
      style={{ minWidth: 16, alignItems: "center" }}
    >
      {unread ? (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={t("MAIL", "UNREAD")}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: theme.colors.primary,
          }}
        />
      ) : null}
    </View>
  );
}

/** Every cell the example registers, handed to `UdcProvider cells` (app/_layout.tsx). */
export const EXAMPLE_CELLS = createCellRegistry({ name: "unread_dot", component: UnreadDotCell });
