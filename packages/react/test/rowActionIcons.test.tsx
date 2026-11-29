// The host's icons (`UdcProvider icons`): an action whose `icon` the library does not bundle
// gets a button in the `hover` bar once the host registers it, and goes behind ⋮ when it does
// not; a registered name wins over a built-in one, in the bar, the bulk bar and `resolveIcon`.
import { type ActionDef, type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Archive, KeyRound, ShieldOff, UserX } from "lucide-react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { rowActionHasIcon, rowActionIcon } from "../src/actions/rowIcon";
import { RENDERERS } from "../src/all";
import { actionIcon } from "../src/data-view/BulkBar";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { LUCIDE_ICONS } from "../src/icons/lucide.generated";
import {
  type IconRegistry,
  mergeIconRegistries,
  registeredIcon,
  UdcIconsProvider,
  useIconRegistry,
} from "../src/icons/registry";
import { FALLBACK_ICON, resolveIcon } from "../src/icons/resolve";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

/** An admin table's actions: none of these icons is bundled by the library. */
const DEFS: ActionDef[] = [
  { kind: "disable", label: "Disable", icon: "lucide:user-x" },
  { kind: "reset_password", label: "Reset password", icon: "lucide:key-round" },
  { kind: "archive", label: "Archive", icon: "archive" },
];

/** Hands the registry in effect to the test. */
function Probe({ report }: { report: (icons: IconRegistry) => void }) {
  report(useIconRegistry());
  return null;
}

describe("resolving a name", () => {
  const icons: IconRegistry = { "user-x": UserX, "lucide:key-round": KeyRound };

  it("an unbundled name is unknown without a registry, the registered icon with one", () => {
    expect(resolveIcon("lucide:user-x")).toBe(FALLBACK_ICON);
    expect(actionIcon("lucide:user-x")).toBeNull();
    expect(resolveIcon("lucide:user-x", icons)).toBe(UserX);
    expect(resolveIcon("user-x", icons)).toBe(UserX);
    expect(actionIcon("lucide:user-x", icons)).toBe(UserX);
    expect(actionIcon("user-x", icons)).toBe(UserX);
    // A key written with the prefix names the same icon.
    expect(actionIcon("lucide:key-round", icons)).toBe(KeyRound);
    expect(registeredIcon(icons, "key-round")).toBe(KeyRound);
  });

  it("a registered name wins over a built-in one", () => {
    const own: IconRegistry = { archive: ShieldOff, database: UserX, building: KeyRound };
    expect(actionIcon("archive")).toBe(Archive);
    expect(actionIcon("archive", own)).toBe(ShieldOff);
    expect(resolveIcon("lucide:database")).toBe(LUCIDE_ICONS.database);
    expect(resolveIcon("lucide:database", own)).toBe(UserX);
    expect(resolveIcon("building", own)).toBe(KeyRound);
  });

  it("own names only, and no name is still no icon", () => {
    expect(registeredIcon(icons, "toString")).toBeUndefined();
    expect(resolveIcon("", icons)).toBeNull();
    expect(actionIcon(undefined, icons)).toBeNull();
  });

  it("a row action: the registered icon, else the built-in, else the bin for delete", () => {
    const icons = { "user-x": UserX };
    const disable = DEFS[0] as ActionDef;
    expect(rowActionHasIcon(disable)).toBe(false);
    expect(rowActionHasIcon(disable, icons)).toBe(true);
    expect(rowActionIcon(disable, icons)).toBe(UserX);
    expect(rowActionHasIcon({ kind: "delete" }, icons)).toBe(true);
    expect(rowActionHasIcon({ kind: "unlock", icon: "lucide:lock-open" }, icons)).toBe(false);
  });

  it("merging: the inner names win, keys made bare", () => {
    const merged = mergeIconRegistries({ "user-x": UserX, archive: Archive }, {
      "lucide:user-x": ShieldOff,
    } as IconRegistry);
    expect(merged).toEqual({ "user-x": ShieldOff, archive: Archive });
    const outer = { archive: Archive };
    expect(mergeIconRegistries(outer, {})).toBe(outer);
  });

  it("nested providers add up", () => {
    let seen: IconRegistry = {};
    const report = (icons: IconRegistry) => {
      seen = icons;
    };
    render(
      <UdcIconsProvider icons={{ "user-x": UserX, archive: Archive }}>
        <UdcIconsProvider icons={{ archive: ShieldOff }}>
          <Probe report={report} />
        </UdcIconsProvider>
      </UdcIconsProvider>,
    );
    expect(seen).toEqual({ "user-x": UserX, archive: ShieldOff });
  });
});

// ---- the table ----------------------------------------------------------------------------

function describeWith(view: Record<string, unknown>): DescribeResponse {
  const { row_actions_display, ...rest } = view;
  const parsed = ViewConfigSchema.parse({
    available_renderers: ["table", "cards"],
    columns: [{ field: "subject" }, { field: "folder" }],
    card_options: { title_field: "subject" },
    pagination: "pages",
    page_size_default: 10,
    ...rest,
  });
  return {
    ...describeMessages,
    capabilities: { ...describeMessages.capabilities, mutate: true },
    view: { ...parsed, row_actions_display } as DescribeResponse["view"],
  };
}

const ROWS = (): Row[] => [row("m1", 1, { subject: "Alpha", from: "ana", folder: "inbox" })];

function mount(icons: IconRegistry | undefined, view: Record<string, unknown>) {
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(ROWS()) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const describeAnswer = describeWith(view);
  client.describe = async () => describeAnswer;
  const qc = createUdcQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS} {...(icons ? { icons } : {})}>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <Toaster>{children}</Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
  return render(<UdcDataView collection="messages" urlState="memory" />, { wrapper });
}

const inRow = (id: string) =>
  within(
    screen.getAllByTestId("row").find((r) => r.getAttribute("data-row-id") === id) as HTMLElement,
  );
const kinds = (container: HTMLElement, prefix: string) =>
  Array.from(container.querySelectorAll(`[data-testid^="${prefix}"]`)).map((el) =>
    (el.getAttribute("data-testid") ?? "").slice(prefix.length),
  );
/** The lucide icon a button draws, by its `lucide-<name>` class. */
const iconClass = (el: HTMLElement) =>
  Array.from(el.querySelector("svg")?.classList ?? []).find(
    (c) => c.startsWith("lucide-") && c !== "lucide-icon",
  );

describe("hover with the host's icons", () => {
  const hover = { row_action_defs: DEFS, row_actions_display: "hover" };

  it("an action whose icon the provider registers is in the bar", async () => {
    mount({ "user-x": UserX, "key-round": KeyRound }, hover);
    await screen.findByText("Alpha");
    const bar = inRow("m1").getByTestId("row-actions");
    expect(kinds(bar, "row-action-")).toEqual(["disable", "reset_password", "archive"]);
    expect(iconClass(inRow("m1").getByTestId("row-action-disable"))).toBe("lucide-user-x");
    expect(inRow("m1").getByTestId("row-action-disable")).toHaveAccessibleName("Disable");
    expect(screen.queryByTestId("row-actions-more")).toBeNull();
  });

  it("without the registration the same action is behind ⋮", async () => {
    mount({ "key-round": KeyRound }, hover);
    await screen.findByText("Alpha");
    const bar = inRow("m1").getByTestId("row-actions");
    expect(kinds(bar, "row-action-")).toEqual(["reset_password", "archive"]);
    fireEvent.keyDown(inRow("m1").getByTestId("row-actions-more"), { key: "Enter" });
    expect(kinds(screen.getByTestId("row-actions-menu"), "row-action-item-")).toEqual(["disable"]);
  });

  it("no icons prop: only the built-in names reach the bar", async () => {
    mount(undefined, hover);
    await screen.findByText("Alpha");
    expect(kinds(inRow("m1").getByTestId("row-actions"), "row-action-")).toEqual(["archive"]);
  });

  it("a registered name overrides a built-in one", async () => {
    mount({ archive: ShieldOff }, hover);
    await screen.findByText("Alpha");
    expect(iconClass(inRow("m1").getByTestId("row-action-archive"))).toBe("lucide-shield-off");
  });

  it("inline: a registered icon draws as an icon button, sized as one", async () => {
    const view = { row_action_defs: [DEFS[0]], row_actions_display: "inline" };
    const a = mount({ "user-x": UserX }, view);
    await screen.findByText("Alpha");
    const button = inRow("m1").getByTestId("row-action-disable");
    expect(iconClass(button)).toBe("lucide-user-x");
    const width = (screen.getByTestId("th-actions") as HTMLElement).style.width;
    a.unmount();
    mount(undefined, view);
    await screen.findByText("Alpha");
    // Without it the action is a text button, wider than one icon.
    expect(iconClass(inRow("m1").getByTestId("row-action-disable"))).toBeUndefined();
    expect(
      Number.parseInt((screen.getByTestId("th-actions") as HTMLElement).style.width, 10),
    ).toBeGreaterThan(Number.parseInt(width, 10));
  });

  it("the table's icon cells draw a registered icon (`folder` is `inbox`, a name nothing bundles)", async () => {
    const view = {
      row_action_defs: [],
      columns: [{ field: "subject" }, { field: "folder", render: "icon" }],
    };
    mount({ inbox: UserX }, view);
    await screen.findByText("Alpha");
    const cell = inRow("m1").getByTestId("icon-value");
    expect(iconClass(cell)).toBe("lucide-user-x");
  });
});
