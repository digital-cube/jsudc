import type { FilterNode, Row } from "@jsudc/core";
import {
  type BulkActionHandlers,
  udcKeys,
  useUdcAction,
  useUdcAllRows,
  useUdcChanges,
  useUdcMutate,
  zonedParts,
} from "@jsudc/react/headless";
import { useI18n, useToast } from "@jsudc/react-native";
import { moveToFolder } from "@jsudc/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

/*
 * The mailbox's logic, shared by its three screens (spec 2026-11-30 §9.2), as the web's
 * frontend/src/mail/MailPage.tsx has it: the folders sorted by `position`, the host's filter of
 * the open folder, marking a message seen with `expected_version`, the change feed refreshing
 * what it does not know about (the folder counts, the audit, the open message), and the bulk
 * bar's / row menu's "archive" through the typed host action `mail.move_to_folder`.
 */

export const MESSAGES = "mail_messages";
export const FOLDERS = "mail_folders";
export const AUDIT = "mail_audit";

/** The query key of one message read on the Message screen, per demo user. */
export const readKey = (user: string, id: string) => ["example", "mail", "read", user, id] as const;
const READ_PREFIX = ["example", "mail", "read"] as const;

/** `mail_folders` of the demo user, in their `position` order. */
export function useMailFolders() {
  return useUdcAllRows({ collection: FOLDERS, sort: [{ field: "position", dir: "asc" }] });
}

/** The folder `asked` names if it is one of this user's, else the Inbox, else the first. */
export function pickFolder(folders: readonly Row[], asked: string | null | undefined) {
  return (
    folders.find((f) => f.__meta.id === asked) ??
    folders.find((f) => f.role === "inbox") ??
    folders[0]
  );
}

/** The host's filter: the open folder, and with "Unread only" the unread messages of it. */
export function folderFilter(folderId: string, unreadOnly: boolean): FilterNode {
  const inFolder: FilterNode = { field: "folder_id", op: "eq", value: folderId };
  return unreadOnly ? { and: [inFolder, { field: "seen", op: "eq", value: false }] } : inFolder;
}

/** Everything a change of the messages makes stale beside the list itself. */
function useInvalidateAround() {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: udcKeys.lists(FOLDERS) });
    void qc.invalidateQueries({ queryKey: udcKeys.lists(AUDIT) });
    void qc.invalidateQueries({ queryKey: READ_PREFIX });
  }, [qc]);
}

/**
 * Set `seen` on a message: the library's mutation (optimistic in the list, `expected_version`
 * checked by the server), then the folder counts, the open message and its audit trail read
 * again (the messages' `onMutate` wrote an audit row in the same transaction).
 */
export function useMarkSeen() {
  const mutate = useUdcMutate(MESSAGES);
  const around = useInvalidateAround();
  return useCallback(
    (id: string, seen: boolean, version?: number) => {
      mutate.mutate(
        {
          op: "update",
          id,
          row: { seen },
          ...(version === undefined ? {} : { expected_version: version }),
        },
        { onSettled: around },
      );
    },
    [mutate, around],
  );
}

/**
 * What the change feed does not know: the folders' counts are computed from the messages, and
 * the Message screen reads one message under a key of its own. Whenever the feed says the
 * messages changed (a bulk action, a move from another client, a message that just arrived),
 * those are read again. The list refetches by itself (the data view subscribes on its own).
 */
export function useLiveCounts() {
  const around = useInvalidateAround();
  useUdcChanges(MESSAGES, around);
}

/**
 * The bulk bar's and the row menu's "archive": the view declares the kind without `set`, so it
 * comes here. One host action moves the rows: by `ids` (a selection, or the one row of a menu),
 * or by `filter` minus `except_ids` when "select all that match" is on (the folder has no total,
 * so the server counts what it moved). Then a toast with that count.
 */
export function useArchiveHandler(archiveId: string | undefined): BulkActionHandlers {
  const { t } = useI18n();
  const toast = useToast();
  const around = useInvalidateAround();
  const move = useUdcAction(moveToFolder, { invalidates: [MESSAGES, FOLDERS] });
  const run = move.mutateAsync;
  return useMemo<BulkActionHandlers>(
    () => ({
      archive: async ({ ids, filter, exceptIds, row, clearSelection }) => {
        if (!archiveId) return;
        const res = await run(
          ids
            ? { folder_id: archiveId, ids }
            : {
                folder_id: archiveId,
                ...(filter ? { filter } : {}),
                ...(exceptIds?.length ? { except_ids: exceptIds } : {}),
              },
        );
        around();
        if (!row) clearSelection();
        toast.show({ message: t("MAIL", "ARCHIVED", { count: res.moved }), tone: "success" });
      },
    }),
    [archiveId, run, around, toast, t],
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** An instant as the web's reading pane shows it (en-GB, medium date, short time) in `timeZone`. */
export function formatInstant(iso: string, timeZone: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const p = zonedParts(ms, timeZone);
  return `${p.d} ${MONTHS[p.m - 1]} ${p.y}, ${pad(p.hh)}:${pad(p.mm)}`;
}
