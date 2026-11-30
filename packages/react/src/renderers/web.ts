// The registry functions as the root entry exports them: the platform-neutral ones of
// registry.ts and context.ts, typed with the web's `RendererDefinition` / `RendererRegistry`.
// The same functions at runtime; headless exports the generic ones.
import type { ReactNode } from "react";
import * as context from "./context.js";
import * as registry from "./registry.js";
import type { RendererDefinition, RendererEntry, RendererRegistry } from "./types.js";

/**
 * Renderer name → its component and tab, from the renderers a host imports:
 *
 *   createRendererRegistry(tableRenderer, kanbanRenderer)
 *
 * Each renderer is its own subpath (`@jsudc/react/table`, `/kanban`, …), so a
 * page bundles, and a host installs the peers of, only what it registers.
 * `@jsudc/react/all` has `RENDERERS`, the registry of all of them. A later
 * definition of the same name replaces an earlier one.
 */
export const createRendererRegistry: (...renderers: RendererDefinition[]) => RendererRegistry =
  registry.createRendererRegistry;

export const rendererEntry: (
  registry: RendererRegistry,
  name: string,
) => RendererEntry | undefined = registry.rendererEntry;

export interface RendererTab {
  name: string;
  entry: RendererEntry | undefined;
}

/** The tabs of a view: every available renderer, in view order, with its entry when one exists. */
export const rendererTabs: (
  registry: RendererRegistry,
  available: readonly string[],
) => RendererTab[] = registry.rendererTabs;

export interface UdcRenderersProviderProps {
  /** From `createRendererRegistry(...)`, or `RENDERERS` from `@jsudc/react/all`. Keep it stable. */
  renderers: RendererRegistry;
  children: ReactNode;
}

/** Sets the renderers every `UdcDataView` below draws its tabs with. */
export const UdcRenderersProvider: (props: UdcRenderersProviderProps) => ReactNode =
  context.UdcRenderersProvider;

/** The registry in effect: the nearest provider's, else an empty one. */
export const useRendererRegistry: () => RendererRegistry =
  context.useRendererRegistry<RendererEntry>;
