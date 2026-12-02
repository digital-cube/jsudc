// @jsudc/react-native/all (spec 2026-11-30 §7.1): the seven renderers under their tab names, as
// the web's @jsudc/react/all, each the definition its own subpath exports.

import { RENDERERS } from "../../src/all";
import { calendarRenderer } from "../../src/calendar";
import { cardsRenderer } from "../../src/cards";
import { chartRenderer } from "../../src/chart";
import { kanbanRenderer } from "../../src/kanban";
import { mapRenderer } from "../../src/map";
import { tableRenderer } from "../../src/table";
import { treeRenderer } from "../../src/tree";

jest.mock("@maplibre/maplibre-react-native", () => require("./maplibreMock"));

describe("@jsudc/react-native/all", () => {
  it("registers every renderer under its name", () => {
    expect(Object.keys(RENDERERS)).toEqual([
      "table",
      "cards",
      "kanban",
      "calendar",
      "tree",
      "map",
      "chart",
    ]);
    const defs = [
      tableRenderer,
      cardsRenderer,
      kanbanRenderer,
      calendarRenderer,
      treeRenderer,
      mapRenderer,
      chartRenderer,
    ];
    for (const def of defs) {
      expect(RENDERERS[def.name]?.component).toBe(def.component);
      expect(RENDERERS[def.name]?.labelKey).toBe(def.labelKey);
    }
  });
});
