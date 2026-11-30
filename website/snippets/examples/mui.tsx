import type { UdcClient } from "@jsudc/core/client";
import { type RendererRegistry, UdcDataView, UdcProvider, type UiKit } from "@jsudc/react";

declare const client: UdcClient;
declare const renderers: RendererRegistry;
// Planned (phase 2): @jsudc/ui-mui, a UiKit of Material UI components. Not published yet, so it is
// declared here; the host's code will be the same with `import { muiKit } from "@jsudc/ui-mui"`.
declare const muiKit: UiKit;

// Inside Material UI's own <ThemeProvider>, which themes the components the kit draws.
export const Companies = () => (
  <UdcProvider client={client} renderers={renderers} kit={muiKit}>
    <UdcDataView collection="companies" />
  </UdcProvider>
);
