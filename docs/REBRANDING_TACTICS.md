# ProAnalyst Tactics by ProAnalyst Labs

## Identità e confini

| Nome | Ruolo |
| --- | --- |
| ProAnalyst Labs | Brand madre e sito istituzionale indipendente |
| ProAnalyst Tactics | Questa applicazione: analisi tattiche e scenari 3D |
| ProAnalyst Studio | Piattaforma di creazione tattica |
| RIVALENS | Servizio di analisi degli avversari |
| Esordienti Analyst | Applicazione dedicata al calcio giovanile |

Questo intervento riguarda esclusivamente Tactics. Non crea il sito istituzionale e non modifica gli altri prodotti.
`web/src/brand.js` centralizza nome, attribuzione al brand madre, asset e indirizzi pubblici.
I testi dell’interfaccia restano in italiano; `by ProAnalyst Labs` è l’attribuzione richiesta del prodotto.

## Asset originali

Il repository contiene soltanto `web/public/logo-proanalyst.png`, un’immagine con simbolo e scritta Labs già incorporati.
Manca un sorgente separato modificabile del simbolo. L’immagine è conservata integralmente: nessuna ricostruzione,
ridisegno, ritaglio o alterazione della geometria. La scritta **ProAnalyst Tactics** e l’attribuzione
**by ProAnalyst Labs** sono testo HTML accanto all’asset originale. Il favicon usa lo stesso asset originale.
Video, introduzione e PDF restano invariati, incluse le menzioni del brand madre al loro interno.

## Indirizzi e risorse

- Nuovo indirizzo di prodotto: `https://proanalyst-tactics.vercel.app`.
- L’indirizzo precedente `https://proanalyst-labs-mvp.vercel.app/` apre il sito madre. Il percorso `/#trasferisci-preferenze` conserva il recupero dei dati locali.
- Progetto Vercel esistente: `prj_Mlq2vXazedm3goNlECwBKJhHS9x3` (`proanalyst-labs-mvp`).
- I due indirizzi restano assegnati al progetto esistente. L’inoltro della home storica è gestito dal browser.

Il nome tecnico del repository/progetto resta invariato per conservare collegamenti Git, OIDC, store e integrazioni.
Il link storico apre `https://proanalyst-labs.vercel.app/` solo dalla home dell’origine storica. Il browser controlla il frammento prima del cambio di pagina. Il dominio di Tactics continua a servire l’applicazione e il trasferimento usa la sua origine esistente.

## Autenticazione e dati personali

Le API restano relative a `/api/`. Il server verifica `Origin` contro `Host` per ogni scrittura; le richieste
incrociate tra i due alias non sono autorizzate. Il cookie amministratore resta host-only, `HttpOnly`, `Secure`
e `SameSite=Strict`: sul nuovo indirizzo è necessario un nuovo login. Non vengono trasferiti password,
cookie, token CSRF o privilegi. Credenziali e archivi privati restano quelli del progetto esistente.

Le chiavi `proanalyst_history_v11` e `proanalyst_favorites_v11` sono invariate. Il recupero legge la cronologia e i preferiti conservati nel vecchio indirizzo. Sul nuovo indirizzo, **Recupera cronologia e preferiti**
apre una finestra del vecchio indirizzo e importa soltanto questi dati, dopo una richiesta esplicita dell’utente.
La comunicazione controlla entrambe le origini esatte, la finestra mittente e un identificatore casuale della richiesta.
I dati non viaggiano negli URL né vengono inviati a server esterni. Il recupero unisce le informazioni senza
cancellare quelle sull’indirizzo precedente; errori di storage, finestre bloccate o risposte non valide non sono
presentati come successi. L’introduzione conserva il proprio comportamento per sessione.

## Verifiche richieste

- Build e lint; integrità del catalogo e dei 24 asset originali più i contenuti aggiunti dall’amministratore.
- Identità Tactics su login, menu, amministrazione, metadati, desktop e mobile.
- Login amministratore separato sui due alias, cookie protetti e rifiuto HTTP 403 delle richieste incrociate.
- Recupero delle sole preferenze tramite due origini distinte, controllo della finestra e del nonce, fusione e gestione errori.
- API, Genera, libreria, video, introduzione e whitepaper raggiungibili da entrambi gli indirizzi.

## Rilascio verificato — 27 novembre 2026

- Build applicativa: commit `45d5728edcd96f3865d552c35e1493a747a29b35` sulla branch `migration/react-vite-vercel`.
- Preview verificata: `https://proanalyst-labs-g5xj28lld-alejandros-projects-a7058275.vercel.app`.
- Deployment di produzione: `dpl_Ef3fKN3GbvQUcPAw7PzB83514rCv`, progetto esistente `proanalyst-labs-mvp`, stato READY.
- Preparato con `--prod --skip-domain`, verificato con credenziali di produzione e solo successivamente assegnato
  al nuovo indirizzo. Dopo il controllo del nuovo indirizzo, anche quello precedente è stato aggiornato alla stessa build.
  Vercel considerava già corrente il deployment dopo l’assegnazione del primo alias; il secondo alias è stato quindi
  assegnato esplicitamente dopo averne ricontrollato il progetto. Nessuna risorsa è stata eliminata.
- Build, ESLint, 55 test Node e 10 test Playwright superati. La CI GitHub ha verificato anche il confronto esatto
  catalogo Python/JSON e i test backend; il Python locale non era disponibile e non è stata necessaria alcuna installazione.
- Tutti i 24 MP4 originali: riproduzione e seek verificati sulla preview. La produzione conserva 26 scenari pubblicati
  al momento della verifica, inclusi i 24 originali, con gli stessi URL video. Nessuno scenario è stato scritto dai test.
- Login proprietario, cookie host-only protetti, API private, logout e HTTP 403 per tutte le 10 API amministrative
  verificati su entrambi gli indirizzi. Anche le richieste incrociate con una sessione valida sono respinte.
- Recupero delle preferenze verificato tra i due veri domini con un contesto browser isolato: importazione riuscita,
  origine invariata e nessun ruolo trasferito. Le preferenze reali dell’utente non sono state toccate.
- Nessun errore JavaScript nei controlli browser e nessun evento runtime `error`/`fatal` restituito da Vercel nella
  finestra di 30 minuti verificata dopo il rilascio. L’endpoint per elencare i drain ha restituito 404: non è stato
  modificato il monitoraggio né attivato alcun servizio aggiuntivo.

Evidenze: `web/tactics-preview-verification.json`, `web/tactics-video-verification.json`,
`web/tactics-production-verification.json` e `web/tactics-legacy-verification.json`.
Lo script `web/scripts/verify-tactics.js` rende ripetibili i controlli senza modificare il catalogo.
