import { render, screen } from "@testing-library/react-native";
import { StarIcon, UserXIcon } from "lucide-react-native";
import { FALLBACK_ICON, LEGACY_ICONS, LUCIDE_ICONS } from "../../src/icons/lucide";
import { resolveIcon, UdcIcon, UdcIconsProvider } from "../../src/icons/registry";

describe("resolveIcon", () => {
  it("resolves names as ticket 2's name resolution says", () => {
    expect(resolveIcon("lucide:table")).toBe(LUCIDE_ICONS.table);
    expect(resolveIcon("building")).toBe(LEGACY_ICONS["building-2"]);
    expect(resolveIcon("lucide:not-bundled")).toBe(FALLBACK_ICON);
    expect(resolveIcon("whatever")).toBe(FALLBACK_ICON);
    expect(resolveIcon("")).toBeNull();
    expect(resolveIcon(42)).toBeNull();
  });

  it("prefers the host's registered icon, by bare or prefixed key", () => {
    expect(resolveIcon("lucide:user-x", { "user-x": UserXIcon })).toBe(UserXIcon);
    expect(resolveIcon("lucide:table", { "lucide:table": StarIcon })).toBe(StarIcon);
  });
});

const Mine = ({ size }: { size?: number }) => <StarIcon size={size} testID="mine" />;

it("UdcIcon draws the provider's icon", async () => {
  await render(
    <UdcIconsProvider icons={{ "lucide:user-x": Mine }}>
      <UdcIcon name="lucide:user-x" size={20} />
    </UdcIconsProvider>,
  );
  expect(screen.getByTestId("mine", { includeHiddenElements: true })).toBeOnTheScreen();
});
