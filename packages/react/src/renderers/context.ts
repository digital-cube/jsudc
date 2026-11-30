import { createContext, createElement, type ReactNode, useContext } from "react";
import type { RendererEntryBase, RendererNames } from "./base.js";

const EMPTY: RendererNames = Object.freeze({});

// No default renderers: the main entry imports none of them, so a page bundles only the ones
// its host registers. Platform-neutral: the root entry exports these typed with the web's
// `RendererRegistry` (web.ts).
const RenderersContext = createContext<RendererNames>(EMPTY);

export interface UdcRenderersProviderProps<R extends RendererNames = RendererNames> {
  /** From `createRendererRegistry(...)`, or `RENDERERS` from `@jsudc/react/all`. Keep it stable. */
  renderers: R;
  children: ReactNode;
}

/** Sets the renderers every `UdcDataView` below draws its tabs with. */
export function UdcRenderersProvider({ renderers, children }: UdcRenderersProviderProps) {
  return createElement(RenderersContext.Provider, { value: renderers }, children);
}

/**
 * The registry in effect: the nearest provider's, else an empty one. `E` is the entry type the
 * platform's provider holds (the web's `RendererEntry` from the root entry).
 */
export function useRendererRegistry<E = RendererEntryBase>(): Readonly<Record<string, E>> {
  return useContext(RenderersContext) as Readonly<Record<string, E>>;
}
