# 25 — La chiusura della serie: la promozione, la produzione, le durate su Vercel, via la cartella

> **Stato**: da implementare (scritta il 2026-12-26). È l'ultima spec: quando è unita la cartella `doc/evoluzioni/` non esiste più.
> **Dipende da**: tutte le altre unite (l'ultimo tema della 08c compreso; le sei run di riscontro della 17 fatte).

Da novembre `develop` è avanti di decine di commit su `main` (71 il 2026-12-26: `git log --oneline main..develop | wc -l`), in produzione nessuna analisi è mai partita dall'app nuova (il database è stato svuotato il 2026-10-29, D-98), nessuna durata è mai stata misurata su Vercel (D-123, D-143), e una migrazione che toglie colonne aspetta la promozione (24).

## 1. Il problema oggi

1. **`main` è fermo al 2026-11-20** (`2329e2d`); in produzione gira quel codice. La promozione si fa una volta sola, a fine serie (D-159).
2. **Le migrazioni della serie** (tutte additive tranne la 15, che ricostruisce `User`, e quella della 24, al punto 3) sono andate su Turso una alla volta, ciascuna col suo sì: la colonna «Produzione» della tabella «Serie due» di § 5 dell'indice dice quali; quelle rimaste senza sì sono ancora scritte lì.
3. **Una migrazione distruttiva aspetta**: le quattro `DROP COLUMN` della 24, da applicare dopo la promozione.
4. **Vercel non è mai stato misurato**: `doc/guide/valutazione.md` § 2.9 e `SETUP.md § Vercel Hobby` dicono che ogni durata viene da localhost. Il limite è 300 s per funzione.
5. **I controlli «alla prima analisi in produzione»** sono righe di § 5 dell'indice scritte nei mesi (righe 2…9, 14, 14b, 14c, 18, 19, 20a, 20b, 21, 22): diverse aspettano valori superati (un effort `xhigh`, un contratto 4, un dataset incollato).
6. **Fuori dalla cartella restano dei rimandi a lei** (2026-12-26: `git grep -n "evoluzioni\|00-INDICE" -- . ":!doc/evoluzioni"`): `.claude/commands/deep-value.md`, `CLAUDE.md` (§ Last Updated, § Project Structure, § Next Priorities), `WORKFLOW.md` (tre righe del § 3), `doc/guide/valutazione.md` (un `git log` su un file storico); e dei rimandi a decisioni per numero: `README.md`, `SETUP.md`, `doc/guide/dipendenze.md`, `CLAUDE.md § Not yet present`.
7. **Ciò che è ancora vero vive solo nell'indice**: decisioni dell'owner, contratti, regole della serie.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| Z1 | `develop` è promosso a `main` col sì dell'owner, con `ci:local` verde come ultimo passo prima | la PR unita; il deploy di Vercel riuscito |
| Z2 | Ogni migrazione della serie (tutte additive tranne la 15, che ricostruisce `User`) è su Turso; dopo il deploy i cambi vuoti dei lotti sono riempiti e le quattro colonne morte sono tolte, con dump e conteggi prima e dopo | la tabella di § 4.2, compilata; le riletture dei due passi dopo il deploy |
| Z3 | Un'analisi vera, lanciata dall'app in produzione (ricerca, analisi, lenti), è finita; ogni sua richiesta sta sotto i 300 s nei log di Vercel, e sotto i 240 s salvo dove una leva è dichiarata; se l'esito è «non so valutarla» le lenti e le loro durate si misurano su un secondo titolo, col sì dell'owner, o sono dichiarate non fatte nella pagina (§ 4.3) | la tabella di § 4.3, compilata; `valutazione.md` § 2.9 |
| Z4 | I controlli di produzione rimasti aperti in § 5 dell'indice sono fatti su quell'analisi, sugli attesi di oggi; quelli che il suo esito non permette (§ 4.3) sono fatti su un secondo titolo, col sì dell'owner, o dichiarati non fatti nella pagina | la lista di § 4.3 |
| Z5 | Ciò che dell'indice è ancora vero è nella documentazione del repo; niente rimanda più alla cartella né a un numero di decisione | i due grep di § 4.5: vuoti |
| Z6 | `CLAUDE.md § Not yet present` è vuota (D-224); § Next Priorities non parla più di una serie | il file |
| Z7 | `doc/evoluzioni/` non esiste | `ls doc/evoluzioni` fallisce |

## 3. Decisioni

- **Dell'owner**: D-159 (una promozione sola, a fine serie), D-123 e D-143 (le misure in produzione a fine serie), D-212 (una migrazione su Turso è produzione: un passo a parte, col suo sì), D-224 (l'elenco finisce vuoto), D-98, D-222.
- **Adottate, ribaltabili**: T-215 (la chiusura è una spec sua: durate, promozione, via la cartella).
- **Adottate qui, ribaltabili** (T-281):
  - **L'ordine**: prima la promozione e la produzione, poi il commit di chiusura. Così le durate misurate entrano nello stesso commit che porta via la cartella, e la sessione resta a un commit.
  - **Il commit di chiusura va in `develop` come ogni altro**; arriva a `main` con la prossima promozione ordinaria: «una volta sola» valeva per la serie, e finisce qui. `main` tiene la cartella (solo documenti) fino ad allora.
  - **I controlli di produzione vecchi si riducono a una lista sola**, sugli attesi di oggi, fatta su una sola analisi (una seconda solo se la prima finisce «non so valutarla», col suo sì).
  - **L'analisi di produzione** è su un titolo scelto dall'owner; è la prima lanciata **dall'app** in produzione dopo lo svuotamento, e resta. Ci possono essere analisi scritte dal comando con `--produzione` (D-222): i controlli di § 4.3 si fanno sull'id di quella lanciata dall'app, non sull'ultima riga.
  - **Lo script dei cambi della 21 si lancia dopo il deploy**, anche se era già stato fatto: fino ad allora il codice di `main` può inserire o chiudere un lotto estero senza cambio, e lo script riempie solo i vuoti.
  - **Se la prova della migrazione della 24 sul dump fallisce, o Turso la rifiuta, non si applica**: le quattro colonne restano (il codice nuovo non le legge) e il passo resta scritto fra quelli aperti (§ 4.4).
  - **I log di Vercel li legge l'owner** (`WORKFLOW.md § 3`, i passi suoi) o la sessione col suo sì, se lo strumento è collegato: la spec dice quali righe cercare.

## 4. La soluzione

### 4.1 La promozione

1. `git fetch`; `develop` allineato a `origin/develop`; `npm run ci:local` verde su `develop`.
2. La pagina del collaudo nomina il passo: «promozione `develop` → `main`», con l'elenco dei commit (`git log --oneline origin/main..origin/develop`) e ciò che cambia per chi usa l'app. Col sì dell'owner: la PR `develop` → `main` (unione senza schiacciare: la storia delle spec resta) e il deploy di Vercel che segue.
3. Nessuna analisi dev'essere in corso in produzione in quel momento (ci possono essere analisi scritte dal comando con `--produzione`): lo si conferma con `SELECT COUNT(*) FROM "Analysis" WHERE "runStatus" = 'running'` → 0.
4. Dopo il deploy (non prima: il codice di `main` la legge ancora) l'owner può togliere `DEEPSEEK_API_KEY` dalle variabili di Vercel: dalla 15 nessun codice la legge. La pagina lo nomina come passo suo.

### 4.2 Lo schema in produzione

Prima della promozione, la rilettura (sola `SELECT` e `PRAGMA`, con `@libsql/client` dove manca la CLI): per ogni migrazione della serie (tutte additive tranne la 15, che ricostruisce `User`), la colonna, la tabella o il default c'è?

| Spec | Che cosa | Come si rilegge |
|---|---|---|
| 15 | default di `User.aiModel`, righe sui modelli tolti | `PRAGMA table_info("User")`; `SELECT "aiModel", COUNT(*) FROM "User" GROUP BY 1` |
| 16b | `ResearchRun.partStartedAt`, `baseDatasetId`, `pasteDatasetId`, l'indice | `PRAGMA table_info("ResearchRun")`, `PRAGMA index_list("ResearchRun")` |
| 19a | `EarningsEstimate.lastResultsDate`, `source` | `PRAGMA table_info("EarningsEstimate")` |
| 19b | `Notification`, `User.digestSentOn` | `PRAGMA table_info(...)` |
| 19c | `Analysis.validityJson` | `PRAGMA table_info("Analysis")` |
| 21 | sei colonne su `Position` | `PRAGMA table_info("Position")` |
| 22 | `DividendEvent` | `PRAGMA table_info("DividendEvent")` |
| 23a, 23b, 23c | `InvestorProfile`, `AdvisorPath`, `Strategy`, con ogni colonna che `prisma/schema.prisma` dà loro, compreso `capitalEur` (il capitale destinato alle azioni, D-291) sia su `AdvisorPath` sia su `Strategy` | `PRAGMA table_info(...)`, a confronto con `prisma/schema.prisma` |
| 08b1 | `User.theme`, `colorMode`, `language` | `PRAGMA table_info("User")` |

Una che manca si applica **prima** della promozione, col suo sì (il codice nuovo legge `User` intero: senza le sue colonne l'accesso fallisce). Più d'una vanno in ordine di nome, la 24 esclusa.

**La 15 non è additiva**: ricostruisce `User` con un elenco fisso di colonne, quelle del giorno in cui è scritta. Se manca, si applica prima di ogni altra migrazione mancante che tocca `User` (19b, 08b1), con dump fuori dal repo, conteggi di tutte le tabelle prima e dopo, un solo `migrate()`. Se la 19b o la 08b1 sono già applicate, il suo file non si applica com'è, perché cancellerebbe le loro colonne coi valori, senza un errore: si scrive fuori dal repo (il file in `prisma/migrations` non si tocca) la stessa ricostruzione con **tutte** le colonne di `PRAGMA table_info("User")`, nella `CREATE TABLE` e nell'`INSERT … SELECT`, gli stessi indici e gli stessi `UPDATE` sui modelli; la si prova sul dump ripristinato in un `file:` usa e getta (atteso: stesse colonne, stessi valori tranne `aiModel` sui modelli tolti, stessi conteggi, il default nuovo), poi si applica.

**Dopo la promozione e il deploy**, due passi, ciascuno col suo sì.

1. I cambi dei lotti (21), anche se già fatto. Prima la sessione lancia la `SELECT` qui sotto, dice all'owner quanti lotti toccherà e chiede il sì: lo script non chiede niente, scrive subito. Poi, dalla radice, `npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/backfill-lot-fx.ts --produzione`: riempie solo i cambi vuoti, all'acquisto e, sui lotti chiusi, alla vendita. Poi di nuovo `SELECT COUNT(*) FROM "Position" WHERE "currency" <> 'EUR' AND ("fxRateAtPurchase" IS NULL OR ("closedAt" IS NOT NULL AND "fxRateAtSale" IS NULL))` → 0, o i soli lotti in una valuta che la BCE non pubblica, elencati.
2. La migrazione della 24, da sola. Prima la si prova: il dump di Turso, fuori dal repo, si ripristina in un `file:` usa e getta (ricetta di `AGENTS.md § Prisma 7 + Turso`) e vi si applicano le quattro `DROP COLUMN` in un solo `migrate()`; atteso: le quattro colonne non ci sono più, ogni altra colonna e i conteggi di tutte le tabelle uguali. Nessuna migrazione del repo ha mai usato `DROP COLUMN`: se la prova fallisce la migrazione non si applica (§ 3). Poi, in produzione: i conteggi di tutte le tabelle; `SELECT COUNT(*) FROM "Analysis" WHERE "groundingJson" IS NOT NULL` (atteso 0: se non lo è ci si ferma e lo si dice); le quattro `DROP COLUMN` in un batch; `PRAGMA table_info` di `Analysis`, `WatchlistItem`, `User`; i conteggi di nuovo, uguali.

### 4.3 L'analisi di produzione e le durate

Col sì dell'owner e il costo detto prima (una run intera: 5–7 $ a listino, sulla misura delle run di riscontro della 17), sul titolo che sceglie lui, **dall'app in produzione**: ricerca, conferma del profilo, analisi, le tre lenti; poi una domanda al consulente e, se vuole, il parere «È ancora valida?».

Nei log di Vercel, una riga per richiesta: `[research] …` (le tre parti), `[ai-run] deep-value …` (`update`, `valuation`, `report1`, `report2`), `[ai-run] verify …` (tre lenti per tre fasi), le route del consulente e del parere. Per ciascuna: la durata, e l'esito contro i 300 s (il limite) e i 240 s (la soglia della regola 16). Oltre i 240 s: la leva scritta dalla spec che ha introdotto quella richiesta (è nella guida, `valutazione.md` § 2.9 e § 6), una rimisura, e se resta oltre la sessione lo dice e si ferma lì.

La lista dei controlli su quell'analisi (sostituisce le righe aperte di § 5 dell'indice):

- la riga `Analysis`: `runStatus = 'done'`, `aiModel` e `aiEffort` di oggi, `resultJson` non nullo, `json_extract(resultJson, '$.contract')` = il contratto corrente, almeno tre campioni in `$.run.samples` (cinque attesi; se meno, la pagina lo dice), `$.run.profile` presente, `mosPercent` = `$.marginOfSafety.percent` e fra 15 e 40;
- il dataset: `origin = 'web'`, `researchJson` con chi ha risposto, nessuna fonte non verificata che la pagina non dichiari;
- la libreria PDF nel pacchetto della funzione (16a § 8): nei log la parte dei bilanci ha `reads=` maggiore di 0 e nessun errore di caricamento di `unpdf`; nel dataset almeno una fonte con `verified: true` è un PDF (si apre l'indirizzo per vederlo: può non finire in `.pdf`). Se il titolo non ne ha, il controllo resta **non fatto** e la pagina lo dice;
- la nota web col blocco dei fatti (i cinque, più il cambio quando bilancio e quotazione sono in valute diverse);
- a schermo: il profilo proposto e confermato; la scheda dei controlli; la scheda del margine coi fattori e il badge dell'affidabilità accanto al verdetto; nel report nessun nome interno; la scheda dei dividendi se il titolo ne paga; le lenti con le righe finali; la pagina del titolo; il prossimo passo che avanza; un avviso, se il caso lo fa nascere;
- la campanella, `/settings` e il tema scelto su un secondo dispositivo.

Se l'esito è «non so valutarla» (`$.run.unvaluable` non vuota) è un esito valido: `mosPercent` 0, `fairValue*` nulli, nessun `$.marginOfSafety`, e a schermo la scheda coi motivi al posto dei valori. Il margine, il badge dell'affidabilità, la scheda dei dividendi, le lenti e le loro durate restano non provati: la sessione lo dice e chiede all'owner un secondo titolo, col costo e un sì suo. Senza quel sì restano **non fatti**, e la pagina lo dice.

### 4.4 Dove va ciò che resta vero

| Dall'indice | Dove |
|---|---|
| Le decisioni dell'owner ancora vere, per tema (non per numero) | la guida dell'area: `valutazione.md` (metodo, margine, affidabilità, «non so valutarla», position-blind, modelli), `dataset.md` (ricerca, fonti, controlli, storico), `monitor.md` (avvisi, cron, superata), `portafoglio.md` (valute, dividendi), `advisor.md` (consulente), `shell.md` (temi, impostazioni), `analisi-salvate.md` |
| I contratti (§ 6) | niente: sono nel codice, coi loro nomi; le guide citano i file |
| Le regole della serie ancora utili (§ 7: le due invarianti col «qui vuol dire che»; valute; migrazioni; sotto i 240 s; le prove col comando; nessun campo nuovo senza decisione; il giro e le sue cartelle) | `WORKFLOW.md § 3` (come si lavora) e `AGENTS.md` (le regole del codice), nella forma che hanno lì; `doc/guide/collaudo.md` (le prove) |
| I passi di produzione ancora aperti, se ce ne sono | `CLAUDE.md § Last Updated`, in una riga; il dettaglio in `SETUP.md` |
| `08-audit.md`, `08-ossatura.md` | assorbiti da `DESIGN.md` (08b3): si cancellano con la cartella |

Ogni frase portata in una guida dev'essere vera sul codice di quel giorno: si rilegge sul codice, non si copia dall'indice.

### 4.5 I rimandi e la cartella

- Si riscrivono senza la cartella e senza numeri di decisione: `.claude/commands/deep-value.md`; `CLAUDE.md` (§ Last Updated: che cosa c'è e che cosa viene dopo, senza «serie»; § Project Structure: via la riga `doc/evoluzioni/`; § Next Priorities: «niente in coda», o ciò che l'owner dice; § Not yet present: vuota, con la frase lasciata dalla 24); `WORKFLOW.md § 3` (le tre righe: la promozione ordinaria, senza «a fine serie»; «l'ultima spec porta via la cartella» diventa «una serie di spec vive in una cartella sua sotto `doc/` e l'ultima la porta via»; la riga su `CLAUDE.md` perde i rimandi a T-22 e alla regola 3 dell'indice e porta il modo di contare: caratteri Unicode, CR esclusi, mai `wc -c`, col comando `node -e "console.log([...require('fs').readFileSync('CLAUDE.md','utf8').replace(/\r/g,'')].length)"`); `doc/guide/valutazione.md` (il `git log` sul file storico resta: è un comando vero); `README.md`, `SETUP.md`, `doc/guide/dipendenze.md` (ogni «D-76», «D-78» e simili diventa la cosa che diceva).
- I due grep, da chiudere vuoti: `git grep -n "evoluzioni\|00-INDICE" -- . ":!doc/evoluzioni" | grep -v "git log -- doc/evoluzioni/"` (i comandi `git log` scritti nelle guide come storia restano, e il secondo pezzo li toglie); `git grep -nE "\b(D|T|C)-[0-9]+\b|\bG-[0-9]+\b" -- . ":!doc/evoluzioni" ":!prisma/migrations"`.
- `git rm -r doc/evoluzioni`. Nessuna storia della serie si scrive (regola 6 dell'indice): sta in `git log -- doc/evoluzioni`.

## 5. Vincoli e trappole

- **Ogni passo di produzione ha il suo sì** (`WORKFLOW.md § 1`, D-212): la promozione, ogni migrazione, lo script dei cambi, la run a pagamento (e l'eventuale seconda), i log. Un sì non vale per il passo dopo.
- **L'ordine delle migrazioni in produzione non è quello dei nomi dei file**: la 24 è scritta prima della 08b1 e si applica dopo. È per questo che è fatta di sole `DROP COLUMN` (T-274). La 15 invece ricostruisce `User`: dopo la 19b o la 08b1 il suo file, così com'è, ne cancellerebbe le colonne (§ 4.2). `SETUP.md § Turso`, che applica i file in ordine di nome, vale per un database nuovo.
- **In produzione non c'è la tabella `_prisma_migrations`** (`AGENTS.md § Prisma 7 + Turso`): che cosa è applicato lo dice solo la rilettura di § 4.2.
- **Position-blind**: la run di produzione è un'analisi come le altre; il titolo lo sceglie l'owner e nel repo non entra né il suo nome accanto a un valore né una cifra.
- **Il modello dichiara, il codice verifica**: i controlli di § 4.3 sono letture; se uno non torna è un difetto da dire, non da aggiustare in produzione.
- **Se una durata passa i 300 s** la run si interrompe da sola e si riprende dalla fase: è il caso per cui la corsa a fasi esiste. Va detto nella pagina, con la fase.
- **Le guide hanno un tetto di 400 righe** e `AGENTS.md` di 600 a saldo zero: se portare una regola fa sforare, la sessione lo dice e non taglia (lo scorporo è un lavoro a parte).
- **Niente si cancella prima che sia stato portato**: `git rm` è l'ultimo gesto, dopo i due grep.

## 6. I test

Nessun test nuovo. `npm run ci:local` verde due volte: prima della promozione, e sul commit di chiusura.

## 7. Il collaudo

La pagina che l'owner guarda, in quest'ordine: l'elenco dei commit promossi; la tabella dello schema (§ 4.2) prima e dopo, coi cambi dei lotti riempiti e la prova della migrazione della 24 sul dump; la tabella delle durate su Vercel (§ 4.3), richiesta per richiesta; la lista dei controlli sull'analisi di produzione, con gli screenshot; i diff dei documenti (dove è finita ogni regola); i due grep vuoti; `ls doc/` senza la cartella.

- **Impatto su chi usa l'app**: è il giorno in cui tutto ciò che la serie ha costruito arriva in produzione.
- **Passi dell'elenco chiuso dell'obbligo 4**: tutti quelli di § 5, ciascuno nominato nella pagina col suo comando, il suo ordine e la sua rilettura.

## 8. Messa in esercizio

È questa spec.

## 9. Documentazione

§ 4.4 e § 4.5. `CLAUDE.md § Last Updated`: che cosa è in produzione, da quando, che cosa (se qualcosa) resta aperto.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Qualunque lavoro nuovo sull'app | fuori dalla serie: «almeno per adesso, poi col tempo vedremo» (D-224); una serie nuova nasce con `/pianifica` |
| Portare il commit di chiusura su `main` | la prossima promozione ordinaria, col suo sì |

---

`/implementa doc/evoluzioni/25-chiusura.md` · Opus 5.6 · medium · L · nessun codice, ma produzione vera: una promozione, migrazioni su Turso (una distruttiva), una run a pagamento da leggere nei log, e una cartella intera da portare nei documenti giusti prima di cancellarla.
