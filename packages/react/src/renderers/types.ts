import type { LucideIcon } from "lucide-react";
import type { RendererDefinitionBase, RendererEntryBase, RendererProps } from "./base.js";

// The web's renderer types: the platform-neutral contract of base.ts with the web's props and
// lucide-react's icon type filled in. Not reached from `@jsudc/react/headless`, whose type graph
// stays free of lucide-react.
export * from "./base.js";

/** One renderer of the web's registry: its component, tab icon and label. */
export type RendererEntry = RendererEntryBase<RendererProps, LucideIcon>;

/** One renderer as its subpath exports it (`tableRenderer` from `@jsudc/react/table`). */
export type RendererDefinition = RendererDefinitionBase<RendererProps, LucideIcon>;

/** Renderer name → entry: what `UdcDataView` draws its tabs with. `createRendererRegistry` builds one. */
export type RendererRegistry = Readonly<Record<string, RendererEntry>>;
