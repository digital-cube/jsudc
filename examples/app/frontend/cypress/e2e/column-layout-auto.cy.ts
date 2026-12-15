/*
 * 0.19.0, J5 (TCKEPKE36R): a table laid out by its content until the first drag. The comments
 * view's Table tab sets `column_resize: {layout: auto}`; `body` has `max_width: 192`; `depth` is
 * `hidden_by_default` (J4) with `width: 80`. The fields the view does not list follow its own
 * (`columns_mode: all`), each with the server's `width: default_column_width` (160), which is a
 * minimum while the table sizes by content. The drag is the browser's own mouse through the
 * DevTools protocol, as in column-resize.cy.ts.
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

const TABLE = '[data-testid="udc-table"]';
const ROWS = `${TABLE} tbody tr[data-row-id]`;
const PANEL = '[data-testid="columns-menu-panel"]';

const handle = (field: string) => cy.get(`${TABLE} [data-testid="col-resize-${field}"]`);
const th = (field: string) => cy.get(`${TABLE} [data-testid="th-${field}"]`);

function dragHandle(field: string, dx: number) {
  handle(field)
    .scrollIntoView()
    .then(($h) => {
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

function open() {
  cy.visit("/udc/comments");
  cy.get('[data-testid="tab-table"]').click();
  cy.get(ROWS, { timeout: 15_000 }).should("have.length.greaterThan", 10);
}

/** The drawn width of every view column's header, by column id. */
function widths(): Cypress.Chainable<Record<string, number>> {
  return cy.get(`${TABLE} thead th[data-col-id]`).then(($ths) => {
    const out: Record<string, number> = {};
    for (const el of $ths)
      out[el.getAttribute("data-col-id") ?? ""] = el.getBoundingClientRect().width;
    return out;
  });
}

const px = (cs: CSSStyleDeclaration, k: "paddingLeft" | "paddingRight" | "columnGap") =>
  Number.parseFloat(cs[k]) || 0;

/** What an element's own content needs across: its children side by side, gaps and padding. */
function need(el: Element): number {
  const cs = getComputedStyle(el);
  const kids = [...el.children] as HTMLElement[];
  const inner =
    kids.reduce((sum, k) => sum + k.getBoundingClientRect().width, 0) +
    Math.max(0, kids.length - 1) * px(cs, "columnGap");
  return inner + px(cs, "paddingLeft") + px(cs, "paddingRight");
}

/** The widest content of a column: its header's and its cells' (the cell's padding included). */
function widestContent(field: string): Cypress.Chainable<number> {
  return cy.get(TABLE).then(($t) => {
    const table = $t[0] as HTMLElement;
    const head = table.querySelector(
      `[data-testid="th-${field}"] > button, [data-testid="th-${field}"] > div`,
    );
    let widest = head ? need(head) : 0;
    for (const td of table.querySelectorAll(`tbody [data-testid="cell-${field}"]`)) {
      const cs = getComputedStyle(td);
      const inner = td.firstElementChild as HTMLElement;
      // The content's own width: the inner box's children, not the box (it fills the cell).
      const kids = [...inner.children] as HTMLElement[];
      const content = kids.reduce(
        (s, k) => s + Math.max(k.scrollWidth, k.getBoundingClientRect().width),
        0,
      );
      widest = Math.max(widest, content + px(cs, "paddingLeft") + px(cs, "paddingRight"));
    }
    return widest;
  });
}

/** Every column's header and its first row's cell start and end at the same x (± 1 px). */
function expectAligned() {
  cy.get(TABLE).should(($t) => {
    const table = $t[0] as HTMLElement;
    const ths = [...table.querySelectorAll<HTMLElement>("thead th")];
    const tds = [
      ...(table.querySelector("tbody tr[data-row-id]")?.children ?? []),
    ] as HTMLElement[];
    expect(tds.length, "cells in the first row").to.eq(ths.length);
    ths.forEach((h, i) => {
      const a = h.getBoundingClientRect();
      const b = (tds[i] as HTMLElement).getBoundingClientRect();
      expect(Math.abs(a.left - b.left), `column ${i} left`).to.be.lessThan(1);
      expect(Math.abs(a.width - b.width), `column ${i} width`).to.be.lessThan(1);
    });
  });
}

describe("table layout: auto (J5)", () => {
  before(() => cy.reseed());
  afterEach(() => {
    if (held) mouse("mouseReleased", 0, 0);
  });

  it("sizes every column by its content; body stops at 192 px with an ellipsis", () => {
    // Wide enough for every column: the rest of the pane is left over.
    cy.viewport(1800, 900);
    open();
    cy.get(TABLE)
      .should("have.attr", "data-layout", "auto")
      .and(($t) => expect(getComputedStyle($t[0] as HTMLElement).tableLayout).to.eq("auto"));
    // As wide as the widest content, never under the 60 px floor, no cut text.
    for (const field of ["author", "score", "created_at"]) {
      widestContent(field).then((content) => {
        th(field).should(($th) => {
          const w = ($th[0] as HTMLElement).getBoundingClientRect().width;
          expect(w, `${field} width`).to.be.closeTo(Math.max(60, content), 1.5);
        });
      });
      cy.get(`${TABLE} tbody [data-testid="cell-${field}"]`).each(($td) => {
        for (const el of ($td[0] as HTMLElement).querySelectorAll<HTMLElement>("*"))
          expect(el.scrollWidth, `${field} cell not cut`).to.be.at.most(el.clientWidth + 1);
      });
    }
    // The capped column: at most 192, and the long comments end in an ellipsis.
    th("body").should(($th) =>
      expect(($th[0] as HTMLElement).getBoundingClientRect().width).to.be.at.most(192.5),
    );
    cy.get(`${TABLE} tbody [data-testid="cell-body"]`).should(($tds) => {
      for (const td of $tds) expect(td.getBoundingClientRect().width).to.be.at.most(192.5);
      const cut = [...$tds]
        .flatMap((td) => [...td.querySelectorAll<HTMLElement>("*")])
        .filter((el) => el.scrollWidth > el.clientWidth + 1);
      expect(cut.length, "body cells cut").to.be.greaterThan(0);
      for (const el of cut) expect(getComputedStyle(el).textOverflow).to.eq("ellipsis");
    });
    // The rest of a wide pane is the filler's: the table fills it, the columns do not grow.
    cy.get('[data-testid="table-scroll"]').then(($s) => {
      const pane = ($s[0] as HTMLElement).clientWidth;
      cy.get(TABLE).should(($t) =>
        expect(($t[0] as HTMLElement).getBoundingClientRect().width).to.be.closeTo(pane, 1),
      );
    });
    expectAligned();
  });

  it("a narrow frame scrolls sideways; the columns keep their content widths", () => {
    open();
    widths().then((wide) => {
      cy.viewport(420, 800);
      cy.get('[data-testid="table-scroll"]').should(($s) => {
        const s = $s[0] as HTMLElement;
        expect(s.scrollWidth, "scrolls sideways").to.be.greaterThan(s.clientWidth);
      });
      widths().then((narrow) => {
        expect(Object.keys(narrow)).to.deep.eq(Object.keys(wide));
        for (const id of Object.keys(wide)) expect(narrow[id], id).to.be.closeTo(wide[id] ?? 0, 1);
      });
      // The pinned author column stays at the left edge when the table scrolls.
      cy.get('[data-testid="table-scroll"]').scrollTo("right");
      cy.get('[data-testid="table-scroll"]').then(($s) => {
        const left = ($s[0] as HTMLElement).getBoundingClientRect().left;
        th("author").should(($th) =>
          expect(($th[0] as HTMLElement).getBoundingClientRect().left).to.be.closeTo(left, 1),
        );
      });
      expectAligned();
    });
  });

  it("the first drag freezes every column where it was, then the layout is fixed; a reload keeps it", () => {
    open();
    widths().then((before) => {
      const columns = Object.keys(before);
      expect(columns).to.include.members(["author", "body", "score", "created_at"]);
      dragHandle("score", 40);
      cy.get(TABLE)
        .should("have.attr", "data-layout", "fixed")
        .and(($t) => expect(getComputedStyle($t[0] as HTMLElement).tableLayout).to.eq("fixed"));
      widths().then((after) => {
        for (const id of columns) {
          if (id === "score") continue;
          expect(after[id], `${id} at the switch`).to.be.closeTo(before[id] ?? 0, 1);
        }
        expect(after.score).to.be.closeTo((before.score ?? 0) + 40, 1.5);
        for (const id of columns) expect(after[id], `${id} floor`).to.be.at.least(60);
      });
      cy.window().then((win) => {
        const kept = JSON.parse(win.localStorage.getItem("udc:table:widths:comments") ?? "{}");
        expect(Object.keys(kept).sort()).to.deep.eq([...columns].sort());
      });
      expectAligned();

      // A reload with kept widths starts fixed, at the same widths.
      widths().then((frozen) => {
        cy.reload();
        cy.get('[data-testid="tab-table"]').click();
        cy.get(ROWS).should("have.length.greaterThan", 10);
        cy.get(TABLE).should("have.attr", "data-layout", "fixed");
        widths().then((again) => {
          for (const id of columns) expect(again[id], id).to.be.closeTo(frozen[id] ?? 0, 1);
        });
        // Dropping every kept width (a double click on each handle) returns to content sizing.
        for (const id of columns.slice(0, -1)) {
          handle(id).dblclick();
          cy.get(TABLE).should("have.attr", "data-layout", "fixed");
        }
        handle(columns[columns.length - 1] as string).dblclick();
        cy.get(TABLE).should("have.attr", "data-layout", "auto");
        widths().then((auto) => {
          for (const id of columns) expect(auto[id], id).to.be.closeTo(before[id] ?? 0, 1);
        });
      });
    });
  });

  it("a column shown after the freeze comes back at its own width (J4)", () => {
    open();
    th("depth").should("not.exist");
    widths().then((before) => {
      dragHandle("author", 30);
      cy.get(TABLE).should("have.attr", "data-layout", "fixed");
      cy.get('[data-part="toolbar-info"] [data-testid="columns-menu"]').click();
      cy.get(`${PANEL} [data-testid="columns-menu-item-depth"]`).click();
      cy.get("body").type("{esc}");
      th("depth").should(($th) =>
        expect(($th[0] as HTMLElement).getBoundingClientRect().width).to.be.closeTo(80, 1),
      );
      cy.get(TABLE).should("have.attr", "data-layout", "fixed");
      widths().then((after) => {
        for (const id of ["body", "score", "created_at"])
          expect(after[id], id).to.be.closeTo(before[id] ?? 0, 1);
      });
      expectAligned();
    });
  });
});

// A module of its own: its helpers do not clash with those of other spec files.
export {};
