import { useLocalSearchParams } from "expo-router";
import { Message } from "../../../src/mail/Message";
import { useDemoUser } from "../../../src/session";

/** `/mail/message?m=<id>`: one message, the web's reading pane. */
export default function MailMessage() {
  const { m } = useLocalSearchParams<{ m?: string }>();
  const [user] = useDemoUser();
  return <Message key={`${user}:${m ?? ""}`} id={m || null} user={user} />;
}
