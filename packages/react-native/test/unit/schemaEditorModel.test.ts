// The Fields screen's model (React Native 17/19): the order of the fields, the soft-deleted ones of
// an edit's answer put back where they were, each row's flags, the add form's position note and
// the tag input's splitting.
import { type SchemaDoc, SchemaDocSchema } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  addValues,
  fieldOrder,
  fieldRows,
  positionNote,
  splitValues,
  withDeletedFields,
} from "../../src/schema-editor/model";

const doc = (fields: Record<string, unknown>, extra: Record<string, unknown> = {}): SchemaDoc =>
  SchemaDocSchema.parse({ version: "v3", fields, ...extra });

describe("fieldOrder", () => {
  it("follows field_order, then the fields it leaves out", () => {
    const s = doc(
      { a: { type: "string" }, b: { type: "string" }, c: { type: "string" } },
      { field_order: ["c", "a"] },
    );
    expect(fieldOrder(s)).toEqual(["c", "a", "b"]);
    expect(fieldOrder(doc({ x: { type: "string" }, y: { type: "integer" } }))).toEqual(["x", "y"]);
  });
});

describe("withDeletedFields", () => {
  const active = doc({ a: { type: "string" }, c: { type: "string" } }, { field_order: ["a", "c"] });
  it("is describe's schema when nothing was answered or nothing is deleted", () => {
    expect(withDeletedFields(active, null)).toBe(active);
    expect(withDeletedFields(active, active)).toBe(active);
  });
  it("puts a deleted field back where the answer orders it", () => {
    const answered = doc(
      { a: { type: "string" }, b: { type: "string", deleted: true }, c: { type: "string" } },
      { field_order: ["a", "b", "c"] },
    );
    const out = withDeletedFields(active, answered);
    expect(out.field_order).toEqual(["a", "b", "c"]);
    expect(out.fields.b?.deleted).toBe(true);
  });
  it("a deleted first field goes first; one describe still serves is describe's", () => {
    const answered = doc(
      { z: { type: "string", deleted: true }, a: { type: "string", deleted: true } },
      { field_order: ["z", "a"] },
    );
    const out = withDeletedFields(active, answered);
    expect(out.field_order).toEqual(["z", "a", "c"]);
    expect(out.fields.a?.deleted).toBeUndefined();
  });
});

describe("fieldRows", () => {
  it("flags required, indexed, pinned, system and deleted", () => {
    const s = doc(
      {
        id: { type: "string", index: true },
        name: { type: "string", required: true },
        old: { type: "integer", deleted: true },
      },
      { core_fields: ["id"] },
    );
    expect(
      fieldRows(s, [
        { field: "id", pin: "left" },
        { field: "name", pin: null },
      ]),
    ).toEqual([
      expect.objectContaining({
        name: "id",
        type: "string",
        indexed: true,
        pinned: true,
        system: true,
        required: false,
        deleted: false,
      }),
      expect.objectContaining({ name: "name", required: true, pinned: false, system: false }),
      expect.objectContaining({ name: "old", type: "integer", deleted: true }),
    ]);
  });
});

describe("positionNote", () => {
  it("names the web's term and the anchor", () => {
    expect(positionNote({ where: "end" })).toEqual({ term: "FORM_POS_END", anchor: null });
    expect(positionNote({ where: "after", anchor: "name" })).toEqual({
      term: "FORM_POS_AFTER",
      anchor: "name",
    });
    expect(positionNote({ where: "before", anchor: "pib" })).toEqual({
      term: "FORM_POS_BEFORE",
      anchor: "pib",
    });
  });
});

describe("the tag input's values", () => {
  it("splits on commas and new lines, drops blanks, adds each once", () => {
    expect(splitValues(" low, medium ,\nhigh,, ")).toEqual(["low", "medium", "high"]);
    expect(addValues(["low"], ["low", "high", "high"])).toEqual(["low", "high"]);
  });
});
