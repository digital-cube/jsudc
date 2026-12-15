import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@jsudc/react/ui";
import { ChevronsUpDown } from "lucide-react";
import { useState } from "react";

const PEOPLE = [
  { id: "ada", name: "Ada Lovelace", role: "Analyst", team: "Engines" },
  { id: "grace", name: "Grace Hopper", role: "Rear admiral", team: "Compilers" },
  { id: "alan", name: "Alan Turing", role: "Mathematician", team: "Engines" },
  { id: "katherine", name: "Katherine Johnson", role: "Navigator", team: "Orbits" },
  { id: "margaret", name: "Margaret Hamilton", role: "Flight software lead", team: "Orbits" },
];
const TEAMS = ["Engines", "Compilers", "Orbits"];

const FRUITS = {
  Sweet: ["Apple", "Banana", "Mango", "Peach"],
  Sour: ["Lemon", "Lime", "Grapefruit"],
};

/**
 * `/ui-kit` (0.19.0, J14): `HoverCard` and `Command` from `@jsudc/react/ui` on a host page of
 * their own. Each part writes what it did (`data-testid="…-state"`), so a spec can read the
 * open state and the choice without looking at the portal.
 */
export function UiKitPage() {
  return (
    <div className="flex-1 overflow-y-auto" data-testid="ui-kit-page">
      <div className="mx-auto max-w-3xl space-y-6 px-6 py-6">
        <h1 className="text-xl font-semibold tracking-tight">HoverCard and Command</h1>
        <HoverCardDemo />
        <CommandDemo />
        <ComboboxDemo />
      </div>
    </div>
  );
}

function Section({
  title,
  id,
  children,
}: {
  title: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section data-testid={id} className="rounded-lg border border-border bg-surface p-5">
      <h2 className="mb-3 text-[15px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function HoverCardDemo() {
  const [open, setOpen] = useState(false);
  const ada = PEOPLE[0];
  return (
    <Section title="HoverCard" id="hc-section">
      <p className="text-[13px] leading-relaxed">
        The first program was written by{" "}
        <HoverCard onOpenChange={setOpen}>
          <HoverCardTrigger asChild>
            <span
              // biome-ignore lint/a11y/noNoninteractiveTabindex: a focusable name, not a button
              tabIndex={0}
              data-testid="hc-trigger"
              className="cursor-default font-medium text-primary underline decoration-dotted underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {ada?.name}
            </span>
          </HoverCardTrigger>
          <HoverCardContent data-testid="hc-card">
            <div className="flex items-start gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary">
                AL
              </div>
              <div className="min-w-0">
                <div className="font-semibold">{ada?.name}</div>
                <div className="text-muted-foreground">
                  {ada?.role}, {ada?.team}
                </div>
                <p className="mt-2">Notes on the Analytical Engine, 1843.</p>
              </div>
            </div>
          </HoverCardContent>
        </HoverCard>
        , in her notes on the engine of{" "}
        <HoverCard>
          <HoverCardTrigger data-testid="hc-trigger-plain">Charles Babbage</HoverCardTrigger>
          <HoverCardContent data-testid="hc-card-plain">Mathematician, 1791–1871.</HoverCardContent>
        </HoverCard>
        .
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        Card: <span data-testid="hc-state">{open ? "open" : "closed"}</span>
      </p>
    </Section>
  );
}

function CommandDemo() {
  const [chosen, setChosen] = useState<string[]>(["Lime"]);
  return (
    <Section title="Command: several ticks" id="cmd-section">
      <div className="w-72 overflow-hidden rounded-lg border border-border bg-surface-raised">
        <Command label="Fruit" multiple value={chosen} onValueChange={setChosen}>
          <CommandInput data-testid="cmd-input" placeholder="Search fruit…" />
          <CommandList data-testid="cmd-list">
            <CommandEmpty data-testid="cmd-empty" />
            {Object.entries(FRUITS).map(([group, items], i) => (
              <div key={group} className="contents">
                {i > 0 ? <CommandSeparator /> : null}
                <CommandGroup heading={group}>
                  {items.map((f) => (
                    <CommandItem key={f} value={f} data-testid={`cmd-item-${f}`}>
                      {f}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </div>
            ))}
          </CommandList>
        </Command>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Chosen: <span data-testid="cmd-state">{chosen.join(", ")}</span>
      </p>
    </Section>
  );
}

function ComboboxDemo() {
  const [owner, setOwner] = useState<string | null>(null);
  const [team, setTeam] = useState<string[]>([]);
  const [keepOpen, setKeepOpen] = useState(false);
  const name = (id: string) => PEOPLE.find((p) => p.id === id)?.name ?? id;
  return (
    <Section title="Command in a Popover: comboboxes" id="combo-section">
      <div className="flex flex-wrap items-center gap-4">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" data-testid="combo-owner" className="w-56 justify-between">
              <span className="truncate">{owner ? name(owner) : "Pick an owner"}</span>
              <ChevronsUpDown className="size-3.5 opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-0" data-testid="combo-owner-panel">
            <Command label="Owner" value={owner} onValueChange={setOwner} keepOpen={keepOpen}>
              <CommandInput data-testid="combo-owner-input" placeholder="Search people…" />
              <CommandList>
                <CommandEmpty />
                {TEAMS.map((t) => (
                  <CommandGroup key={t} heading={t}>
                    {PEOPLE.filter((p) => p.team === t).map((p) => (
                      <CommandItem
                        key={p.id}
                        value={p.id}
                        textValue={p.name}
                        keywords={[p.role]}
                        data-testid={`combo-owner-${p.id}`}
                      >
                        <span className="truncate">{p.name}</span>
                        <span className="ml-auto text-xs text-muted-foreground">{p.role}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <label className="flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            data-testid="combo-keep-open"
            checked={keepOpen}
            onChange={(e) => setKeepOpen(e.target.checked)}
          />
          keepOpen
        </label>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" data-testid="combo-team" className="w-56 justify-between">
              <span className="truncate">
                {team.length ? team.map(name).join(", ") : "Pick a crew"}
              </span>
              <ChevronsUpDown className="size-3.5 opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-0" data-testid="combo-team-panel">
            <Command label="Crew" multiple value={team} onValueChange={setTeam}>
              <CommandInput data-testid="combo-team-input" placeholder="Search people…" />
              <CommandList>
                <CommandEmpty />
                {PEOPLE.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={p.id}
                    textValue={p.name}
                    data-testid={`combo-team-${p.id}`}
                  >
                    {p.name}
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Owner: <span data-testid="combo-owner-state">{owner ?? "none"}</span> · Crew:{" "}
        <span data-testid="combo-team-state">{team.join(", ")}</span>
      </p>
    </Section>
  );
}
