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
  // The data view (React Native 5/19).
  MORE: term("More", "Još", "Mehr", "Altro"),
  RENDERER: term("View", "Prikaz", "Ansicht", "Vista"),
  FILTERS: term("Filters", "Filteri", "Filter", "Filtri"),
  SORT: term("Sort", "Sortiranje", "Sortieren", "Ordina"),
  SORT_TITLE: term("Sort by", "Sortiraj po", "Sortieren nach", "Ordina per"),
  SORT_THEN: term("Then by", "Zatim po", "Dann nach", "Poi per"),
  SORT_HINT: term(
    "Tap a field to sort by it alone; + adds it as the next key.",
    "Dodir na polje sortira samo po njemu; + ga dodaje kao sledeći ključ.",
    "Tippen sortiert nur danach; + fügt es als nächsten Schlüssel hinzu.",
    "Tocca un campo per ordinare solo per esso; + lo aggiunge come chiave successiva.",
  ),
  SORT_CLEAR: term("No sort", "Bez sortiranja", "Keine Sortierung", "Nessun ordinamento"),
  SHOW_RESULTS: term(
    "Show {count} results",
    "Prikaži {count} rezultata",
    "{count} Ergebnisse anzeigen",
    "Mostra {count} risultati",
  ),
  SHOW: term("Show results", "Prikaži rezultate", "Ergebnisse anzeigen", "Mostra risultati"),
  // Live updates and freshness (React Native 7/19).
  FEED_DOWN: term("offline", "van veze", "offline", "offline"),
  FEED_DOWN_HINT: term(
    "The server refused live updates; rows refresh on the timer",
    "Server je odbio ažuriranja uživo; redovi se osvežavaju periodično",
    "Der Server hat Live-Updates abgelehnt; die Zeilen werden periodisch aktualisiert",
    "Il server ha rifiutato gli aggiornamenti live; le righe si aggiornano periodicamente",
  ),
  FRESHNESS: term("Freshness", "Svežina podataka", "Aktualität", "Aggiornamento"),
  // The filter builder (React Native 8/19).
  ADVANCED_FILTER: term("Advanced", "Napredno", "Erweitert", "Avanzato"),
  ADVANCED_FILTER_HINT: term(
    "Groups, negation, the filter as text",
    "Grupe, negacija, filter kao tekst",
    "Gruppen, Verneinung, der Filter als Text",
    "Gruppi, negazione, il filtro come testo",
  ),
  // The record sheet and the row menu (React Native 9/19).
  DONE: term("Done", "Gotovo", "Fertig", "Fatto"),
  DETAILS: term("Details", "Detalji", "Details", "Dettagli"),
  ROW_MENU: term("Row menu", "Meni reda", "Zeilenmenü", "Menu della riga"),
  RECORD: term("Record", "Zapis", "Datensatz", "Record"),
  // Selection and actions (React Native 10/19).
  SELECT: term("Select", "Izaberi", "Auswählen", "Seleziona"),
  SELECT_TO_HERE: term(
    "Select to here",
    "Izaberi do ovde",
    "Bis hier auswählen",
    "Seleziona fin qui",
  ),
  ALL: term("All", "Sve", "Alle", "Tutti"),
  ALL_COUNT: term("All {count}", "Svih {count}", "Alle {count}", "Tutti {count}"),
  SHOW_ACTIONS: term("Show actions", "Prikaži akcije", "Aktionen zeigen", "Mostra azioni"),
  // The kanban (React Native 11/19).
  MOVE_TO: term("Move to…", "Premesti u…", "Verschieben nach…", "Sposta in…"),
  MOVE_COLUMN: term("Column", "Kolona", "Spalte", "Colonna"),
  MOVE_POSITION: term("Position", "Pozicija", "Position", "Posizione"),
  MOVE_TOP: term("Top", "Na vrh", "Ganz oben", "In cima"),
  MOVE_BOTTOM: term("Bottom", "Na dno", "Ganz unten", "In fondo"),
  MOVE_BEFORE: term("Before “{title}”", "Ispred „{title}”", "Vor „{title}“", "Prima di «{title}»"),
  MOVE_HERE: term("Here now", "Trenutno ovde", "Liegt hier", "Si trova qui"),
  MOVE_LEFT: term("Move left", "Pomeri levo", "Nach links", "Sposta a sinistra"),
  MOVE_RIGHT: term("Move right", "Pomeri desno", "Nach rechts", "Sposta a destra"),
  CARD_MENU: term("Card menu", "Meni kartice", "Kartenmenü", "Menu della scheda"),
  KANBAN_PAGE: term(
    "Column {n} of {count}",
    "Kolona {n} od {count}",
    "Spalte {n} von {count}",
    "Colonna {n} di {count}",
  ),
  KANBAN_DRAG_HINT: term(
    "Long-press to drag; the card menu moves it too",
    "Dugo pritisnite za prevlačenje; meni kartice je takođe pomera",
    "Lange drücken zum Ziehen; das Kartenmenü verschiebt sie auch",
    "Tieni premuto per trascinare; anche il menu della scheda la sposta",
  ),
  SAVE: term("Save", "Sačuvaj", "Speichern", "Salva"),
  // The calendar (React Native 12/19).
  CAL_MOVE: term("Move…", "Pomeri…", "Verschieben…", "Sposta…"),
  CAL_MOVE_TITLE: term("Move event", "Pomeri događaj", "Termin verschieben", "Sposta evento"),
  CAL_MOVE_SAVE: term("Move", "Pomeri", "Verschieben", "Sposta"),
  CAL_DATE: term("Date", "Datum", "Datum", "Data"),
  CAL_STARTS: term("Starts", "Počinje", "Beginnt", "Inizia"),
  CAL_ENDS: term("Ends", "Završava se", "Endet", "Finisce"),
  CAL_PREV_DAY: term("Previous day", "Prethodni dan", "Vorheriger Tag", "Giorno precedente"),
  CAL_NEXT_DAY: term("Next day", "Sledeći dan", "Nächster Tag", "Giorno successivo"),
  CAL_EARLIER: term("{n} min earlier", "{n} min ranije", "{n} Min. früher", "{n} min prima"),
  CAL_LATER: term("{n} min later", "{n} min kasnije", "{n} Min. später", "{n} min dopo"),
  CAL_NEW: term("New event", "Novi događaj", "Neuer Termin", "Nuovo evento"),
  CAL_TITLE: term("Title", "Naslov", "Titel", "Titolo"),
  CAL_ADD: term("Add", "Dodaj", "Hinzufügen", "Aggiungi"),
  CAL_NO_EVENTS: term("No events", "Nema događaja", "Keine Termine", "Nessun evento"),
  CAL_ZONE: term("Time zone", "Vremenska zona", "Zeitzone", "Fuso orario"),
  CAL_ZONE_DEVICE: term(
    "Device ({zone})",
    "Uređaj ({zone})",
    "Gerät ({zone})",
    "Dispositivo ({zone})",
  ),
  CAL_SUMMARY: term(
    "{count} events in {colours} colours",
    "{count} događaja u {colours} boja",
    "{count} Termine in {colours} Farben",
    "{count} eventi in {colours} colori",
  ),
  CAL_DRAG_HINT: term(
    "Long-press to move; drag a handle to resize",
    "Dugo pritisnite za pomeranje; povucite ručicu za promenu trajanja",
    "Lange drücken zum Verschieben; einen Griff ziehen für die Dauer",
    "Tieni premuto per spostare; trascina una maniglia per la durata",
  ),
  CAL_RESIZE_START: term("Change start", "Promeni početak", "Beginn ändern", "Cambia inizio"),
  CAL_RESIZE_END: term("Change end", "Promeni kraj", "Ende ändern", "Cambia fine"),
  TREE_SUMMARY: term(
    "{shown} nodes shown, {open} open, {matches} matches",
    "{shown} prikazanih čvorova, {open} otvorenih, {matches} pogodaka",
    "{shown} Knoten sichtbar, {open} offen, {matches} Treffer",
    "{shown} nodi visibili, {open} aperti, {matches} corrispondenze",
  ),
  TREE_NODE_MENU: term("Node menu", "Meni čvora", "Knotenmenü", "Menu del nodo"),
  TREE_SEND: term("Send", "Pošalji", "Senden", "Invia"),
  TREE_MOVE_UNDER: term(
    "Move “{title}” under…",
    "Premesti „{title}” pod…",
    "„{title}“ verschieben unter…",
    "Sposta «{title}» sotto…",
  ),
  TREE_MOVE_REFUSED: term(
    "Not into itself",
    "Ne u samog sebe",
    "Nicht in sich selbst",
    "Non dentro se stesso",
  ),
  TREE_DRAG_HINT: term(
    "Long-press to move it, or open its menu",
    "Dugo pritisnite za pomeranje ili meni",
    "Lange drücken zum Verschieben oder für das Menü",
    "Tieni premuto per spostarlo o per il menu",
  ),
  // The map renderer (React Native 14/19): its layers are outside the accessibility tree, so the
  // root says what is drawn (spec §7.8).
  MAP_SUMMARY: term(
    "{shown} markers, {planes} aeroplanes ({turned} turned), {trails} trails",
    "{shown} markera, {planes} aviona ({turned} okrenutih), {trails} putanja",
    "{shown} Markierungen, {planes} Flugzeuge ({turned} gedreht), {trails} Spuren",
    "{shown} indicatori, {planes} aerei ({turned} ruotati), {trails} tracce",
  ),
  MAP_SUMMARY_SIZES: term(
    "sizes {min} to {max}",
    "veličine od {min} do {max}",
    "Größen {min} bis {max}",
    "dimensioni da {min} a {max}",
  ),
  MAP_SUMMARY_VIEW: term(
    "zoom {zoom}, region {region}",
    "uvećanje {zoom}, region {region}",
    "Zoom {zoom}, Region {region}",
    "zoom {zoom}, regione {region}",
  ),
  MAP_SUMMARY_SELECTED: term(
    "selected {id}, trail of {points}",
    "izabran {id}, putanja od {points}",
    "ausgewählt {id}, Spur aus {points}",
    "selezionato {id}, traccia di {points}",
  ),
  MAP_SUMMARY_NONE: term(
    "nothing selected",
    "ništa nije izabrano",
    "nichts ausgewählt",
    "nessuna selezione",
  ),
  MAP_CARD: term(
    "Marker details",
    "Detalji markera",
    "Details der Markierung",
    "Dettagli del indicatore",
  ),
  // The chart renderer (React Native 15/19): its marks are outside the accessibility tree, so the
  // root says what is drawn (spec §7.8).
  CHART_SUMMARY: term(
    "{type} chart, {points} points",
    "grafikon {type}, {points} tačaka",
    "{type}-Diagramm, {points} Punkte",
    "grafico {type}, {points} punti",
  ),
  CHART_SUMMARY_SERIES: term(
    "{name} on the {side} axis: {points} points, last {last}",
    "{name} na {side} osi: {points} tačaka, poslednja {last}",
    "{name} auf der {side} Achse: {points} Punkte, zuletzt {last}",
    "{name} sull'asse {side}: {points} punti, ultimo {last}",
  ),
  CHART_SUMMARY_HIDDEN: term(
    "{name} on the {side} axis: hidden",
    "{name} na {side} osi: skrivena",
    "{name} auf der {side} Achse: ausgeblendet",
    "{name} sull'asse {side}: nascosta",
  ),
  CHART_SUMMARY_TICKS: term("x axis {ticks}", "x osa {ticks}", "x-Achse {ticks}", "asse x {ticks}"),
  CHART_SUMMARY_AXIS: term(
    "{side} axis {from} to {to}",
    "osa na {side} strani od {from} do {to}",
    "{side} Achse {from} bis {to}",
    "asse {side} da {from} a {to}",
  ),
  CHART_SUMMARY_PIE: term(
    "pie, {slices} slices",
    "pita, {slices} isečaka",
    "Kreis, {slices} Segmente",
    "torta, {slices} fette",
  ),
  CHART_LEFT: term("left", "levoj", "linken", "sinistro"),
  CHART_RIGHT: term("right", "desnoj", "rechten", "destro"),
  CHART_PLOT: term(
    "Chart: press and drag to read the values",
    "Grafikon: pritisnite i prevucite za vrednosti",
    "Diagramm: drücken und ziehen, um die Werte zu lesen",
    "Grafico: tieni premuto e trascina per leggere i valori",
  ),
  CHART_READOUT_CLOSE: term(
    "Hide the values",
    "Sakrij vrednosti",
    "Werte ausblenden",
    "Nascondi i valori",
  ),
  CHART_WINDOW_RANGE: term(
    "From {from} to {to}",
    "Od {from} do {to}",
    "Von {from} bis {to}",
    "Da {from} a {to}",
  ),
  // The schema editor (React Native 17/19): the Fields screen. The form, the delete confirmation
  // and the toasts say the web's words (section APP).
  FIELDS: term("Fields", "Polja", "Felder", "Campi"),
  FIELDS_TITLE: term("Fields · {title}", "Polja · {title}", "Felder · {title}", "Campi · {title}"),
  FIELDS_ADD: term("Add", "Dodaj", "Hinzufügen", "Aggiungi"),
  FIELDS_REVISION: term(
    "Schema version {version} · changes apply to everyone",
    "Verzija šeme {version} · izmene važe za sve",
    "Schemaversion {version} · Änderungen gelten für alle",
    "Versione dello schema {version} · le modifiche valgono per tutti",
  ),
  FIELDS_DELETED_NOTE: term(
    "Deleted fields keep their data; they are listed here until the app restarts.",
    "Obrisana polja čuvaju podatke; ovde su navedena do ponovnog pokretanja aplikacije.",
    "Gelöschte Felder behalten ihre Daten; sie stehen hier bis zum Neustart der App.",
    "I campi eliminati conservano i dati; sono elencati qui fino al riavvio dell'app.",
  ),
  FIELD_REQUIRED: term("required", "obavezno", "Pflicht", "obbligatorio"),
  FIELD_INDEXED: term("indexed", "indeksirano", "indiziert", "indicizzato"),
  FIELD_PINNED: term("pinned", "zakačeno", "fixiert", "bloccato"),
  FIELD_SYSTEM: term("system", "sistemsko", "System", "sistema"),
  FIELD_DELETED: term("deleted", "obrisano", "gelöscht", "eliminato"),
  FIELD_NEW: term("new", "novo", "neu", "nuovo"),
  FIELD_VALUE_ADD: term("Add value", "Dodaj vrednost", "Wert hinzufügen", "Aggiungi valore"),
  FIELD_VALUE_REMOVE: term(
    "Remove {value}",
    "Ukloni {value}",
    "{value} entfernen",
    "Rimuovi {value}",
  ),
} as const satisfies Record<string, Four>;

export type NativeTerm = keyof typeof NATIVE_TERMS;

/** The section the kit's words live in. */
export const NATIVE_SECTION = "NATIVE";

/** `NATIVE_TERMS` as `UdcI18nProvider messages`. */
export const NATIVE_MESSAGES: Messages = { [NATIVE_SECTION]: NATIVE_TERMS };
