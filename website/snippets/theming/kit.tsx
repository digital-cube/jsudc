import type { UdcClient } from "@jsudc/core/client";
import { UdcDataView, UdcProvider, type UiKit } from "@jsudc/react";

declare const client: UdcClient;
declare const myKit: UiKit; // your components behind the kit's primitives

export const App = () => (
  // #region provider
  <UdcProvider client={client} kit={myKit}>
    <UdcDataView collection="companies" />
  </UdcProvider>
  // #endregion provider
);
