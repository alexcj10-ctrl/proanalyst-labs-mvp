# ProAnalyst Tactics

Leggi [STATO_PROGETTO.md](STATO_PROGETTO.md) prima di intervenire. Il nome tecnico del repository e del progetto Vercel è `proanalyst-labs-mvp`. Il ramo attivo è `migration/react-vite-vercel`. Il sito istituzionale di ProAnalyst Labs ha un repository separato.

## Architettura

- L’app corrente è React e Vite in `web/`. Il progetto Vercel esistente usa `web` come directory radice. `web/api/[action].js` e `web/server/` gestiscono le API sullo stesso dominio, l’autenticazione e la persistenza su Blob.
- `backend/sequences.py` è la fonte del catalogo deterministico. Usa `scripts/export_catalog.py` per rigenerare `web/src/data/catalog.json`. Mantieni gli identificativi di scenari e varianti per la continuità delle preferenze e del catalogo.
- `web/src/data/media.json` associa gli scenari ai video originali su Vercel Blob. Il catalogo pubblicato dall’amministratore è persistito sullo store privato. `web/public/` contiene logo, introduzione e whitepaper.
- `web/src/brand.js` centralizza identità e indirizzi. `web/src/preferences-transfer.js` gestisce il recupero esplicito di cronologia e preferiti tra gli alias. Conserva l’isolamento di sessioni e privilegi per origine.
- `backend/`, `render.yaml` e le istruzioni storiche documentano l’implementazione FastAPI precedente. Per l’infrastruttura corrente consulta [la migrazione a Vercel](docs/MIGRATION_REACT_VERCEL.md), [l’area amministrativa](docs/AMMINISTRAZIONE.md) e [il rilascio Tactics](docs/REBRANDING_TACTICS.md).

## Sviluppo e verifiche

Usa Node.js 24, npm e, per i test browser, Google Chrome. Python 3.10 o superiore serve per il catalogo e per i test del backend storico.

```sh
cd web
npm ci
npm run dev
npm run lint
npm test
npm run build
npm run test:e2e
```

Dalla radice, verifica il catalogo con `python scripts/export_catalog.py --check` e `python -m unittest backend.test_catalog -v`. Per le API locali usa `vercel dev` dalla cartella `web` con il suo progetto esistente e l’ambiente Development.

## Dati e sincronizzazione

- Conserva store privati e credenziali distinti fra gli ambienti. Usa i collegamenti OIDC esistenti e mantieni riservati file di accesso, hash delle password applicative, token ed env locali. Il repository GitHub è pubblico.
- Tratta i video nello store pubblico come contenuti pubblici anche quando l’URL circola fuori dall’applicazione. Carica su quello store solo contenuti destinati al pubblico. Esegui le prove di scrittura in un ambiente isolato.
- Prima di cambiare computer, pubblica un commit verificato sul suo ramo di lavoro. Sull’altro computer controlla lo stato, esegui `git fetch origin`, poi integra solo con `git pull --ff-only` quando l’albero è pulito e l’upstream è corretto. In caso di divergenza, confronta entrambi i rami e preserva i commit locali e remoti.
