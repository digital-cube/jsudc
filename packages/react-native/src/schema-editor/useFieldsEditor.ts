// The schema edits of one collection for the Fields screen (React Native 17/19): headless'
// `useUdcSchema` (the three actions; each refetches `describe` and the lists, so the open view
// follows the new schema revision), plus the last schema an edit answered. `describe` serves the
// active schema without the soft-deleted fields; the answer still carries them, flagged `deleted`,
// so the screen can list a deleted field struck through.
import type { FieldDef, SchemaDoc, SchemaPosition } from "@jsudc/core";
import { useUdcSchema } from "@jsudc/react/headless";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { withDeletedFields } from "./model.js";

/** Where the last answered schema of a collection is kept in the query cache. */
export const answeredSchemaKey = (collection: string) =>
  ["udc", "schema-answer", collection] as const;

/** @experimental may change until `@jsudc/react-native` ships. */
export interface FieldsEditor {
  /** `schema` with the soft-deleted fields an edit of this session answered. */
  listed: SchemaDoc | undefined;
  add: (name: string, fielddef: FieldDef, position: SchemaPosition) => Promise<SchemaDoc>;
  update: (name: string, fielddef: FieldDef) => Promise<SchemaDoc>;
  softDelete: (name: string) => Promise<SchemaDoc>;
  pending: boolean;
}

/**
 * The Fields screen's schema and its three edits. `schema` is `describe`'s.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useFieldsEditor(collection: string, schema: SchemaDoc | undefined): FieldsEditor {
  const qc = useQueryClient();
  const key = answeredSchemaKey(collection);
  const { addField, updateField, softDeleteField } = useUdcSchema(collection);
  // Read only: written by the edits below, never fetched.
  const answered = useQuery<SchemaDoc | null>({
    queryKey: key,
    queryFn: () => qc.getQueryData<SchemaDoc | null>(key) ?? null,
    enabled: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  }).data;

  const keep = useCallback(
    (doc: SchemaDoc) => {
      qc.setQueryData(answeredSchemaKey(collection), doc);
      return doc;
    },
    [qc, collection],
  );
  const add = useCallback(
    async (name: string, fielddef: FieldDef, position: SchemaPosition) =>
      keep((await addField.mutateAsync({ name, fielddef, position })).schema),
    [addField, keep],
  );
  const update = useCallback(
    async (name: string, fielddef: FieldDef) =>
      keep((await updateField.mutateAsync({ name, fielddef })).schema),
    [updateField, keep],
  );
  const softDelete = useCallback(
    async (name: string) => keep((await softDeleteField.mutateAsync(name)).schema),
    [softDeleteField, keep],
  );
  const listed = useMemo(
    () => (schema ? withDeletedFields(schema, answered) : undefined),
    [schema, answered],
  );
  return {
    listed,
    add,
    update,
    softDelete,
    pending: addField.isPending || updateField.isPending || softDeleteField.isPending,
  };
}
