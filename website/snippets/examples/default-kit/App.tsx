import { UdcClient } from "@jsudc/core/client";
import { createUdcQueryClient, UdcDataView, UdcProvider } from "@jsudc/react";
import { UdcReactRouterUrlState } from "@jsudc/react/react-router";
import { Toaster, TooltipProvider } from "@jsudc/react/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, useParams } from "react-router";
import { EXAMPLE_RENDERERS } from "./renderers";

const client = new UdcClient({ httpUrl: "" });
const queryClient = createUdcQueryClient();

export const App = () => (
  <UdcProvider client={client} renderers={EXAMPLE_RENDERERS}>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={400}>
        <Toaster>
          <BrowserRouter>
            <UdcReactRouterUrlState>
              <Routes>
                <Route path="udc/:collection" element={<CollectionRoute />} />
              </Routes>
            </UdcReactRouterUrlState>
          </BrowserRouter>
        </Toaster>
      </TooltipProvider>
    </QueryClientProvider>
  </UdcProvider>
);

function CollectionRoute() {
  const { collection = "" } = useParams();
  return <UdcDataView key={collection} collection={collection} />;
}
