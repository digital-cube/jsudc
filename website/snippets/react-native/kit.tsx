// The kit: every control the package draws, replaceable one by one.
// #region kit
import { type ButtonProps, createNativeUdcClient, UdcProvider } from "@jsudc/react-native";
import type { ReactNode } from "react";
import { Pressable, Text } from "react-native";

function PillButton({ label, onPress, disabled, accessibilityLabel }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={onPress}
      // 44 dp: the touch target every control of the kit keeps.
      style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 22, justifyContent: "center" }}
    >
      <Text>{label}</Text>
    </Pressable>
  );
}

const client = createNativeUdcClient({ httpUrl: "https://api.example.com" });

export function App({ children }: { children: ReactNode }) {
  return (
    <UdcProvider client={client} kit={{ Button: PillButton }}>
      {children}
    </UdcProvider>
  );
}
// #endregion kit
