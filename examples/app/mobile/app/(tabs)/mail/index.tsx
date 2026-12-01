import { useIsFocused, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { Folders } from "../../../src/mail/Folders";
import { pickFolder, useMailFolders } from "../../../src/mail/model";
import { useDemoUser } from "../../../src/session";

/**
 * `/mail`, the first screen of the Mail tab: the folders. Opening the tab opens the Inbox on top
 * of them, and the web's addresses open as they do there: `/mail?folder=<id>` that folder,
 * `/mail?m=<id>` that message over its folder's list (a deep link, or a menu leaf).
 */
export default function MailFolders() {
  const params = useLocalSearchParams<{ folder?: string; m?: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const [user] = useDemoUser();
  const folders = useMailFolders();
  const focused = useIsFocused();
  const asked = `${params.folder ?? ""}|${params.m ?? ""}`;
  const handled = useRef<string | null>(null);
  const checked = useRef(false);
  const ready = !folders.isLoading && !folders.error && folders.rows.length > 0;
  useEffect(() => {
    if (!checked.current) {
      checked.current = true;
      // Mounted under a deeper screen (a deep link to /mail/messages): that screen is the request,
      // and coming back to the folders later opens nothing by itself.
      if ((navigation.getState()?.routes.length ?? 1) > 1) handled.current = asked;
    }
    if (!ready || !focused || handled.current === asked) return;
    handled.current = asked;
    const folder = pickFolder(folders.rows, params.folder);
    if (!folder) return;
    router.push({ pathname: "/mail/messages", params: { folder: folder.__meta.id } });
    if (params.m) router.push({ pathname: "/mail/message", params: { m: params.m } });
  }, [ready, focused, asked, folders.rows, params.folder, params.m, navigation, router]);
  return (
    <Folders
      key={user}
      activeId={params.folder}
      onOpen={(f) => router.push({ pathname: "/mail/messages", params: { folder: f.__meta.id } })}
    />
  );
}
