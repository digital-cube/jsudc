// The Acme brand, Examples and About (spec 2026-11-30 §9.2, §7.3), as brand.cy.ts has them on
// the web: Acme repaints the companies and survives a restart, Default puts it back; the
// Examples cards pick the brand and open Companies or the mailbox; About is the README's intro.
import { describe, expect, it, jest } from "@jest/globals";
import { getUdcStorage } from "@jsudc/react/headless";
import { lightTheme, UdcDataView } from "@jsudc/react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import About from "../../app/about";
import Examples from "../../app/examples";
import { README_INTRO } from "../../src/about.generated";
import {
  BRAND_KEY,
  getBrand,
  initBrand,
  platformFont,
  setBrand,
  themeOf,
  useBrand,
} from "../../src/brand";
import { acmeLightTheme } from "../../src/brand.generated";
import { mailServer, memoryStorage, renderApp } from "./mailServer";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }) }));

/** The root layout's wiring (app/_layout.tsx): the stored brand is the provider's theme. */
function Branded() {
  const [brand] = useBrand();
  return <UdcDataView key={brand} collection="companies" />;
}

const flat = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

describe("the Acme brand", () => {
  it("is generated from brand.css: its own colours, radius 2 and the serif font", () => {
    expect(acmeLightTheme.colors.primary).not.toBe(lightTheme.colors.primary);
    expect(acmeLightTheme.radius).toBe(2);
    expect(acmeLightTheme.fontSans).toBe("Iowan Old Style");
    // Android has no Iowan Old Style: the stack's generic serif stands for it there.
    expect(platformFont(acmeLightTheme, "android").fontSans).toBe("serif");
    expect(platformFont(acmeLightTheme, "ios").fontSans).toBe("Iowan Old Style");
    expect(platformFont(lightTheme, "android")).toBe(lightTheme);
  });

  it("repaints the companies, survives a restart, and Default puts it back", async () => {
    const storage = memoryStorage();
    const s = mailServer();
    const { rerenderApp } = await renderApp(<Branded />, s, { storage });
    initBrand();
    await screen.findAllByTestId("card");
    const defaultTitle = flat(screen.getAllByTestId("card-title")[0] as never);
    const defaultCard = flat(screen.getAllByTestId("card")[0] as never);

    await act(async () => setBrand("acme"));
    await rerenderApp(<Branded />, themeOf("acme"));
    await waitFor(() => {
      const card = flat(screen.getAllByTestId("card")[0] as never);
      expect(card.backgroundColor ?? card.borderColor).not.toEqual(
        defaultCard.backgroundColor ?? defaultCard.borderColor,
      );
    });
    const acmeTitle = flat(screen.getAllByTestId("card-title")[0] as never);
    expect(acmeTitle.color).not.toEqual(defaultTitle.color);
    expect(acmeTitle.fontFamily).not.toEqual(defaultTitle.fontFamily);
    expect(storage.data.get(BRAND_KEY)).toBe("acme");

    // A restart reads the stored brand before the first screen.
    await act(async () => {
      getUdcStorage().set(BRAND_KEY, "acme");
      initBrand();
    });
    expect(getBrand()).toBe("acme");
    expect(themeOf(getBrand())).toBeDefined();

    await act(async () => setBrand("default"));
    expect(themeOf(getBrand())).toBeUndefined();
    await rerenderApp(<Branded />, themeOf("default"));
    await waitFor(() =>
      expect(flat(screen.getAllByTestId("card-title")[0] as never).color).toEqual(
        defaultTitle.color,
      ),
    );
    expect(storage.data.get(BRAND_KEY)).toBe("default");
  });
});

describe("Examples", () => {
  it("the web page's three cards, bodies as markdown; the brand cards pick the brand and open Companies", async () => {
    await renderApp(<Examples />, mailServer());
    expect(screen.getByTestId("examples-kit")).toBeOnTheScreen();
    expect(screen.getByTestId("examples-brand")).toBeOnTheScreen();
    expect(screen.getByTestId("examples-mail")).toBeOnTheScreen();
    expect(screen.getAllByText(/UdcProvider/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/brand\.css/).length).toBeGreaterThan(0);

    await act(async () => fireEvent.press(screen.getByTestId("examples-link-acme")));
    expect(getBrand()).toBe("acme");
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: "/udc/[collection]",
      params: { collection: "companies" },
    });
    await act(async () => fireEvent.press(screen.getByTestId("examples-link-default")));
    expect(getBrand()).toBe("default");
    await act(async () => fireEvent.press(screen.getByTestId("examples-link-mail")));
    expect(mockNavigate).toHaveBeenLastCalledWith("/mail");
  });
});

describe("About", () => {
  it("is the README's first section, as the web shows it", async () => {
    await renderApp(<About />, mailServer());
    expect(screen.getByTestId("about-lead")).toBeOnTheScreen();
    expect(screen.getByText("jsudc-example")).toBeOnTheScreen();
    expect(README_INTRO).not.toMatch(/^## /m);
    expect(README_INTRO).toContain("https://examples.jsudc.dev/screenshots/companies-acme.png");
  });
});
