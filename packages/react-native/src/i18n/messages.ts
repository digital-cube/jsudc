// The native kit's own words (section `NATIVE`), in the four built-in locales. `UdcProvider`
// layers them under the host's `i18n.messages`, so a host overrides any of them the usual way.
import type { Messages } from "@jsudc/react/i18n";

type Four = { en: string; sr: string; de: string; it: string };

const term = (en: string, sr: string, de: string, it: string): Four => ({ en, sr, de, it });

/** @experimental may change until `@jsudc/react-native` ships. */
export const NATIVE_TERMS = {
  CLOSE: term("Close", "Zatvori", "Schließen", "Chiudi"),
  CANCEL: term("Cancel", "Otkaži", "Abbrechen", "Annulla"),
  OK: term("OK", "U redu", "OK", "OK"),
  SEARCH: term("Search", "Pretraga", "Suchen", "Cerca"),
  CLEAR: term("Clear", "Obriši", "Leeren", "Cancella"),
  NO_MATCHES: term("No matches", "Nema rezultata", "Keine Treffer", "Nessun risultato"),
  LOADING: term("Loading", "Učitavanje", "Wird geladen", "Caricamento"),
  DISMISS: term("Dismiss", "Odbaci", "Ausblenden", "Ignora"),
  NOTIFICATIONS: term("Notifications", "Obaveštenja", "Benachrichtigungen", "Notifiche"),
  DRAG_TO_CLOSE: term(
    "Drag down to close",
    "Prevuci nadole za zatvaranje",
    "Zum Schließen nach unten ziehen",
    "Trascina giù per chiudere",
  ),
  DECREASE: term("Decrease", "Smanji", "Verringern", "Diminuisci"),
  INCREASE: term("Increase", "Povećaj", "Erhöhen", "Aumenta"),
  NO_DATE: term("No date", "Bez datuma", "Kein Datum", "Nessuna data"),
} as const satisfies Record<string, Four>;

export type NativeTerm = keyof typeof NATIVE_TERMS;

/** The section the kit's words live in. */
export const NATIVE_SECTION = "NATIVE";

/** `NATIVE_TERMS` as `UdcI18nProvider messages`. */
export const NATIVE_MESSAGES: Messages = { [NATIVE_SECTION]: NATIVE_TERMS };
