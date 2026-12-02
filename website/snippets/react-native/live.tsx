// Live updates on a phone: the stream, the user behind it, and what happens without one.
import { createNativeUdcClient, UdcProvider } from "@jsudc/react-native";
import { type ReactNode, useMemo } from "react";

// #region live
const client = createNativeUdcClient({
  httpUrl: "https://api.example.com",
  // An explicit fetch wins over expo/fetch; one that cannot stream never makes the feed live.
  // fetch: myFetch,
});

export function App({ userId, children }: { userId: string; children: ReactNode }) {
  // identity: another user reopens the stream. fallbackPollMs: while the feed is not live, the
  // lists of every subscribed collection refetch on this timer (15 s by default; 0 for never).
  const changes = useMemo(() => ({ identity: userId, fallbackPollMs: 30_000 }), [userId]);
  return (
    <UdcProvider client={client} changes={changes}>
      {children}
    </UdcProvider>
  );
}
// #endregion live
