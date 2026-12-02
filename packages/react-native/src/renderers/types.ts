// The native renderer contract (spec 2026-11-30 §7.5): headless' platform-neutral types with the
// native icon filled in. A renderer's props are `RendererPropsBase`: the web's `RendererProps`
// without `virtualize`.
import {
  createRendererRegistry as createRegistry,
  type RendererDefinitionBase,
  type RendererEntryBase,
  type RendererPropsBase,
} from "@jsudc/react/headless";
import type { NativeIcon } from "../kit/types.js";

/** What `UdcDataView` hands every native renderer. */
export type RendererProps = RendererPropsBase;

/** One renderer in a registry: `component`, `icon` (takes `size` and `color`), `labelKey`, `paging`, `editMode`, `toolbar?`. */
export type RendererEntry = RendererEntryBase<RendererProps, NativeIcon>;

/** One renderer as a subpath exports it: an entry and its `name`. */
export type RendererDefinition = RendererDefinitionBase<RendererProps, NativeIcon>;

/** Renderer name → entry. */
export type RendererRegistry = Readonly<Record<string, RendererEntry>>;

/**
 * Renderer name → its component and tab, from the renderers a host imports:
 * `createRendererRegistry(cardsRenderer, tableRenderer)`. A later definition of a name replaces
 * an earlier one.
 */
export function createRendererRegistry(...renderers: RendererDefinition[]): RendererRegistry {
  return createRegistry<RendererProps, NativeIcon>(...renderers);
}
