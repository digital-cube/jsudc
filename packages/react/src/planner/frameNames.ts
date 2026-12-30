/** The attribute of an element the scroll frame measures with: never content of its own. */
export const PROBE_ATTR = "data-scroll-frame-probe";

/**
 * The CSS variable (px, on the frame) a planner's row heads take their width from before the
 * token: `rowHeadWidth`, a dragged width, the width linked planners share. Apart from the token,
 * so what the token says can still be measured.
 */
export const ROW_HEAD_SET_VAR = "--udc-frame-row-head-set";
/** The row heads' width: the token (or the frame's `rowHeadWidth`). */
export const ROW_HEAD = "var(--udc-frame-row-head-width, 12rem)";
/** The same, with a width set over it. */
export const SET_ROW_HEAD = `var(${ROW_HEAD_SET_VAR}, ${ROW_HEAD})`;
