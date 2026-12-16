// L1: the kanban's column widths as CSS variables, the options their fallbacks.
import { describe, expect, it } from "vitest";
import {
  bucketGrow,
  bucketTrack,
  bucketWidth,
  lanesTemplate,
  phoneBucketWidth,
} from "../src/kanban/widths";

const unset = { min_width_px: 280 };
const fixed = { min_width_px: 280, width_px: 330 };

describe("L1: the column widths", () => {
  it("the plain board: width_px, else min_width_px, behind --udc-kanban-bucket-width", () => {
    expect(bucketWidth(unset)).toBe("var(--udc-kanban-bucket-width, 280px)");
    expect(bucketWidth(fixed)).toBe("var(--udc-kanban-bucket-width, 330px)");
    expect(bucketGrow).toBe("var(--udc-kanban-bucket-grow, 0)");
  });

  it("a lanes bucket's track: width_px, else 0.19.0's shared minmax(14rem, 1fr)", () => {
    expect(bucketTrack(unset)).toBe("var(--udc-kanban-bucket-track, minmax(14rem, 1fr))");
    expect(bucketTrack(fixed)).toBe("var(--udc-kanban-bucket-track, 330px)");
  });

  it("the lanes template without width_px: 0.19.0's tracks as fallbacks", () => {
    expect(lanesTemplate({ buckets: unset, folded: [false, false], addSlot: true })).toBe(
      "var(--udc-kanban-lane-head-w, 8.5rem) var(--udc-kanban-bucket-track, minmax(14rem, 1fr)) var(--udc-kanban-bucket-track, minmax(14rem, 1fr)) auto",
    );
  });

  it("the lanes template with width_px, no add slot", () => {
    expect(lanesTemplate({ buckets: fixed, folded: [false, false, false], addSlot: false })).toBe(
      "var(--udc-kanban-lane-head-w, 8.5rem) var(--udc-kanban-bucket-track, 330px) var(--udc-kanban-bucket-track, 330px) var(--udc-kanban-bucket-track, 330px)",
    );
  });

  it("a folded column keeps its own 8.5rem track whatever the variables say", () => {
    for (const buckets of [unset, fixed]) {
      const track = bucketTrack(buckets);
      expect(lanesTemplate({ buckets, folded: [false, true, false], addSlot: false })).toBe(
        `var(--udc-kanban-lane-head-w, 8.5rem) ${track} 8.5rem ${track}`,
      );
    }
  });

  it("a phone-width lanes board's column: min(<bucket width>, 85%)", () => {
    expect(phoneBucketWidth(unset)).toBe("min(var(--udc-kanban-bucket-width, 280px), 85%)");
    expect(phoneBucketWidth(fixed)).toBe("min(var(--udc-kanban-bucket-width, 330px), 85%)");
  });
});
