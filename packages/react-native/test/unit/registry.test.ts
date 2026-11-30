import { describe, expect, it } from "vitest";
import { createRendererRegistry, type RendererDefinition } from "../../src/renderers/types.ts";

const Icon = () => null;
const def = (name: string, labelKey: string): RendererDefinition => ({
  name,
  component: () => null,
  icon: Icon,
  labelKey,
  paging: true,
  editMode: false,
});

describe("createRendererRegistry", () => {
  it("keys the definitions by name; a later one replaces an earlier one", () => {
    const reg = createRendererRegistry(
      def("cards", "TAB_CARDS"),
      def("table", "TAB_TABLE"),
      def("cards", "MINE"),
    );
    expect(Object.keys(reg)).toEqual(["cards", "table"]);
    expect(reg.cards?.labelKey).toBe("MINE");
    expect(reg.table && "name" in reg.table).toBe(false);
    expect(Object.isFrozen(reg)).toBe(true);
  });
});
