import type { Messages } from "@jsudc/react/i18n";

/**
 * The example's strings, one copy for both clients (the web app and the Expo app import it from
 * `@jsudc/shared/messages`), layered over the library's dictionary through
 * `<UdcI18nProvider messages>`: the shell's own `APP` terms (name, menu,
 * language, theme and timezone pickers), `COLLECTIONS` (the sidebar names),
 * `ABOUT`, `MENU`, and per collection `TBL_<COLLECTION>` (field labels,
 * term = field name upper-cased, and the collection's own strings).
 */
export const EXAMPLE_MESSAGES: Messages = {
  APP: {
    NAME: { en: "jsudc", sr: "jsudc" },
    TAGLINE: { en: "Universal Data Collection", sr: "Univerzalna kolekcija podataka" },
    COLLECTIONS: { en: "Collections", sr: "Kolekcije" },
    LANGUAGE: { en: "Language", sr: "Jezik" },
    THEME_LIGHT: { en: "Switch to light theme", sr: "Svetla tema" },
    THEME_DARK: { en: "Switch to dark theme", sr: "Tamna tema" },
    NAV_MENU: { en: "Application menu", sr: "Meni aplikacije" },
    GROUP_DATABASE: { en: "Database", sr: "Baza" },
    GROUP_FILES: { en: "Files", sr: "Fajlovi" },
    GROUP_INTERNET: { en: "Internet", sr: "Internet" },
    TZ_LABEL: { en: "Time zone", sr: "Vremenska zona" },
    TZ_BROWSER: { en: "Browser · {zone}", sr: "Pregledač · {zone}" },
    TZ_COMMON: { en: "Common", sr: "Česte" },
    TZ_ALL: { en: "All zones", sr: "Sve zone" },
    TZ_SEARCH: { en: "Search zones", sr: "Pretraži zone" },
    TZ_NONE: { en: "No zone matches", sr: "Nijedna zona ne odgovara" },
    NO_COLLECTIONS: { en: "No collections", sr: "Nema kolekcija" },
    BRAND: { en: "Brand", sr: "Brend" },
    BRAND_DEFAULT: { en: "Default", sr: "Podrazumevani" },
    BRAND_ACME: { en: "Acme", sr: "Acme" },
    DEMO_USER: { en: "Demo user", sr: "Demo korisnik" },
    USER_ANA: { en: "Ana", sr: "Ana" },
    USER_MARKO: { en: "Marko", sr: "Marko" },
    USER_JELENA: { en: "Jelena", sr: "Jelena" },
    USER_NONE: { en: "Nobody", sr: "Niko" },
  },
  COLLECTIONS: {
    COMPANIES: { en: "Companies", sr: "Preduzeća" },
    BOARDS: { en: "Boards", sr: "Table" },
    BUCKETS: { en: "Buckets", sr: "Kolone" },
    TICKETS: { en: "Tickets", sr: "Tiketi" },
    TASKS: { en: "Tasks (SQLite)", sr: "Zadaci (SQLite)" },
    TASK_BOARDS: { en: "Task boards (SQLite)", sr: "Table zadataka (SQLite)" },
    TASK_COLUMNS: { en: "Task columns (SQLite)", sr: "Kolone zadataka (SQLite)" },
    APPOINTMENTS: { en: "Appointments", sr: "Termini" },
    WORK_ORDERS: { en: "Work orders", sr: "Radni nalozi" },
    COMMENTS: { en: "Comments", sr: "Komentari" },
    ORG: { en: "Organisation", sr: "Organizacija" },
    FILES: { en: "Files", sr: "Fajlovi" },
    QUAKES: { en: "Earthquakes", sr: "Zemljotresi" },
    FLIGHTS: { en: "Flights", sr: "Letovi" },
    REPOS: { en: "Repositories", sr: "Repozitorijumi" },
    METRICS: { en: "Server metrics", sr: "Metrike servera" },
    FAULTS: { en: "Faults", sr: "Kvarovi" },
    MENU: { en: "Menu", sr: "Meni" },
    MAIL_MESSAGES: { en: "Mail messages", sr: "Poruke" },
    MAIL_FOLDERS: { en: "Mail folders", sr: "Folderi pošte" },
    MAIL_AUDIT: { en: "Mail audit", sr: "Trag izmena pošte" },
  },
  // The /mail screen (src/mail): the host's own panes around the embedded message list.
  MAIL: {
    FOLDERS: { en: "Folders", sr: "Folderi" },
    MESSAGES: { en: "Messages", sr: "Poruke" },
    READING_PANE: { en: "Message", sr: "Poruka" },
    UNREAD: { en: "Unread", sr: "Nepročitano" },
    UNREAD_ONLY: { en: "Unread only", sr: "Samo nepročitane" },
    NONE_OPEN: {
      en: "No message open. Walk the list with j / k or the arrows, open one with Enter or a click.",
      sr: "Nijedna poruka nije otvorena. Kroz listu j / k ili strelicama, otvaranje Enter-om ili klikom.",
    },
    NOT_FOUND: {
      en: "No such message in this mailbox.",
      sr: "U ovom sandučetu nema takve poruke.",
    },
    MARK_READ: { en: "Mark as read", sr: "Označi kao pročitano" },
    MARK_UNREAD: { en: "Mark as unread", sr: "Označi kao nepročitano" },
    AUDIT_TITLE: {
      en: "Audit trail (written by onMutate, in the same transaction)",
      sr: "Trag izmena (upisuje onMutate, u istoj transakciji)",
    },
    AUDIT_EMPTY: { en: "No change yet.", sr: "Još nema izmena." },
    // 0.5.0: the host actions of @jsudc/shared, called with useUdcAction.
    SELECT: { en: "Select", sr: "Izaberi" },
    SIMULATE_INCOMING: { en: "Simulate incoming mail", sr: "Simuliraj dolaznu poštu" },
    DELIVERED: { en: "A new message arrived", sr: "Stigla je nova poruka" },
    MOVE_TO: { en: "Move to…", sr: "Premesti u…" },
    MOVE_FAILED: { en: "The message was not moved", sr: "Poruka nije premeštena" },
    ARCHIVED: { en: "Archived: {count}", sr: "Arhivirano: {count}" },
  },
  // The /about page. README is the repository README's first section in Serbian; the English
  // page renders README.md itself, so its `en` is only what a missing import would show.
  ABOUT: {
    TITLE: { en: "About jsudc", sr: "O aplikaciji jsudc" },
    LEAD: {
      en: "From the repository's README. The sidebar you are using is the menu collection, drawn from a YAML file.",
      sr: "Iz README fajla repozitorijuma. Bočna traka koju koristite je kolekcija menu, nacrtana iz YAML fajla.",
    },
    README: {
      en: "jsudc re-implements the core of UDC in TypeScript.",
      sr: `# jsudc

jsudc ponovo implementira jezgro DigitalCube-ovog **UDC-a (Universal Data Collection)**
u jednoj TypeScript bazi koda: Node.js backend (Fastify + Drizzle), React frontend
(Vite) i Postgres, sa redovima kolekcija uglavnom sačuvanim kao \`jsonb\`. Kolekcija
je opisana dokumentom šeme i konfiguracijom prikaza (\`schema.json\` i \`view.yaml\`,
isti dijalekt kao u dclabs-u). Server je služi kroz jedan generički protokol:
\`describe\`, \`list\` sa filtriranjem, sortiranjem i straničenjem na serveru,
\`mutate\` i izmene šeme koje dodaju kolonu iz korisničkog interfejsa.

Poenta vežbe je **zajednički interfejs**. U današnjem UDC-u protokol je deklarisan
dva puta, jednom u Python-u i jednom u TypeScript-u, i ta dva se razilaze. U jsudc-u
on postoji jednom, u \`@jsudc/core\`-u: envelope-i, filter DSL i evaluator u
memoriji, tipovi šeme i prikaza, validacija redova i svaki payload akcije, kao Zod
šeme sa izvedenim tipovima. I server i pregledač ga uvoze.

Na \`@jsudc/*\` 0.2.0 primer dokazuje i prva dva sloja biblioteke u koja host
može da uđe (plan §4.3), na istom prikazu \`/udc/companies\`. **Podrazumevani kit:**
\`UdcProvider\` bez \`kit\`-a, kompajlirani \`@jsudc/react/styles.css\` (sve klase sa
prefiksom \`udc:\`) pored sopstvenog Tailwind-a ljuske, i renderere registrovane
jedan po jedan iz njihovih podputanja. **Novi stil samo CSS promenljivama:**
prekidač Default / Acme u zaglavlju postavlja \`data-brand="acme"\` na \`<html>\`, a
\`frontend/src/brand.css\` pod njim redefiniše samo promenljive (boje, semantičke
tonove, serije grafikona, radijus, font), pa se ni red koda komponenti ne menja.
Stranica Primeri u meniju objašnjava oba i vodi na svaki.

![/udc/companies sa podrazumevanim kitom](/screenshots/companies-default.png)

![/udc/companies sa brendom Acme](/screenshots/companies-acme.png)`,
    },
  },
  // The /examples page: the two layers of @jsudc/react the app proves, and the mailbox. Inline markdown.
  EXAMPLES: {
    TITLE: { en: "Two ways in", sr: "Dva ulaza" },
    LEAD: {
      en: "The same view of the companies, entered at two layers of @jsudc/react. Neither needs a line of component code.",
      sr: "Isti prikaz preduzeća, na dva sloja biblioteke @jsudc/react. Nijedan ne traži ni red koda komponenti.",
    },
    KIT_TITLE: { en: "1. The default kit", sr: "1. Podrazumevani kit" },
    KIT_BODY: {
      en: "The app mounts `UdcProvider` without a `kit`, so every renderer draws with the default UI kit, the Radix + Tailwind primitives of `@jsudc/react/ui`. It imports the compiled `@jsudc/react/styles.css`, whose utilities are all `udc:`-prefixed, beside its own unprefixed Tailwind, and registers the seven renderers one by one from their subpaths (`src/renderers.ts`). This is what a host gets with no styling work at all.",
      sr: "Aplikacija postavlja `UdcProvider` bez `kit`-a, pa svaki renderer crta podrazumevanim UI kitom, Radix + Tailwind primitivama iz `@jsudc/react/ui`. Uvozi kompajlirani `@jsudc/react/styles.css`, čije su sve klase sa prefiksom `udc:`, pored sopstvenog Tailwind-a bez prefiksa, i registruje sedam renderera jedan po jedan iz njihovih podputanja (`src/renderers.ts`). Ovo host dobija bez ikakvog rada na stilu.",
    },
    KIT_LINK: { en: "Companies, default theme", sr: "Preduzeća, podrazumevana tema" },
    BRAND_TITLE: { en: "2. A restyle by CSS variables", sr: "2. Novi stil samo CSS promenljivama" },
    BRAND_BODY: {
      en: 'The Acme brand is one stylesheet, `src/brand.css`, that redefines the tokens the components paint from (`--background`, `--foreground`, `--primary`, the `--sem-*` tones, the `--chart-*` series, the radius and the font) under `[data-brand="acme"]`, for the light and the dark theme. The switch in the header only sets that attribute on `<html>` and remembers it; no component changes, and a test holds the file to custom-property declarations.',
      sr: 'Brend Acme je jedan stylesheet, `src/brand.css`, koji pod `[data-brand="acme"]` redefiniše tokene iz kojih komponente boje (`--background`, `--foreground`, `--primary`, tonove `--sem-*`, serije `--chart-*`, radijus i font), za svetlu i tamnu temu. Prekidač u zaglavlju samo postavlja taj atribut na `<html>` i pamti ga; nijedna komponenta se ne menja, a test drži fajl na samim deklaracijama promenljivih.',
    },
    BRAND_LINK: { en: "Companies, Acme brand", sr: "Preduzeća, brend Acme" },
    MAIL_TITLE: {
      en: "3. A screen of your own: the mailbox",
      sr: "3. Sopstveni ekran: poštansko sanduče",
    },
    MAIL_BODY: {
      en: '`/mail` is written in the example: a folder list and a reading pane around `<UdcDataView collection="mail_messages">`, embedded with the open folder as its `filter`, `chrome="embedded"`, a button in `toolbarStart`, its URL state under `urlPrefix="list."`, and `onRowActivate` / `activeRowId` driving the pane (j / k and the arrows walk the list). The rows come from two relational tables (`postgres_table`), held by the server to the demo user picked in the header (`context` and `rowScope`); every change of a message writes an audit row in its transaction (`onMutate`).',
      sr: '`/mail` je napisan u primeru: lista foldera i okno za čitanje oko `<UdcDataView collection="mail_messages">`, ugrađenog sa otvorenim folderom kao `filter`, `chrome="embedded"`, dugmetom u `toolbarStart`, URL stanjem pod `urlPrefix="list."`, a `onRowActivate` / `activeRowId` vode okno (j / k i strelice idu kroz listu). Redovi dolaze iz dve relacione tabele (`postgres_table`), a server ih ograničava na demo korisnika izabranog u zaglavlju (`context` i `rowScope`); svaka izmena poruke upisuje red traga u svojoj transakciji (`onMutate`).',
    },
    MAIL_LINK: { en: "Open the mailbox", sr: "Otvori sanduče" },
    LAYOUT_TITLE: {
      en: "4. The toolbar outside the frame",
      sr: "4. Traka sa alatima van okvira",
    },
    LAYOUT_BODY: {
      en: '`/layout/<collection>` mounts the same view with `chrome={{ toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" }}`: the toolbar is a row of its own on the page, the bordered frame under it holds only the header row, the rows and the footer, and the pages / infinite toggle sits in the toolbar after the count. Filter pills and the bulk bar stand between the two.',
      sr: '`/layout/<kolekcija>` postavlja isti prikaz sa `chrome={{ toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" }}`: traka sa alatima je zaseban red na stranici, uokvireni deo ispod nje drži samo red zaglavlja, redove i podnožje, a prekidač stranice / beskonačno stoji u traci posle broja redova. Pilule filtera i traka grupnih akcija stoje između njih.',
    },
    LAYOUT_LINK_TABLE: { en: "Companies, toolbar outside", sr: "Preduzeća, traka van okvira" },
    LAYOUT_LINK_KANBAN: {
      en: "Tickets board, toolbar outside",
      sr: "Tabla tiketa, traka van okvira",
    },
    DENSITY_TITLE: {
      en: "5. A denser toolbar, from CSS tokens",
      sr: "5. Gušća traka sa alatima, iz CSS tokena",
    },
    DENSITY_BODY: {
      en: "`/density/<collection>` is the same view inside a wrapper that sets the toolbar's tokens (`--udc-toolbar-control-height: 1.75rem`, `--udc-toolbar-font-size: 0.75rem`, `--udc-search-bg: transparent`, `--udc-search-shadow: none`, …): 28 px controls, 12 px text, a quiet search box and a muted count. Unset, every token keeps the look of the other pages.",
      sr: "`/density/<kolekcija>` je isti prikaz u omotaču koji postavlja tokene trake sa alatima (`--udc-toolbar-control-height: 1.75rem`, `--udc-toolbar-font-size: 0.75rem`, `--udc-search-bg: transparent`, `--udc-search-shadow: none`, …): kontrole od 28 px, tekst od 12 px, nenametljivo polje pretrage i prigušen broj redova. Bez tokena sve izgleda kao na ostalim stranicama.",
    },
    DENSITY_LINK_TABLE: { en: "Companies, dense toolbar", sr: "Preduzeća, gušća traka" },
    HEADER_TITLE: {
      en: "6. A table header from CSS tokens, sort icons and dividers",
      sr: "6. Zaglavlje tabele iz CSS tokena, ikonice sortiranja i razdelnici",
    },
    HEADER_BODY: {
      en: '`/header/<collection>` is the plain view inside a wrapper that sets the table\'s tokens (`--udc-table-header-height: 2.5rem`, `--udc-table-header-weight: 600`, `--udc-table-cell-px: 1rem`, `--udc-table-sort-color`, …) and passes `sortIndicator="always"` and `columnDividers`: a 40 px header, the ↕ of every sortable column visible at rest, and a short line between the columns, which turns into the resize handle on hover. Unset, the table keeps the look of the other pages.',
      sr: '`/header/<kolekcija>` je običan prikaz u omotaču koji postavlja tokene tabele (`--udc-table-header-height: 2.5rem`, `--udc-table-header-weight: 600`, `--udc-table-cell-px: 1rem`, `--udc-table-sort-color`, …) i prosleđuje `sortIndicator="always"` i `columnDividers`: zaglavlje od 40 px, ↕ svake kolone koja se sortira vidljiv i u mirovanju, i kratka linija između kolona, koja na hover postaje ručica za promenu širine. Bez tokena tabela izgleda kao na ostalim stranicama.',
    },
    HEADER_LINK_COMPANIES: {
      en: "Companies, design header",
      sr: "Preduzeća, zaglavlje po dizajnu",
    },
    HEADER_LINK_BOARDS: { en: "Boards, design header", sr: "Table, zaglavlje po dizajnu" },
    FRAME_TITLE: {
      en: "7. A planner's scroll frame",
      sr: "7. Okvir za skrolovanje planera",
    },
    FRAME_BODY: {
      en: "`/scroll-frame` draws `ScrollFrame` from `@jsudc/react/planner` with static content: a head of three lines (months, weeks, days), three teams as floating panels and 40 people. The head and every panel are on one sideways position whatever scrolls them; drag an empty part of the grid to pan, and drag the chip to an edge to see the edge auto-scroll.",
      sr: "`/scroll-frame` crta `ScrollFrame` iz `@jsudc/react/planner` sa statičnim sadržajem: zaglavlje u tri reda (meseci, nedelje, dani), tri tima kao plutajući paneli i 40 osoba. Zaglavlje i svi paneli su uvek na istom bočnom položaju, šta god da ih pomera; prevucite prazan deo mreže da ga pomerite, a čip do ivice da vidite automatsko skrolovanje.",
    },
    FRAME_LINK: { en: "Open the scroll frame", sr: "Otvori okvir za skrolovanje" },
    PLANNER_TITLE: {
      en: "8. The planner renderer",
      sr: "8. Planer kao prikaz",
    },
    PLANNER_BODY: {
      en: "`/planner` draws the `work_orders` collection with the `planner` renderer and the host's `planner` prop: the technicians' roster as `rows` (Vesna has no work order: her row is the free one), their teams as `groups` that fold, a holiday as `nonWorkingDay`, a click on a day as `onDayOpen`. Drag a bar to another technician or day; switch *Writes* to *host* and the drop goes through `beforeChange`, answered `\"handled\"`. `/planner/dock` puts a panel of the page's under the grid (`planner.dock`): the unassigned work orders as a table, or a second planner, with a handle between the two; that table's rows are dragged onto a technician's day (`usePlannerDraggable`) and bars back onto it (`usePlannerDropTarget`).",
      sr: '`/planner` crta kolekciju `work_orders` prikazom `planner` i svojstvom `planner` domaćina: spisak tehničara kao `rows` (Vesna nema nalog: njen red je slobodan), njihovi timovi kao `groups` koji se skupljaju, praznik kao `nonWorkingDay`, klik na dan kao `onDayOpen`. Prevucite traku do drugog tehničara ili dana; prebacite *Upis* na *domaćin* i spuštanje ide kroz `beforeChange`, uz odgovor `"handled"`. `/planner/dock` stavlja panel stranice ispod mreže (`planner.dock`): nedodeljeni nalozi kao tabela, ili drugi planer, sa ručicom između; redovi te tabele se prevlače na dan tehničara (`usePlannerDraggable`), a trake nazad na nju (`usePlannerDropTarget`).',
    },
    PLANNER_LINK: { en: "Open the planner", sr: "Otvori planer" },
    PLANNER_DOCK_LINK: { en: "Open the planner with a dock", sr: "Otvori planer sa panelom" },
    PLANNER_LINKED_LINK: { en: "Open two linked planners", sr: "Otvori dva povezana planera" },
    UI_KIT_TITLE: {
      en: "9. HoverCard, Command, Calendar, Sheet, Stepper, Progress and FileDropzone",
      sr: "9. HoverCard, Command, Calendar, Sheet, Stepper, Progress i FileDropzone",
    },
    UI_KIT_BODY: {
      en: "`/ui-kit` shows two primitives of `@jsudc/react/ui` a host page uses outside the view: a `HoverCard` on a `tabindex=\"0\"` name (it opens after a rest of the pointer, at once on keyboard focus, and closes 300 ms after the pointer left the name and the card), and `Command`, a search row over a filtered list, on its own with several ticks and in the kit's `Popover` as a combobox, and `Calendar`, the date pickers' month grid inline, in a filter chip's popover under its list of values: a range over one month, Monday first, with a Clear button in its footer. And `Sheet`, a spare part's panel sliding in from the right when its name is clicked (704 px wide, the whole width of a phone), and a filter panel from the left. `Stepper`, the parts import's numbered row (done steps a check and a way back, the current one marked, only its label left in a narrow column, a vertical Diagnostic with a failed step), and `Progress`, a thin bar at 0, 40 and 100 % or indeterminate, filling from the right in a right-to-left box. And `FileDropzone`, the Excel file the import starts from: dragged onto it or picked by a click, `.xlsx` and `.xls` up to 5 MB, the file listed with its size and a remove button, a PDF refused with a message, and the server’s own error in its place.",
      sr: '`/ui-kit` prikazuje dva primitiva iz `@jsudc/react/ui` koje stranica domaćina koristi van prikaza: `HoverCard` na imenu sa `tabindex="0"` (otvara se kad pokazivač zastane, odmah na fokus tastaturom, a zatvara 300 ms pošto pokazivač napusti ime i karticu) i `Command`, red za pretragu nad filtriranom listom, samostalno sa više izbora i u `Popover`-u kao combobox, i `Calendar`, mrežu meseca iz izbornika datuma, u popoveru filter čipa ispod liste vrednosti: opseg na jednom mesecu, ponedeljak prvi, sa dugmetom Clear u podnožju. I `Sheet`, panel rezervnog dela koji uklizava zdesna na klik na njegovo ime (širok 704 px, cele širine na telefonu), i panel filtera sleva. `Stepper`, numerisani red koraka uvoza delova (završeni koraci sa kvačicom i povratkom na njih, tekući označen, u uskoj koloni ostaje samo njegov naziv, vertikalna Dijagnostika sa neuspelim korakom), i `Progress`, tanka traka na 0, 40 i 100 % ili neodređena, koja se puni zdesna u kutiji zdesna nalevo. I `FileDropzone`, Excel datoteka od koje uvoz počinje: prevučena na nju ili izabrana klikom, `.xlsx` i `.xls` do 5 MB, datoteka navedena sa veličinom i dugmetom za uklanjanje, PDF odbijen uz poruku, i greška servera na njenom mestu.',
    },
    UI_KIT_LINK: { en: "Open the UI kit page", sr: "Otvori stranicu UI kompleta" },
  },
  // The application menu (backend/collections/menu/data/menu.yaml): translation_key MENU_<TERM>.
  MENU: {
    HOME: { en: "Home", sr: "Početna" },
    COLLECTIONS: { en: "Collections", sr: "Kolekcije" },
    DATABASE: { en: "Database", sr: "Baza" },
    FILES: { en: "Files", sr: "Fajlovi" },
    INTERNET: { en: "Internet", sr: "Internet" },
    VIEWS: { en: "Views", sr: "Prikazi" },
    VIEW_TICKETS: { en: "Tickets board", sr: "Tabla tiketa" },
    VIEW_APPOINTMENTS: { en: "Appointments calendar", sr: "Kalendar termina" },
    VIEW_WORK_ORDERS: { en: "Work orders planner", sr: "Planer radnih naloga" },
    VIEW_COMPANIES: { en: "Companies map", sr: "Mapa preduzeća" },
    VIEW_ORG: { en: "Organisation tree", sr: "Stablo organizacije" },
    VIEW_METRICS: { en: "Metrics chart", sr: "Grafikon metrika" },
    VIEW_QUAKES: { en: "Earthquakes map", sr: "Mapa zemljotresa" },
    VIEW_FLIGHTS: { en: "Flights map", sr: "Mapa letova" },
    VIEW_MAIL: { en: "Mailbox", sr: "Poštansko sanduče" },
    VIEW_TASKS: { en: "Tasks board (SQLite)", sr: "Tabla zadataka (SQLite)" },
    DOCS: { en: "Docs", sr: "Dokumentacija" },
    EXAMPLES: { en: "Examples", sr: "Primeri" },
    MENU: { en: "Menu", sr: "Meni" },
    ABOUT: { en: "About", sr: "O aplikaciji" },
  },
  // The Expo app (mobile/): its tabs, Settings, the placeholders of later tickets, the device
  // smoke test and the kit gallery.
  MOBILE: {
    TAB_BROWSE: { en: "Browse", sr: "Pregled", de: "Durchsuchen", it: "Sfoglia" },
    TAB_MAIL: { en: "Mail", sr: "Pošta", de: "Mail", it: "Posta" },
    TAB_SETTINGS: { en: "Settings", sr: "Podešavanja", de: "Einstellungen", it: "Impostazioni" },
    LANGUAGE: { en: "Language", sr: "Jezik", de: "Sprache", it: "Lingua" },
    THEME: { en: "Theme", sr: "Tema", de: "Design", it: "Tema" },
    THEME_SYSTEM: { en: "System", sr: "Sistemska", de: "System", it: "Sistema" },
    THEME_LIGHT: { en: "Light", sr: "Svetla", de: "Hell", it: "Chiaro" },
    THEME_DARK: { en: "Dark", sr: "Tamna", de: "Dunkel", it: "Scuro" },
    DEMO_USER: { en: "Demo user", sr: "Demo korisnik", de: "Demo-Benutzer", it: "Utente demo" },
    BACKEND: { en: "Backend", sr: "Bekend", de: "Backend", it: "Backend" },
    BACKEND_URL: {
      en: "Backend URL",
      sr: "Adresa bekenda",
      de: "Backend-URL",
      it: "URL del backend",
    },
    BACKEND_APPLY: { en: "Apply", sr: "Primeni", de: "Übernehmen", it: "Applica" },
    BACKEND_RESET: { en: "Default", sr: "Podrazumevana", de: "Standard", it: "Predefinito" },
    BACKEND_DEFAULT: {
      en: "Default: {url}",
      sr: "Podrazumevano: {url}",
      de: "Standard: {url}",
      it: "Predefinito: {url}",
    },
    DEVICE: { en: "Device", sr: "Uređaj", de: "Gerät", it: "Dispositivo" },
    // The time zone picker (React Native 7/19): the device's zone, the common ones, then all.
    TZ: { en: "Time zone", sr: "Vremenska zona", de: "Zeitzone", it: "Fuso orario" },
    TZ_DEVICE: {
      en: "Device · {zone}",
      sr: "Uređaj · {zone}",
      de: "Gerät · {zone}",
      it: "Dispositivo · {zone}",
    },
    TZ_COMMON: { en: "common", sr: "česte", de: "häufig", it: "comuni" },
    TZ_HINT: {
      en: "Every date and time is shown in this zone.",
      sr: "Svi datumi i vremena prikazuju se u ovoj zoni.",
      de: "Alle Daten und Uhrzeiten werden in dieser Zone angezeigt.",
      it: "Tutte le date e gli orari sono mostrati in questo fuso.",
    },
    SMOKE: {
      en: "Device smoke test",
      sr: "Test uređaja",
      de: "Geräte-Schnelltest",
      it: "Test del dispositivo",
    },
    SMOKE_ALL_PASSED: {
      en: "All {n} checks passed",
      sr: "Svih {n} provera prošlo",
      de: "Alle {n} Prüfungen bestanden",
      it: "Tutti i {n} controlli superati",
    },
    SMOKE_FAILED: {
      en: "{failed} of {n} checks failed",
      sr: "{failed} od {n} provera palo",
      de: "{failed} von {n} Prüfungen fehlgeschlagen",
      it: "{failed} di {n} controlli falliti",
    },
    SMOKE_RUN_AGAIN: {
      en: "Run again",
      sr: "Pokreni ponovo",
      de: "Erneut ausführen",
      it: "Esegui di nuovo",
    },
    CLOCK: { en: "Clock", sr: "Sat", de: "Uhr", it: "Orologio" },
    CLOCK_FROZEN: {
      en: "Clock frozen at",
      sr: "Sat zaustavljen na",
      de: "Uhr angehalten bei",
      it: "Orologio fermo alle",
    },
    CLOCK_REAL: {
      en: "The device's clock",
      sr: "Sat uređaja",
      de: "Die Uhr des Geräts",
      it: "L'orologio del dispositivo",
    },
    GALLERY: { en: "Kit gallery", sr: "Galerija kita", de: "Kit-Galerie", it: "Galleria del kit" },
    GALLERY_HINT: {
      en: "The primitives of @jsudc/react-native",
      sr: "Primitivi paketa @jsudc/react-native",
      de: "Die Bausteine von @jsudc/react-native",
      it: "I componenti di @jsudc/react-native",
    },
    NO_MENU: {
      en: "This server has no menu collection: its collections, by group.",
      sr: "Server nema kolekciju menija: njegove kolekcije, po grupama.",
      de: "Dieser Server hat keine Menü-Sammlung: seine Sammlungen nach Gruppe.",
      it: "Questo server non ha una collezione menu: le sue collezioni, per gruppo.",
    },
    LOAD_FAILED: {
      en: "Could not reach {url}",
      sr: "Nije moguće doći do {url}",
      de: "{url} ist nicht erreichbar",
      it: "Impossibile raggiungere {url}",
    },
    RETRY: { en: "Try again", sr: "Pokušaj ponovo", de: "Erneut versuchen", it: "Riprova" },
    NO_ROUTE: {
      en: "No screen for {url} on the phone",
      sr: "Za {url} nema ekrana na telefonu",
      de: "Kein Bildschirm für {url} auf dem Telefon",
      it: "Nessuna schermata per {url} sul telefono",
    },
    ABOUT_APP: {
      en: "About this app",
      sr: "O aplikaciji",
      de: "Über diese App",
      it: "Informazioni sull'app",
    },
  },
  TBL_MAIL_MESSAGES: {
    __DESCRIPTION: {
      en: "The demo user's messages: a relational table, scoped to its owner by the server",
      sr: "Poruke demo korisnika: relaciona tabela, server je ograničava na vlasnika",
    },
    SEARCH_PLACEHOLDER: {
      en: 'Search: words, "a phrase", -exclude',
      sr: 'Pretraga: reči, "fraza", -isključi',
    },
    // An empty folder (@jsudc/react asks TBL_<COLLECTION> before APP; the next release).
    EMPTY_PLAIN: { en: "No messages here.", sr: "Ovde nema poruka." },
    // The bulk bar's and the row menu's buttons (view.yaml bulk_actions / row_action_defs).
    ACTION_MARK_READ: { en: "Mark read", sr: "Označi pročitano" },
    ACTION_MARK_UNREAD: { en: "Mark unread", sr: "Označi nepročitano" },
    ACTION_ARCHIVE: { en: "Archive", sr: "Arhiviraj" },
    ACTION_DELETE: { en: "Delete", sr: "Obriši" },
    SEEN: { en: "New", sr: "Novo" },
    SENDER_NAME: { en: "From", sr: "Od" },
    SENDER_EMAIL: { en: "Address", sr: "Adresa" },
    SUBJECT: { en: "Subject", sr: "Naslov" },
    PREVIEW: { en: "Preview", sr: "Pregled" },
    BODY: { en: "Text", sr: "Tekst" },
    RECEIVED_AT: { en: "Received", sr: "Primljeno" },
    FOLDER_NAME: { en: "Folder", sr: "Folder" },
    FOLDER_ID: { en: "Folder id", sr: "Id foldera" },
    SIZE_BYTES: { en: "Size", sr: "Veličina" },
  },
  TBL_MAIL_FOLDERS: {
    __DESCRIPTION: {
      en: "The demo user's folders, with their unread and total counts computed from the messages",
      sr: "Folderi demo korisnika, sa brojem nepročitanih i ukupnih poruka izračunatim iz poruka",
    },
    NAME: { en: "Name", sr: "Naziv" },
    ROLE: { en: "Role", sr: "Uloga" },
    POSITION: { en: "Position", sr: "Pozicija" },
    UNREAD_COUNT: { en: "Unread", sr: "Nepročitano" },
    MESSAGE_COUNT: { en: "Messages", sr: "Poruka" },
  },
  TBL_MAIL_AUDIT: {
    __DESCRIPTION: {
      en: "What the messages' onMutate wrote, one row per change, in the change's transaction",
      sr: "Šta je onMutate poruka upisao, red po izmeni, u transakciji izmene",
    },
    AT: { en: "At", sr: "Vreme" },
    OP: { en: "Operation", sr: "Operacija" },
    MESSAGE_ID: { en: "Message", sr: "Poruka" },
    CHANGES: { en: "Changes", sr: "Izmene" },
  },
  TBL_METRICS: {
    __DESCRIPTION: {
      en: "Three servers every 15 minutes for 30 days; the window follows the header's zone",
      sr: "Tri servera na svakih 15 minuta tokom 30 dana; prozor prati zonu iz zaglavlja",
    },
    TS: { en: "Time", sr: "Vreme" },
    HOST: { en: "Host", sr: "Host" },
    CPU: { en: "CPU %", sr: "CPU %" },
    MEM: { en: "Memory %", sr: "Memorija %" },
    LOAD: { en: "Load", sr: "Opterećenje" },
    REQ_PER_S: { en: "Requests/s", sr: "Zahteva/s" },
    ERRORS: { en: "Errors", sr: "Greške" },
  },
  TBL_MENU: {
    __DESCRIPTION: {
      en: "The sidebar, as data: a YAML file flattened into tree rows, its collections branch live",
      sr: "Bočna traka kao podaci: YAML fajl izravnat u redove stabla, grana kolekcija uživo",
    },
    SEARCH_PLACEHOLDER: {
      en: "Search a key, a code or a url",
      sr: "Pretraga po ključu, kodu ili url-u",
    },
    ICON: { en: "Icon", sr: "Ikonica" },
    TRANSLATION_KEY: { en: "Translation key", sr: "Ključ prevoda" },
    CODE: { en: "Code", sr: "Kod" },
    URL: { en: "URL", sr: "URL" },
    ORDER: { en: "Order", sr: "Redosled" },
    DEPTH: { en: "Depth", sr: "Dubina" },
    CHILDREN_COUNT: { en: "Children", sr: "Dece" },
    IS_DYNAMIC: { en: "Dynamic", sr: "Dinamički" },
  },
  TBL_FILES: {
    __DESCRIPTION: {
      en: "A folder on disk, read-only: click a folder to open it",
      sr: "Folder na disku, samo za čitanje: kliknite folder da ga otvorite",
    },
    SEARCH_PLACEHOLDER: { en: "Search this folder", sr: "Pretraga ovog foldera" },
    NAME: { en: "Name", sr: "Naziv" },
    KIND: { en: "Kind", sr: "Vrsta" },
    EXT: { en: "Ext", sr: "Ekst." },
    SIZE: { en: "Size", sr: "Veličina" },
    MTIME: { en: "Modified", sr: "Izmenjeno" },
    PATH: { en: "Path", sr: "Putanja" },
  },
  TBL_FAULTS: {
    __DESCRIPTION: {
      en: "Faults by category: a plant's weekly roll-up as horizontal bars, or as a table",
      sr: "Kvarovi po kategoriji: nedeljni zbir pogona kao vodoravni stubići ili kao tabela",
    },
    SEARCH_PLACEHOLDER: { en: "Search a category", sr: "Pretraga po kategoriji" },
    WEEK: { en: "Week", sr: "Nedelja" },
    SITE: { en: "Site", sr: "Lokacija" },
    CATEGORY: { en: "Category", sr: "Kategorija" },
    FAULTS: { en: "Faults", sr: "Kvarovi" },
    DOWNTIME_H: { en: "Downtime (h)", sr: "Zastoj (h)" },
  },
  TBL_QUAKES: {
    __DESCRIPTION: {
      en: "M4.5+ earthquakes of the last 30 days, live from USGS",
      sr: "Zemljotresi M4,5+ u poslednjih 30 dana, uživo sa USGS-a",
    },
    SEARCH_PLACEHOLDER: { en: "Search place", sr: "Pretraga po mestu" },
    MAG: { en: "Mag", sr: "Jačina" },
    PLACE: { en: "Place", sr: "Mesto" },
    TIME: { en: "Time", sr: "Vreme" },
    DEPTH: { en: "Depth (km)", sr: "Dubina (km)" },
    ALERT: { en: "Alert", sr: "Uzbuna" },
    STATUS: { en: "Status", sr: "Status" },
    TYPE: { en: "Type", sr: "Tip" },
    LAT: { en: "Latitude", sr: "Geografska širina" },
    LNG: { en: "Longitude", sr: "Geografska dužina" },
    URL: { en: "USGS page", sr: "USGS stranica" },
  },
  TBL_FLIGHTS: {
    __DESCRIPTION: {
      en: "Aircraft over Serbia and its neighbours, live from the OpenSky Network; trails grow while the server runs",
      sr: "Avioni iznad Srbije i suseda, uživo sa OpenSky mreže; tragovi rastu dok server radi",
    },
    SEARCH_PLACEHOLDER: {
      en: "Callsign, ICAO24 or country",
      sr: "Pozivni znak, ICAO24 ili zemlja",
    },
    CALLSIGN: { en: "Callsign", sr: "Pozivni znak" },
    ICAO24: { en: "ICAO24", sr: "ICAO24" },
    COUNTRY: { en: "Country", sr: "Zemlja" },
    BARO_ALT: { en: "Altitude", sr: "Visina" },
    GEO_ALT: { en: "GNSS altitude", sr: "GNSS visina" },
    VELOCITY: { en: "Speed", sr: "Brzina" },
    VERT_RATE: { en: "Vertical rate", sr: "Vertikalna brzina" },
    HEADING: { en: "Track", sr: "Kurs" },
    LAT: { en: "Latitude", sr: "Geografska širina" },
    LNG: { en: "Longitude", sr: "Geografska dužina" },
    ON_GROUND: { en: "On ground", sr: "Na zemlji" },
    SQUAWK: { en: "Squawk", sr: "Squawk" },
    TIME_POS: { en: "Position at", sr: "Pozicija u" },
    LAST_SEEN: { en: "Last seen", sr: "Poslednji put viđen" },
    BARO_ALT_HISTORY: { en: "Altitude history", sr: "Istorija visine" },
    LAT_HISTORY: { en: "Latitude history", sr: "Istorija širine" },
    LNG_HISTORY: { en: "Longitude history", sr: "Istorija dužine" },
  },
  TBL_REPOS: {
    __DESCRIPTION: {
      en: "Public repositories of digital-cube, live from the GitHub API",
      sr: "Javni repozitorijumi digital-cube, uživo sa GitHub API-ja",
    },
    SEARCH_PLACEHOLDER: { en: "Search name or description", sr: "Pretraga po imenu ili opisu" },
    NAME: { en: "Name", sr: "Naziv" },
    FULL_NAME: { en: "Full name", sr: "Puno ime" },
    DESCRIPTION: { en: "Description", sr: "Opis" },
    LANGUAGE: { en: "Language", sr: "Jezik" },
    TOPICS: { en: "Topics", sr: "Teme" },
    STARGAZERS_COUNT: { en: "Stars", sr: "Zvezdice" },
    FORKS_COUNT: { en: "Forks", sr: "Forkovi" },
    OPEN_ISSUES_COUNT: { en: "Open issues", sr: "Otvoreni problemi" },
    PUSHED_AT: { en: "Last push", sr: "Poslednji push" },
    ARCHIVED: { en: "Archived", sr: "Arhiviran" },
    HTML_URL: { en: "GitHub page", sr: "GitHub stranica" },
    OWNER_AVATAR: { en: "Avatar", sr: "Avatar" },
  },
  TBL_COMMENTS: {
    __DESCRIPTION: {
      en: "One discussion as a thread: reply under any comment; search highlights and opens the way",
      sr: "Jedna diskusija kao nit: odgovorite ispod bilo kog komentara; pretraga označava i otvara put",
    },
    SEARCH_PLACEHOLDER: {
      en: "Search the text or the author",
      sr: "Pretraga po tekstu ili autoru",
    },
    PARENT_ID: { en: "Reply to", sr: "Odgovor na" },
    ORDER: { en: "Order", sr: "Redosled" },
    DEPTH: { en: "Depth", sr: "Dubina" },
    BODY: { en: "Comment", sr: "Komentar" },
    AUTHOR: { en: "Author", sr: "Autor" },
    AUTHOR_INITIALS: { en: "Initials", sr: "Inicijali" },
    SCORE: { en: "Score", sr: "Ocena" },
    CREATED_AT: { en: "Written", sr: "Napisano" },
  },
  TBL_ORG: {
    __DESCRIPTION: {
      en: "An invented company, one level at a time: rename inline, drag to move",
      sr: "Izmišljena firma, nivo po nivo: preimenujte na mestu, prevucite da premestite",
    },
    SEARCH_PLACEHOLDER: { en: "Search a name or a title", sr: "Pretraga po imenu ili zvanju" },
    PARENT_ID: { en: "Parent", sr: "Nadređeni" },
    ORDER: { en: "Order", sr: "Redosled" },
    DEPTH: { en: "Depth", sr: "Dubina" },
    CHILDREN_COUNT: { en: "Children", sr: "Podređenih" },
    ANCESTOR_IDS: { en: "Ancestors", sr: "Preci" },
    NAME: { en: "Name", sr: "Naziv" },
    KIND: { en: "Kind", sr: "Vrsta" },
    TITLE: { en: "Title", sr: "Zvanje" },
    ICON: { en: "Icon", sr: "Ikona" },
    HEADCOUNT: { en: "Headcount", sr: "Broj ljudi" },
  },
  TBL_APPOINTMENTS: {
    __DESCRIPTION: {
      en: "A clinic's calendar: drag to move, pull the edge to resize; times follow the header's zone",
      sr: "Kalendar ordinacije: prevuci da pomeriš, povuci ivicu da promeniš trajanje; vremena prate zonu iz zaglavlja",
    },
    SEARCH_PLACEHOLDER: { en: "Search title or patient", sr: "Pretraga po naslovu ili pacijentu" },
    TITLE: { en: "Title", sr: "Naslov" },
    DOCTOR: { en: "Doctor", sr: "Lekar" },
    PATIENT: { en: "Patient", sr: "Pacijent" },
    ROOM: { en: "Room", sr: "Soba" },
    START: { en: "Start", sr: "Početak" },
    END: { en: "End", sr: "Kraj" },
    STATUS: { en: "Status", sr: "Status" },
    NOTES: { en: "Notes", sr: "Beleške" },
  },
  TBL_WORK_ORDERS: {
    __DESCRIPTION: {
      en: "Field service work orders by technician: drag a bar to another person or day",
      sr: "Radni nalozi po tehničaru: prevuci traku drugom tehničaru ili na drugi dan",
    },
    SEARCH_PLACEHOLDER: { en: "Search customer or job", sr: "Pretraga po klijentu ili poslu" },
    TITLE: { en: "Job", sr: "Posao" },
    CUSTOMER_NAME: { en: "Customer", sr: "Klijent" },
    SCHEDULED_FOR: { en: "From", sr: "Od" },
    SCHEDULED_TO: { en: "To", sr: "Do" },
    TECHNICIANS: { en: "Technicians", sr: "Tehničari" },
    // The planner's count of a team's rows: this collection's rows are technicians.
    PLANNER_ROWS: {
      en: { one: "{n} technician", other: "{n} technicians" },
      sr: { one: "{n} tehničar", few: "{n} tehničara", other: "{n} tehničara" },
    },
    STATUS: { en: "Status", sr: "Status" },
    NOTES: { en: "Notes", sr: "Beleške" },
  },
  TBL_TICKETS: {
    __DESCRIPTION: {
      en: "Three boards of invented tickets: drag, add, rename",
      sr: "Tri table izmišljenih tiketa: prevuci, dodaj, preimenuj",
    },
    SEARCH_PLACEHOLDER: {
      en: "Search title, text or key",
      sr: "Pretraga po naslovu, tekstu ili ključu",
    },
    BOARD_ID: { en: "Board", sr: "Tabla" },
    BUCKET_ID: { en: "Bucket", sr: "Kolona" },
    ORDER: { en: "Order", sr: "Redosled" },
    KEY: { en: "Key", sr: "Ključ" },
    TITLE: { en: "Title", sr: "Naslov" },
    BODY: { en: "Description", sr: "Opis" },
    PRIORITY: { en: "Priority", sr: "Prioritet" },
    TAGS: { en: "Tags", sr: "Oznake" },
    DUE: { en: "Due", sr: "Rok" },
    ASSIGNEES: { en: "Assignees", sr: "Zaduženi" },
    STARTS_AT: { en: "Starts", sr: "Početak" },
    ENDS_AT: { en: "Ends", sr: "Kraj" },
    // The board's noun for its cards (`lanes.count_label`): "6 tickets", "6 tiketa". A plural
    // message: Serbian has a form for 1, 2–4 and the rest.
    KANBAN_LANE_COUNT_LABEL: {
      en: { one: "{n} ticket", other: "{n} tickets" },
      sr: { one: "{n} tiket", few: "{n} tiketa", other: "{n} tiketa" },
    },
  },
  TBL_BOARDS: {
    __DESCRIPTION: { en: "The boards of the tickets kanban", sr: "Table kanbana sa tiketima" },
    NAME: { en: "Name", sr: "Naziv" },
    KEY: { en: "Key", sr: "Ključ" },
    DESCRIPTION: { en: "Description", sr: "Opis" },
    COLOR: { en: "Colour", sr: "Boja" },
    ORDER: { en: "Order", sr: "Redosled" },
  },
  TBL_BUCKETS: {
    __DESCRIPTION: {
      en: "The columns of every board, one row each",
      sr: "Kolone svih tabli, po jedan red",
    },
    BOARD_ID: { en: "Board", sr: "Tabla" },
    NAME: { en: "Name", sr: "Naziv" },
    COLOR: { en: "Colour", sr: "Boja" },
    ORDER: { en: "Order", sr: "Redosled" },
    IS_DONE: { en: "Done column", sr: "Završna kolona" },
  },
  TBL_COMPANIES: {
    __DESCRIPTION: {
      en: "Synthetic register of Serbian companies",
      sr: "Sintetički registar preduzeća u Srbiji",
    },
    SEARCH_PLACEHOLDER: {
      en: "Search by name, PIB, MB or city",
      sr: "Pretraga po nazivu, PIB-u, MB-u ili gradu",
    },
    SEARCH_LABEL: {
      en: "Search companies",
      sr: "Pretraga preduzeća",
      de: "Unternehmen suchen",
      it: "Cerca aziende",
    },
    PIB: { en: "PIB", sr: "PIB" },
    NAME: { en: "Name", sr: "Naziv" },
    MB: { en: "Reg. no.", sr: "Matični broj" },
    LEGAL_FORM: { en: "Legal form", sr: "Pravna forma" },
    CITY: { en: "City", sr: "Grad" },
    INDUSTRY: { en: "Industry", sr: "Delatnost" },
    EMPLOYEES: { en: "Employees", sr: "Zaposleni" },
    REVENUE_EUR: { en: "Revenue (EUR)", sr: "Prihod (EUR)" },
    LAT: { en: "Latitude", sr: "Geografska širina" },
    LNG: { en: "Longitude", sr: "Geografska dužina" },
    FOUNDED: { en: "Founded", sr: "Osnovano" },
    ACTIVE: { en: "Active", sr: "Aktivno" },
    // The hover bar's buttons (view.yaml row_action_defs).
    ACTION_DEACTIVATE: { en: "Deactivate", sr: "Deaktiviraj" },
    ACTION_ACTIVATE: { en: "Activate", sr: "Aktiviraj" },
  },
};
