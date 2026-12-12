import type { Messages } from "@jsudc/react";

// Two planners in one app: one counts people, the other machines.
export const messages: Messages = {
  // The app-wide noun (else the library's "2 rows").
  APP: {
    PLANNER_ROWS: { en: { one: "{n} person", other: "{n} people" } },
  },
  // The work orders planner's rows are machines: its own section is asked first.
  TBL_WORK_ORDERS: {
    PLANNER_ROWS: {
      en: { one: "{n} machine", other: "{n} machines" },
      sr: { one: "{n} mašina", few: "{n} mašine", other: "{n} mašina" },
    },
  },
};
