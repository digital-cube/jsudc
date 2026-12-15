import type {
  KanbanDropAnswer,
  KanbanHostOptions,
  KanbanMove,
  KanbanMoveAnswer,
} from "@jsudc/react";
import { useUdcClient } from "@jsudc/react";
import { Button, Dialog, DialogBody, DialogContent, DialogFooter } from "@jsudc/react/ui";
import { type ReactNode, useCallback, useMemo, useState } from "react";

/**
 * The example of the kanban's host channel (`<UdcDataView kanban={…}>`, 0.14.0): a
 * `beforeMove` that asks for a confirmation when a ticket enters the last column of its
 * board (Done), and lets every other move through unchanged. The same on the plain board
 * and on the lanes board; there, `move.fromLane` / `move.toLane` say which lanes it crossed.
 *
 * `beforeMove` answers with a patch (sent in place of the kanban's), `false` (nothing is
 * sent, the card goes back) or `"handled"`, and may answer later: the card stays where it
 * was dropped while the dialog is open.
 *
 * Two switches in the page's query show 0.19.0's additions (the e2e specs use them):
 * `?pending=origin` hands the board `pendingMove: "origin"` — the card waits in its old place
 * while the dialog is open (J11) —, and `?warn=<bucket id>` makes `canDrop` answer `"warn"` for
 * that bucket: the drop is allowed, its column (cells) carries `data-drop-warning` (J12).
 */
export function useTicketsKanban(): { kanban: KanbanHostOptions; dialog: ReactNode } {
  const client = useUdcClient();
  const [asking, setAsking] = useState<{
    move: KanbanMove;
    bucket: string;
    answer: (ok: boolean) => void;
  } | null>(null);

  const beforeMove = useCallback(
    async (move: KanbanMove): Promise<KanbanMoveAnswer> => {
      // A reorder inside a column, or a move between lanes of one column: nothing to ask.
      if (move.fromBucket === move.toBucket) return move.patch;
      // The last column of the card's board: its buckets by order, the highest one.
      const { rows } = await client.list({
        collection: "buckets",
        filter: { field: "board_id", op: "eq", value: move.row.board_id as string },
        sort: [{ field: "order", dir: "desc" }],
        page: { limit: 1 },
      });
      const last = rows[0];
      if (!last || last.__meta.id !== move.toBucket) return move.patch;
      const ok = await new Promise<boolean>((answer) =>
        setAsking({ move, bucket: String(last.name ?? ""), answer }),
      );
      return ok ? move.patch : false;
    },
    [client],
  );

  const answer = (ok: boolean) => {
    asking?.answer(ok);
    setAsking(null);
  };

  const dialog = (
    <Dialog open={asking !== null} onOpenChange={(open) => !open && answer(false)}>
      {asking ? (
        <DialogContent
          role="alertdialog"
          data-testid="tickets-done-confirm"
          title={`Move to ${asking.bucket}?`}
        >
          <DialogBody className="text-[13px] text-muted-foreground">
            “{String(asking.move.row.title ?? "")}” will be marked as {asking.bucket}.
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" data-testid="tickets-done-cancel" onClick={() => answer(false)}>
              Cancel
            </Button>
            <Button variant="primary" data-testid="tickets-done-ok" onClick={() => answer(true)}>
              Move
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : null}
    </Dialog>
  );

  // The kanban reads the latest prop on every call: memoised only to keep renders quiet.
  const kanban = useMemo<KanbanHostOptions>(() => {
    const query = new URLSearchParams(window.location.search);
    const warn = query.get("warn");
    return {
      beforeMove,
      ...(query.get("pending") === "origin" ? { pendingMove: "origin" as const } : {}),
      ...(warn
        ? {
            canDrop: (_row, { bucket }): KanbanDropAnswer => (bucket === warn ? "warn" : true),
          }
        : {}),
    };
  }, [beforeMove]);
  return { kanban, dialog };
}
