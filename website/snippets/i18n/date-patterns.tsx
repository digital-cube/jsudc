import { UdcI18nProvider } from "@jsudc/react";
import type { ReactNode } from "react";

// Every date and datetime jsudc draws in this app, in one pattern each.
export const I18n = ({ children }: { children: ReactNode }) => (
  <UdcI18nProvider locale="en" dateFormat="DD/MM/YYYY" dateTimeFormat="DD/MM/YYYY, HH:mm">
    {children}
  </UdcI18nProvider>
);
