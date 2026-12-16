// L1: the kanban's column widths, as CSS variables a host's stylesheet (a media query) can set.
// The inline style holds a `var()` whose fallback is what the options say, so without a host
// rule nothing changes; with one, the host decides — no `!important`, no private selector.

/** What the widths read of `kanban_options.buckets`. */
interface Buckets {
  min_width_px: number;
  width_px?: number | undefined;
}

/** The plain board's column width (a length); a phone-width lanes board's column too. */
export const BUCKET_WIDTH_VAR = "--udc-kanban-bucket-width";
/** The plain board's columns' `flex-grow` (`0`): `1` with a width is `minmax(<width>, 1fr)`. */
export const BUCKET_GROW_VAR = "--udc-kanban-bucket-grow";
/** A bucket's track on the lanes board's grid (a `grid-template-columns` track). */
export const BUCKET_TRACK_VAR = "--udc-kanban-bucket-track";
/** The lanes board's lane-names column (a track). */
export const LANE_HEAD_W_VAR = "--udc-kanban-lane-head-w";

/** A folded column's width, on both boards, whatever the variables say. */
export const FOLDED_WIDTH = "8.5rem";
/** The lane-names column's fallback (the design's swimlanes). */
export const LANE_HEAD_W = "8.5rem";
/** A lanes bucket's fallback track without `width_px`: the columns share the width. */
export const SHARED_TRACK = "minmax(14rem, 1fr)";

/** The plain board's column width: `var(--udc-kanban-bucket-width, <width_px ?? min_width_px>px)`. */
export const bucketWidth = (b: Buckets): string =>
  `var(${BUCKET_WIDTH_VAR}, ${b.width_px ?? b.min_width_px}px)`;

/** The plain board's columns' grow factor: `var(--udc-kanban-bucket-grow, 0)`. */
export const bucketGrow = `var(${BUCKET_GROW_VAR}, 0)`;

/** A lanes bucket's track: `var(--udc-kanban-bucket-track, <width_px>px | minmax(14rem, 1fr))`. */
export const bucketTrack = (b: Buckets): string =>
  `var(${BUCKET_TRACK_VAR}, ${b.width_px !== undefined ? `${b.width_px}px` : SHARED_TRACK})`;

/**
 * The lanes grid's `grid-template-columns`: the lane-names column, a track per bucket (a folded
 * one keeps `FOLDED_WIDTH`), and `auto` for the "+ Add bucket" slot.
 */
export function lanesTemplate(args: {
  buckets: Buckets;
  /** Per bucket, in order: is it folded. */
  folded: readonly boolean[];
  addSlot: boolean;
}): string {
  const track = bucketTrack(args.buckets);
  const tracks = args.folded.map((f) => (f ? FOLDED_WIDTH : track));
  return [
    `var(${LANE_HEAD_W_VAR}, ${LANE_HEAD_W})`,
    ...tracks,
    ...(args.addSlot ? ["auto"] : []),
  ].join(" ");
}

/** A phone-width lanes board's column: `min(<bucketWidth>, 85%)`. */
export const phoneBucketWidth = (b: Buckets): string => `min(${bucketWidth(b)}, 85%)`;
