import type { Row } from "@jsudc/core";
import type {
  KanbanCardMenuContext,
  KanbanDropAnswer,
  KanbanHostOptions,
  KanbanMove,
  KanbanMoveAnswer,
} from "@jsudc/react";
import { useUdcClient, useUdcMutate, useUiKit } from "@jsudc/react";
import { Button, Dialog, DialogBody, DialogContent, DialogFooter } from "@jsudc/react/ui";
import { useQuery } from "@tanstack/react-query";
import { Archive, MoreVertical, MoveRight, SignalHigh } from "lucide-react";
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
 *
 * And 0.21.0's card menu (M1, `kanban-card-menu.cy.ts`): `?menu=1` hands the board a
 * `cardMenu` — "Move to" (a submenu of the board's columns) and "Priority" (a radio group) —
 * after which the lanes board adds its own "Move to…"; `?menu=body` also draws the card itself
 * (`renderCardBody`) with the menu's trigger, vertical dots, at the end of its first row, and
 * leaves the built-in item out (`cardMenuMoveTo: false`).
 *
 * P14 (`p14-p15.cy.ts`): `?menuClass=<class>` hands the board `cardMenuClassName`, the class a
 * host scopes the menu tokens on (`--udc-menu-min-width`, `--udc-menu-radius`).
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
    const menu = query.get("menu");
    return {
      beforeMove,
      ...(menu
        ? {
            cardMenu: (row: Row, ctx: KanbanCardMenuContext) =>
              ctx.readOnly ? null : (
                <TicketMenuItems row={row} ctx={ctx} moveToItem={menu === "body"} />
              ),
          }
        : {}),
      ...(menu === "body"
        ? {
            cardMenuMoveTo: false,
            cardMenuIcon: <MoreVertical className="size-4" />,
            renderCardBody: (row: Row, ctx: { menu: ReactNode }) => (
              <TicketCardBody row={row} menu={ctx.menu} />
            ),
          }
        : {}),
      ...(query.get("menuClass") ? { cardMenuClassName: query.get("menuClass") as string } : {}),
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

/**
 * The card menu's content (`kanban.cardMenu`): the UI kit's parts, so it matches whatever kit
 * the app hands `UdcProvider`. Rendered when the menu opens; it writes through `useUdcMutate`,
 * whose invalidation redraws the board.
 */
function TicketMenuItems({
  row,
  ctx,
  moveToItem = false,
}: {
  row: Row;
  ctx: KanbanCardMenuContext;
  /** Draw an item that opens the board's "Move to…" dialog (`ctx.moveTo`). */
  moveToItem?: boolean;
}) {
  const kit = useUiKit();
  const client = useUdcClient();
  const mutate = useUdcMutate("tickets");
  const board = String(row.board_id ?? "");
  const buckets = useQuery({
    queryKey: ["example", "ticket-menu-buckets", board],
    queryFn: () =>
      client.list({
        collection: "buckets",
        filter: { field: "board_id", op: "eq", value: board },
        sort: [{ field: "order" }],
      }),
  });
  const priority = ctx.schema.fields.priority as { values?: string[] } | undefined;
  const update = (patch: Record<string, unknown>) =>
    mutate.mutate({
      op: "update",
      id: row.__meta.id,
      expected_version: row.__meta.version,
      row: patch,
    });
  return (
    <>
      <kit.DropdownMenuSub>
        <kit.DropdownMenuSubTrigger data-testid="ticket-menu-move">
          <MoveRight />
          Move to
        </kit.DropdownMenuSubTrigger>
        <kit.DropdownMenuSubContent data-testid="ticket-menu-move-columns">
          {(buckets.data?.rows ?? []).map((b) => (
            <kit.DropdownMenuItem
              key={b.__meta.id}
              data-testid="ticket-menu-move-column"
              disabled={b.__meta.id === ctx.bucketId}
              onSelect={() => update({ [ctx.opts.ticket_bucket_field]: b.__meta.id })}
            >
              {String(b.name ?? b.__meta.id)}
            </kit.DropdownMenuItem>
          ))}
        </kit.DropdownMenuSubContent>
      </kit.DropdownMenuSub>
      <kit.DropdownMenuSub>
        <kit.DropdownMenuSubTrigger data-testid="ticket-menu-priority">
          <SignalHigh />
          Priority
        </kit.DropdownMenuSubTrigger>
        <kit.DropdownMenuSubContent>
          <kit.DropdownMenuRadioGroup
            value={String(row.priority ?? "")}
            onValueChange={(value) => update({ priority: value })}
          >
            {(priority?.values ?? []).map((p) => (
              <kit.DropdownMenuRadioItem
                key={p}
                value={p}
                data-testid={`ticket-menu-priority-${p}`}
              >
                {p}
              </kit.DropdownMenuRadioItem>
            ))}
          </kit.DropdownMenuRadioGroup>
        </kit.DropdownMenuSubContent>
      </kit.DropdownMenuSub>
      {/* `?menu=body` leaves the built-in "Move to…" out: the lanes board's dialog from here. */}
      {ctx.moveTo && moveToItem ? (
        <kit.DropdownMenuItem data-testid="ticket-menu-move-dialog" onSelect={ctx.moveTo}>
          <MoveRight />
          Move to lane…
        </kit.DropdownMenuItem>
      ) : null}
      <kit.DropdownMenuSeparator />
      <kit.DropdownMenuItem data-testid="ticket-menu-archive" disabled title="Not in this example">
        <Archive />
        Archive
      </kit.DropdownMenuItem>
    </>
  );
}

/** `?menu=body`: the card drawn by the host, the menu's trigger at the end of its first row. */
function TicketCardBody({ row, menu }: { row: Row; menu: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 px-3 py-2.5" data-testid="ticket-card-body">
      <div className="flex items-start gap-2" data-testid="ticket-card-first-row">
        <span className="min-w-0 flex-1 text-[13px] leading-6 font-medium">
          {String(row.title ?? "")}
        </span>
        {menu}
      </div>
      <span className="text-[11px] text-muted-foreground" data-testid="ticket-card-priority">
        {String(row.priority ?? "—")}
      </span>
    </div>
  );
}
