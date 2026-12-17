import type { DateRange } from "@jsudc/react";
import {
  Button,
  Calendar,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandStatus,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@jsudc/react/ui";
import { CalendarRange, ChevronsUpDown } from "lucide-react";
import { useEffect, useState } from "react";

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
 * their own; `Calendar` (L10) inline in a filter chip's popover. Each part writes what it did (`data-testid="…-state"`), so a spec can read the
 * open state and the choice without looking at the portal.
 */
export function UiKitPage() {
  return (
    <div className="flex-1 overflow-y-auto" data-testid="ui-kit-page">
      {/* Room under the last section: the filter chip's popover opens downwards. */}
      <div className="mx-auto max-w-3xl space-y-6 px-6 pt-6 pb-[70vh]">
        <h1 className="text-xl font-semibold tracking-tight">HoverCard, Command and Calendar</h1>
        <HoverCardDemo />
        <CommandDemo />
        <CrmCommandDemo />
        <ComboboxDemo />
        <CalendarDemo />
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

// 140 companies on a pretend server: the first 20 matches come back after a short wait.
const COMPANIES = Array.from({ length: 140 }, (_, i) => {
  const words = ["Acme", "Globex", "Initech", "Umbrella", "Hooli", "Vandelay", "Stark"];
  const kinds = ["Labs", "Group", "Holdings", "Systems", "Partners"];
  return {
    id: `c${i + 1}`,
    name: `${words[i % words.length]} ${kinds[Math.floor(i / words.length) % kinds.length]} ${i + 1}`,
    hot: i % 9 === 0,
  };
});
const PAGE = 20;

/**
 * M11 (TCKD5T5WNY): the check mark at the row's end, Home / End left to the text, a status line
 * under the items, and the measures through `--udc-command-*` (`.crm-command` in index.css). The
 * search is the host's (`shouldFilter={false}`) and answers after 300 ms.
 */
function CrmCommandDemo() {
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState<string | null>("c3");
  const [result, setResult] = useState({ search: "", hits: COMPANIES.slice(0, PAGE), total: 140 });
  const loading = result.search !== search;
  useEffect(() => {
    const t = setTimeout(() => {
      const q = search.trim().toLowerCase();
      const all = COMPANIES.filter((c) => c.name.toLowerCase().includes(q));
      setResult({ search, hits: all.slice(0, PAGE), total: all.length });
    }, 300);
    return () => clearTimeout(t);
  }, [search]);
  const hot = result.hits.filter((c) => c.hot);
  const rest = result.hits.filter((c) => !c.hot);
  return (
    <Section title="Command: the CRM look" id="crm-cmd-section">
      <div className="w-80 overflow-hidden rounded-lg border border-border bg-surface-raised">
        <Command
          label="Company"
          className="crm-command"
          data-testid="crm-cmd"
          checkPosition="end"
          homeEnd="input"
          shouldFilter={false}
          search={search}
          onSearchChange={setSearch}
          value={owner}
          onValueChange={setOwner}
          keepOpen
        >
          <CommandInput data-testid="crm-cmd-input" placeholder="Search companies…" />
          <CommandList data-testid="crm-cmd-list">
            <CommandEmpty />
            {hot.length > 0 ? (
              <CommandGroup heading="Hot" data-testid="crm-cmd-group-hot">
                {hot.map((c) => (
                  <CommandItem key={c.id} value={c.id} data-testid={`crm-cmd-item-${c.id}`}>
                    {c.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            <CommandGroup heading="Companies">
              {rest.map((c) => (
                <CommandItem key={c.id} value={c.id} data-testid={`crm-cmd-item-${c.id}`}>
                  {c.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          <CommandStatus data-testid="crm-cmd-status">
            {loading
              ? "Searching…"
              : result.total > result.hits.length
                ? `The first ${result.hits.length} of ${result.total}`
                : `${result.total} found`}
          </CommandStatus>
        </Command>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Owner: <span data-testid="crm-cmd-state">{owner ?? "none"}</span>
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

const WARRANTY = [
  { id: "any", label: "Any" },
  { id: "expired", label: "Expired" },
  { id: "30d", label: "Within 30 days" },
  { id: "custom", label: "Custom dates" },
] as const;
type Warranty = (typeof WARRANTY)[number]["id"];

/** `2026-12-08` → `8 Dec`; the chip is short. */
const short = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/**
 * L10: a filter chip whose popover ends with "Custom dates", which opens a `Calendar` INSIDE the
 * same popover, under the list: range mode, one month, Monday first, a Clear button in its
 * footer. No trigger of its own and no second popover: the grid is part of the panel.
 */
function CalendarDemo() {
  const [choice, setChoice] = useState<Warranty>("any");
  const [range, setRange] = useState<DateRange | null>(null);
  const label =
    choice === "custom"
      ? range?.from
        ? `${short(range.from)} – ${range.to ? short(range.to) : "…"}`
        : "Custom dates"
      : (WARRANTY.find((w) => w.id === choice)?.label ?? "");
  return (
    <Section title="Calendar in a Popover: a filter chip" id="cal-section">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-border px-3 py-1 text-[13px]">
          Status: Active
        </span>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" data-testid="cal-chip" className="rounded-full">
              <CalendarRange className="size-3.5 opacity-60" />
              Warranty until: <span data-testid="cal-chip-value">{label}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-2" data-testid="cal-panel">
            <div className="flex flex-col">
              {WARRANTY.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  aria-pressed={choice === w.id}
                  data-testid={`cal-choice-${w.id}`}
                  onClick={() => setChoice(w.id)}
                  className="rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-hover aria-pressed:font-medium aria-pressed:text-primary"
                >
                  {w.label}
                </button>
              ))}
            </div>
            {choice === "custom" ? (
              <div className="mt-2 border-t border-border px-1 pt-2">
                <Calendar
                  data-testid="cal-grid"
                  mode="range"
                  months={1}
                  weekStartsOn={1}
                  value={range}
                  onChange={setRange}
                  footer={
                    <Button
                      variant="ghost"
                      size="sm"
                      data-testid="cal-clear"
                      disabled={!range}
                      onClick={() => setRange(null)}
                    >
                      Clear
                    </Button>
                  }
                />
              </div>
            ) : null}
          </PopoverContent>
        </Popover>
        <span className="rounded-full border border-border px-3 py-1 text-[13px]">
          Owner: anyone
        </span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Range:{" "}
        <span data-testid="cal-state">
          {range ? `${range.from ?? ""} → ${range.to ?? "…"}` : "none"}
        </span>
      </p>
    </Section>
  );
}
