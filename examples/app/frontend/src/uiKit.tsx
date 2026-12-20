import type { DateRange } from "@jsudc/react";
import {
  Button,
  Calendar,
  Checkbox,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandStatus,
  DatePicker,
  DateRangePicker,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  FileDropzone,
  type FileRejection,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Input,
  Label,
  NativeSelect,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Progress,
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Stepper,
  type StepperStep,
} from "@jsudc/react/ui";
import { Calendar as CalendarIcon, CalendarRange, ChevronsUpDown } from "lucide-react";
import { type CSSProperties, useEffect, useId, useState } from "react";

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
 * their own; `Calendar` (L10) inline in a filter chip's popover; `Sheet` (M12), a part's panel
 * at the side of the window; `Stepper` and `Progress` (M13), the parts import's step row and its
 * bar; `FileDropzone` (M14), the file the import starts from; `Dialog` (O4), a "New user" form
 * in the kit's look and in a design's through the `--udc-dialog-*` / `--udc-field-*` tokens;
 * the shapes (P4–P6): Button, Checkbox and the date pickers unset and under a design's tokens. Each part writes what it did (`data-testid="…-state"`), so a spec can read the
 * open state and the choice without looking at the portal.
 */
export function UiKitPage() {
  return (
    <div className="flex-1 overflow-y-auto" data-testid="ui-kit-page">
      {/* Room under the last section: the filter chip's popover opens downwards. */}
      <div className="mx-auto max-w-3xl space-y-6 px-6 pt-6 pb-[70vh]">
        <h1 className="text-xl font-semibold tracking-tight">
          HoverCard, Command, Calendar, Sheet, Stepper, Progress, FileDropzone and Dialog
        </h1>
        <HoverCardDemo />
        <CommandDemo />
        <CrmCommandDemo />
        <ComboboxDemo />
        <CalendarDemo />
        <SheetDemo />
        <StepperDemo />
        <StepperContentDemo />
        <ProgressDemo />
        <FileDropzoneDemo />
        <NewUserDemo />
        <ShapesDemo />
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

const PARTS = [
  { id: "p4711", no: "4711", name: "Brake pad, front axle", stock: 14, bin: "A-03-2" },
  { id: "p2210", no: "2210", name: "Oil filter", stock: 52, bin: "B-11-1" },
  { id: "p0907", no: "0907", name: "Timing belt kit", stock: 3, bin: "C-01-4" },
  { id: "p3318", no: "3318", name: "Wiper blade, 600 mm", stock: 0, bin: "A-07-1" },
];

/**
 * M12: `Sheet`, the Spare parts list's part panel. A row opens it (controlled: `open` is the
 * part's id); a long body scrolls between the fixed header and footer. "From the left" is an
 * uncontrolled one through `SheetTrigger`, `side="left"`.
 */
function SheetDemo() {
  const [partId, setPartId] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const part = PARTS.find((p) => p.id === partId);
  return (
    <Section title="Sheet: the part panel" id="sheet-section">
      <table className="w-full text-left text-[13px]">
        <thead className="text-muted-foreground">
          <tr>
            <th className="py-1.5 font-medium">No.</th>
            <th className="py-1.5 font-medium">Part</th>
            <th className="py-1.5 text-right font-medium">In stock</th>
          </tr>
        </thead>
        <tbody>
          {PARTS.map((p) => (
            <tr key={p.id} className="border-t border-border">
              <td className="py-1.5 font-mono text-muted-foreground">{p.no}</td>
              <td className="py-1.5">
                <button
                  type="button"
                  data-testid={`sheet-open-${p.id}`}
                  className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setPartId(p.id)}
                >
                  {p.name}
                </button>
              </td>
              <td className="py-1.5 text-right tabular-nums">{p.stock}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Sheet open={part != null} onOpenChange={(open) => !open && setPartId(null)}>
        <SheetContent data-testid="sheet-part">
          {part ? (
            <>
              <SheetHeader>
                <SheetTitle>{part.name}</SheetTitle>
                <SheetDescription>
                  Part {part.no} · bin {part.bin}
                </SheetDescription>
              </SheetHeader>
              <SheetBody data-testid="sheet-part-body">
                <label className="block text-[13px] font-medium" htmlFor="sheet-qty">
                  Quantity to order
                </label>
                <input
                  id="sheet-qty"
                  data-testid="sheet-qty"
                  type="number"
                  defaultValue={part.stock === 0 ? 10 : 1}
                  className="mt-1 h-8 w-32 rounded-md border border-input bg-surface px-2 text-[13px]"
                />
                <h3 className="mt-5 text-[13px] font-semibold">Movements</h3>
                <ul className="mt-2 divide-y divide-border text-[13px]">
                  {Array.from({ length: 40 }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a fixed demo list
                    <li key={i} className="flex justify-between py-1.5">
                      <span>
                        2026-12-{String(17 - (i % 17)).padStart(2, "0")} · work order {9000 + i}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {i % 3 === 0 ? "+4" : "−1"}
                      </span>
                    </li>
                  ))}
                </ul>
              </SheetBody>
              <SheetFooter>
                <SheetClose asChild>
                  <Button variant="outline" data-testid="sheet-cancel">
                    Cancel
                  </Button>
                </SheetClose>
                <Button
                  variant="primary"
                  data-testid="sheet-save"
                  onClick={() => {
                    setSaved(part.no);
                    setPartId(null);
                  }}
                >
                  Order
                </Button>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
      <div className="mt-4 flex items-center gap-3">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" data-testid="sheet-left-trigger">
              Filters from the left
            </Button>
          </SheetTrigger>
          <SheetContent side="left" data-testid="sheet-left">
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            <SheetBody>
              <p className="text-[13px] text-muted-foreground">Stock, bin and supplier.</p>
            </SheetBody>
          </SheetContent>
        </Sheet>
        <p className="text-xs text-muted-foreground">
          Panel: <span data-testid="sheet-state">{part ? part.no : "closed"}</span> · Ordered:{" "}
          <span data-testid="sheet-saved">{saved ?? "nothing"}</span>
        </p>
      </div>
    </Section>
  );
}

const IMPORT_STEPS: readonly StepperStep[] = [
  { id: "file", label: "Choose the file", description: "parts.xlsx" },
  { id: "columns", label: "Match the columns", description: "Excel → parts" },
  { id: "check", label: "Check and import", description: "412 rows" },
];

const DIAGNOSTIC_STEPS: readonly StepperStep[] = [
  { id: "battery", label: "Battery", description: "12.6 V" },
  { id: "can", label: "CAN bus", description: "No answer from the ABS unit", state: "error" },
  { id: "sensors", label: "Sensors" },
  { id: "report", label: "Report" },
];

/**
 * M13: `Stepper`, the parts import from Excel. The page holds `current` and its own Back / Next
 * (the wizard is the host's); a done step is a button back to it (`onStepSelect`). The same row
 * in a 320 px column keeps only the current label; the Diagnostic is a vertical one with an
 * error step and no way back.
 */
function StepperDemo() {
  const [current, setCurrent] = useState("file");
  const at = IMPORT_STEPS.findIndex((s) => s.id === current);
  const go = (i: number) => setCurrent(IMPORT_STEPS[i]?.id ?? current);
  return (
    <Section title="Stepper: the parts import" id="stepper-section">
      <Stepper
        steps={IMPORT_STEPS}
        current={current}
        onStepSelect={setCurrent}
        aria-label="Import of parts"
        data-testid="stepper-import"
      />
      <div className="mt-4 flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          data-testid="stepper-back"
          disabled={at === 0}
          onClick={() => go(at - 1)}
        >
          Back
        </Button>
        <Button
          variant="primary"
          size="sm"
          data-testid="stepper-next"
          disabled={at === IMPORT_STEPS.length - 1}
          onClick={() => go(at + 1)}
        >
          Next
        </Button>
        <p className="ms-auto text-xs text-muted-foreground">
          Step: <span data-testid="stepper-state">{current}</span>
        </p>
      </div>
      <h3 className="mt-6 mb-2 text-[13px] font-semibold">In a 320 px column</h3>
      <div className="w-80 max-w-full rounded-md border border-border p-3">
        <Stepper
          steps={IMPORT_STEPS}
          current={current}
          onStepSelect={setCurrent}
          aria-label="Import of parts, narrow"
          data-testid="stepper-narrow"
        />
      </div>
      <h3 className="mt-6 mb-2 text-[13px] font-semibold">Diagnostic, vertical</h3>
      <Stepper
        steps={DIAGNOSTIC_STEPS}
        current="sensors"
        orientation="vertical"
        aria-label="Diagnostic"
        data-testid="stepper-diagnostic"
      />
    </Section>
  );
}

/**
 * P16 (TCK3QQ6353): a vertical `Stepper` whose current step holds its content
 * (`StepperStep.content`) — a paragraph, a button and a `FileDropzone` — beside the marker, under
 * the label, the rail running past it. The labels in the design's measure (14px, 600 once
 * reached) through the tokens. A done step is a way back (`onStepSelect`); the content's own
 * button stands outside it.
 */
function StepperContentDemo() {
  const [current, setCurrent] = useState("columns");
  const [files, setFiles] = useState<readonly File[]>([]);
  const [matched, setMatched] = useState(0);
  const body = (id: string) =>
    id !== current ? null : id === "columns" ? (
      <div className="space-y-2" data-testid="stepper-content-columns">
        <p className="text-[13px] text-muted-foreground">
          Pick the sheet's column for every field of a part, or let the import match them.
        </p>
        <Button
          variant="outline"
          size="sm"
          data-testid="stepper-content-auto"
          onClick={() => setMatched((n) => n + 1)}
        >
          Auto-match
        </Button>
        <FileDropzone
          value={files}
          onChange={setFiles}
          accept=".xlsx,.xls"
          data-testid="stepper-content-dropzone"
        />
      </div>
    ) : (
      <p className="text-[13px] text-muted-foreground">
        {id === "file" ? "parts.xlsx, 412 rows." : "412 rows to import."}
      </p>
    );
  const steps: StepperStep[] = [
    { id: "file", label: "Choose the file", content: body("file") },
    { id: "columns", label: "Match the columns", content: body("columns") },
    { id: "check", label: "Check and import", content: body("check") },
  ];
  return (
    <Section title="Stepper: a step that holds its content" id="stepper-content-section">
      <Stepper
        steps={steps}
        current={current}
        orientation="vertical"
        onStepSelect={setCurrent}
        aria-label="Import of parts, with the steps' content"
        data-testid="stepper-content"
        style={
          {
            "--udc-stepper-label-font-size": "14px",
            "--udc-stepper-done-label-weight": "600",
          } as CSSProperties
        }
      />
      <div className="mt-4 flex items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          data-testid="stepper-content-next"
          disabled={current === "check"}
          onClick={() => setCurrent(current === "file" ? "columns" : "check")}
        >
          Next
        </Button>
        <p className="ms-auto text-xs text-muted-foreground">
          Step: <span data-testid="stepper-content-state">{current}</span> · Auto-matched:{" "}
          <span data-testid="stepper-content-matched">{matched}</span>
        </p>
      </div>
    </Section>
  );
}

/**
 * M13: `Progress`, the import's bar: 0 / 40 / 100 or indeterminate (reading the file), named
 * by the line above it; the same value in a right-to-left box fills from the right.
 */
function ProgressDemo() {
  const [value, setValue] = useState<number | null>(40);
  const label = useId();
  return (
    <Section title="Progress: the import's bar" id="progress-section">
      <p id={label} className="mb-2 text-[13px]">
        {value == null ? "Reading parts.xlsx…" : `Imported ${value} %`}
      </p>
      <Progress value={value} aria-labelledby={label} data-testid="progress-import" />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {[0, 40, 100].map((v) => (
          <Button
            key={v}
            variant="outline"
            size="sm"
            data-testid={`progress-set-${v}`}
            onClick={() => setValue(v)}
          >
            {v} %
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          data-testid="progress-set-indeterminate"
          onClick={() => setValue(null)}
        >
          Indeterminate
        </Button>
        <p className="ms-auto text-xs text-muted-foreground">
          Value: <span data-testid="progress-state">{value ?? "indeterminate"}</span>
        </p>
      </div>
      <h3 className="mt-6 mb-2 text-[13px] font-semibold">Right to left</h3>
      <div dir="rtl">
        <Progress value={value} aria-label="Import, right to left" data-testid="progress-rtl" />
      </div>
    </Section>
  );
}

const MB = 1024 * 1024;

/**
 * M14: `FileDropzone`, the file the parts import starts from: one Excel file (`.xlsx`, `.xls`)
 * up to 5 MB. The page writes what it holds and what was refused; "Server error" stands for the
 * host's own error (the server could not read the file), which replaces the zone's message.
 * Below, a disabled zone and one taking up to three CSV files.
 */
function FileDropzoneDemo() {
  const [files, setFiles] = useState<readonly File[]>([]);
  const [rejected, setRejected] = useState<FileRejection[]>([]);
  const [serverError, setServerError] = useState(false);
  const [csv, setCsv] = useState<readonly File[]>([]);
  return (
    <Section title="FileDropzone: the parts import's file" id="dropzone-section">
      <div className="max-w-md">
        <FileDropzone
          value={files}
          onChange={(next) => {
            setFiles(next);
            setServerError(false);
          }}
          accept=".xlsx,.xls"
          maxSize={5 * MB}
          onReject={setRejected}
          error={serverError ? "The server could not read row 12 of the sheet." : undefined}
          data-testid="dropzone-parts"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          data-testid="dropzone-server-error"
          disabled={files.length === 0}
          onClick={() => setServerError((v) => !v)}
        >
          {serverError ? "Clear the server error" : "Server error"}
        </Button>
        <p className="ms-auto text-xs text-muted-foreground">
          Chosen:{" "}
          <span data-testid="dropzone-state">{files.map((f) => f.name).join(", ") || "none"}</span>
          {" · "}
          Refused:{" "}
          <span data-testid="dropzone-rejected">
            {rejected.map((r) => `${r.file.name} (${r.reason})`).join(", ") || "none"}
          </span>
        </p>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-[13px] font-semibold">Disabled</h3>
          <FileDropzone
            value={[]}
            onChange={() => {}}
            accept=".xlsx,.xls"
            disabled
            data-testid="dropzone-disabled"
          />
        </div>
        <div>
          <h3 className="mb-2 text-[13px] font-semibold">Up to three CSV files</h3>
          <FileDropzone
            value={csv}
            onChange={setCsv}
            accept=".csv,text/csv"
            multiple
            maxFiles={3}
            data-testid="dropzone-csv"
          />
        </div>
      </div>
    </Section>
  );
}

const ROLES = ["Member", "Admin", "Viewer"];

/*
 * O4 (TCK3YK7KTE): a form dialog composed of the kit's parts — `DialogContent` with a
 * `description`, `Label` (`required`), `Input`, `NativeSelect`, `Checkbox`, `DialogFooter` and two
 * `lg` buttons. "Kit" opens it as the kit draws it; "Design" opens the same form with
 * `.design-dialog` (index.css) on the panel and the overlay: a design's dialog.css / input.css
 * through the tokens alone, and (P2, TCK9T9HH2F) its footer stacked under 640 px.
 */
function NewUserDemo() {
  const [open, setOpen] = useState<"kit" | "design" | null>(null);
  const [saved, setSaved] = useState("none");
  const [invite, setInvite] = useState(true);
  const look = open === "design" ? "design-dialog" : undefined;
  return (
    <Section title="Dialog: a form (New user)" id="new-user-section">
      <div className="flex gap-2">
        <Button data-testid="new-user-open-kit" onClick={() => setOpen("kit")}>
          New user (kit)
        </Button>
        <Button data-testid="new-user-open-design" onClick={() => setOpen("design")}>
          New user (design)
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Saved: <span data-testid="new-user-state">{saved}</span>
      </p>
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        {open ? (
          <DialogContent
            data-testid="new-user-dialog"
            data-look={open}
            className={look}
            overlayClassName={look}
            title="New user"
            description="Invite a person to the workspace. They get an email with a link."
          >
            <form
              className="flex min-h-0 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                setSaved(
                  `${data.get("name")} <${data.get("email")}> ${data.get("role")}${invite ? " invited" : ""}`,
                );
                setOpen(null);
              }}
            >
              <DialogBody className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-user-name" required>
                    Name
                  </Label>
                  <Input id="new-user-name" name="name" data-testid="new-user-name" required />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-user-email" required>
                    Email
                  </Label>
                  <Input
                    id="new-user-email"
                    name="email"
                    type="email"
                    data-testid="new-user-email"
                    required
                  />
                </div>
                <div className="col-span-2 flex flex-col gap-1.5">
                  <Label htmlFor="new-user-role">Role</Label>
                  <NativeSelect id="new-user-role" name="role" data-testid="new-user-role">
                    {ROLES.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="col-span-2 flex items-center gap-2">
                  <Checkbox
                    id="new-user-invite"
                    data-testid="new-user-invite"
                    checked={invite}
                    onCheckedChange={(v) => setInvite(v === true)}
                  />
                  <Label htmlFor="new-user-invite">Send an invitation email</Label>
                </div>
              </DialogBody>
              <DialogFooter stack={open === "design" ? "narrow" : undefined}>
                <DialogClose asChild>
                  <Button size="lg" data-testid="new-user-cancel">
                    Cancel
                  </Button>
                </DialogClose>
                <Button size="lg" variant="primary" type="submit" data-testid="new-user-submit">
                  Create user
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </Section>
  );
}

/**
 * P4–P6 (TCKRDTQYYF): the same Button (`lg`, outline), Checkbox and date pickers twice: in the
 * kit's look (no token set, 0.23.0's measures) and under `.design-shapes` (index.css), a design's
 * 8 px buttons on `--border`, 3 px checkboxes and 36 px fields; its pickers draw the `calendar`
 * icon (`icon`).
 */
function ShapesDemo() {
  const [day, setDay] = useState<string | null>("2026-12-11");
  const [range, setRange] = useState<DateRange | null>({ from: "2026-12-07", to: "2026-12-18" });
  const [ticked, setTicked] = useState(true);
  return (
    <Section title="Button, Checkbox and the date pickers: their shape tokens" id="shape-section">
      {(["kit", "design"] as const).map((look) => (
        <div
          key={look}
          data-testid={`shape-${look}`}
          className={`${look === "design" ? "design-shapes " : ""}mt-3 flex flex-wrap items-center gap-3 first:mt-0`}
        >
          <span className="w-14 text-xs text-muted-foreground">{look}</span>
          <Button size="lg" data-testid={`shape-button-${look}`}>
            Cancel
          </Button>
          <Checkbox
            aria-label={`Ticked (${look})`}
            data-testid={`shape-checkbox-${look}`}
            checked={ticked}
            onCheckedChange={(v) => setTicked(v === true)}
          />
          <DatePicker
            data-testid={`shape-date-${look}`}
            value={day}
            onChange={setDay}
            clearable
            {...(look === "design"
              ? { icon: <CalendarIcon data-testid="shape-date-icon-design" /> }
              : {})}
          />
          <DateRangePicker
            data-testid={`shape-range-${look}`}
            value={range}
            onChange={setRange}
            clearable
            format="DD/MM/YYYY"
            {...(look === "design" ? { icon: <CalendarIcon /> } : {})}
          />
        </div>
      ))}
    </Section>
  );
}
