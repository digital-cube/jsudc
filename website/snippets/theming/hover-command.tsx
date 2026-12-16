import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@jsudc/react/ui";
import { useState } from "react";

const people = [
  { id: "ada", name: "Ada Lovelace", team: "Engines" },
  { id: "grace", name: "Grace Hopper", team: "Compilers" },
];

export function Owner() {
  return (
    // #region hover-card
    <HoverCard openDelay={200} closeDelay={300}>
      <HoverCardTrigger asChild>
        <a href="/people/ada">Ada Lovelace</a>
      </HoverCardTrigger>
      <HoverCardContent>Analyst · Engines · 3 open tickets</HoverCardContent>
    </HoverCard>
    // #endregion hover-card
  );
}

export function OwnerPicker() {
  // #region combobox
  const [owner, setOwner] = useState<string | null>(null);
  const [crew, setCrew] = useState<string[]>([]);
  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <Button>{owner ?? "Pick an owner"}</Button>
        </PopoverTrigger>
        <PopoverContent className="udc:w-64 udc:p-0">
          {/* single: a choice closes the popover (keepOpen keeps it) */}
          <Command label="Owner" value={owner} onValueChange={setOwner}>
            <CommandInput placeholder="Search people…" />
            <CommandList>
              <CommandEmpty />
              <CommandGroup heading="People">
                {people.map((p) => (
                  <CommandItem key={p.id} value={p.id} textValue={p.name} keywords={[p.team]}>
                    {p.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {/* multiple: each choice toggles a tick, the list stays open */}
      <Command label="Crew" multiple value={crew} onValueChange={setCrew}>
        <CommandInput />
        <CommandList>
          {people.map((p) => (
            <CommandItem key={p.id} value={p.id} textValue={p.name}>
              {p.name}
            </CommandItem>
          ))}
        </CommandList>
      </Command>
    </>
  );
  // #endregion combobox
}
