import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  ACTIONS,
  addTicketVisibility,
  bucketsFoldable,
  FieldDefSchema,
  isRendererName,
  KanbanOptionsSchema,
  laneFieldType,
  RENDERER_NAMES,
  ViewConfigSchema,
} from "../src/index.js";

const minimal = {
  bucket_collection: "buckets",
  bucket_filter_field: "board_id",
  ticket_board_field: "board_id",
  ticket_bucket_field: "bucket_id",
  card: { title_field: "title" },
};

describe("KanbanOptions", () => {
  it("fills every default from a minimal block", () => {
    expect(KanbanOptionsSchema.parse(minimal)).toEqual({
      ...minimal,
      card: { title_field: "title", tags_color: "none" },
      bucket_order_field: "order",
      bucket_label_field: "name",
      ticket_order_field: "order",
      cards: {
        title_lines: 3,
        body_lines: 2,
        show_priority_left_border: true,
        tags_max_visible: 4,
        density: "comfortable",
      },
      buckets: {
        max_visible_tickets: 50,
        show_more: "step",
        show_count: true,
        show_add_ticket_button: true,
        min_width_px: 280,
        count_style: "pill",
        name_overflow: "ellipsis",
        show_color_dot: true,
      },
      board: { extendable_with_buckets: true, buckets_sortable: true, buckets_editable: true },
      permissions: { read_only: false },
    });
  });

  it("keeps a partial sub-block's own values and defaults the rest", () => {
    const opts = KanbanOptionsSchema.parse({ ...minimal, cards: { density: "compact" } });
    expect(opts.cards).toMatchObject({ density: "compact", title_lines: 3 });
  });

  it.each([
    ["bucket_collection"],
    ["bucket_filter_field"],
    ["ticket_board_field"],
    ["ticket_bucket_field"],
    ["card"],
  ])("requires %s", (key) => {
    const { [key as keyof typeof minimal]: _, ...rest } = minimal;
    expect(KanbanOptionsSchema.safeParse(rest).success).toBe(false);
  });

  it("leaves add_ticket_visibility unset by default and takes always | hover", () => {
    expect(KanbanOptionsSchema.parse(minimal).buckets).not.toHaveProperty("add_ticket_visibility");
    for (const v of ["always", "hover"] as const) {
      expect(
        KanbanOptionsSchema.parse({ ...minimal, buckets: { add_ticket_visibility: v } }).buckets
          .add_ticket_visibility,
      ).toBe(v);
    }
    expect(
      KanbanOptionsSchema.safeParse({ ...minimal, buckets: { add_ticket_visibility: "never" } })
        .success,
    ).toBe(false);
  });

  it("L1: leaves buckets.width_px unset by default, takes an integer ≥ 160, refuses less", () => {
    expect(KanbanOptionsSchema.parse(minimal).buckets).not.toHaveProperty("width_px");
    const opts = KanbanOptionsSchema.parse({ ...minimal, buckets: { width_px: 330 } });
    expect(opts.buckets.width_px).toBe(330);
    expect(opts.buckets.min_width_px).toBe(280);
    expect(
      KanbanOptionsSchema.parse({ ...minimal, buckets: { width_px: 160 } }).buckets.width_px,
    ).toBe(160);
    for (const bad of [159, 0, -1, 330.5, "330"]) {
      expect(
        KanbanOptionsSchema.safeParse({ ...minimal, buckets: { width_px: bad } }).success,
      ).toBe(false);
    }
  });

  it("resolves the effective add_ticket_visibility per board kind", () => {
    expect(addTicketVisibility({}, false)).toBe("always");
    expect(addTicketVisibility({}, true)).toBe("hover");
    expect(addTicketVisibility({ add_ticket_visibility: "hover" }, false)).toBe("hover");
    expect(addTicketVisibility({ add_ticket_visibility: "always" }, true)).toBe("always");
  });

  it("K1: leaves board.buckets_foldable unset by default and takes true / false", () => {
    expect(KanbanOptionsSchema.parse(minimal).board.buckets_foldable).toBeUndefined();
    for (const v of [true, false]) {
      expect(
        KanbanOptionsSchema.parse({ ...minimal, board: { buckets_foldable: v } }).board
          .buckets_foldable,
      ).toBe(v);
    }
    expect(
      KanbanOptionsSchema.safeParse({ ...minimal, board: { buckets_foldable: "yes" } }).success,
    ).toBe(false);
  });

  it("K1: resolves the effective buckets_foldable per board kind", () => {
    expect(bucketsFoldable({}, false)).toBe(false);
    expect(bucketsFoldable({}, true)).toBe(true);
    expect(bucketsFoldable({ buckets_foldable: true }, false)).toBe(true);
    expect(bucketsFoldable({ buckets_foldable: false }, true)).toBe(false);
  });

  it("takes buckets_editable: false, the other board switches defaulting", () => {
    const opts = KanbanOptionsSchema.parse({ ...minimal, board: { buckets_editable: false } });
    expect(opts.board).toEqual({
      extendable_with_buckets: true,
      buckets_sortable: true,
      buckets_editable: false,
    });
  });

  it("has no lanes unless asked, and fills hide_empty when it is", () => {
    expect(KanbanOptionsSchema.parse(minimal).lanes).toBeUndefined();
    expect(
      KanbanOptionsSchema.parse({
        ...minimal,
        lanes: { field: "priority", fields: ["priority", "type"], empty_label: "None" },
      }).lanes,
    ).toEqual({
      field: "priority",
      fields: ["priority", "type"],
      empty_label: "None",
      hide_empty: false,
      count_label: false,
    });
    expect(KanbanOptionsSchema.parse({ ...minimal, lanes: {} }).lanes).toEqual({
      hide_empty: false,
      count_label: false,
    });
    expect(KanbanOptionsSchema.safeParse({ ...minimal, lanes: { field: "" } }).success).toBe(false);
  });

  it('takes buckets.show_more "step" | "all" (M2) and lanes.hide_empty "no-value" (M3)', () => {
    const parse = (v: unknown) => KanbanOptionsSchema.safeParse({ ...minimal, ...(v as object) });
    expect(parse({ buckets: { show_more: "all" } }).data?.buckets.show_more).toBe("all");
    expect(parse({ buckets: { show_more: "step" } }).data?.buckets.show_more).toBe("step");
    expect(parse({ buckets: { show_more: "some" } }).success).toBe(false);
    expect(parse({ lanes: { hide_empty: "no-value" } }).data?.lanes?.hide_empty).toBe("no-value");
    expect(parse({ lanes: { hide_empty: true } }).data?.lanes?.hide_empty).toBe(true);
    expect(parse({ lanes: { hide_empty: false } }).data?.lanes?.hide_empty).toBe(false);
    expect(parse({ lanes: { hide_empty: "empty" } }).success).toBe(false);
  });

  it('takes lanes.narrow "picker" | "grid" (O6); not set stays unset (the picker)', () => {
    const parse = (v: unknown) => KanbanOptionsSchema.safeParse({ ...minimal, ...(v as object) });
    expect(parse({ lanes: { narrow: "grid" } }).data?.lanes?.narrow).toBe("grid");
    expect(parse({ lanes: { narrow: "picker" } }).data?.lanes?.narrow).toBe("picker");
    expect(parse({ lanes: {} }).data?.lanes?.narrow).toBeUndefined();
    expect(parse({ lanes: { narrow: "stack" } }).success).toBe(false);
  });

  it("takes the header looks: count_style, name_overflow, lanes.count_label", () => {
    const opts = KanbanOptionsSchema.parse({
      ...minimal,
      buckets: { count_style: "plain", name_overflow: "wrap" },
      lanes: { field: "priority", count_label: true },
    });
    expect(opts.buckets).toMatchObject({ count_style: "plain", name_overflow: "wrap" });
    expect(opts.lanes?.count_label).toBe(true);
    for (const bad of [{ count_style: "badge" }, { name_overflow: "clip" }])
      expect(KanbanOptionsSchema.safeParse({ ...minimal, buckets: bad }).success).toBe(false);
    expect(
      KanbanOptionsSchema.safeParse({ ...minimal, lanes: { count_label: "yes" } }).success,
    ).toBe(false);
  });

  it("K4: draws the column dot by default; show_color_dot: false turns it off", () => {
    expect(KanbanOptionsSchema.parse(minimal).buckets.show_color_dot).toBe(true);
    const off = KanbanOptionsSchema.parse({ ...minimal, buckets: { show_color_dot: false } });
    expect(off.buckets.show_color_dot).toBe(false);
    expect(
      KanbanOptionsSchema.safeParse({ ...minimal, buckets: { show_color_dot: "no" } }).success,
    ).toBe(false);
  });

  it("knows which fields can be lane fields", () => {
    const def = (raw: Record<string, unknown>) => FieldDefSchema.parse(raw);
    expect(laneFieldType(def({ type: "enum", values: ["a"] }))).toBe("enum");
    expect(
      laneFieldType(def({ type: "lookup", lookup: { collection: "u", label_field: "n" } })),
    ).toBe("lookup");
    expect(laneFieldType(def({ type: "relation", ref: "u" }))).toBe("relation");
    expect(laneFieldType(def({ type: "lookup_array", ref: "u", label_field: "n" }))).toBe(
      "lookup_array",
    );
    expect(laneFieldType(def({ type: "string_array" }))).toBe("string_array");
    expect(laneFieldType(def({ type: "string" }))).toBeNull();
    expect(laneFieldType(def({ type: "integer" }))).toBeNull();
    expect(laneFieldType(def({ type: "enum", values: ["a"], deleted: true }))).toBeNull();
    expect(laneFieldType(undefined)).toBeNull();
  });

  it("reads the card's tag colour and body icon", () => {
    const opts = KanbanOptionsSchema.parse({
      ...minimal,
      card: {
        title_field: "title",
        tags_field: "type",
        tags_color: "field",
        body_icon: "building-2",
      },
    });
    expect(opts.card).toMatchObject({
      tags_field: "type",
      tags_color: "field",
      body_icon: "building-2",
    });
    expect(KanbanOptionsSchema.parse(minimal).card.body_icon).toBeUndefined();
  });

  it.each([
    [{ tags_color: "rainbow" }],
    [{ tags_color: true }],
    [{ body_icon: "" }],
    [{ body_icon: 3 }],
  ])("rejects a bad card option %j", (extra) => {
    expect(
      KanbanOptionsSchema.safeParse({ ...minimal, card: { title_field: "title", ...extra } })
        .success,
    ).toBe(false);
  });

  it("rejects a bad density", () => {
    expect(KanbanOptionsSchema.safeParse({ ...minimal, cards: { density: "airy" } }).success).toBe(
      false,
    );
  });

  it("parses the tickets view of the backend", () => {
    const raw = parse(
      readFileSync(new URL("./fixtures/collections/tickets/view.yaml", import.meta.url), "utf8"),
    );
    const view = ViewConfigSchema.parse(raw);
    expect(view.default_renderer).toBe("kanban");
    expect(view.available_renderers).toEqual(["kanban", "table", "cards", "calendar"]);
    expect(view.kanban_options).toMatchObject({
      bucket_collection: "buckets",
      ticket_bucket_field: "bucket_id",
      card: { title_field: "title", assignees_field: "assignees" },
    });
  });

  it("a view with a broken block does not parse", () => {
    expect(ViewConfigSchema.safeParse({ kanban_options: { card: {} } }).success).toBe(false);
  });
});

describe("renderer names", () => {
  it("knows the eight", () => {
    expect(RENDERER_NAMES).toEqual([
      "table",
      "cards",
      "kanban",
      "calendar",
      "tree",
      "map",
      "chart",
      "planner",
    ]);
    expect(isRendererName("kanban")).toBe(true);
    expect(isRendererName("gantt")).toBe(false);
  });

  it("an unknown name still parses in available_renderers", () => {
    const view = ViewConfigSchema.parse({ available_renderers: ["kanban", "gantt"] });
    expect(view.available_renderers).toEqual(["kanban", "gantt"]);
  });
});

describe("reindex payloads", () => {
  it.each([
    [{ collection: "tickets", scope: { bucket_id: "b1" } }],
    [
      {
        collection: "tickets",
        scope: { board_id: "x", is_done: false },
        order_field: "rank",
        gap: 10,
      },
    ],
    [{ collection: "tickets", scope: {} }],
  ])("accepts %j", (req) => {
    expect(ACTIONS.reindex.request.safeParse(req).success).toBe(true);
  });

  it.each([
    [{ scope: {} }],
    [{ collection: "tickets" }],
    [{ collection: "tickets", scope: { bucket_id: null } }],
    [{ collection: "tickets", scope: { bucket_id: ["a"] } }],
    [{ collection: "tickets", scope: {}, gap: 1 }],
    [{ collection: "tickets", scope: {}, gap: 2.5 }],
    [{ collection: "tickets", scope: {}, order_field: "" }],
  ])("rejects %j", (req) => {
    expect(ACTIONS.reindex.request.safeParse(req).success).toBe(false);
  });

  it("answers the count", () => {
    expect(ACTIONS.reindex.response.safeParse({ updated: 3 }).success).toBe(true);
    expect(ACTIONS.reindex.response.safeParse({ updated: -1 }).success).toBe(false);
  });
});
