/*
 * M14 (TCKRQFT3T6): `FileDropzone` from `@jsudc/react/ui` on `/ui-kit` (src/uiKit.tsx,
 * "FileDropzone: the parts import's file"). The parts import takes one Excel file up to 5 MB:
 * the fixture `parts.xlsx` picked through the input and dropped on the zone, a PDF refused with
 * the zone's message, the host's (server's) error in its place, remove, the keyboard, a drop
 * beside the zone that does not open the file, the disabled zone, three CSV files at most.
 * Screenshots of idle, drag-over, has-file and error.
 */

// A module: its helpers are its own, not globals shared with the other specs.
export {};

const ZONE = '[data-testid="dropzone-parts"]';
const TRIGGER = `${ZONE} [data-part="file-dropzone-trigger"]`;
const INPUT = `${ZONE} input[type="file"]`;
const SECTION = '[data-testid="dropzone-section"]';
const PDF = {
  contents: Cypress.Buffer.from("%PDF-1.4\n%%EOF\n"),
  fileName: "notes.pdf",
  mimeType: "application/pdf",
};
const csv = (name: string) => ({
  contents: Cypress.Buffer.from("code,qty\nBRK-110,4\n"),
  fileName: name,
  mimeType: "text/csv",
});

function visit() {
  cy.viewport(1200, 900);
  cy.visit("/ui-kit");
  cy.get('[data-testid="ui-kit-page"]').should("be.visible");
  cy.get(SECTION).scrollIntoView({ offset: { top: -16, left: 0 } });
}

const shot = (name: string) =>
  cy.get(SECTION).screenshot(name, { overwrite: true, scale: false } as never);

describe("FileDropzone: the parts import's file", () => {
  beforeEach(visit);

  it("idle: one button with the prompt, the accepted types and the size in its description", () => {
    cy.get(ZONE).should("have.attr", "data-state", "idle");
    cy.get(TRIGGER).should("have.attr", "type", "button");
    cy.get(TRIGGER).should("not.have.attr", "aria-invalid");
    cy.get(TRIGGER).then(($b) => {
      const doc = ($b[0] as HTMLElement).ownerDocument;
      const text = (attr: string) =>
        ($b.attr(attr) ?? "")
          .split(" ")
          .map((id) => doc.getElementById(id)?.textContent)
          .join(" ");
      expect(text("aria-labelledby")).to.eq("Drag a file here or click to choose");
      expect(text("aria-describedby")).to.eq("Accepted: .xlsx, .xls · Max. 5 MB");
    });
    cy.get(INPUT).should("have.attr", "accept", ".xlsx,.xls");
    cy.get(INPUT).should("not.be.visible");
    shot("file-dropzone-1-idle");
  });

  it("picks the fixture through the input: listed with its name and size", () => {
    cy.get(INPUT).selectFile("cypress/fixtures/parts.xlsx", { force: true });
    cy.get(ZONE).should("have.attr", "data-state", "has-file");
    cy.get(`${ZONE} [data-part="file-dropzone-name"]`).should("have.text", "parts.xlsx");
    cy.get(`${ZONE} [data-part="file-dropzone-size"]`).should("have.text", "1.6 KB");
    cy.get('[data-testid="dropzone-state"]').should("have.text", "parts.xlsx");
    cy.get('[data-testid="dropzone-rejected"]').should("have.text", "none");
    cy.get(`${ZONE} ul[aria-label="Chosen files"] > li`).should("have.length", 1);
    shot("file-dropzone-3-has-file");
  });

  it("takes the fixture dropped on the zone; drag-over marks it until the drop", () => {
    cy.window().then((win) => {
      const dt = new win.DataTransfer();
      dt.items.add(new win.File(["x"], "parts.xlsx"));
      const zone = win.document.querySelector(ZONE) as HTMLElement;
      zone.dispatchEvent(new win.DragEvent("dragenter", { bubbles: true, dataTransfer: dt }));
      zone.dispatchEvent(new win.DragEvent("dragover", { bubbles: true, dataTransfer: dt }));
    });
    cy.get(ZONE).should("have.attr", "data-state", "drag-over").and("have.attr", "data-drag-over");
    cy.get(`${ZONE} [data-part="file-dropzone-prompt"]`).should("have.text", "Drop here");
    shot("file-dropzone-2-drag-over");
    cy.get(TRIGGER).selectFile("cypress/fixtures/parts.xlsx", { action: "drag-drop" });
    cy.get(ZONE)
      .should("have.attr", "data-state", "has-file")
      .and("not.have.attr", "data-drag-over");
    cy.get('[data-testid="dropzone-state"]').should("have.text", "parts.xlsx");
  });

  it("refuses a PDF: not taken, reported, the zone's message tied to the button", () => {
    cy.get(INPUT).selectFile(PDF, { force: true });
    cy.get(ZONE).should("have.attr", "data-state", "error");
    cy.get('[data-testid="dropzone-state"]').should("have.text", "none");
    cy.get('[data-testid="dropzone-rejected"]').should("have.text", "notes.pdf (type)");
    cy.get(`${ZONE} [role="alert"]`)
      .should("have.text", "“notes.pdf” is not an accepted type.")
      .invoke("attr", "id")
      .then((id) => {
        cy.get(TRIGGER)
          .should("have.attr", "aria-invalid", "true")
          .invoke("attr", "aria-describedby")
          .should("contain", id);
      });
    shot("file-dropzone-4-error");
    // A good file afterwards clears it.
    cy.get(INPUT).selectFile("cypress/fixtures/parts.xlsx", { force: true });
    cy.get(`${ZONE} [role="alert"]`).should("not.exist");
    cy.get(ZONE).should("have.attr", "data-state", "has-file");
  });

  it("the host's (server's) error replaces the zone's own", () => {
    cy.get(INPUT).selectFile("cypress/fixtures/parts.xlsx", { force: true });
    cy.get('[data-testid="dropzone-server-error"]').click();
    cy.get(`${ZONE} [role="alert"]`).should(
      "have.text",
      "The server could not read row 12 of the sheet.",
    );
    cy.get(ZONE).should("have.attr", "data-state", "error");
    cy.get(TRIGGER).should("have.attr", "aria-invalid", "true");
    shot("file-dropzone-5-server-error");
  });

  it("removes the file; the focus goes back to the zone's button", () => {
    cy.get(INPUT).selectFile("cypress/fixtures/parts.xlsx", { force: true });
    cy.get(`${ZONE} button[aria-label="Remove parts.xlsx"]`).click();
    cy.get(ZONE).should("have.attr", "data-state", "idle");
    cy.get('[data-testid="dropzone-state"]').should("have.text", "none");
    cy.focused().should("have.attr", "data-part", "file-dropzone-trigger");
  });

  it("keyboard: the button is the zone's tab stop and Space opens the picker", () => {
    cy.window().then((win) => {
      cy.stub(win.HTMLInputElement.prototype, "click").as("pick");
    });
    cy.get(TRIGGER).focus();
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get("@pick").should("have.been.calledOnce");
    cy.get(INPUT).should("have.attr", "tabindex", "-1");
  });

  it("a file dropped beside the zone does not open in the browser", () => {
    cy.window().then((win) => {
      const dt = new win.DataTransfer();
      dt.items.add(new win.File(["x"], "parts.xlsx"));
      const over = new win.DragEvent("dragover", {
        bubbles: true,
        cancelable: true,
        dataTransfer: dt,
      });
      const drop = new win.DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt });
      const h1 = win.document.querySelector("h1") as HTMLElement;
      h1.dispatchEvent(over);
      h1.dispatchEvent(drop);
      expect(over.defaultPrevented, "dragover prevented").to.eq(true);
      expect(drop.defaultPrevented, "drop prevented").to.eq(true);
    });
    cy.location("pathname").should("eq", "/ui-kit");
    cy.get('[data-testid="dropzone-state"]').should("have.text", "none");
  });

  it("the disabled zone takes nothing", () => {
    cy.get('[data-testid="dropzone-disabled"]').should("have.attr", "data-disabled");
    cy.get('[data-testid="dropzone-disabled"] [data-part="file-dropzone-trigger"]').should(
      "be.disabled",
    );
    cy.get('[data-testid="dropzone-disabled"] input[type="file"]').should("be.disabled");
  });

  it("several CSV files: three at most, the fourth refused by count", () => {
    const zone = '[data-testid="dropzone-csv"]';
    cy.get(`${zone} input[type="file"]`).should("have.attr", "multiple");
    cy.get(`${zone} input[type="file"]`).selectFile(
      [csv("a.csv"), csv("b.csv"), csv("c.csv"), csv("d.csv")],
      { force: true },
    );
    cy.get(`${zone} [data-part="file-dropzone-name"]`).should(($n) => {
      expect([...$n].map((n) => n.textContent)).to.deep.eq(["a.csv", "b.csv", "c.csv"]);
    });
    cy.get(`${zone} [role="alert"]`).should("have.text", "At most 3 files can be chosen.");
  });
});
