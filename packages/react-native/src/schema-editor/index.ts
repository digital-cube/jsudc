// @jsudc/react-native/schema-editor: the schema editor on its own (React Native 17/19, spec
// 2026-11-30 §5.5), for a host screen that edits a collection's fields outside `UdcDataView` (the
// data view opens it by itself, from "Fields" in its "⋯" menu). The form's rules are the web's
// `fieldForm` helpers, exported from `@jsudc/react/headless`. No peer beyond the root's.
export { FieldForm, type FieldFormSave, type FieldFormTarget } from "./FieldForm.js";
export { FieldsScreen, type FieldsScreenProps } from "./FieldsScreen.js";
export {
  addValues,
  type FieldRow,
  fieldOrder,
  fieldRows,
  positionNote,
  splitValues,
  withDeletedFields,
} from "./model.js";
export { TagInput } from "./TagInput.js";
export { answeredSchemaKey, type FieldsEditor, useFieldsEditor } from "./useFieldsEditor.js";
