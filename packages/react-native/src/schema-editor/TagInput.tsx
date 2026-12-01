// An enum's values as tags (React Native 17/19), the web's `TagInput` on a phone: the values as
// chips with a remove button, and a field under them; a comma or the return key turns the text
// into values (each once).
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { addValues, splitValues } from "./model.js";

/** @experimental may change until `@jsudc/react-native` ships. */
export function TagInput({
  value,
  onChange,
  label,
  error,
  testID,
}: {
  value: readonly string[];
  onChange: (values: string[]) => void;
  label: string;
  error?: string | null;
  testID?: string;
}) {
  const { Chip, TextField } = useNativeUiKit();
  const kt = useKitT();
  const [text, setText] = useState("");
  const commit = (raw: string) => {
    const more = splitValues(raw);
    if (more.length) onChange(addValues(value, more));
    setText("");
  };
  return (
    <View style={styles.root}>
      {value.length ? (
        <View style={styles.tags} testID={testID && `${testID}-tags`}>
          {value.map((v) => (
            <Chip
              key={v}
              testID={testID && `${testID}-tag-${v}`}
              label={v}
              onRemove={() => onChange(value.filter((x) => x !== v))}
              removeLabel={kt("FIELD_VALUE_REMOVE", { value: v })}
            />
          ))}
        </View>
      ) : null}
      <TextField
        {...(testID ? { testID } : {})}
        label={label}
        value={text}
        placeholder={kt("FIELD_VALUE_ADD")}
        autoCapitalize="none"
        autoCorrect={false}
        error={error ?? null}
        onChangeText={(next) => {
          if (/[,\n]/.test(next)) commit(next);
          else setText(next);
        }}
        onSubmitEditing={() => commit(text)}
        onBlur={() => commit(text)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
