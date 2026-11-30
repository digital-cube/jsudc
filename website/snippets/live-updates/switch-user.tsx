import { UdcClient } from "@jsudc/core/client";
import { UdcDataView, UdcProvider, useUdcChangeFeed } from "@jsudc/react";
import { useState } from "react";

let current = "ana";
// `headers` is read before every request and when the stream opens.
const client = new UdcClient({ httpUrl: "", headers: () => ({ "x-user": current }) });

export function App() {
  const [user, setUser] = useState(current);
  const switchTo = (next: string) => {
    current = next;
    setUser(next);
  };
  return (
    // The server scopes a stream once, when it opens: `identity` reopens it for the new user,
    // without remounting anything below (no key={user}).
    <UdcProvider client={client} changes={{ identity: user }}>
      <button type="button" onClick={() => switchTo(user === "ana" ? "marko" : "ana")}>
        Signed in as {user}
      </button>
      <UdcDataView collection="messages" />
    </UdcProvider>
  );
}

// After signing in again, ask again for a stream the server refused.
export function SignedInAgain() {
  const feed = useUdcChangeFeed();
  return (
    <button type="button" onClick={() => feed?.reconnect()}>
      Reconnect
    </button>
  );
}
