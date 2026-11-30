// The filter builder's arithmetic on a phone (spec 2026-11-30 §5.6), without components: what
// the pills are made of, what removing one leaves, what the Filters chip counts, and how far a
// nested group may still step in. The draft model itself is headless' (`filterDraft.ts`).
import {
  type FilterNode,
  type FilterTextSuggestions,
  isCondition,
  normalizeFilter,
} from "@jsudc/core";
import type { DraftGroup } from "@jsudc/react/headless";

/** The members of a tree's root group: one pill each. */
export function rootMembers(tree: FilterNode | null | undefined): FilterNode[] {
  if (!tree) return [];
  if (!isCondition(tree) && "and" in tree) return tree.and;
  if (!isCondition(tree) && "or" in tree) return tree.or;
  return [tree];
}

/** The tree is one negated group (`{ not: { and | or } }`): its pills are one pill. */
export function negatedRoot(tree: FilterNode | null | undefined): boolean {
  if (!tree || isCondition(tree) || !("not" in tree)) return false;
  const k = tree.not;
  return !isCondition(k) && ("and" in k || "or" in k);
}

/** What the Filters chip counts for the tree: its root's members, a negated root as one. */
export function rootMemberCount(tree: FilterNode | null | undefined): number {
  if (!tree) return 0;
  return negatedRoot(tree) ? 1 : rootMembers(tree).length;
}

/** The tree without the root's member `index` (what a pill's × leaves), in normal form. */
export function withoutRootMember(
  tree: FilterNode | null | undefined,
  root: Pick<DraftGroup, "mode" | "not">,
  index: number,
): FilterNode | null {
  if (!tree || root.not) return null;
  const rest = rootMembers(tree).filter((_, j) => j !== index);
  return normalizeFilter(root.mode === "or" ? { or: rest } : { and: rest });
}

/** The narrowest a condition's controls may become before a group stops stepping in, dp. */
export const MIN_CONTROL_WIDTH = 216;
/** How far a nested group steps in: its padding on each side, dp. */
export const GROUP_STEP = 10;
/** A group's border: the left one is the connective's colour bar. */
export const GROUP_BORDER = 1;
export const GROUP_BORDER_LEFT = 3;
/** What a group keeps on each side once a step no longer fits: only the border nests. */
export const GROUP_TIGHT = 3;

/**
 * A group's horizontal padding for the width it is given: one step while the conditions inside
 * keep `MIN_CONTROL_WIDTH`, then only the border nests and the members keep the full width.
 */
export function groupPadding(outer: number): number {
  const inner = outer - GROUP_BORDER - GROUP_BORDER_LEFT - 2 * GROUP_STEP;
  return inner >= MIN_CONTROL_WIDTH ? GROUP_STEP : GROUP_TIGHT;
}

/** The width the members of a group get, for the width the group is given. */
export function groupInner(outer: number): number {
  return outer - GROUP_BORDER - GROUP_BORDER_LEFT - 2 * groupPadding(outer);
}

/**
 * The text with `item` put in place of the word being typed, and where the caret goes: after it
 * and a space, inside the quotes of `""`, right after an opening parenthesis.
 */
export function insertSuggestion(
  text: string,
  caret: number,
  sugg: Pick<FilterTextSuggestions, "from">,
  item: string,
): { text: string; caret: number } {
  const at = Math.min(caret, text.length);
  const tail = item === '""' || item.endsWith("(") ? "" : " ";
  return {
    text: text.slice(0, sugg.from) + item + tail + text.slice(at),
    caret: sugg.from + item.length + tail.length - (item === '""' ? 1 : 0),
  };
}
