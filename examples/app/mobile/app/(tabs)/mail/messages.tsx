import { useI18n } from "@jsudc/react-native";
import { UdcExpoRouterUrlState } from "@jsudc/react-native/expo-router";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { Messages } from "../../../src/mail/Messages";
import { pickFolder, useMailFolders } from "../../../src/mail/model";
import { useDemoUser } from "../../../src/session";

/** Narrower than this the list opens on its cards, as a collection screen does (spec §9.2). */
const PHONE_WIDTH = 600;

/** The screen's own parameters, beside the embedded view's `list.*`. */
const OWN = ["folder", "unread", "select"];

/**
 * `/mail/messages?folder=<id>`: the folder's messages, the embedded data view. Its URL state is
 * in the route under `list.` (search, sort, chips); `unread=1` and `select=1` are the toolbar's
 * buttons, as on the web. A tap pushes the message.
 */
export default function MailMessages() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ folder?: string; unread?: string; select?: string }>();
  const router = useRouter();
  const [user] = useDemoUser();
  const folders = useMailFolders();
  const folder = pickFolder(folders.rows, params.folder);
  const [active, setActive] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  return (
    <>
      <Stack.Screen options={{ title: folder ? String(folder.name) : t("MAIL", "MESSAGES") }} />
      <UdcExpoRouterUrlState exclude={OWN}>
        <Messages
          // A new user is a new mailbox: the view starts afresh.
          key={user}
          folderId={params.folder}
          unreadOnly={params.unread === "1"}
          onUnreadOnly={(on) => router.setParams({ unread: on ? "1" : undefined })}
          selecting={params.select === "1"}
          onSelecting={(on) => router.setParams({ select: on ? "1" : undefined })}
          activeRowId={active}
          defaultRenderer={width < PHONE_WIDTH ? "cards" : undefined}
          onOpen={(row) => {
            setActive(row.__meta.id);
            router.push({ pathname: "/mail/message", params: { m: row.__meta.id } });
          }}
        />
      </UdcExpoRouterUrlState>
    </>
  );
}
