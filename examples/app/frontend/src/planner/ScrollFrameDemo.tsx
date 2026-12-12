import {
  ScrollFrame,
  ScrollFrameCell,
  type ScrollFrameHandle,
  ScrollFrameHeadCell,
  ScrollFrameHeadLine,
  ScrollFramePanel,
  ScrollFrameRow,
} from "@jsudc/react/planner";
import { ChevronDown, ChevronRight, GripVertical } from "lucide-react";
import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/*
 * `/scroll-frame` (J8a): the scroll frame of `@jsudc/react/planner` with static content, no
 * collection: 112 days from the first of last month, a head of three lines (months, ISO weeks,
 * days), three teams as floating panels and 40 people with a few bars each. What the e2e spec
 * (cypress/e2e/scroll-frame.cy.ts) and the website's concept page use.
 */

const DAYS = 112;
const DAY_MS = 86_400_000;

/** The first day of last month (UTC), so "today" is always inside the strip. */
function stripStart(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1);
}

const MONTH = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const WEEKDAY = new Intl.DateTimeFormat("en", { weekday: "narrow", timeZone: "UTC" });
const LONG = new Intl.DateTimeFormat("en", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** ISO week number of a UTC day. */
function isoWeek(ms: number): number {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7; // Monday 0
  const thursday = ms + (3 - day) * DAY_MS;
  const yearStart = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return 1 + Math.floor((thursday - yearStart) / DAY_MS / 7);
}

interface Span {
  key: string;
  label: string;
  column: number;
  span: number;
}

/** Consecutive days with the same key, as head cells. */
function spans(start: number, keyOf: (ms: number) => string, labelOf: (ms: number) => string) {
  const out: Span[] = [];
  for (let i = 0; i < DAYS; i++) {
    const ms = start + i * DAY_MS;
    const key = keyOf(ms);
    const last = out.at(-1);
    if (last && last.key === key) last.span++;
    else out.push({ key, label: labelOf(ms), column: i, span: 1 });
  }
  return out;
}

const TEAMS = [
  {
    id: "design",
    name: "Design",
    tone: "bg-sky-500/15 text-sky-800 ring-sky-500/30 dark:text-sky-200",
    people: ["Ana", "Boris", "Ceca", "Dejan", "Ema", "Filip", "Goca", "Hana", "Ivan", "Jana"],
  },
  {
    id: "engineering",
    name: "Engineering",
    tone: "bg-violet-500/15 text-violet-800 ring-violet-500/30 dark:text-violet-200",
    people: [
      "Kosta",
      "Lena",
      "Marko",
      "Nina",
      "Ognjen",
      "Petra",
      "Rade",
      "Sara",
      "Tomo",
      "Uroš",
      "Vesna",
      "Zoran",
      "Žana",
      "Aleksa",
      "Bojana",
      "Ćira",
    ],
  },
  {
    id: "support",
    name: "Support",
    tone: "bg-emerald-500/15 text-emerald-800 ring-emerald-500/30 dark:text-emerald-200",
    people: [
      "Dara",
      "Đorđe",
      "Elena",
      "Gaga",
      "Igor",
      "Jelena",
      "Luka",
      "Mila",
      "Nikola",
      "Olga",
      "Pavle",
      "Raša",
      "Sofija",
      "Tara",
    ],
  },
] as const;

/** A few bars per person, the same on every load (a tiny LCG seeded by the row). */
function barsOf(seed: number) {
  let x = seed * 9301 + 49297;
  const next = () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
  const out: { column: number; span: number; line: number; label: string }[] = [];
  let column = Math.floor(next() * 12);
  while (column < DAYS - 2) {
    const span = 2 + Math.floor(next() * 6);
    out.push({ column, span, line: 0, label: `Task ${out.length + 1}` });
    // Now and then a second, overlapping one: the row grows a line.
    if (next() < 0.2) out.push({ column: column + 1, span: 3, line: 1, label: "Review" });
    column += span + 3 + Math.floor(next() * 14);
  }
  return out;
}

/** The column under a pointer in a row's body. */
function columnAt(frame: ScrollFrameHandle | null, body: HTMLElement, clientX: number): number {
  const w = frame?.controller.columnWidthPx() ?? 0;
  return w > 0 ? Math.floor((clientX - body.getBoundingClientRect().left) / w) : -1;
}

export function ScrollFrameDemo() {
  const frameRef = useRef<ScrollFrameHandle>(null);
  const [now] = useState(() => new Date());
  const start = stripStart(now);
  const today = Math.floor(
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - start) / DAY_MS,
  );
  const initialColumn = today - 2;
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [clicked, setClicked] = useState("");

  const head = useMemo(() => {
    const months = spans(
      start,
      (ms) => MONTH.format(ms),
      (ms) => MONTH.format(ms),
    );
    const weeks = spans(
      start,
      (ms) => String(isoWeek(ms)),
      (ms) => `Week ${isoWeek(ms)}`,
    );
    return (
      <>
        <ScrollFrameHeadLine data-testid="demo-head-months">
          {months.map((m) => (
            <ScrollFrameHeadCell
              key={m.key}
              column={m.column}
              span={m.span}
              className="font-medium text-foreground"
            >
              {m.label}
            </ScrollFrameHeadCell>
          ))}
        </ScrollFrameHeadLine>
        <ScrollFrameHeadLine data-testid="demo-head-weeks">
          {weeks.map((w) => (
            <ScrollFrameHeadCell key={`${w.key}-${w.column}`} column={w.column} span={w.span}>
              {w.label}
            </ScrollFrameHeadCell>
          ))}
        </ScrollFrameHeadLine>
        <ScrollFrameHeadLine data-testid="demo-head-days">
          {Array.from({ length: DAYS }, (_, i) => {
            const ms = start + i * DAY_MS;
            const weekend = [0, 6].includes(new Date(ms).getUTCDay());
            return (
              <ScrollFrameHeadCell
                // biome-ignore lint/suspicious/noArrayIndexKey: one cell per column
                key={i}
                column={i}
                title={LONG.format(ms)}
                data-today={i === today || undefined}
                className={
                  i === today
                    ? "justify-center bg-primary/10 font-semibold text-primary"
                    : weekend
                      ? "justify-center bg-muted/60"
                      : "justify-center"
                }
              >
                <span className="flex flex-col items-center leading-tight">
                  <span className="text-[10px] opacity-70">{WEEKDAY.format(ms)}</span>
                  <span className="tabular-nums">{new Date(ms).getUTCDate()}</span>
                </span>
              </ScrollFrameHeadCell>
            );
          })}
        </ScrollFrameHeadLine>
      </>
    );
  }, [start, today]);

  let seed = 0;
  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-5"
      data-testid="scroll-frame-demo"
      data-initial-column={initialColumn}
      data-today={today}
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-lg font-semibold tracking-tight">Scroll frame</h1>
        <p className="text-[13px] text-muted-foreground">
          One sideways position for the head and every panel. Drag an empty cell to pan.
        </p>
        <Position frameRef={frameRef} />
        <span className="text-xs text-muted-foreground" data-testid="demo-clicked">
          {clicked}
        </span>
      </div>
      <div className="min-h-0 flex-1">
        <ScrollFrame
          ref={frameRef}
          aria-label="Team plan"
          columns={DAYS}
          columnWidth="3rem"
          rowHeadWidth="11rem"
          initialColumn={initialColumn}
          head={head}
          corner={
            <div className="flex w-full items-end justify-between gap-2">
              <span>People</span>
              <button
                type="button"
                data-testid="demo-today"
                className="rounded-md border border-border bg-surface px-2 py-0.5 text-xs text-foreground hover:bg-hover"
                onClick={() =>
                  frameRef.current?.scrollToColumn(initialColumn, { behavior: "smooth" })
                }
              >
                Today
              </button>
            </div>
          }
        >
          {TEAMS.map((team) => {
            const isFolded = Boolean(folded[team.id]);
            return (
              <ScrollFramePanel
                key={team.id}
                data-team={team.id}
                folded={isFolded}
                head={
                  <>
                    <button
                      type="button"
                      data-testid="demo-fold"
                      aria-expanded={!isFolded}
                      aria-label={`${isFolded ? "Unfold" : "Fold"} ${team.name}`}
                      className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-hover hover:text-foreground"
                      onClick={() => setFolded((f) => ({ ...f, [team.id]: !isFolded }))}
                    >
                      {isFolded ? (
                        <ChevronRight className="size-4" />
                      ) : (
                        <ChevronDown className="size-4" />
                      )}
                    </button>
                    <span>{team.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {team.people.length}
                    </span>
                  </>
                }
              >
                {team.people.map((name, pi) => {
                  seed++;
                  const first = team.id === "design" && pi === 0;
                  return (
                    <ScrollFrameRow
                      key={name}
                      data-person={name}
                      head={
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium">
                            {name.slice(0, 1)}
                          </span>
                          <span className="truncate">{name}</span>
                        </span>
                      }
                      bodyProps={{
                        onClick: (e) => {
                          const column = columnAt(frameRef.current, e.currentTarget, e.clientX);
                          setClicked(`${name} · ${LONG.format(start + column * DAY_MS)}`);
                        },
                      }}
                    >
                      {(first ? [] : barsOf(seed)).map((b) => (
                        <ScrollFrameCell
                          key={`${b.column}-${b.line}`}
                          column={b.column}
                          span={b.span}
                          line={b.line}
                        >
                          <button
                            type="button"
                            title={`${name}: ${b.label}`}
                            className={`h-7 w-full truncate rounded-md px-2 text-left text-xs ring-1 ring-inset ${team.tone}`}
                          >
                            {b.label}
                          </button>
                        </ScrollFrameCell>
                      ))}
                      {first ? <DragChip frameRef={frameRef} column={initialColumn + 4} /> : null}
                    </ScrollFrameRow>
                  );
                })}
              </ScrollFramePanel>
            );
          })}
        </ScrollFrame>
      </div>
    </div>
  );
}

/** The first column at the strip's left edge, told by the frame (re-renders only this). */
function Position({ frameRef }: { frameRef: RefObject<ScrollFrameHandle | null> }) {
  const [column, setColumn] = useState(0);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    setColumn(frame.position().column);
    return frame.controller.subscribe((p) => setColumn(p.column));
  }, [frameRef]);
  return (
    <span
      className="text-xs text-muted-foreground tabular-nums"
      data-testid="demo-position"
      data-column={column}
    >
      Column {column}
    </span>
  );
}

/**
 * A chip to drag (a plain pointer, no drag library): while it is held near the frame's left or
 * right edge the strip scrolls under it (the frame's edge auto-scroll); `data-no-pan`, so a
 * press on it is not a pan.
 */
function DragChip({
  frameRef,
  column,
}: {
  frameRef: RefObject<ScrollFrameHandle | null>;
  column: number;
}) {
  const drag = useRef<{ x: number; auto: ReturnType<ScrollFrameHandle["edgeAutoScroll"]> } | null>(
    null,
  );
  const [dx, setDx] = useState(0);
  const end = () => {
    drag.current?.auto?.stop();
    drag.current = null;
    setDx(0);
  };
  return (
    <ScrollFrameCell column={column} span={3}>
      <span
        data-no-pan
        data-testid="demo-drag-chip"
        className="relative z-[1] flex h-7 w-full cursor-grab touch-none items-center gap-1 rounded-md bg-amber-400/25 px-1.5 text-xs font-medium text-amber-900 ring-1 ring-amber-500/40 ring-inset select-none active:cursor-grabbing dark:text-amber-100"
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onPointerDown={(e: ReactPointerEvent<HTMLSpanElement>) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, auto: frameRef.current?.edgeAutoScroll() ?? null };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          setDx(e.clientX - drag.current.x);
          drag.current.auto?.update(e.clientX, e.clientY);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <GripVertical className="size-3.5 shrink-0" aria-hidden />
        Drag me
      </span>
    </ScrollFrameCell>
  );
}
