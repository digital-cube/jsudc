import { type FilterNode, isCondition, type SchemaDoc } from "@jsudc/core";

/**
 * Enum values the filter pins (a chip with values picked): what a new event
 * gets, so an appointment added under the "Ana" chip is Ana's.
 * @experimental
 */
export function prefillFromFilter(
  filter: FilterNode | undefined,
  schema: SchemaDoc,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (node: FilterNode | undefined) => {
    if (!node) return;
    if (isCondition(node)) {
      if (schema.fields[node.field]?.type !== "enum" || node.field in out) return;
      if (node.op === "eq") out[node.field] = node.value;
      else if (node.op === "in" && Array.isArray(node.value) && node.value.length > 0) {
        out[node.field] = node.value[0];
      }
      return;
    }
    if ("and" in node) node.and.forEach(walk);
  };
  walk(filter);
  return out;
}
