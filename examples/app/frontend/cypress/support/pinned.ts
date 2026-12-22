/*
 * Shared by the three specs of Q6 (TCK23EY97D), pinned columns in a table laid out by its content
 * (`column_resize.layout: auto`), on `/pinned-columns/:collection` (src/pinnedColumns.tsx):
 * pinned-one.cy.ts, pinned-pair.cy.ts and pinned-header.cy.ts. Every check reads the geometry,
 * the computed style or `elementFromPoint`, not a screenshot.
 */

type Cdp = (
  cmd: string,
  opts: { command: string; params: Record<string, unknown> },
) => Promise<unknown>;
const cdp = (command: string, params: Record<string, unknown>) =>
  cy.wrap(
    (Cypress as unknown as { automation: Cdp }).automation("remote:debugger:protocol", {
      command,
      params,
    }),
    { log: false },
  );

let held = false;
function mouse(type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number) {
  cy.window({ log: false }).then((win) => {
    const frame = (win.frameElement ??
      window.top?.document.querySelector("iframe.aut-iframe")) as HTMLIFrameElement;
    expect(frame, "the app's frame").to.exist;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.clientWidth;
    const down = type === "mousePressed" || (type === "mouseMoved" && held);
    cdp("Input.dispatchMouseEvent", {
      type,
      x: f.left + x * scale,
      y: f.top + y * scale,
      button: type === "mouseMoved" && !held ? "none" : "left",
      buttons: down ? 1 : 0,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "mouse",
    });
    if (type === "mousePressed") held = true;
    if (type === "mouseReleased") held = false;
  });
}

export const PANE = '[data-testid="table-scroll"]';
export const TABLE = '[data-testid="udc-table"]';
export const ROWS = `${TABLE} tbody tr[data-row-id]`;
const SIZES = [
  [1440, 900],
  [390, 800],
] as const;

export const th = (field: string) => cy.get(`${TABLE} [data-testid="th-${field}"]`);
export const layout = (is: "auto" | "fixed") =>
  cy.get(TABLE).should("have.attr", "data-layout", is);

/** The real mouse on the right edge of a column's header, `dx` px sideways. */
export function drag(field: string, dx: number) {
  cy.get(`${TABLE} [data-testid="col-resize-${field}"]`).then(($h) => {
    const r = ($h[0] as HTMLElement).getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    mouse("mouseMoved", x, y);
    mouse("mousePressed", x, y);
    mouse("mouseMoved", x + dx / 2, y);
    mouse("mouseMoved", x + dx, y);
    mouse("mouseReleased", x + dx, y);
  });
}

export function theme(dark: boolean) {
  cy.get("html").then(($h) => {
    if ($h.hasClass("dark") !== dark) cy.get('[data-testid="theme-toggle"]').click({ force: true });
  });
  cy.get("html").should(dark ? "have.class" : "not.have.class", "dark");
}

export function open(path: string, dark = false) {
  cy.visit(`/pinned-columns/${path}`);
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 10);
  theme(dark);
}

export function scrollTo(left: number, top: number) {
  cy.get(PANE).scrollTo(left, top);
  cy.get(PANE).should(($p) => {
    expect($p[0]?.scrollLeft, "scrollLeft").to.eq(left);
    expect($p[0]?.scrollTop, "scrollTop").to.eq(top);
  });
}

/** The column's header cell and its mounted body cells. */
function cellsOf(field: string): HTMLElement[] {
  const pane = Cypress.$(PANE)[0] as HTMLElement;
  const body = [
    ...pane.querySelectorAll<HTMLElement>(`tr[data-row-id] [data-testid="cell-${field}"]`),
  ];
  expect(body.length, `${field} cells`).to.be.greaterThan(5);
  return [pane.querySelector(`[data-testid="th-${field}"]`) as HTMLElement, ...body];
}

/** The entry of `off` farthest from 0: one assertion for a whole column, on its worst cell. */
const worst = (off: number[]) => off.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0);

/** Every cell of the column (the header's too) starts at the pane's left edge + `offset`. */
export const expectAtLeft = (field: string, offset = 0) =>
  cy.get(PANE).should(($p) => {
    const from = ($p[0] as HTMLElement).getBoundingClientRect().left + offset;
    const off = cellsOf(field).map((el) => el.getBoundingClientRect().left - from);
    expect(worst(off), `${field}: farthest cell from the pane's edge + ${offset}`).to.be.closeTo(
      0,
      0.6,
    );
  });

/** Every cell of `second` starts where the same row's cell of `first` ends. */
export const expectAdjacent = (first: string, second: string) =>
  cy.get(PANE).should(() => {
    const a = cellsOf(first);
    const b = cellsOf(second);
    expect(b.length, "a cell of each per row").to.eq(a.length);
    const off = b.map(
      (el, k) =>
        el.getBoundingClientRect().left - (a[k] as HTMLElement).getBoundingClientRect().right,
    );
    expect(worst(off), `${second}: farthest cell from ${first}'s right edge`).to.be.closeTo(0, 0.6);
  });

/** The shadow at the pinned column's right edge, on the header cell and on the body's. */
export const expectShadow = (field: string, shown: boolean) =>
  cy.get(PANE).should(() => {
    const drawn = cellsOf(field).map((el) => {
      const after = getComputedStyle(el, "::after");
      const gradient = after.content !== "none" && after.backgroundImage.includes("gradient");
      const clipped = getComputedStyle(el).overflow !== "visible";
      return `gradient ${gradient}, clipped ${clipped}, opacity ${after.opacity}`;
    });
    expect([...new Set(drawn)], `${field} shadow`).to.deep.eq([
      `gradient true, clipped false, opacity ${shown ? 1 : 0}`,
    ]);
  });

/** What is on top at the header cell's centre, and near its corners, is that header cell. */
export const expectOnTop = (field: string) =>
  th(field).should(($th) => {
    const el = $th[0] as HTMLElement;
    const r = el.getBoundingClientRect();
    // On a phone the second pinned column runs past the pane: only what the pane shows counts.
    const pane = el.closest(PANE) as HTMLElement;
    const right = Math.min(r.right, pane.getBoundingClientRect().left + pane.clientWidth);
    const at = [
      [(r.left + right) / 2, (r.top + r.bottom) / 2],
      [r.left + 3, r.top + 3],
      [right - 12, r.bottom - 3],
    ] as const;
    for (const [x, y] of at) {
      const hit = el.ownerDocument.elementFromPoint(x, y);
      expect(hit?.closest("th"), `on top of ${field} at ${x}, ${y}`).to.eq(el);
    }
  });

/** Something of the table really lies under the pinned header cell: the check is not empty. */
export const expectCovering = (field: string, what: "another header cell" | "its body cells") =>
  th(field).should(($th) => {
    const el = $th[0] as HTMLElement;
    const r = el.getBoundingClientRect();
    const others = el.ownerDocument.querySelectorAll(
      what === "its body cells"
        ? `${ROWS} [data-testid="cell-${field}"]`
        : `${TABLE} thead th[data-col-id]:not([data-testid="th-${field}"])`,
    );
    const under = [...others].some((o) => {
      const b = o.getBoundingClientRect();
      return b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom && b.bottom > r.top;
    });
    expect(under, `${what} under ${field}`).to.eq(true);
  });

/** `run` once per viewport and theme, with the words for the test's title. */
export function eachScreen(run: (at: { w: number; h: number; dark: boolean; on: string }) => void) {
  for (const [w, h] of SIZES)
    for (const dark of [false, true])
      run({ w, h, dark, on: `${w} px, ${dark ? "dark" : "light"}` });
}

/** The hooks of each of these specs: fresh rows, the mouse let go, the light theme back. */
export function pinnedHooks() {
  before(() => cy.reseed());
  afterEach(() => {
    if (held) mouse("mouseReleased", 0, 0);
    theme(false);
  });
}
