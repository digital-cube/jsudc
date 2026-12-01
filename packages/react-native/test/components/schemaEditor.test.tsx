// The schema editor (spec 2026-11-30 §5.5, React Native 17/19): the phone's schema.cy.ts. "Fields"
// in the "⋯" menu when the schema may be edited; the Fields screen with each field's type and
// flags; add after a field (the name suggested from the EN label), fill the new field in the
// record sheet; edit with the name and type locked, `required` marking the field; a soft delete
// after a confirmation, the field struck through on the screen and gone from the table; an invalid
// name never reaches the server; the server's refusal stays in the form; Serbian labels. The form's
// rules are the web's `fieldForm` helpers, over a fake server that edits the schema as udc-ts does.
import type { Row } from "@jsudc/core";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import { describeOf, fakeServer, renderServer, type SchemaHook } from "./backend";

const companyRows = (): Row[] =>
  Array.from({ length: 3 }, (_, i) => ({
    __meta: { id: `c${i + 1}`, version: 1 },
    pib: String(100 + i),
    name: `company ${i + 1}`,
    employees: 10 * (i + 1),
    status: "planned",
  }));

const FIELDS = {
  pib: { type: "string", index: true, label: { en: "PIB", sr: "PIB" } },
  name: { type: "string", required: true, label: { en: "Name", sr: "Naziv" } },
  employees: { type: "integer", min: 0 },
  status: { type: "enum", values: ["planned", "done"] },
};

function server(
  opts: {
    onSchema?: SchemaHook;
    extraFields?: Record<string, unknown>;
    extraColumns?: unknown[];
  } = {},
) {
  const companies = describeOf(
    "companies",
    { ...FIELDS, ...opts.extraFields },
    {
      columns: [
        { field: "pib", pin: "left", width: 90 },
        { field: "name", width: 160, editable: true },
        { field: "employees", editable: true },
        { field: "status", editable: true },
        ...(opts.extraColumns ?? []),
      ],
      card_options: { title_field: "name", subtitle_field: "pib" },
    },
    { mutate: true, schemaEdit: true },
  );
  (companies.schema as { core_fields: string[] }).core_fields = ["pib"];
  const files = describeOf(
    "files",
    { path: { type: "string" }, size: { type: "integer" } },
    { columns: [{ field: "path" }, { field: "size" }] },
  );
  return fakeServer(
    {
      companies: { rows: companyRows(), describe: companies },
      files: { rows: [], describe: files },
    },
    opts.onSchema ? { onSchema: opts.onSchema } : {},
  );
}

type Server = ReturnType<typeof server>;

async function open(s: Server, opts: { locale?: string; collection?: string; tab?: string } = {}) {
  const r = await renderServer(
    <UdcDataView
      collection={opts.collection ?? "companies"}
      initialParams={{ tab: opts.tab ?? "table" }}
    />,
    s,
    opts.locale ? { i18n: { locale: opts.locale } } : {},
  );
  await screen.findByTestId("data-view-title");
  if ((opts.collection ?? "companies") === "companies") {
    await screen.findAllByTestId(opts.tab === "cards" ? "card" : "row");
  }
  return r;
}

async function openFields() {
  await fireEvent.press(screen.getByTestId("view-menu-button"));
  await fireEvent.press(screen.getByTestId("view-menu-fields"));
  return screen.findByTestId("fields-screen");
}

const schemaCalls = (s: Server, action: string) =>
  s.calls.filter((c) => c.action === action).map((c) => c.body);
const fieldOrder = () =>
  screen.getAllByTestId(/^field-row-/).map((el) => String(el.props.testID).slice(10));
const headers = () => screen.getAllByTestId(/^th-/).map((el) => String(el.props.testID).slice(3));

async function submit() {
  await act(async () => {
    fireEvent.press(screen.getByTestId("field-form-submit"));
  });
}

/** Add `website` after `name` through the Fields screen, as the first case does. */
async function addWebsite(s: Server) {
  await openFields();
  await fireEvent.press(screen.getByTestId("field-more-name"));
  await fireEvent.press(screen.getByTestId("field-menu-add-after"));
  await fireEvent.changeText(screen.getByTestId("field-label-en"), "Website");
  await fireEvent.changeText(screen.getByTestId("field-label-sr"), "Veb sajt");
  await submit();
  await waitFor(() => expect(screen.queryByTestId("field-form")).toBeNull());
  return schemaCalls(s, "schema.add_field");
}

describe("the Fields entry", () => {
  it("is in the ⋯ menu when the schema edits and the tab has editMode (the table)", async () => {
    await open(server());
    await fireEvent.press(screen.getByTestId("view-menu-button"));
    expect(screen.getByTestId("view-menu-fields")).toHaveTextContent("Fields");
  });

  it("is not there on a tab without editMode (cards)", async () => {
    await open(server(), { tab: "cards" });
    await fireEvent.press(screen.getByTestId("view-menu-button"));
    expect(screen.getByTestId("view-menu-clear-filters")).toBeTruthy();
    expect(screen.queryByTestId("view-menu-fields")).toBeNull();
  });

  it("is not there for a collection that does not allow it (files)", async () => {
    await open(server(), { collection: "files" });
    await screen.findByTestId("row-count");
    await fireEvent.press(screen.getByTestId("view-menu-button"));
    expect(screen.getByTestId("view-menu-clear-filters")).toBeTruthy();
    expect(screen.queryByTestId("view-menu-fields")).toBeNull();
  });
});

describe("the Fields screen", () => {
  it("lists the fields in order with their type and flags", async () => {
    await open(server());
    await openFields();
    expect(screen.getByText("Fields · Companies")).toBeTruthy();
    expect(fieldOrder()).toEqual(["pib", "name", "employees", "status"]);
    expect(screen.getByTestId("field-flags-pib")).toHaveTextContent(
      "Short text · indexed · pinned",
    );
    expect(screen.getByTestId("field-system-pib")).toHaveTextContent("system");
    expect(screen.getByTestId("field-flags-name")).toHaveTextContent("Short text · required");
    expect(screen.getByTestId("field-required-name")).toBeTruthy();
    expect(screen.getByTestId("field-flags-employees")).toHaveTextContent("Integer");
    expect(screen.getByTestId("field-flags-status")).toHaveTextContent("Choice");
    expect(screen.getByTestId("fields-revision")).toHaveTextContent(/^Schema version v1 · /);
    await fireEvent.press(screen.getByTestId("fields-close"));
    expect(screen.queryByTestId("fields-screen")).toBeNull();
  });
});

describe("adding a field", () => {
  it("adds website after name: sent with its position and labels, in the table and the record sheet at once", async () => {
    const s = server();
    await open(s);
    await openFields();
    await fireEvent.press(screen.getByTestId("field-more-name"));
    await fireEvent.press(screen.getByTestId("field-menu-add-after"));
    expect(screen.getByTestId("field-form-note")).toHaveTextContent(
      "The new column goes after Name.",
    );
    expect(screen.getByTestId("field-form-add")).toBeTruthy();
    // The name follows the EN label until it is typed into.
    await fireEvent.changeText(screen.getByTestId("field-label-en"), "Website");
    expect(screen.getByTestId("field-name").props.value).toBe("website");
    expect(screen.getByTestId("field-type")).toHaveTextContent(/Short text/);
    await fireEvent.changeText(screen.getByTestId("field-label-sr"), "Veb sajt");
    await submit();
    await waitFor(() => expect(screen.queryByTestId("field-form")).toBeNull());
    expect(schemaCalls(s, "schema.add_field")).toEqual([
      {
        collection: "companies",
        name: "website",
        fielddef: { type: "string", length: 255, label: { en: "Website", sr: "Veb sajt" } },
        position: { where: "after", anchor: "name" },
      },
    ]);
    // The web's toast; the screen lists it right after name, marked new, with the new revision.
    await screen.findAllByText("Column Website added");
    await waitFor(() =>
      expect(fieldOrder()).toEqual(["pib", "name", "website", "employees", "status"]),
    );
    expect(screen.getByTestId("field-new-website")).toBeTruthy();
    expect(screen.getByTestId("fields-revision")).toHaveTextContent(/version v2 /);

    // The table follows the new schema: the column right after Name, with the EN label.
    await fireEvent.press(screen.getByTestId("fields-close"));
    await waitFor(() => expect(headers()).toContain("website"));
    expect(headers()[headers().indexOf("name") + 1]).toBe("website");
    expect(screen.getByTestId("th-website")).toHaveTextContent("Website");

    // …and the record sheet has its editor, which saves.
    await fireEvent.press(
      within(screen.getAllByTestId("row")[0] as never).getByTestId("cell-website"),
    );
    await fireEvent.changeText(screen.getByTestId("editor-website"), "https://orao.rs");
    await act(async () => {
      fireEvent.press(screen.getByTestId("record-save"));
    });
    await waitFor(() => expect(screen.queryByTestId("record-sheet")).toBeNull());
    expect(s.calls.filter((c) => c.action === "mutate").map((c) => c.body.row)).toEqual([
      { website: "https://orao.rs" },
    ]);
  });

  it("adds before a field and at the end, each with its note", async () => {
    const s = server();
    await open(s);
    await openFields();
    await fireEvent.press(screen.getByTestId("field-more-employees"));
    await fireEvent.press(screen.getByTestId("field-menu-add-before"));
    expect(screen.getByTestId("field-form-note")).toHaveTextContent(
      "The new column goes before Employees.",
    );
    await fireEvent.changeText(screen.getByTestId("field-name"), "notes");
    await submit();
    await waitFor(() => expect(screen.queryByTestId("field-form")).toBeNull());
    await fireEvent.press(screen.getByTestId("fields-add"));
    expect(screen.getByTestId("field-form-note")).toHaveTextContent(
      "The new column goes at the end.",
    );
    await fireEvent.changeText(screen.getByTestId("field-name"), "rating");
    // The type picker: integer, with min and max.
    await fireEvent.press(screen.getByTestId("field-type"));
    await fireEvent.press(screen.getByTestId("field-type-picker-option-integer"));
    expect(screen.queryByTestId("field-length")).toBeNull();
    await fireEvent.changeText(screen.getByTestId("field-min"), "1");
    await fireEvent.changeText(screen.getByTestId("field-max"), "5");
    await fireEvent.press(screen.getByTestId("field-index"));
    await submit();
    await waitFor(() => expect(screen.queryByTestId("field-form")).toBeNull());
    expect(schemaCalls(s, "schema.add_field")).toEqual([
      {
        collection: "companies",
        name: "notes",
        fielddef: { type: "string", length: 255 },
        position: { where: "before", anchor: "employees" },
      },
      {
        collection: "companies",
        name: "rating",
        fielddef: { type: "integer", index: true, min: 1, max: 5 },
        position: { where: "end" },
      },
    ]);
    await waitFor(() =>
      expect(fieldOrder()).toEqual(["pib", "name", "notes", "employees", "status", "rating"]),
    );
  });
});

describe("the form's rules (fieldForm)", () => {
  it("an invalid name shows the inline error and never reaches the server", async () => {
    const s = server();
    await open(s);
    await openFields();
    await fireEvent.press(screen.getByTestId("fields-add"));
    await fireEvent.changeText(screen.getByTestId("field-name"), "Web Site");
    expect(screen.getByTestId("field-name-error")).toHaveTextContent(/lowercase letters/);
    await submit();
    expect(screen.getByTestId("field-form")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("field-name"), "name");
    expect(screen.getByTestId("field-name-error")).toHaveTextContent(/already exists/);
    await submit();
    // Empty, after a submit.
    await fireEvent.changeText(screen.getByTestId("field-name"), "");
    await submit();
    expect(screen.getByTestId("field-name-error")).toHaveTextContent("Enter a field name.");
    expect(screen.getByTestId("field-form")).toBeTruthy();
    expect(schemaCalls(s, "schema.add_field")).toEqual([]);
  });

  it("checks length, min / max and enum values on submit", async () => {
    const s = server();
    await open(s);
    await openFields();
    await fireEvent.press(screen.getByTestId("fields-add"));
    await fireEvent.changeText(screen.getByTestId("field-name"), "code");
    await fireEvent.changeText(screen.getByTestId("field-length"), "0");
    await submit();
    expect(screen.getByTestId("field-length-error")).toHaveTextContent(/./);
    await fireEvent.press(screen.getByTestId("field-type"));
    await fireEvent.press(screen.getByTestId("field-type-picker-option-integer"));
    await fireEvent.changeText(screen.getByTestId("field-min"), "1.5");
    await fireEvent.changeText(screen.getByTestId("field-max"), "0");
    expect(screen.getByTestId("field-min-error")).toHaveTextContent(/./);
    await fireEvent.changeText(screen.getByTestId("field-min"), "3");
    expect(screen.getByTestId("field-max-error")).toHaveTextContent(/./);
    expect(schemaCalls(s, "schema.add_field")).toEqual([]);
  });

  it("the server's refusal shows in the form, which stays open", async () => {
    const s = server({
      onSchema: (action, body) =>
        action === "schema.add_field" && body.name === "website"
          ? { code: "validation_error", message: "field website already exists" }
          : undefined,
    });
    await open(s);
    await openFields();
    await fireEvent.press(screen.getByTestId("fields-add"));
    // A soft-deleted name is unknown to describe: only the server can refuse it.
    await fireEvent.changeText(screen.getByTestId("field-name"), "website");
    expect(screen.queryByTestId("field-name-error")).toBeNull();
    await submit();
    const error = await screen.findByTestId("field-form-error");
    expect(error.props.accessibilityHint).toBe("validation_error");
    expect(within(error).getByText("The server refused the change")).toBeTruthy();
    expect(within(error).getByText("field website already exists")).toBeTruthy();
    expect(screen.getByTestId("field-form")).toBeTruthy();
    // A change clears it.
    await fireEvent.changeText(screen.getByTestId("field-name"), "web");
    expect(screen.queryByTestId("field-form-error")).toBeNull();
  });
});

describe("editing a field", () => {
  it("locks the name and type; required marks the field", async () => {
    const s = server();
    await open(s);
    await addWebsite(s);
    await fireEvent.press(screen.getByTestId("fields-close"));
    await waitFor(() => expect(screen.getByTestId("th-website")).toBeTruthy());
    expect(within(screen.getByTestId("th-website")).queryByTestId("required-marker")).toBeNull();
    await openFields();
    await fireEvent.press(screen.getByTestId("field-row-website"));
    expect(screen.getByTestId("field-form-edit")).toBeTruthy();
    expect(screen.getByText("Edit column Website")).toBeTruthy();
    expect(screen.getByTestId("field-name").props.value).toBe("website");
    expect(screen.getByTestId("field-name").props.editable).toBe(false);
    expect(screen.getByTestId("field-type")).toBeDisabled();
    expect(screen.getByTestId("type-locked")).toHaveTextContent(/cannot change/);
    expect(screen.getByTestId("field-label-sr").props.value).toBe("Veb sajt");
    await fireEvent.press(screen.getByTestId("field-required"));
    await submit();
    await waitFor(() => expect(screen.queryByTestId("field-form")).toBeNull());
    expect(schemaCalls(s, "schema.update_field")).toEqual([
      {
        collection: "companies",
        name: "website",
        fielddef: {
          type: "string",
          required: true,
          length: 255,
          label: { en: "Website", sr: "Veb sajt" },
        },
      },
    ]);
    await screen.findAllByText("Column Website saved");
    await waitFor(() =>
      expect(screen.getByTestId("field-flags-website")).toHaveTextContent(/required/),
    );
    expect(screen.getByTestId("field-required-website")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fields-close"));
    await waitFor(() =>
      expect(within(screen.getByTestId("th-website")).getByTestId("required-marker")).toBeTruthy(),
    );
  });

  it("keeps an enum's values as tags", async () => {
    const s = server();
    await open(s);
    await openFields();
    await fireEvent.press(screen.getByTestId("field-more-status"));
    await fireEvent.press(screen.getByTestId("field-menu-edit"));
    expect(screen.getByTestId("field-values-tag-planned")).toBeTruthy();
    expect(screen.getByTestId("field-values-tag-done")).toBeTruthy();
    // A comma turns the text into values, each once.
    await fireEvent.changeText(screen.getByTestId("field-values"), "late, done,");
    expect(screen.getByTestId("field-values-tag-late")).toBeTruthy();
    expect(screen.getAllByTestId(/^field-values-tag-[a-z]+$/)).toHaveLength(3);
    await submit();
    await waitFor(() => expect(screen.queryByTestId("field-form")).toBeNull());
    expect(schemaCalls(s, "schema.update_field")[0]?.fielddef).toEqual({
      type: "enum",
      values: ["planned", "done", "late"],
    });
  });
});

describe("deleting a field", () => {
  it("after a confirmation: gone from the table, flagged deleted on the screen, the data kept", async () => {
    const s = server({
      extraFields: { website: { type: "string", label: { en: "Website", sr: "Veb sajt" } } },
      extraColumns: [{ field: "website", editable: true }],
    });
    await open(s);
    expect(screen.getByTestId("th-website")).toBeTruthy();
    await openFields();
    await fireEvent.press(screen.getByTestId("field-more-website"));
    await fireEvent.press(screen.getByTestId("field-menu-delete"));
    const dialog = screen.getByTestId("delete-field");
    expect(within(dialog).getByText("Delete column Website?")).toBeTruthy();
    expect(within(dialog).getByText(/The data is kept/)).toBeTruthy();
    // Cancel sends nothing.
    await fireEvent.press(screen.getByTestId("delete-field-cancel"));
    expect(schemaCalls(s, "schema.soft_delete_field")).toEqual([]);
    await fireEvent.press(screen.getByTestId("field-more-website"));
    await fireEvent.press(screen.getByTestId("field-menu-delete"));
    await act(async () => {
      fireEvent.press(screen.getByTestId("delete-field-confirm"));
    });
    expect(schemaCalls(s, "schema.soft_delete_field")).toEqual([
      { collection: "companies", field: "website" },
    ]);
    await screen.findAllByText("Column Website deleted");
    // Listed where it was, struck through, flagged deleted, no longer editable.
    await waitFor(() => expect(screen.getByTestId("field-deleted-website")).toBeTruthy());
    expect(fieldOrder()).toEqual(["pib", "name", "employees", "status", "website"]);
    expect(screen.getByTestId("field-row-website")).toBeDisabled();
    expect(screen.queryByTestId("field-more-website")).toBeNull();
    await fireEvent.press(screen.getByTestId("fields-close"));
    await waitFor(() => expect(screen.queryByTestId("th-website")).toBeNull());
  });

  it("a refused delete is a toast and the field stays", async () => {
    const s = server({
      onSchema: (action) =>
        action === "schema.soft_delete_field"
          ? { code: "forbidden", message: "pib is a core field" }
          : undefined,
    });
    await open(s);
    await openFields();
    await fireEvent.press(screen.getByTestId("field-more-pib"));
    await fireEvent.press(screen.getByTestId("field-menu-delete"));
    await act(async () => {
      fireEvent.press(screen.getByTestId("delete-field-confirm"));
    });
    await screen.findAllByText("pib is a core field");
    expect(screen.queryByTestId("field-deleted-pib")).toBeNull();
  });
});

describe("Serbian", () => {
  it("shows the SR label of a new field, in the table, the screen and the toast", async () => {
    const s = server();
    await open(s, { locale: "sr" });
    await fireEvent.press(screen.getByTestId("view-menu-button"));
    expect(screen.getByTestId("view-menu-fields")).toHaveTextContent("Polja");
    await fireEvent.press(screen.getByTestId("view-menu-fields"));
    await screen.findByTestId("fields-screen");
    await fireEvent.press(screen.getByTestId("field-more-name"));
    await fireEvent.press(screen.getByTestId("field-menu-add-after"));
    expect(screen.getByTestId("field-form-note")).toHaveTextContent(/Naziv/);
    await fireEvent.changeText(screen.getByTestId("field-label-en"), "Website");
    await fireEvent.changeText(screen.getByTestId("field-label-sr"), "Veb sajt");
    await submit();
    await waitFor(() => expect(screen.queryByTestId("field-form")).toBeNull());
    await screen.findAllByText("Kolona Veb sajt je dodata");
    await fireEvent.press(screen.getByTestId("fields-close"));
    await waitFor(() => expect(screen.getByTestId("th-website")).toHaveTextContent("Veb sajt"));
    expect(screen.getByTestId("th-name")).toHaveTextContent(/^Naziv/);
  });
});
