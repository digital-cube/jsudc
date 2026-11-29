/**
 * The part of a snippet a page shows. A file in snippets/ compiles whole (npm run
 * check:snippets); a page that needs only some of it marks the lines
 *
 *   // #region <name>
 *   …
 *   // #endregion <name>
 *
 * and shows `region(raw, "<name>")`: those lines, without the markers and the
 * indentation they share. A region that is not in the file is a build error, not
 * an empty code block.
 */
export function region(code: string, name: string): string {
  const lines = code.split("\n");
  const start = lines.findIndex((l) => l.trim() === `// #region ${name}`);
  const end = lines.findIndex((l, i) => i > start && l.trim() === `// #endregion ${name}`);
  if (start < 0 || end < 0) throw new Error(`snippet: no region "${name}"`);
  const body = lines.slice(start + 1, end).filter((l) => !/^\s*\/\/ #(end)?region\b/.test(l));
  const indent = Math.min(
    ...body.filter((l) => l.trim()).map((l) => (/^ */.exec(l) ?? [""])[0].length),
  );
  return body.map((l) => l.slice(indent)).join("\n");
}
