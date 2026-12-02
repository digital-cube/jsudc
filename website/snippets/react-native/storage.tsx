// Where the preferences are kept: AsyncStorage by default, any synchronous store instead.
import { createNativeUdcClient, UdcProvider } from "@jsudc/react-native";
import type { ReactNode } from "react";

const client = createNativeUdcClient({ httpUrl: "https://api.example.com" });

// #region sync
// A synchronous key-value store (MMKV, a native module of your own) is used as it is: the
// paging mode, a tree's open nodes, the time zone, the scheme, the locale, a chart's window.
interface SyncStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
}
declare const mmkv: SyncStore;

const storage = {
  get: (key: string) => mmkv.getString(key) ?? null,
  set: (key: string, value: string) => mmkv.set(key, value),
};

export function App({ children }: { children: ReactNode }) {
  return (
    <UdcProvider client={client} storage={storage}>
      {children}
    </UdcProvider>
  );
}
// #endregion sync
