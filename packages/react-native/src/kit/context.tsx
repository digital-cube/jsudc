import { createContext, type ReactNode, useContext, useMemo } from "react";
import { defaultNativeUiKit } from "./default.js";
import type { NativeUiKit } from "./types.js";

const KitContext = createContext<NativeUiKit | null>(null);

/**
 * Sets the kit below: `kit`'s primitives over the outer kit's (else the package's). `UdcProvider
 * kit` mounts one.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function NativeUiKitProvider({
  kit,
  children,
}: {
  kit: Partial<NativeUiKit>;
  children?: ReactNode;
}) {
  const outer = useContext(KitContext) ?? defaultNativeUiKit;
  const value = useMemo(() => ({ ...outer, ...kit }), [outer, kit]);
  return <KitContext.Provider value={value}>{children}</KitContext.Provider>;
}

/** The kit in effect: the nearest provider's, else the package's own. */
export function useNativeUiKit(): NativeUiKit {
  return useContext(KitContext) ?? defaultNativeUiKit;
}
