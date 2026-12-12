# Stato di ProAnalyst Tactics

Aggiornato il 12 dicembre 2026.

## Navigazione di Tactics · 12 dicembre 2026

Il menu pubblico comprende Analisi tattica, Libreria video e Le mie analisi. Il proprietario vede anche il Pannello amministratore. La sezione Metodologia del club è stata rimossa sia su desktop sia su mobile. Il documento tecnico rimane disponibile.

Il solo dominio `proanalyst-tactics.vercel.app` usa il deployment `dpl_FJMJy9FhpdQcEjxp5huXYFEGyhmF`, verificato in anteprima e sul sito pubblico. Rispetto alla versione online basata su `141b8a3`, cambiano soltanto `App.jsx`, `App.css` e `ui.it.json`. L’indirizzo storico è rimasto invariato. Verificati build, lint, test Node e Chrome, le tre destinazioni su desktop e mobile e il catalogo alla revisione 45 con 0 scenari pubblicati. I test delle analisi usano i backup MP4 locali.

## Prodotto e infrastruttura

- ProAnalyst Tactics v1.1 è un’app per consultare scenari tattici 3D prevalidati in italiano. Comprende selezione per fase e formazioni, varianti e confronto A/B, spiegazioni tattiche, libreria video, cronologia e preferiti, richieste di scenari e feedback.
- L’area amministrativa riservata gestisce il catalogo, le bozze, il caricamento diretto dei video e la pubblicazione. Le Vercel Functions proteggono sessioni, statistiche riservate e scritture. I dati privati usano store distinti fra gli ambienti.
- Il repository GitHub e il progetto Vercel esistente si chiamano `proanalyst-labs-mvp`; il team è `alejandros-projects-a7058275`. Il ramo corrente è `migration/react-vite-vercel`, con build da `web/`. [Indirizzo di prodotto](https://proanalyst-tactics.vercel.app/) · [Indirizzo precedente](https://proanalyst-labs-mvp.vercel.app/)
- La produzione su entrambi gli indirizzi usa la build `45d5728`. Il deployment Preview più recente del ramo corrispondeva al commit `18b13c0`, che registra le evidenze del rilascio. Vedi [note di rilascio](docs/REBRANDING_TACTICS.md).

## Decisioni e contenuti

- L’analisi corrente seleziona voci dal catalogo deterministico. Python rimane lo strumento per aggiornare il catalogo alla fonte. Il servizio attuale gira su Vercel con React, Functions e Vercel Blob. I file legacy FastAPI restano nel repository.
- Vercel Blob pubblico serve i 24 video originali e i contenuti pubblici aggiunti in amministrazione. Al rilascio risultavano 26 scenari pubblicati in produzione. Git conserva manifest, archivio video storico, logo, intro e whitepaper. I documenti operativi privati rimangono negli store Vercel esistenti.
- Cronologia e preferiti risiedono nel browser. Il passaggio tra indirizzi richiede il recupero esplicito delle sole preferenze. La sessione amministrativa è legata al dominio.
- Il rilascio ha verificato build, ESLint, 55 test Node, 10 test Playwright, riproduzione e ricerca temporale dei 24 video originali, accessi, autorizzazioni delle API, preferenze e layout. Le evidenze sono in `web/tactics-*-verification.json`.

## Prossimi passi

1. Ripetere i controlli di [AGENTS.md](AGENTS.md) su un clone pulito e verificare catalogo, risorse e prova demo.
2. Per modifiche amministrative, usare la preview per collaudare autenticazione, revisione concorrente del catalogo, caricamento e pubblicazione su dati di prova. Ripetere sui due domini pubblici i controlli di lettura del [rilascio Tactics](docs/REBRANDING_TACTICS.md).
3. Prima di una futura integrazione del ramo in `main`, rivedere la PR esistente insieme alle impostazioni Git di Vercel. L’eventuale promozione va gestita separatamente dalla sincronizzazione tra computer.
