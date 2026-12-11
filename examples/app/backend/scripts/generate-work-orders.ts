/**
 * The `work_orders` rows (the planner example, J8b): eight technicians in three teams, each
 * with a run of one- to four-day jobs from 5 weeks before to 11 weeks after `today` (the
 * planner's 16 weeks), never on a weekend start. About one job in eight has two technicians
 * (drawn in both rows), a few overlap on one technician ("double booked": two lines in that
 * row), a few have nobody yet (the "Unassigned" column), five have no day yet (four open).
 * Vesna Jović, on the roster of the
 * /planner page, has none: her row is the free one. There is no committed seed.json:
 * `npm run seed` calls this with the day it runs (`SEED_TODAY=YYYY-MM-DD` pins it; the e2e
 * seed uses 2026-10-27). Deterministic for one `today` and seed.
 *
 *   npm run generate:work-orders -w @jsudc/backend -- [--today 2026-10-27] [--seed 7] [--json]
 */
import { parseArgs } from "node:util";
import { TECHNICIANS, type WORK_ORDER_STATUSES } from "@jsudc/shared/work-orders";
import { parseDay, seedToday } from "./generate-appointments.js";

const DAY = 86_400_000;

const CUSTOMERS = [
  "Kovačević doo",
  "Hotel Sava",
  "Pekara Zlatni klas",
  "Vrtić Lane",
  "Dom zdravlja Zemun",
  "Apoteka Biljana",
  "Restoran Dunav",
  "Škola Vuk Karadžić",
  "Teretana Forma",
  "Market Plus",
  "Hostel Centar",
  "Stambena zajednica Nehruova 12",
];

const JOBS = [
  "Boiler service",
  "Heat pump install",
  "Radiator flush",
  "AC maintenance",
  "Gas leak check",
  "Thermostat replacement",
  "Ventilation cleaning",
  "Water heater repair",
];

/** A small deterministic PRNG (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const isoDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
/** A stable id per job number: `00000000-0000-4000-8000-000000000001`. */
const idOf = (n: number) => `00000000-0000-4000-8000-${pad(n, 12)}`;

export interface WorkOrderRow extends Record<string, unknown> {
  __meta: { id: string };
  title: string;
  customer_name: string;
  scheduled_for: string | null;
  scheduled_to: string | null;
  technicians: string[];
  status: (typeof WORK_ORDER_STATUSES)[number];
  notes: string | null;
}

export function generateWorkOrders(opts: { today: string; seed?: number }): WorkOrderRow[] {
  const today = parseDay(opts.today);
  const rand = rng(opts.seed ?? 7);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)] as T;
  // The planner's window: the Monday 5 weeks before today's week, 16 weeks.
  const weekday = (new Date(today).getUTCDay() + 6) % 7;
  const from = today - (weekday + 35) * DAY;
  const to = from + 16 * 7 * DAY;
  const rows: WorkOrderRow[] = [];
  let n = 0;
  const push = (start: number, days: number, technicians: string[]) => {
    n += 1;
    const end = start + (days - 1) * DAY;
    const status: WorkOrderRow["status"] =
      end < today ? (rand() < 0.85 ? "done" : "late") : start <= today ? "in_progress" : "planned";
    rows.push({
      __meta: { id: idOf(n) },
      title: `${pick(JOBS)}`,
      customer_name: pick(CUSTOMERS),
      scheduled_for: isoDay(start),
      // A one-day job leaves the end empty half the time: the planner draws it one day long.
      scheduled_to: days === 1 && rand() < 0.5 ? null : isoDay(end),
      technicians,
      status,
      notes: null,
    });
  };
  TECHNICIANS.forEach((tech, i) => {
    let day = from + (i % 3) * DAY;
    while (day < to) {
      const dow = new Date(day).getUTCDay();
      if (dow === 0 || dow === 6) {
        day += DAY;
        continue;
      }
      const days = 1 + Math.floor(rand() * 4);
      const r = rand();
      // One job in eight with a second technician of another index.
      const crew =
        r < 0.125
          ? [tech.name, (TECHNICIANS[(i + 3) % TECHNICIANS.length] as { name: string }).name]
          : [tech.name];
      push(day, days, crew);
      // Now and then a second job over the same days: double booked.
      if (rand() < 0.08) push(day + DAY, 1, [tech.name]);
      day += (days + 1 + Math.floor(rand() * 4)) * DAY;
    }
  });
  // A few with nobody yet, around today.
  for (let k = 0; k < 4; k++) push(today + (k * 3 + 1) * DAY, 1 + (k % 2), []);
  // J8c: orders with no day yet (the unplaced column's "No date" list): four open, one done
  // (left out by the view's `unplaced.undated_filter`). Last, so every row above keeps its id.
  const undated: [string, string, WorkOrderRow["status"]][] = [
    ["Boiler service", "Hotel Sava", "planned"],
    ["Gas leak check", "Market Plus", "planned"],
    ["AC maintenance", "Teretana Forma", "late"],
    ["Radiator flush", "Vrtić Lane", "planned"],
    ["Thermostat replacement", "Apoteka Biljana", "done"],
  ];
  for (const [title, customer, status] of undated) {
    n += 1;
    rows.push({
      __meta: { id: idOf(n) },
      title,
      customer_name: customer,
      scheduled_for: null,
      scheduled_to: null,
      technicians: [],
      status,
      notes: null,
    });
  }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      today: { type: "string" },
      seed: { type: "string" },
      json: { type: "boolean", default: false },
    },
  });
  const rows = generateWorkOrders({
    today: values.today ?? seedToday(),
    ...(values.seed ? { seed: Number(values.seed) } : {}),
  });
  if (values.json) console.log(JSON.stringify(rows, null, 2));
  else console.log(`${rows.length} work orders`);
}
