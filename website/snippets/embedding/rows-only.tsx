import { type Messages, UdcDataView, UdcI18nProvider } from "@jsudc/react";

// The mail screen draws its own toolbar; the data view draws the rows alone.
export const MessageRows = ({ folder }: { folder: string }) => (
  <UdcDataView
    collection="mail_messages"
    filter={{ field: "folder", op: "eq", value: folder }}
    chrome={{ preset: "embedded", toolbar: false }}
  />
);

// An empty folder says so in its own words; every other collection keeps the app's.
const messages: Messages = {
  TBL_MAIL_MESSAGES: {
    EMPTY_PLAIN: { en: "No messages here.", sr: "Ovde nema poruka." },
    EMPTY_BODY: { en: "No message matches.", sr: "Nijedna poruka se ne poklapa." },
  },
};

export const Mail = () => (
  <UdcI18nProvider messages={messages}>
    <MessageRows folder="inbox" />
  </UdcI18nProvider>
);
