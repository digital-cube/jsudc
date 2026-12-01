import type { Row } from "@jsudc/core";
import { useUdcAction } from "@jsudc/react/headless";
import {
  ErrorState,
  UdcDataView,
  useI18n,
  useNativeUiKit,
  useToast,
  useUdcTheme,
} from "@jsudc/react-native";
import { simulateIncoming } from "@jsudc/shared";
import { ListChecks, Mail as MailIcon, MailPlus } from "lucide-react-native";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import {
  folderFilter,
  MESSAGES,
  pickFolder,
  useArchiveHandler,
  useLiveCounts,
  useMailFolders,
} from "./model";

export interface MessagesProps {
  /** The folder asked for (`?folder=`); the Inbox when it is not one of this user's. */
  folderId?: string | null | undefined;
  /** "Unread only" (`?unread=1`). */
  unreadOnly: boolean;
  onUnreadOnly: (on: boolean) => void;
  /** Selection mode (`?select=1`), the toolbar's "Select". */
  selecting: boolean;
  onSelecting: (on: boolean) => void;
  /** The message last opened, highlighted in the list. */
  activeRowId?: string | null | undefined;
  /** The renderer without a `tab` in the state: the cards on a phone (the route decides). */
  defaultRenderer?: string | undefined;
  /** A tap on a message (outside selection): open it. The Message screen marks it seen. */
  onOpen: (row: Row) => void;
}

/**
 * The second screen of the Mail stack: `<UdcDataView collection="mail_messages">` embedded, as
 * on the web: the open folder (and "Unread only") as the host's `filter`, `chrome="embedded"`,
 * infinite paging, its URL state under `list.`, `selectable` while selecting, `actions` with the
 * host's "archive", and the toolbar's own buttons in `toolbarStart`. A tap on a row opens the
 * message (`onRowActivate`), which marks it seen as it opens.
 */
export function Messages({
  folderId,
  unreadOnly,
  onUnreadOnly,
  selecting,
  onSelecting,
  activeRowId,
  defaultRenderer,
  onOpen,
}: MessagesProps) {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const { colors: c } = useUdcTheme();
  const folders = useMailFolders();
  const folder = pickFolder(folders.rows, folderId);
  const id = folder?.__meta.id;
  const filter = useMemo(() => (id ? folderFilter(id, unreadOnly) : undefined), [id, unreadOnly]);
  const archiveId = folders.rows.find((f) => f.role === "archive")?.__meta.id;
  const actions = useArchiveHandler(archiveId);
  useLiveCounts();

  if (folders.error) {
    return (
      <View testID="mail-list" style={[styles.center, { backgroundColor: c.background }]}>
        <ErrorState error={folders.error} onRetry={() => void folders.refetch()} />
      </View>
    );
  }
  return (
    <View
      testID="mail-list"
      accessibilityLabel={t("MAIL", "MESSAGES")}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      {filter ? (
        <UdcDataView
          collection={MESSAGES}
          filter={filter}
          chrome="embedded"
          pagingMode="infinite"
          urlPrefix="list."
          defaultRenderer={defaultRenderer}
          selectable={selecting}
          actions={actions}
          activeRowId={activeRowId ?? null}
          onRowActivate={onOpen}
          toolbarStart={
            <View style={styles.buttons}>
              <kit.Button
                testID="mail-unread-only"
                size="sm"
                icon={MailIcon}
                variant={unreadOnly ? "primary" : "outline"}
                label={t("MAIL", "UNREAD_ONLY")}
                onPress={() => onUnreadOnly(!unreadOnly)}
              />
              <kit.Button
                testID="mail-select-mode"
                size="sm"
                icon={ListChecks}
                variant={selecting ? "primary" : "outline"}
                label={t("MAIL", "SELECT")}
                onPress={() => onSelecting(!selecting)}
              />
              <SimulateIncoming />
            </View>
          }
        />
      ) : (
        <kit.Spinner testID="mail-list-loading" />
      )}
    </View>
  );
}

/**
 * "Simulate incoming mail": the backend writes a message into this user's Inbox outside jsudc
 * and announces it on the change feed. The list and the Inbox count follow from the event;
 * another user's open mailbox hears nothing. No `invalidates` here on purpose.
 */
function SimulateIncoming() {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const toast = useToast();
  const simulate = useUdcAction(simulateIncoming, {
    onSuccess: (res) =>
      toast.show({ message: `${t("MAIL", "DELIVERED")}: ${res.subject}`, tone: "success" }),
  });
  return (
    <kit.Button
      testID="mail-simulate-incoming"
      size="sm"
      icon={MailPlus}
      label={t("MAIL", "SIMULATE_INCOMING")}
      loading={simulate.isPending}
      onPress={() => simulate.mutate({})}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16 },
  buttons: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
