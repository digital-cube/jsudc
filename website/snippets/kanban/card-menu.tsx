import { type KanbanCardMenuContext, UdcDataView, useUiKit } from "@jsudc/react";

declare function setPriority(id: string, priority: string): void;
declare function archive(id: string): void;

// The card's menu: the kit's parts, so a host kit draws them too.
function TicketMenu({ row }: { row: Record<string, unknown>; ctx: KanbanCardMenuContext }) {
  const kit = useUiKit();
  const id = String(row.id);
  return (
    <>
      <kit.DropdownMenuSub>
        <kit.DropdownMenuSubTrigger>Priority</kit.DropdownMenuSubTrigger>
        <kit.DropdownMenuSubContent>
          <kit.DropdownMenuRadioGroup
            value={String(row.priority)}
            onValueChange={(p) => setPriority(id, p)}
          >
            <kit.DropdownMenuRadioItem value="low">Low</kit.DropdownMenuRadioItem>
            <kit.DropdownMenuRadioItem value="high">High</kit.DropdownMenuRadioItem>
          </kit.DropdownMenuRadioGroup>
        </kit.DropdownMenuSubContent>
      </kit.DropdownMenuSub>
      <kit.DropdownMenuItem onSelect={() => archive(id)}>Archive</kit.DropdownMenuItem>
    </>
  );
}

export function TicketsBoard() {
  return (
    <UdcDataView
      collection="tickets"
      kanban={{ cardMenu: (row, ctx) => <TicketMenu row={row} ctx={ctx} /> }}
    />
  );
}
