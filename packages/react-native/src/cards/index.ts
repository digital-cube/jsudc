// @jsudc/react-native/cards: the cards renderer (React Native 5/19, spec 2026-11-30 §5.4). No peer
// beyond the root's.
import { LayoutGridIcon } from "lucide-react-native";
import type { RendererDefinition } from "../renderers/types.js";
import { CardsRenderer } from "./CardsRenderer.js";

export { CARDS_ONE_COLUMN_BELOW, CardsRenderer, cardColumns } from "./CardsRenderer.js";

/**
 * `createRendererRegistry(cardsRenderer, …)`: the `cards` tab, paged.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export const cardsRenderer: RendererDefinition = {
  name: "cards",
  component: CardsRenderer,
  icon: LayoutGridIcon,
  labelKey: "TAB_CARDS",
  paging: true,
  editMode: false,
};
