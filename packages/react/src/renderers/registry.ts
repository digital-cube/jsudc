import type {
  RendererDefinitionBase,
  RendererEntryBase,
  RendererNames,
  RendererProps,
} from "./base.js";

// Platform-neutral (React Native ticket 1): generic in the renderer's props and icon, so the
// headless entry carries no web type. The root entry exports the same functions typed with the
// web's `RendererDefinition` / `RendererRegistry` (web.ts).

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
// The icon defaults to `any`: it is opaque here (each platform draws its own), and a registry
// whose icon type cannot be inferred stays assignable to the platform's registry type.
// biome-ignore lint/suspicious/noExplicitAny: see above.
export function createRendererRegistry<P = RendererProps, I = any>(
  ...renderers: RendererDefinitionBase<P, I>[]
): Readonly<Record<string, RendererEntryBase<P, I>>> {
  const registry: Record<string, RendererEntryBase<P, I>> = {};
  for (const { name, ...entry } of renderers) registry[name] = entry;
  return Object.freeze(registry);
}

export function rendererEntry<E>(
  registry: Readonly<Record<string, E>>,
  name: string,
): E | undefined {
  return Object.hasOwn(registry, name) ? registry[name] : undefined;
}

export interface RendererTab<E = RendererEntryBase> {
  name: string;
  entry: E | undefined;
}

/** The tabs of a view: every available renderer, in view order, with its entry when one exists. */
export function rendererTabs<E>(
  registry: Readonly<Record<string, E>>,
  available: readonly string[],
): RendererTab<E>[] {
  return available.map((name) => ({ name, entry: rendererEntry(registry, name) }));
}

/**
 * The tab to draw: the requested one when it is available and registered,
 * else the view's default, else the first available registered one, else
 * `table` (with no renderer registered the data view says so). Only the
 * registry's names count: any platform's registry passes.
 */
export function resolveTab(
  registry: RendererNames,
  requested: string,
  available: readonly string[],
  fallback: string,
): string {
  const usable = (n: string) => available.includes(n) && rendererEntry(registry, n) !== undefined;
  if (usable(requested)) return requested;
  if (usable(fallback)) return fallback;
  return available.find(usable) ?? "table";
}
