// The scoped sheet (`@jsudc/react/styles.scoped.css`): built here from src the way `build:css`
// builds it, checked by its guard, and loaded into a page of a host's own: the host's `h1`,
// `button`, `ul`, `html` and `body` compute the same styles with and without it, while the
// data view inside is styled. jsdom applies no `@layer` rule, so the cascade is measured in
// headless Chrome when one is installed (CI's ubuntu runners have it; set CHROME_BIN to
// point at another); the token checks run in jsdom.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
/** The tailwindcss bin of the nearest node_modules up from the package (npm workspaces hoist it). */
function findBin(name: string, from: string): string {
  for (let d = from; ; d = dirname(d)) {
    const bin = join(d, "node_modules", ".bin", name);
    if (existsSync(bin)) return bin;
    if (dirname(d) === d) throw new Error(`no node_modules/.bin/${name} above ${from}`);
  }
}
const tailwind = findBin("tailwindcss", root);
const dir = mkdtempSync(join(tmpdir(), "udc-scoped-"));
const scopedPath = join(dir, "styles.scoped.css");
const defaultPath = join(dir, "styles.css");
let scoped = "";
let unscoped = "";

function node(script: string, ...args: string[]) {
  return spawnSync(process.execPath, [join(root, "scripts", script), ...args], {
    encoding: "utf8",
  });
}

beforeAll(() => {
  execFileSync(tailwind, ["-i", "src/styles.scoped.css", "-o", scopedPath], {
    cwd: root,
    stdio: "pipe",
  });
  const scope = node("scope-css.mjs", scopedPath);
  if (scope.status !== 0) throw new Error(scope.stderr);
  execFileSync(tailwind, ["-i", "src/styles.css", "-o", defaultPath, "--minify"], {
    cwd: root,
    stdio: "pipe",
  });
  scoped = readFileSync(scopedPath, "utf8");
  unscoped = readFileSync(defaultPath, "utf8");
}, 60_000);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("the guard", () => {
  it("passes the scoped sheet", () => {
    const res = node("check-scoped-css.mjs", scopedPath);
    expect(res.stderr).toBe("");
    expect(res.status).toBe(0);
  });

  it("fails styles.css: preflight, :root tokens and the body rule reach the host", () => {
    const res = node("check-scoped-css.mjs", defaultPath);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain(":root");
    expect(res.stderr).toContain("body");
    expect(res.stderr).toContain('not inside a library root: [{"type":"universal"}]');
  });

  it("fails a registered custom property, which every element of the page would get", () => {
    const bad = join(dir, "registered.css");
    writeFileSync(
      bad,
      `${scoped}\n@property --tw-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000}`,
    );
    const res = node("check-scoped-css.mjs", bad);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("@property --tw-shadow");
  });

  it("fails a single unscoped rule added to the scoped sheet", () => {
    const bad = join(dir, "bad.css");
    writeFileSync(bad, `${scoped}\nh1{color:red}`);
    const res = node("check-scoped-css.mjs", bad);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('"name":"h1"');
  });

  it("the scoped sheet has the same utilities as styles.css", () => {
    const utilities = (css: string) =>
      new Set(css.match(/\.udc\\:(?:\\.|[A-Za-z0-9_-])+/g) ?? []).size;
    expect(utilities(scoped)).toBe(utilities(unscoped));
    expect(utilities(scoped)).toBeGreaterThan(500);
  });
});

describe("tokens (jsdom)", () => {
  const styles: HTMLStyleElement[] = [];
  const addStyle = (css: string) => {
    const el = document.createElement("style");
    el.textContent = css;
    document.head.append(el);
    styles.push(el);
  };
  afterEach(() => {
    for (const el of styles.splice(0)) el.remove();
    document.documentElement.className = "";
    document.body.innerHTML = "";
  });

  const token = (el: Element, name: string) =>
    getComputedStyle(el).getPropertyValue(name).replace(/\s+/g, "");

  it("are declared on the data view, not on the page: a host's --background and --primary stay", () => {
    addStyle(":root { --background: rgb(1, 2, 3); --primary: rgb(4, 5, 6); }");
    addStyle(scoped);
    document.body.innerHTML = '<main id="host"><div class="udc-data-view" id="view"></div></main>';
    const html = document.documentElement;
    expect(token(html, "--background")).toBe("rgb(1,2,3)");
    expect(token(html, "--primary")).toBe("rgb(4,5,6)");
    expect(token(document.getElementById("host") as Element, "--primary")).toBe("rgb(4,5,6)");
    const view = document.getElementById("view") as Element;
    expect(token(view, "--primary")).not.toBe("rgb(4,5,6)");
    expect(token(view, "--primary")).toMatch(/oklch/);
    expect(token(view, "--radius")).toBe(".5rem");
  });

  it("and on .udc-scope, the portalled content's root", () => {
    addStyle(scoped);
    document.body.innerHTML = '<div class="udc-scope" id="portal"></div>';
    expect(token(document.getElementById("portal") as Element, "--background")).toMatch(/oklch/);
    expect(token(document.body, "--background")).toBe("");
  });

  it("a host's --udc-tooltip-* on :root and .dark reach the portalled tooltip (N7)", () => {
    // The tooltip's tokens are declared by no sheet of the library: the scope inherits them.
    expect(`${scoped}\n${unscoped}`).not.toMatch(/--udc-tooltip-[\w-]+\s*:/);
    addStyle(scoped);
    addStyle(
      ":root { --udc-tooltip-bg: rgb(1, 2, 3); --udc-tooltip-padding: 0.375rem 0.75rem; }" +
        " .dark { --udc-tooltip-bg: rgb(7, 8, 9); }",
    );
    document.body.innerHTML = '<div class="udc-scope" data-part="tooltip" id="tip"></div>';
    const tip = document.getElementById("tip") as Element;
    expect(token(tip, "--udc-tooltip-bg")).toBe("rgb(1,2,3)");
    expect(token(tip, "--udc-tooltip-padding")).toBe("0.375rem0.75rem");
    document.documentElement.className = "dark";
    expect(token(tip, "--udc-tooltip-bg")).toBe("rgb(7,8,9)");
    // And the scoped sheet's rules read them.
    expect(scoped).toMatch(/background-color:\s*var\(--udc-tooltip-bg,\s*var\(--foreground\)\)/);
    expect(scoped).toMatch(/outline:\s*1px solid var\(--udc-tooltip-border,\s*transparent\)/);
  });

  it("a host's floating panel tokens on :root and .dark reach the portalled panel (N8)", () => {
    // Declared by no sheet of the library: the panel's scope inherits them.
    expect(`${scoped}\n${unscoped}`).not.toMatch(
      /--udc-(float-(border|hover|selected)|menu-shadow|popover-shadow)\s*:/,
    );
    addStyle(scoped);
    addStyle(
      ":root { --udc-float-border: rgb(1, 2, 3); --udc-menu-shadow: 0 0 0 3px red; }" +
        " .dark { --udc-float-border: rgb(7, 8, 9); }",
    );
    document.body.innerHTML =
      '<div class="udc-scope udc-float" id="panel"><div id="item"></div></div>';
    const panel = document.getElementById("panel") as Element;
    expect(token(panel, "--udc-float-border")).toBe("rgb(1,2,3)");
    expect(token(panel, "--udc-menu-shadow")).toBe("0003pxred");
    document.documentElement.className = "dark";
    expect(token(panel, "--udc-float-border")).toBe("rgb(7,8,9)");
    // The scoped sheet keeps the panel's rules, anchored on its class.
    expect(scoped).toMatch(
      /\.udc-float\{--udc-float-border-used:var\(--udc-float-border,\s*var\(--border\)\)/,
    );
    expect(scoped).toMatch(/\.udc-float>\*\{--border:var\(--udc-float-border-used\)/);
  });

  it(".dark keeps working: on an ancestor, or on the root itself", () => {
    addStyle(scoped);
    document.body.innerHTML =
      '<div class="udc-data-view" id="light"></div><div class="udc-data-view dark" id="self"></div>';
    const light = token(document.getElementById("light") as Element, "--background");
    const self = token(document.getElementById("self") as Element, "--background");
    expect(self).not.toBe(light);
    document.documentElement.className = "dark";
    expect(token(document.getElementById("light") as Element, "--background")).toBe(self);
    // The dark tokens are not declared on the host's .dark element either.
    expect(token(document.documentElement, "--background")).toBe("");
  });
});

// --- the cascade, in a real browser ---------------------------------------------------

function findChrome(): string | null {
  const candidates = [
    process.env.CHROME_BIN,
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
  ].filter((c): c is string => Boolean(c));
  for (const c of candidates) {
    if (spawnSync(c, ["--version"], { encoding: "utf8" }).status === 0) return c;
  }
  return null;
}
const chrome = findChrome();

const HOST_CSS = `
  body { margin: 24px; font-family: Georgia, serif; color: rgb(20, 30, 40); background: rgb(250, 245, 240); }
  h1 { font-size: 40px; margin: 12px 0; }
  button { padding: 6px 10px; border: 2px solid rgb(200, 0, 0); }
`;

const PAGE_BODY = `
  <h1 id="h1">The host's title</h1>
  <button id="button">The host's button</button>
  <ul id="ul"><li>a host list keeps its bullets</li></ul>
  <div style="height: 300px; width: 600px; overflow: hidden">
  <div class="udc-data-view" id="view">
    <div id="primary" class="udc:bg-primary udc:p-2 udc:rounded-lg udc:shadow-sm">styled</div>
    <ul id="view-ul"><li>reset inside the view</li></ul>
    <h2 id="view-h2">reset inside the view</h2>
  </div>
  </div>
`;

/** Every computed property of each element, custom properties included. */
const PAGE_IDS = ["html", "body", "h1", "button", "ul", "view", "primary", "view-ul", "view-h2"];
const MEASURE = (ids: readonly string[]) => `
  const out = {};
  for (const id of ${JSON.stringify(ids)}) {
    const el = id === "html" ? document.documentElement : id === "body" ? document.body : document.getElementById(id);
    const cs = getComputedStyle(el);
    const props = {};
    for (let i = 0; i < cs.length; i++) {
      const name = cs[i];
      props[name] = cs.getPropertyValue(name);
    }
    out[id] = props;
  }
  document.body.setAttribute("data-out", btoa(unescape(encodeURIComponent(JSON.stringify(out)))));
`;

type Measured = Record<string, Record<string, string>>;

function measure(
  sheet: string,
  hostCss = HOST_CSS,
  { body = PAGE_BODY, ids = PAGE_IDS, htmlClass = "" } = {},
): Measured {
  const page = join(dir, `page-${Math.random().toString(36).slice(2)}.html`);
  writeFileSync(
    page,
    `<!doctype html><html class="${htmlClass}"><head><style>${hostCss}</style><style>${sheet}</style></head>` +
      `<body>${body}<script>${MEASURE(ids)}</script></body></html>`,
  );
  const res = spawnSync(
    chrome as string,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      `--user-data-dir=${join(dir, "chrome-profile")}`,
      "--dump-dom",
      `file://${page}`,
    ],
    { encoding: "utf8", timeout: 30_000 },
  );
  const b64 = /data-out="([^"]+)"/.exec(res.stdout)?.[1];
  if (!b64) throw new Error(`no measurement from ${chrome}: ${res.stderr.slice(0, 500)}`);
  return JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as Measured;
}

/** The properties of `id` that differ between two measurements. */
function changed(a: Measured, b: Measured, id: string): string[] {
  const x = a[id] ?? {};
  const y = b[id] ?? {};
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => x[k] !== y[k]);
}

describe.skipIf(chrome === null)("a host's page with the scoped sheet (headless Chrome)", () => {
  /** `changed`, without the custom properties (styles.css registers Tailwind's `--tw-*`). */
  const changedStyles = (a: Measured, b: Measured, id: string) =>
    changed(a, b, id).filter((k) => !k.startsWith("--"));
  let bare: Measured;
  let withScoped: Measured;
  let withDefault: Measured;
  beforeAll(() => {
    bare = measure("");
    withScoped = measure(scoped);
    withDefault = measure(unscoped);
  }, 90_000);

  it.each(["html", "body", "h1", "button", "ul"])(
    "the host's %s computes the same styles with and without it",
    (id) => {
      expect(changed(bare, withScoped, id)).toEqual([]);
    },
  );

  it("whereas styles.css restyles the host's own elements (the comparison can tell)", () => {
    expect(changed(bare, withDefault, "h1")).toContain("font-weight");
    expect(changed(bare, withDefault, "body")).toContain("font-size");
    expect(changed(bare, withDefault, "ul")).toContain("list-style-type");
  });

  it("on a page with no CSS of its own, the view computes what it computes with styles.css", () => {
    const scopedAlone = measure(scoped, "");
    const defaultAlone = measure(unscoped, "");
    for (const id of ["view", "primary", "view-ul", "view-h2"]) {
      expect([id, changedStyles(scopedAlone, defaultAlone, id)]).toEqual([id, []]);
    }
  });

  it("the data view inside it is styled", () => {
    const view = withScoped.view ?? {};
    expect(view["font-size"]).toBe("14px");
    expect(view["font-family"]).toMatch(/Inter/);
    expect(view["--primary"]).toMatch(/oklch/);
    const primary = withScoped.primary ?? {};
    expect(primary["background-color"]).not.toBe("rgba(0, 0, 0, 0)");
    expect(primary["background-color"]).not.toBe(bare.primary?.["background-color"]);
    expect(primary["padding-top"]).toBe("8px");
    expect(primary["border-top-left-radius"]).toBe("8px");
    // Preflight applies inside the view only.
    expect(withScoped["view-ul"]?.["list-style-type"]).toBe("none");
    expect(withScoped.ul?.["list-style-type"]).toBe("disc");
    expect(withScoped["view-h2"]?.["font-weight"]).toBe("400");
    expect(primary["box-shadow"]).not.toBe("none");
    // The page's background is the host's: a root paints none of its own.
    expect(view["background-color"]).toBe("rgba(0, 0, 0, 0)");
  });
});

// N8: a portalled panel (`.udc-scope.udc-float`) beside a data view, with the host's float tokens
// on :root and .dark. Inside the panel: its edge, a separator, a highlighted item and a picked
// fill follow the tokens; the view's row keeps the page's. Both sheets, light and dark.
const PANEL_BODY = `
  <div class="udc-data-view" id="view">
    <div id="row" class="udc:border-b udc:border-border udc:bg-hover">a row</div>
  </div>
  <div class="udc-scope udc-float udc:border udc:border-[color:var(--udc-float-border,var(--border))] udc:[box-shadow:var(--udc-menu-shadow,0_10px_15px_-3px_oklab(0_0_0/0.05),0_4px_6px_-4px_oklab(0_0_0/0.05))]" id="panel">
    <div id="sep" class="udc:h-px udc:bg-border"></div>
    <div id="item" class="udc:bg-hover">highlighted</div>
    <div><span id="picked" class="udc:bg-selected">picked, deeper inside</span></div>
  </div>
`;
const PANEL_IDS = ["view", "row", "panel", "sep", "item", "picked"];
const FLOAT_HOST = `
  :root { --udc-float-border: rgb(255, 0, 0); --udc-float-hover: rgb(0, 0, 255);
    --udc-float-selected: rgb(0, 128, 0); --udc-menu-shadow: rgb(255, 0, 255) 0px 0px 0px 3px; }
  .dark { --udc-float-border: rgb(128, 0, 0); --udc-float-hover: rgb(0, 0, 128);
    --udc-float-selected: rgb(0, 64, 0); --udc-menu-shadow: rgb(128, 0, 128) 0px 0px 0px 4px; }
`;

describe.skipIf(chrome === null)(
  "a floating panel's tokens through the scope class (headless Chrome, N8)",
  () => {
    const sheets = () => ({ scoped, "styles.css": unscoped });

    it.each(["scoped", "styles.css"] as const)(
      "%s: the panel follows the host's tokens, the row does not",
      (name) => {
        const sheet = sheets()[name];
        const bare = measure(sheet, "", { body: PANEL_BODY, ids: PANEL_IDS });
        for (const [htmlClass, want] of [
          [
            "",
            {
              border: "rgb(255, 0, 0)",
              hover: "rgb(0, 0, 255)",
              selected: "rgb(0, 128, 0)",
              shadow: "rgb(255, 0, 255) 0px 0px 0px 3px",
            },
          ],
          [
            "dark",
            {
              border: "rgb(128, 0, 0)",
              hover: "rgb(0, 0, 128)",
              selected: "rgb(0, 64, 0)",
              shadow: "rgb(128, 0, 128) 0px 0px 0px 4px",
            },
          ],
        ] as const) {
          const m = measure(sheet, FLOAT_HOST, { body: PANEL_BODY, ids: PANEL_IDS, htmlClass });
          const page = measure(sheet, "", { body: PANEL_BODY, ids: PANEL_IDS, htmlClass });
          expect([htmlClass, m.panel?.["border-top-color"]]).toEqual([htmlClass, want.border]);
          expect(m.panel?.["box-shadow"]).toBe(want.shadow);
          expect(m.sep?.["background-color"]).toBe(want.border);
          expect(m.item?.["background-color"]).toBe(want.hover);
          expect(m.picked?.["background-color"]).toBe(want.selected);
          // The data view's row: the page's line and hover, as without the tokens.
          expect(m.row?.["border-bottom-color"]).toBe(page.row?.["border-bottom-color"]);
          expect(m.row?.["background-color"]).toBe(page.row?.["background-color"]);
          // Without the tokens the panel draws the page's: its edge and separator are the row's line.
          expect(page.panel?.["border-top-color"]).toBe(page.row?.["border-bottom-color"]);
          expect(page.sep?.["background-color"]).toBe(page.row?.["border-bottom-color"]);
          expect(page.item?.["background-color"]).toBe(page.row?.["background-color"]);
        }
        // Light without tokens: 0.21's shadow-lg in black at 5%.
        expect(bare.panel?.["box-shadow"]).toMatch(/0px 10px 15px -3px, .*0px 4px 6px -4px$/);
      },
      90_000,
    );
  },
);
