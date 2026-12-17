# Kvarovi

Primer za M15: nedeljni zbir kvarova po kategoriji u jednom pogonu, 192 reda
(`seed.json`: 12 nedelja od 2026-09-07, dve lokacije, osam kategorija; svaki
red broji kvarove jedne kategorije na jednoj lokaciji u jednoj nedelji, sa
satima zastoja koje su izazvali). Izvor je baza (Postgres jsonb).

- **Grafikon.** „Kvarovi po kategoriji” (`chart_options` u `view.yaml`): redovi
  sabrani po kategoriji (`agg: sum`), nacrtani kao vodoravni stubići
  (`orientation: horizontal`), najveći prvi (`sort: desc`), svaki zbir na kraju
  svog stubića (`value_labels`; unutar kraja stubića kada bi spolja izašao iz
  grafikona). Dugačka kategorija („Pneumatics and compressed air”) se skraćuje
  trotačkom; oznaka u opisu nosi celo ime.
- **Grafikon · Tabela.** `table_toggle: true` crta prekidač iznad grafikona:
  tabela prikazuje iste zbirove, istim redom i u istom formatu.
- **Filter.** Čip *Site* (North plant / South plant) i polje za pretragu
  ponovo crtaju oba prikaza.
