import { useUdcCollections } from "@jsudc/react/headless";
import { useI18n, useToast, useUdcTheme } from "@jsudc/react-native";
import type { MenuItem } from "@jsudc/shared/menu";
import { useRouter } from "expo-router";
import { useCallback } from "react";
import { View } from "react-native";
import { GroupedList } from "../../src/browse/GroupedList";
import { LoadError } from "../../src/browse/LoadError";
import { MenuTree } from "../../src/browse/MenuTree";
import { routeForMenuUrl } from "../../src/routes";

/** The collection the Browse tab is drawn from, as on the web (`VITE_MENU_COLLECTION`). */
const MENU_COLLECTION = process.env.EXPO_PUBLIC_MENU_COLLECTION?.trim() || "menu";

/**
 * Browse (spec 2026-11-30 §9.2): the menu collection as a tree when the server serves one,
 * otherwise the collections by group.
 */
export default function Browse() {
  const { t } = useI18n();
  const { colors: c } = useUdcTheme();
  const router = useRouter();
  const toast = useToast();
  const collections = useUdcCollections();
  const list = collections.data?.collections ?? [];
  const menu = list.find((l) => l.name === MENU_COLLECTION);
  const first = list.find((l) => l.name !== MENU_COLLECTION)?.name ?? null;

  const openCollection = useCallback(
    (name: string) => router.push({ pathname: "/udc/[collection]", params: { collection: name } }),
    [router],
  );
  const openLeaf = useCallback(
    (item: MenuItem) => {
      const route = item.url ? routeForMenuUrl(item.url, first) : null;
      if (!route) {
        toast.show({ message: t("MOBILE", "NO_ROUTE", { url: item.url ?? item.code }) });
        return;
      }
      // The mailbox is a tab: switch to it (with the folder or message the leaf names).
      if (route.pathname === "/mail") router.navigate(route);
      else if (route.pathname === "/udc/[collection]") router.push(route);
      else router.push(route.pathname);
    },
    [first, router, toast, t],
  );

  let body: React.ReactNode = null;
  if (collections.error && !collections.data) {
    body = <LoadError error={collections.error} onRetry={() => void collections.refetch()} />;
  } else if (menu) {
    body = <MenuTree listing={menu} onOpenLeaf={openLeaf} />;
  } else if (collections.data) {
    body = <GroupedList collections={list} onOpen={openCollection} />;
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }} testID="browse">
      {body}
    </View>
  );
}
