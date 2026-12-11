/**
 * The planner example (J8b): the technicians a work order is assigned to and their teams, as
 * the backend's generator writes them (`technicians`, a string array of their names) and as
 * the `/planner` page hands them to the planner (`planner.rows`, `planner.groups`). A person's
 * team is not a field of the work order: only the host knows it.
 */
export interface Technician {
  /** What a work order's `technicians` holds. */
  name: string;
  team: string;
}

export const WORK_ORDER_TEAMS = [
  { key: "north", label: "Team North" },
  { key: "south", label: "Team South" },
  { key: "service", label: "Service desk" },
] as const;

export const TECHNICIANS: readonly Technician[] = [
  { name: "Aleksa Marković", team: "north" },
  { name: "Bojana Ilić", team: "north" },
  { name: "Dejan Stojanović", team: "north" },
  { name: "Jelena Pavlović", team: "south" },
  { name: "Marko Nikolić", team: "south" },
  { name: "Nikola Đorđević", team: "south" },
  { name: "Sanja Kostić", team: "service" },
  { name: "Stefan Jovanović", team: "service" },
];

/** On the roster, with no work order: the row "who is free" is for. Only the host knows her. */
export const FREE_TECHNICIAN: Technician = { name: "Vesna Jović", team: "service" };

export const WORK_ORDER_STATUSES = ["planned", "in_progress", "done", "late"] as const;
