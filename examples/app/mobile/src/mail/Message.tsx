import { isUdcError, type Row } from "@jsudc/core";
import {
  udcKeys,
  useTimezone,
  useUdcAction,
  useUdcAllRows,
  useUdcClient,
} from "@jsudc/react/headless";
import {
  ErrorState,
  type NativeIcon,
  useI18n,
  useNativeUiKit,
  useToast,
  useUdcTheme,
} from "@jsudc/react-native";
import { moveToFolder } from "@jsudc/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderInput, Mail as MailIcon, MailOpen } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import {
  AUDIT,
  FOLDERS,
  formatInstant,
  MESSAGES,
  readKey,
  useLiveCounts,
  useMailFolders,
  useMarkSeen,
} from "./model";

/**
 * The third screen of the Mail stack, the web's reading pane: subject, sender, the time in the
 * chosen zone, the folder, Mark as read / unread (`expected_version`), "Move to…" through the
 * typed host action, the text, and the audit trail `onMutate` wrote. Opening an unread message
 * marks it seen (once: "Mark as unread" afterwards keeps it unread). Another user's message is
 * "not found", exactly as an id that does not exist; no id is "none open".
 */
export function Message({ id, user }: { id: string | null; user: string }) {
  const { t } = useI18n();
  const client = useUdcClient();
  const { colors: c } = useUdcTheme();
  const kit = useNativeUiKit();
  const message = useQuery({
    queryKey: readKey(user, id ?? ""),
    queryFn: ({ signal }) =>
      client.call("read", { collection: MESSAGES, id: id ?? "" }, { signal }),
    enabled: id !== null,
  });
  const markSeen = useMarkSeen();
  useLiveCounts();
  const row = message.data?.row;
  const marked = useRef<string | null>(null);
  useEffect(() => {
    if (!row || marked.current === row.__meta.id) return;
    marked.current = row.__meta.id;
    if (row.seen === false) markSeen(row.__meta.id, true, row.__meta.version);
  }, [row, markSeen]);

  if (id === null) {
    return <Empty testID="mail-none-open" icon={MailOpen} text={t("MAIL", "NONE_OPEN")} />;
  }
  if (message.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <kit.Spinner testID="mail-message-loading" />
      </View>
    );
  }
  if (isUdcError(message.error) && message.error.code === "not_found") {
    return <Empty testID="mail-not-found" icon={MailIcon} text={t("MAIL", "NOT_FOUND")} />;
  }
  if (message.error) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ErrorState error={message.error} onRetry={() => void message.refetch()} />
      </View>
    );
  }
  if (!row) return null;
  return <Reading row={row} onToggleSeen={markSeen} />;
}

function Reading({
  row,
  onToggleSeen,
}: {
  row: Row;
  onToggleSeen: (id: string, seen: boolean, version?: number) => void;
}) {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { timeZone } = useTimezone();
  const seen = row.seen === true;
  return (
    <ScrollView
      testID="mail-reading-pane"
      accessibilityLabel={t("MAIL", "READING_PANE")}
      style={{ flex: 1, backgroundColor: c.surface }}
      contentContainerStyle={styles.article}
    >
      <View style={{ gap: 6 }}>
        <Text
          testID="mail-subject"
          accessibilityRole="header"
          style={{ color: c.foreground, fontSize: 20, fontWeight: "700" }}
        >
          {String(row.subject)}
        </Text>
        <Text style={{ color: c.foreground, fontSize: 14 }}>
          <Text testID="mail-sender" style={{ fontWeight: "600" }}>
            {String(row.sender_name)}
          </Text>
          <Text style={{ color: c.mutedForeground }}> &lt;{String(row.sender_email)}&gt;</Text>
        </Text>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Text testID="mail-received" style={{ color: c.mutedForeground, fontSize: 13 }}>
            {formatInstant(String(row.received_at), timeZone)}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: 13 }}>·</Text>
          <Text testID="mail-folder-name" style={{ color: c.mutedForeground, fontSize: 13 }}>
            {String(row.folder_name)}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <kit.Button
          testID={seen ? "mail-mark-unread" : "mail-mark-read"}
          size="sm"
          icon={seen ? MailIcon : MailOpen}
          label={t("MAIL", seen ? "MARK_UNREAD" : "MARK_READ")}
          onPress={() => onToggleSeen(row.__meta.id, !seen, row.__meta.version)}
        />
        <MoveTo id={row.__meta.id} current={String(row.folder_name)} />
      </View>
      <Text testID="mail-body" style={{ color: c.foreground, fontSize: 15, lineHeight: 22 }}>
        {String(row.body ?? "")}
      </Text>
      <AuditTrail id={row.__meta.id} />
    </ScrollView>
  );
}

/**
 * "Move to…": the typed host action from @jsudc/shared, offered for every folder but the
 * message's own. The payload is checked against its request schema by the compiler, the answer
 * against its response schema at run time.
 */
function MoveTo({ id, current }: { id: string; current: string }) {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const toast = useToast();
  const qc = useQueryClient();
  const folders = useMailFolders();
  const [open, setOpen] = useState(false);
  const move = useUdcAction(moveToFolder, {
    invalidates: [MESSAGES, FOLDERS],
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["example", "mail", "read"] });
      void qc.invalidateQueries({ queryKey: udcKeys.lists(AUDIT) });
    },
    onError: (err) =>
      toast.show({ message: `${t("MAIL", "MOVE_FAILED")}: ${err.message}`, tone: "danger" }),
  });
  return (
    <>
      <kit.Button
        testID="mail-move"
        size="sm"
        icon={FolderInput}
        label={t("MAIL", "MOVE_TO")}
        loading={move.isPending}
        onPress={() => setOpen(true)}
      />
      <kit.Menu
        testID="mail-move-to"
        open={open}
        onClose={() => setOpen(false)}
        title={t("MAIL", "MOVE_TO")}
        items={folders.rows
          .filter((f) => String(f.name) !== current)
          .map((f) => ({
            key: String(f.role),
            label: String(f.name),
            onPress: () => {
              setOpen(false);
              move.mutate({ folder_id: f.__meta.id, ids: [id] });
            },
          }))}
      />
    </>
  );
}

/** What the messages' `onMutate` wrote for this message, newest first, at most 20. */
function AuditTrail({ id }: { id: string }) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { timeZone } = useTimezone();
  const trail = useUdcAllRows({
    collection: AUDIT,
    filter: { field: "message_id", op: "eq", value: id },
    sort: [{ field: "at", dir: "desc" }],
    max: 20,
  });
  return (
    <View
      testID="mail-audit"
      style={{
        borderColor: c.border,
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: theme.radius + 2,
        padding: 12,
        gap: 6,
      }}
    >
      <Text style={{ color: c.foreground, fontSize: 13, fontWeight: "600" }}>
        {t("MAIL", "AUDIT_TITLE")}
      </Text>
      {trail.rows.length === 0 ? (
        <Text testID="mail-audit-empty" style={{ color: c.mutedForeground, fontSize: 13 }}>
          {t("MAIL", "AUDIT_EMPTY")}
        </Text>
      ) : (
        trail.rows.map((r) => (
          <Text
            key={r.__meta.id}
            testID={`mail-audit-row-${String(r.op)}`}
            style={{ color: c.mutedForeground, fontSize: 12, lineHeight: 17 }}
          >
            {formatInstant(String(r.at), timeZone)}{" "}
            <Text style={{ color: c.foreground, fontWeight: "600" }}>{String(r.op)}</Text>{" "}
            {JSON.stringify(r.changes)}
          </Text>
        ))
      )}
    </View>
  );
}

function Empty({ icon: Icon, text, testID }: { icon: NativeIcon; text: string; testID: string }) {
  const { colors: c } = useUdcTheme();
  return (
    <View testID={testID} style={[styles.center, { backgroundColor: c.background, gap: 10 }]}>
      <Icon size={32} color={c.mutedForeground} />
      <Text style={{ color: c.mutedForeground, fontSize: 15, textAlign: "center" }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  article: { padding: 20, gap: 16, paddingBottom: 48 },
});
