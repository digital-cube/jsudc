// The bundled icon names equal the web's (`LUCIDE_ICONS` of @jsudc/react): a view's
// `lucide:<name>` draws on both platforms or on neither. Read as text: the native map imports
// lucide-react-native, which does not load in Node.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const keysOf = (rel: string) => {
  const code = readFileSync(new URL(rel, import.meta.url), "utf8");
  const map = code.slice(code.indexOf("LUCIDE_ICONS"));
  const body = map.slice(map.indexOf("{") + 1, map.indexOf("};"));
  return [...body.matchAll(/^\s*"?([a-z0-9-]+)"?:/gm)].map((m) => m[1]);
};

describe("LUCIDE_ICONS", () => {
  it("names the same icons as @jsudc/react's", () => {
    const web = keysOf("../../../react/src/icons/lucide.generated.ts");
    const native = keysOf("../../src/icons/lucide.ts");
    expect(web.length).toBeGreaterThan(20);
    expect(native).toEqual(web);
  });
});
