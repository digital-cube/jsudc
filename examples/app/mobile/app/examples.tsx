import { Markdown, MIN_TOUCH, useI18n, useUdcTheme } from "@jsudc/react-native";
import { type Href, useRouter } from "expo-router";
import { ArrowRight, MessagesSquare } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { type Brand, setBrand } from "../src/brand";
import { Page } from "../src/ui";

/*
 * `/examples` (spec 2026-11-30 §9.2): the web page's three cards (frontend/src/shell/
 * ExamplesPage.tsx), their bodies from the example's dictionary as markdown. The two brand cards
 * switch the brand (stored, as Settings does) and open Companies; the third opens Mail.
 */

interface Card {
  id: string;
  title: string;
  body: string;
  link: string;
  /** The brand the link picks; none for the mailbox. */
  brand?: Brand;
  href: Href;
  testID: string;
}

const CARDS: readonly Card[] = [
  {
    id: "kit",
    title: "KIT_TITLE",
    body: "KIT_BODY",
    link: "KIT_LINK",
    brand: "default",
    href: { pathname: "/udc/[collection]", params: { collection: "companies" } },
    testID: "examples-link-default",
  },
  {
    id: "brand",
    title: "BRAND_TITLE",
    body: "BRAND_BODY",
    link: "BRAND_LINK",
    brand: "acme",
    href: { pathname: "/udc/[collection]", params: { collection: "companies" } },
    testID: "examples-link-acme",
  },
  {
    id: "mail",
    title: "MAIL_TITLE",
    body: "MAIL_BODY",
    link: "MAIL_LINK",
    href: "/mail",
    testID: "examples-link-mail",
  },
];

export default function Examples() {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const router = useRouter();
  return (
    <Page testID="examples">
      <View style={{ gap: 4 }}>
        <Text
          accessibilityRole="header"
          style={{ color: c.foreground, fontSize: 20, fontWeight: "700" }}
        >
          {t("EXAMPLES", "TITLE")}
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: 14, lineHeight: 20 }}>
          {t("EXAMPLES", "LEAD")}
        </Text>
      </View>
      {CARDS.map((card) => (
        <View
          key={card.id}
          testID={`examples-${card.id}`}
          style={{
            backgroundColor: c.surface,
            borderColor: c.border,
            borderWidth: 1,
            borderRadius: theme.radius + 4,
            padding: 16,
            gap: 8,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{ color: c.foreground, fontSize: 16, fontWeight: "600" }}
          >
            {t("EXAMPLES", card.title)}
          </Text>
          <Markdown markdown={t("EXAMPLES", card.body)} testID={`examples-${card.id}-body`} />
          <Pressable
            testID={card.testID}
            accessibilityRole="link"
            onPress={() => {
              if (card.brand) setBrand(card.brand);
              // The mailbox is a tab: back to the tabs, on Mail. A collection is pushed.
              if (card.href === "/mail") router.navigate(card.href);
              else router.push(card.href);
            }}
            style={({ pressed }) => ({
              minHeight: MIN_TOUCH,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            {card.brand ? null : <MessagesSquare size={16} color={c.primary} />}
            <Text style={{ color: c.primary, fontSize: 15, fontWeight: "600" }}>
              {t("EXAMPLES", card.link)}
            </Text>
            <ArrowRight size={16} color={c.primary} />
          </Pressable>
        </View>
      ))}
    </Page>
  );
}
