// @vitest-environment node
import { describe, expect, it } from "vitest";
import pkg from "../package.json" with { type: "json" };
import { moduleGraph } from "./moduleGraph";

// The peers only a renderer needs: optional, each reached from its own subpath alone.
const RENDERER_PEERS = [
  "@tanstack/react-table",
  "@dnd-kit/core",
  "@dnd-kit/sortable",
  "@dnd-kit/utilities",
  "leaflet",
  "recharts",
];

/** Subpath → its source entry and the optional peers it may import. */
const ENTRIES: Record<string, { src: string; peers: string[] }> = {
  ".": { src: "index.ts", peers: [] },
  "./table": { src: "table/index.ts", peers: ["@tanstack/react-table"] },
  "./cards": { src: "cards/index.ts", peers: [] },
  "./kanban": {
    src: "kanban/index.ts",
    peers: ["@dnd-kit/core", "@dnd-kit/sortable", "@dnd-kit/utilities"],
  },
  "./calendar": { src: "calendar/index.ts", peers: [] },
  "./tree": { src: "tree/index.ts", peers: ["@dnd-kit/core"] },
  "./map": { src: "map/index.ts", peers: ["leaflet"] },
  "./chart": { src: "chart/index.ts", peers: ["recharts"] },
  "./planner": { src: "planner/index.ts", peers: [] },
  "./schema-editor": { src: "schema-editor/index.ts", peers: [] },
  "./columns-menu-dnd": {
    src: "columns-menu-dnd.ts",
    peers: ["@dnd-kit/core", "@dnd-kit/sortable", "@dnd-kit/utilities"],
  },
  "./all": { src: "all.ts", peers: RENDERER_PEERS },
};

describe("@jsudc/react/headless", () => {
  const g = moduleGraph("headless.ts");

  it("imports no renderer peer, no UI primitive library and no icon set", () => {
    const forbidden = [...RENDERER_PEERS, "radix-ui", "lucide-react", "marked"];
    const found = Object.fromEntries([...g.packages].filter(([p]) => forbidden.includes(p)));
    expect(found).toEqual({});
  });

  it("reaches no JSX module, no stylesheet and nothing of the UI kit", () => {
    const markup = g.modules.filter(
      (m) => m.endsWith(".tsx") || m.endsWith(".css") || /^(components|ui-kit)\//.test(m),
    );
    expect(markup).toEqual([]);
  });

  it("needs only react, react-query and @jsudc/core", () => {
    expect([...g.packages.keys()].sort()).toEqual([
      "@jsudc/core",
      "@tanstack/react-query",
      "react",
    ]);
  });
});

describe("the renderer subpaths", () => {
  for (const [subpath, { src, peers }] of Object.entries(ENTRIES)) {
    it(`${subpath} imports no optional peer but its own`, () => {
      const used = [...moduleGraph(src).packages.keys()].filter((p) => RENDERER_PEERS.includes(p));
      expect(used.sort()).toEqual([...peers].sort());
    });
  }

  it("the main entry reaches no renderer module", () => {
    const renderers = moduleGraph("index.ts").modules.filter((m) =>
      /^(table\/TableRenderer|cards\/CardRenderer|kanban\/KanbanRenderer|calendar\/CalendarRenderer|tree\/TreeRenderer|map\/MapRenderer|chart\/ChartRenderer)\.tsx$/.test(
        m,
      ),
    );
    expect(renderers).toEqual([]);
  });

  it("package.json exports every subpath, and marks the renderer peers optional", () => {
    for (const subpath of Object.keys(ENTRIES)) expect(pkg.exports).toHaveProperty([subpath]);
    expect(pkg.exports).toHaveProperty(["./headless"]);
    for (const peer of RENDERER_PEERS) {
      expect(pkg.peerDependencies).toHaveProperty([peer]);
      expect(pkg.peerDependenciesMeta).toHaveProperty([peer, "optional"], true);
    }
  });
});

// React Native ticket 1 (spec §6.1.6, §6.1.10): the entries a host without a DOM builds on.
describe("the platform-neutral entries: headless and i18n", () => {
  const DOM_ONLY = ["react-dom", "radix-ui", "lucide-react"];
  const NEUTRAL: Record<string, string> = {
    "./headless": "headless.ts",
    "./i18n": "i18n/index.ts",
  };

  for (const [subpath, src] of Object.entries(NEUTRAL)) {
    it(`${subpath} reaches neither react-dom, radix-ui nor lucide-react, nor a stylesheet`, () => {
      const g = moduleGraph(src);
      expect([...g.packages.keys()].filter((p) => DOM_ONLY.includes(p))).toEqual([]);
      expect(g.modules.filter((m) => m.endsWith(".css"))).toEqual([]);
      expect([...g.packages.keys()].filter((p) => p.endsWith(".css"))).toEqual([]);
    });

    it(`${subpath}'s declarations import none of them either (LucideIcon left the graph)`, () => {
      const g = moduleGraph(src, { types: true });
      const found = Object.fromEntries([...g.packages].filter(([p]) => DOM_ONLY.includes(p)));
      expect(found).toEqual({});
    });
  }

  it("./i18n needs only react", () => {
    expect([...moduleGraph("i18n/index.ts").packages.keys()]).toEqual(["react"]);
    expect(moduleGraph("i18n/index.ts").modules.sort()).toEqual([
      "i18n/i18n.tsx",
      "i18n/index.ts",
      "i18n/translations.ts",
      "lib/storage.ts",
    ]);
  });

  it("package.json exports ./i18n beside the source and the build entry", () => {
    expect(pkg.exports).toHaveProperty(["./i18n"], {
      types: "./dist/i18n.d.ts",
      default: "./dist/i18n.js",
    });
  });

  it("react-dom, radix-ui and lucide-react are optional peers", () => {
    for (const peer of DOM_ONLY) {
      expect(pkg.peerDependencies).toHaveProperty([peer]);
      expect(pkg.peerDependenciesMeta).toHaveProperty([peer, "optional"], true);
    }
  });
});

// The scroll frame (J8a): a frame with no data layer. The subpath also carries the planner
// renderer (J8b), which reads a collection as every renderer's subpath does; the frame's own
// module stays free of it.
describe("@jsudc/react/planner", () => {
  it("the frame reaches no collection, query or data view, and no optional peer", () => {
    const g = moduleGraph("planner/ScrollFrame.tsx");
    expect(
      g.modules.filter((m) => /^(data-view|udc|lookup|renderers|table|kanban)\//.test(m)),
    ).toEqual([]);
    expect([...g.packages.keys()].sort()).toEqual(["clsx", "react", "tailwind-merge"]);
  });

  it("its controller (also in ./headless) needs nothing but react", () => {
    expect([...moduleGraph("planner/useScrollFrame.ts").packages.keys()]).toEqual(["react"]);
  });
});

// J14: HoverCard and Command are standalone exports of ./ui, outside the UiKit: no other entry
// and not the default kit reach their modules, so a host that imports neither ships neither.
describe("@jsudc/react/ui HoverCard and Command", () => {
  const J14 = ["components/ui/hover-card.tsx", "components/ui/command.tsx"];
  const others = [
    ...Object.values(ENTRIES).map((e) => e.src),
    "headless.ts",
    "i18n/index.ts",
    "ui-kit/default.ts",
  ];
  for (const src of others) {
    it(`${src} reaches neither`, () => {
      expect(moduleGraph(src).modules.filter((m) => J14.includes(m))).toEqual([]);
    });
  }

  it("./ui reaches both", () => {
    const g = moduleGraph("ui-kit/ui.ts");
    expect(J14.every((m) => g.modules.includes(m))).toBe(true);
  });
});

// M12: Sheet is a standalone export of ./ui like J14's, outside the UiKit (no renderer draws one):
// a host that does not import it does not ship it.
describe("@jsudc/react/ui Sheet", () => {
  const SHEET = "components/ui/sheet.tsx";
  const others = [
    ...Object.values(ENTRIES).map((e) => e.src),
    "headless.ts",
    "i18n/index.ts",
    "ui-kit/default.ts",
  ];
  for (const src of others) {
    it(`${src} does not reach it`, () => {
      expect(moduleGraph(src).modules).not.toContain(SHEET);
    });
  }

  it("./ui reaches it", () => {
    expect(moduleGraph("ui-kit/ui.ts").modules).toContain(SHEET);
  });
});

// M13: Progress and Stepper are standalone exports of ./ui like Sheet: a host that imports
// neither ships neither. The main entry carries their types only (erased at run time).
describe("@jsudc/react/ui Progress and Stepper", () => {
  const M13 = ["components/ui/progress.tsx", "components/ui/stepper.tsx"];
  const others = [
    ...Object.values(ENTRIES).map((e) => e.src),
    "headless.ts",
    "i18n/index.ts",
    "ui-kit/default.ts",
  ];
  for (const src of others) {
    it(`${src} reaches neither`, () => {
      expect(moduleGraph(src).modules.filter((m) => M13.includes(m))).toEqual([]);
    });
  }

  it("./ui reaches both", () => {
    const g = moduleGraph("ui-kit/ui.ts");
    expect(M13.every((m) => g.modules.includes(m))).toBe(true);
  });

  it("the main entry's declarations name both (their types)", () => {
    const g = moduleGraph("index.ts", { types: true });
    expect(M13.every((m) => g.modules.includes(m))).toBe(true);
  });
});

// M14: FileDropzone is a standalone export of ./ui like M13's parts: a host that does not import
// it does not ship it. The main entry carries its types only.
describe("@jsudc/react/ui FileDropzone", () => {
  const DROPZONE = "components/ui/file-dropzone.tsx";
  const others = [
    ...Object.values(ENTRIES).map((e) => e.src),
    "headless.ts",
    "i18n/index.ts",
    "ui-kit/default.ts",
  ];
  for (const src of others) {
    it(`${src} does not reach it`, () => {
      expect(moduleGraph(src).modules).not.toContain(DROPZONE);
    });
  }

  it("./ui reaches it", () => {
    expect(moduleGraph("ui-kit/ui.ts").modules).toContain(DROPZONE);
  });

  it("the main entry's declarations name it (its types)", () => {
    expect(moduleGraph("index.ts", { types: true }).modules).toContain(DROPZONE);
  });

  it("it does not pull the table's formatting in (the byte formatter is its own module)", () => {
    const g = moduleGraph("components/ui/file-dropzone.tsx");
    expect(g.modules).toContain("lib/bytes.ts");
    expect(g.modules).not.toContain("table/format.ts");
  });
});
