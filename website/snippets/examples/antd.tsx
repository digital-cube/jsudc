import type { UdcClient } from "@jsudc/core/client";
import { type RendererRegistry, UdcDataView, UdcProvider, type UiKit } from "@jsudc/react";

declare const client: UdcClient;
declare const renderers: RendererRegistry;
// Planned (phase 2): @jsudc/ui-antd, a UiKit of Ant Design components. Not published yet, so it is
// declared here; the host's code will be the same with `import { antdKit } from "@jsudc/ui-antd"`.
declare const antdKit: UiKit;

// Inside Ant Design's own <ConfigProvider>, which themes the components the kit draws.
export const Companies = () => (
  <UdcProvider client={client} renderers={renderers} kit={antdKit}>
    <UdcDataView collection="companies" />
  </UdcProvider>
);
