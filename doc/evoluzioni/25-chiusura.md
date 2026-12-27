# 25 — La chiusura della serie: la promozione, la produzione, le durate su Vercel, via la cartella

> **Stato**: da implementare (scritta il 2026-12-26). È l'ultima spec: quando è unita la cartella `doc/evoluzioni/` non esiste più. Riletta il 2026-12-26: 19 rilievi, 2 decisioni.
> **Dipende da**: tutte le altre unite (l'ultimo tema della 08c compreso; le sei run di riscontro della 17 fatte).

Da novembre `develop` è avanti di decine di commit su `main` (71 il 2026-12-26: `git log --oneline main..develop | wc -l`), in produzione nessuna analisi è mai partita dall'app nuova (il database è stato svuotato il 2026-10-29, D-98), nessuna durata è mai stata misurata su Vercel (D-123, D-143), e una migrazione che toglie colonne aspetta la promozione (24).

## 1. Il problema oggi

1. **`main` è fermo al 2026-11-20** (`2329e2d`); in produzione gira quel codice. La promozione si fa una volta sola, a fine serie (D-159); una seconda c'è solo se una leva scatta (D-315).
2. **Le migrazioni della serie** (tutte additive tranne la 15, che ricostruisce `User`, e quella della 24, al punto 3) sono andate su Turso una alla volta, ciascuna col suo sì: la colonna «Produzione» della tabella «Serie due» di § 5 dell'indice dice quali; quelle rimaste senza sì sono ancora scritte lì.
3. **Una migrazione distruttiva aspetta**: le quattro `DROP COLUMN` della 24, da applicare dopo la promozione.
4. **Vercel non è mai stato misurato**: `doc/guide/valutazione.md` § 2.9, `SETUP.md § Vercel Hobby`, `README.md` (§ Vercel Hobby Plan) e `CLAUDE.md § Known Issues` dicono che ogni durata viene da localhost. Il limite è 300 s per funzione.
5. **I controlli «alla prima analisi in produzione»** sono righe di § 5 dell'indice scritte nei mesi (righe 2…9, 14, 14b, 14c, 18, 19, 20a, 20b, 21, 22): diverse aspettano valori superati (un effort `xhigh`, un contratto 4, un dataset incollato).
6. **Fuori dalla cartella restano dei rimandi a lei** (2026-12-26: `git grep -n "evoluzioni\|00-INDICE" -- . ":!doc/evoluzioni"`): `.claude/commands/deep-value.md`, `CLAUDE.md` (§ Last Updated, § Project Structure, § Next Priorities), `WORKFLOW.md` (tre righe del § 3), `doc/guide/valutazione.md` (un `git log` su un file storico); dei rimandi a decisioni per numero: `README.md`, `SETUP.md`, `doc/guide/dipendenze.md`, `CLAUDE.md § Last Updated`, `WORKFLOW.md § 3`; e dei rimandi a parole, che nessuna ricerca della cartella trova: `WORKFLOW.md § 2` («stays in the series index»), `doc/guide/dipendenze.md` («della 05c», «della 01»), `CLAUDE.md`, `SETUP.md` e `doc/guide/valutazione.md` § 2.9 («at the end of the series»).
7. **Ciò che è ancora vero vive solo nell'indice**: decisioni dell'owner, contratti, regole della serie.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| Z1 | `develop` è promosso a `main` col sì dell'owner, con `ci:local` verde come ultimo passo prima | la PR unita; il deploy di Vercel riuscito; le pagine di § 4.2 rispondono senza errori |
| Z2 | Ogni migrazione della serie (tutte additive tranne la 15, che ricostruisce `User`) è su Turso; dopo il deploy i cambi vuoti dei lotti sono riempiti (gli esiti ammessi: § 4.2, passo 1); dopo l'analisi di § 4.3 le quattro colonne morte sono tolte, con dump e conteggi prima e dopo; oppure, se la prova sul dump fallisce, Turso la rifiuta o `groundingJson` non è vuota, restano, e il passo è scritto fra quelli aperti (§ 4.4) col motivo, le quattro istruzioni e la rilettura | la tabella di § 4.2, compilata; le riletture dei due passi dopo il deploy |
| Z3 | Un'analisi vera, lanciata dall'app in produzione (ricerca, analisi, lenti), è finita; ogni sua richiesta sta sotto i 240 s nei log di Vercel, letti subito dopo ogni passo. Una che li passa ha la sua leva scattata, promossa e rimisurata una volta, ciascun passo col sì dell'owner (D-315), o è dichiarata oltre i 240 s in `CLAUDE.md § Known Issues` perché una leva non c'è (le due metà del report, D-152) o perché l'owner ha detto di no; se resta oltre dopo la rimisura, se li passa una fase misurata lì per la prima volta, se la sua leva era già scattata in una spec precedente e non ne resta un'altra (§ 4.3), o se una metà del report arriva ai 300 s, la sessione si ferma e il criterio resta aperto fino alla risposta dell'owner. Se l'esito è «non so valutarla» le lenti e le loro durate si misurano su un secondo titolo, col sì dell'owner, o sono dichiarate non fatte nella pagina (§ 4.3); le richieste non lanciate in produzione sono elencate come non misurate su Vercel | la tabella delle durate di § 4.3, compilata, con la prima misura e la rimisura; se una leva è scattata, il suo commit in `develop` e la seconda promozione unita; `valutazione.md` § 2.9; le frasi di `SETUP.md`, `README.md` e `CLAUDE.md § Known Issues` (§ 9) |
| Z4 | I controlli di produzione rimasti aperti in § 5 dell'indice sono fatti su quell'analisi, sugli attesi di oggi; quelli che il suo esito non permette (§ 4.3) sono fatti su un secondo titolo, col sì dell'owner, o dichiarati non fatti nella pagina; quello sui due cron, se la sessione chiude prima del loro primo giro, è scritto fra i passi aperti (§ 4.4) | la lista di § 4.3 |
| Z5 | Ciò che dell'indice è ancora vero è nella documentazione del repo; niente rimanda più alla cartella né a un numero di decisione | § 4.5: i due grep vuoti, il terzo letto riga per riga |
| Z6 | `CLAUDE.md § Not yet present` è vuota (D-224); § Next Priorities non parla più di una serie | il file |
| Z7 | `doc/evoluzioni/` e `.impeccable/mocks/` non esistono; i fogli `.impeccable/themes/` ci sono ancora | `ls doc/evoluzioni` e `ls .impeccable/mocks` falliscono; `ls .impeccable/themes` li elenca |
| Z8 | Se la prova della 16a su `sec.gov` ha risposto 403 e l'owner ha scelto un indirizzo di contatto, `DOCUMENT_CONTACT_EMAIL` è fra le variabili di produzione di Vercel prima della promozione; in ogni altro caso su Vercel non si aggiunge niente e l'app manda l'intestazione generica (D-302) | lo stato di `sec.gov` scritto in `doc/guide/dataset.md` § 5.3, riportato nella pagina; la conferma dell'owner che la variabile c'è, senza il valore |

## 3. Decisioni

- **Dell'owner**: D-159 (una promozione sola, a fine serie), D-123 e D-143 (le misure in produzione a fine serie), D-212 (una migrazione su Turso è produzione: un passo a parte, col suo sì), D-224 (l'elenco finisce vuoto), D-98, D-222. Del 2026-12-26:
  - **D-302**: verso SEC EDGAR l'app prova prima senza contatto; solo se `sec.gov` risponde 403 entra un'email di contatto in una variabile d'ambiente facoltativa (`DOCUMENT_CONTACT_EMAIL`), aggiunta allo User-Agent per i soli host `sec.gov` e sottodomini. Nessun indirizzo nel repo né verso altri siti; senza la variabile l'intestazione è quella generica. L'indirizzo lo sceglie l'owner. Il codice è della 16a; qui c'è il solo passo su Vercel (§ 4.1).
  - **D-315**: se una richiesta misurata su Vercel passa i 240 s la leva scatta subito. La leva è una costante del codice: un commit suo (ramo `fix/`, test, golden se la costante entra in un prompt, `ci:local`), unito in `develop`, una seconda promozione a `main` e una rimisura a pagamento, ciascuna col sì dell'owner; se dopo la rimisura resta oltre, la sessione lo dice e si ferma. Le due metà del report non hanno leva (D-152): oltre i 240 s si scrive e si dice all'owner; a 300 s la fase è tagliata e ci si ferma. È l'unica eccezione alla promozione sola di D-159.
- **Adottate, ribaltabili**: T-215 (la chiusura è una spec sua: durate, promozione, via la cartella).
- **Adottate qui, ribaltabili** (T-281):
  - **L'ordine**: prima la promozione e la produzione, poi il commit di chiusura. Così le durate misurate entrano nello stesso commit che porta via la cartella. I commit della sessione sono quello di chiusura, di soli documenti, e, se una leva scatta, quello della leva, che viene prima (D-315). In produzione la migrazione della 24 e la rimozione di `DEEPSEEK_API_KEY` vengono per ultime, dopo l'analisi e, se una leva è scattata, dopo la rimisura (2026-12-26): fino ad allora si può rimettere in servizio il deploy di prima della promozione, e il codice nuovo regge sul database che ha ancora le quattro colonne.
  - **Le leve si fanno scattare insieme** (2026-12-26): prima si misurano tutte le richieste, poi un commit solo con le costanti di quelle oltre i 240 s, una seconda promozione sola e una rimisura delle sole richieste corrette. Una terza promozione non si fa: una fase misurata per la prima volta nella rimisura che passa i 240 s ferma la sessione (§ 4.3).
  - **La leva della valutazione è `VALUATION_DEADLINE_MS` da 200 a 160 s** (2026-12-26), lo stesso valore d'arrivo della 15 § 3; se la leva è già scattata nella 15 o nella 17, qui non ce n'è un'altra. I campioni che non arrivano in tempo si perdono, e sotto i tre validi la fase fallisce, come oggi.
  - **Senza il sì a uno dei passi di D-315 la sessione non si ferma** (2026-12-26): la durata resta dichiarata in `CLAUDE.md § Known Issues` col nome della leva, e, se la leva è già in produzione, con «not re-measured».
  - **Il commit di chiusura va in `develop` come ogni altro**; arriva a `main` con la prossima promozione ordinaria: «una volta sola» valeva per la serie, e finisce qui. La seconda promozione di D-315, se c'è, porta la sola leva. `main` tiene la cartella (solo documenti) fino ad allora.
  - **I controlli di produzione vecchi si riducono a una lista sola**, sugli attesi di oggi, fatta su una sola analisi (una seconda, col suo sì, solo se la prima finisce «non so valutarla»). L'analisi rifatta per rimisurare una leva dà le durate; dà anche i controlli solo se la prima, tagliata due volte, non è mai finita (allora porta anche le lenti e il parere non ancora lanciati).
  - **L'analisi di produzione** è su un titolo scelto dall'owner; è la prima lanciata **dall'app** in produzione dopo lo svuotamento, e resta. Ci possono essere analisi scritte dal comando con `--produzione` (D-222): i controlli di § 4.3 si fanno sull'id di quella lanciata dall'app, non sull'ultima riga.
  - **Nell'app in produzione entra l'owner, nel browser aperto dalla sessione** (2026-12-26): un accesso vero è suo (`WORKFLOW.md § 2`, obbligo 4). Gli accessi sono due: uno subito dopo il deploy, che serve anche per l'analisi, e uno dopo l'uscita, per la prova del tema (§ 4.3); il resto lo lancia e lo cattura la sessione. La prova del tema viene dopo ogni altra cosa da fare nell'app, la rimisura compresa.
  - **Al consulente si fa una sola domanda libera** (2026-12-26): gli stadi del percorso non eseguiti in produzione si dichiarano non misurati su Vercel, con la misura da localhost accanto.
  - **Lo script dei cambi della 21 si lancia dopo il deploy**, anche se era già stato fatto: fino ad allora il codice di `main` può inserire o chiudere un lotto estero senza cambio, e lo script riempie solo i vuoti.
  - **Se la prova della migrazione della 24 sul dump fallisce, Turso la rifiuta o `groundingJson` non è vuota, non si applica**: le quattro colonne restano (il codice nuovo non le legge) e il passo resta scritto fra quelli aperti (§ 4.4).
  - **I log di Vercel li legge l'owner** (`WORKFLOW.md § 3`, i passi suoi) o la sessione col suo sì, se lo strumento è collegato: la spec dice quali righe cercare. Si leggono **subito dopo ogni passo** (2026-12-26): sul piano Hobby restano poco.

## 4. La soluzione

### 4.1 La promozione

1. `git fetch`; `develop` allineato a `origin/develop`; `npm run ci:local` verde su `develop`.
2. La pagina del collaudo nomina il passo: «promozione `develop` → `main`», con l'elenco dei commit (`git log --oneline origin/main..origin/develop`) e ciò che cambia per chi usa l'app. Col sì dell'owner: la PR `develop` → `main` (unione senza schiacciare: la storia delle spec resta) e il deploy di Vercel che segue.
3. Nessuna analisi dev'essere in corso in produzione in quel momento (ci possono essere analisi scritte dal comando con `--produzione`): lo si conferma con `SELECT COUNT(*) FROM "Analysis" WHERE "runStatus" = 'running'` → 0. Se non è 0 si leggono `id`, `aiModel`, `runStartedAt`, `createdAt` di quelle righe. Blocca solo una corsa viva: una dell'app con `runStartedAt` di meno di 330 s fa (si aspetta), o una del comando (`aiModel` che comincia con `claude-code:`) che l'owner sta facendo girare (si aspetta che finisca). Ogni altra è una corsa interrotta: resta `running` per sempre, non blocca la promozione, e la pagina la elenca; l'owner la elimina da `/analyses`, o la rifà dopo il deploy: quella dell'app con «Riprova»; quella del comando rilanciandolo sul titolo con `--produzione` (`--riprendi` vale un'ora dall'avvio e solo dalla cartella che ha i file di quella corsa: altrimenti il comando fa un'analisi nuova, e la riga vecchia si elimina da `/analyses`).
4. **`DOCUMENT_CONTACT_EMAIL`** (D-302), prima di unire la PR, perché una variabile vale dal deploy che segue: si legge in `doc/guide/dataset.md` § 5.3 che cosa ha risposto `sec.gov` alla prova della 16a. Se ha risposto 403 e l'owner ha scelto un indirizzo, l'owner la aggiunge da sé alle variabili di produzione di Vercel; il codice di `main` non la legge e non ne risente. L'indirizzo non si scrive nella pagina, nel repo o in chat. Se `sec.gov` non ha risposto 403, o se l'owner non vuole dare un indirizzo, il passo non c'è: l'app manda l'intestazione generica e la pagina lo dice.
5. Per ultimo, dopo l'analisi di § 4.3 e, se una leva è scattata, dopo la rimisura (non prima: il codice del deploy di prima della promozione la legge ancora), l'owner può togliere `DEEPSEEK_API_KEY` dalle variabili di Vercel: dalla 15 nessun codice la legge. La pagina lo nomina come passo suo.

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

**Subito dopo il deploy**, prima di ogni altro passo, si guarda che accesso, `/`, `/analyses`, `/portfolio`, `/watchlist` e `/settings` rispondano senza errori: l'owner entra nel browser aperto dalla sessione (§ 4.3), poi guarda la sessione. Se il deploy fallisce, in produzione resta quello di prima: ci si ferma e lo si dice. Se una pagina è rotta, col sì dell'owner si rimette in servizio da Vercel il deploy precedente (le migrazioni già applicate non lo rompono) e il difetto si corregge in una sessione sua. La migrazione della 24 e la rimozione di `DEEPSEEK_API_KEY` si fanno per ultime, dopo l'analisi di § 4.3 e, se una leva è scattata, dopo la rimisura: dalla migrazione in poi il deploy di prima della promozione non è più utilizzabile, e la pagina lo dice.

Poi due passi, ciascuno col suo sì: il primo dopo questo controllo, il secondo dopo l'analisi di § 4.3 e, se una leva è scattata, dopo la rimisura.

1. I cambi dei lotti (21), anche se già fatto. Prima la sessione lancia la `SELECT` qui sotto, dice all'owner quanti lotti toccherà e chiede il sì: lo script non chiede niente, scrive subito. Poi, dalla radice, `npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/backfill-lot-fx.ts --produzione`: riempie solo i cambi vuoti, all'acquisto e, sui lotti chiusi, alla vendita. Poi di nuovo `SELECT COUNT(*) FROM "Position" WHERE "currency" <> 'EUR' AND ("fxRateAtPurchase" IS NULL OR ("closedAt" IS NOT NULL AND "fxRateAtSale" IS NULL))` → 0, o i soli lotti in una valuta che la BCE non pubblica o di una data che non ha (prima del 1999), elencati. Se lo script dice che il servizio è fuori, si rilancia una volta più tardi, con lo stesso sì (è lo stesso passo). Se è ancora fuori, i lotti restano vuoti e li riempie il giro della fotografia (feriali, 20:00 UTC): il conto si rilegge dopo il primo giro. Il passo 2 non aspetta; se la sessione chiude prima, la rilettura è un passo aperto (§ 4.4).
2. La migrazione della 24, da sola, dopo l'analisi di § 4.3 e, se una leva è scattata, dopo la rimisura. Prima la si prova: il dump di Turso, fuori dal repo, si ripristina in un `file:` usa e getta (ricetta di `AGENTS.md § Prisma 7 + Turso`) e vi si applicano le quattro `DROP COLUMN` in un solo `migrate()`; atteso: le quattro colonne non ci sono più, ogni altra colonna e i conteggi di tutte le tabelle uguali. Nessuna migrazione del repo ha mai usato `DROP COLUMN`: se la prova fallisce la migrazione non si applica (§ 3). Poi, in produzione: i conteggi di tutte le tabelle; `SELECT COUNT(*) FROM "Analysis" WHERE "groundingJson" IS NOT NULL` (atteso 0: se non lo è la migrazione non si applica e resta un passo aperto, § 4.4); le quattro `DROP COLUMN` in un batch; `PRAGMA table_info` di `Analysis`, `WatchlistItem`, `User`; i conteggi di nuovo, uguali.

### 4.3 L'analisi di produzione e le durate

Col sì dell'owner e il costo detto prima: quello di una run intera misurato in `~/Documents/stock-analysis-runs/giro-2/riscontro.md` (la stima del 2026-12-26 era 5–7 $ a listino), un terzo in più per i tentativi falliti, più la domanda al consulente (nessuna misura: lo si dice) e il parere, se lo vuole (`VALIDITY_COST_HINT`; stima 0,10–0,40 $). La richiesta dice anche che, se una richiesta passa i 240 s, si chiederà a parte una rimisura, al più un'altra analisi intera (circa 5–7 $). Sul titolo che sceglie lui, **dall'app in produzione**: ricerca, conferma del profilo, analisi, le tre lenti; poi una domanda libera al consulente e, se vuole, il parere «È ancora valida?».

L'owner entra nell'app in produzione subito dopo il deploy, nel browser aperto dalla sessione, e rientra una seconda volta dopo l'uscita, per la prova del tema: la password è un segreto suo e la scrive lui (`WORKFLOW.md § 2`, obbligo 4). Da lì la sessione lancia ricerca, conferma del profilo, analisi, lenti e domanda al consulente, e cattura le schermate; nessuna schermata con dati suoi entra nel repo.

I log di Vercel si leggono subito dopo ogni passo, prima di lanciare il seguente: dopo la ricerca, dopo l'analisi, dopo le tre lenti, dopo la domanda al consulente, dopo il parere, dopo ciascun cron. Sul piano Hobby restano poco, e una riga persa non si ritrova. A ogni passo la sessione annota anche la durata di ogni richiesta vista dal browser che la lancia: se la riga di una fase finita (il suo risultato è salvato) non è più nei log, vale quella, e la tabella lo dice.

Nei log, una riga per ogni richiesta arrivata in fondo: `[research] …` (le tre parti), `[ai-run] deep-value …` (`update`, `valuation`, `report1`, `report2`), `[ai-run] verify …` (tre lenti per tre fasi). Per il consulente (`POST /api/ai/advisor`) e il parere (`POST /api/ai/validity`) l'app non stampa una durata: si legge quella che Vercel registra per la richiesta o, se lì non c'è, quella della richiesta nel browser che la lancia; le righe `[tool-loop]` accanto danno solo token e ricerche.

Una fase senza la sua riga e senza il suo risultato salvato è una fase tagliata: la riga si stampa solo alla fine. La si riconosce così: per l'analisi, la riga `Analysis` rimasta `running` con la sua `runPhase` e `runStartedAt`; per una lente, la fase che manca sulla riga; per la ricerca, la parte senza record in `ResearchRun`, con `partStartedAt`. La durata è dall'inizio (per una lente, l'ora della richiesta nei log) all'errore di tempo scaduto nei log di Vercel. «Riprova» su analisi e ricerca è accettato 330 s dopo l'inizio.

Per ciascuna richiesta: la durata, e l'esito contro i 300 s (il limite) e i 240 s (la soglia). Una fase tagliata si riprende una volta sola con «Riprova», per misurare anche le fasi che seguono; al secondo taglio non si riprova più, e le fasi rimaste si misurano con la rimisura. Fa eccezione una metà del report: tagliata a 300 s, ci si ferma subito e lo si dice all'owner.

**Oltre i 240 s la leva scatta subito** (D-315). Finite tutte le misure, per ogni richiesta oltre soglia, tagliata o no:

| Richiesta | Leva (una costante) | Che cosa si rilancia per rimisurarla |
|---|---|---|
| ricerca, bilanci | su un finanziario, un regolato o un immobiliare `PROFILE_ROWS_YEARS` da 3 a 1; altrove `RESEARCH_PART_BUDGET.statements` da 10 ricerche e 8 letture a 8 e 6 | «Rifai tutta la ricerca» sullo stesso titolo |
| ricerca, multipli; stime | `RESEARCH_PART_BUDGET`: multipli da 7 a 5 letture; stime da 6 a 4 ricerche | la stessa |
| `update` | `UPDATE_MAX_SEARCHES` da 8 a 5 (golden: il caso della nota web) | una nuova analisi sullo stesso titolo e sullo stesso dataset, senza lenti (salvo il caso del passo 3 qui sotto) |
| `valuation` | `VALUATION_DEADLINE_MS` da 200 a 160 s | la stessa |
| `report1`, `report2` | nessuna (D-152) | niente |
| lente: cieca; riconciliazione; finale | `LENS_MAX_SEARCHES` da 5 a 2; `LENS_CRITIQUE_MAX_WORDS` da 700 a 450 (golden: i casi delle lenti); `LENS_PHASE_EFFORT_CEILING.final` da `high` a `medium` | «Rigenera» sulla sola lente che l'ha mostrata |
| domanda al consulente | `ADVISOR_MAX_SEARCHES` da 8 a 5 | la stessa domanda |
| parere | `VALIDITY_MAX_SEARCHES` da 8 a 5 | «Chiedi di nuovo» |

Se una guida (`valutazione.md` § 2.9, `doc/guide/modelli.md` § 6, `advisor.md`) dice che una leva è già scattata in una spec precedente, non scatta due volte: per i bilanci di un titolo con le righe del profilo vale allora `RESEARCH_PART_BUDGET.statements`; per ogni altra richiesta non resta una leva, e la sessione lo dice all'owner e si ferma, come dopo una rimisura andata male.

I passi, in quest'ordine, ciascuno col suo sì dell'owner:

1. Il commit della leva, su un ramo `fix/` nato da `develop` allineato: le costanti, i test di § 6, il golden rigenerato nei soli casi della tabella, il valore nuovo in ogni guida, in `CLAUDE.md` e in `AGENTS.md` dove il vecchio è scritto (`git grep` del nome della costante e della frase). `ci:local` verde; poi si chiede il sì, e con quello commit, PR e unione in `develop`. Il commit di chiusura nasce dopo, da `develop` con la leva dentro.
2. La seconda promozione `develop` → `main`, con le regole di § 4.1 (nessuna corsa viva) e lo sguardo alle pagine di § 4.2 dopo il deploy. Nessuna migrazione e nessuno script dei cambi. Se una pagina è rotta, col sì si rimette in servizio il deploy della prima promozione.
3. La rimisura, a pagamento, col costo detto prima: la sola richiesta della tabella dove si può; per `update` e `valuation` un'altra analisi senza ricerca né lenti (con le lenti e, se l'owner lo vuole, il parere, quando la prima, tagliata due volte, non li ha mai lanciati); se servono sia la ricerca sia l'analisi, al più un'altra analisi intera, circa 5–7 $. Una volta sola per richiesta.

**Dopo la rimisura**: sotto i 240 s si prosegue, e nella guida va la seconda durata, con la prima accanto. Se resta oltre, la sessione lo dice all'owner e si ferma: la migrazione della 24, la rimozione di `DEEPSEEK_API_KEY`, il commit di chiusura e la cancellazione della cartella aspettano la sua risposta. Vale anche per una fase misurata qui per la prima volta che passa i 240 s: la sua leva vorrebbe una terza promozione, che non si fa (§ 3), quindi la sessione lo dice col nome della leva e si ferma; una metà del report fra i 240 e i 300 s segue la regola qui sotto. Lo stesso vale per una metà del report arrivata ai 300 s: la sessione si ferma.

**Una metà del report fra i 240 e i 300 s** non ferma la sessione: la durata va nella pagina, detta all'owner, in `valutazione.md` § 2.9 e in `CLAUDE.md § Known Issues`, con «no lever».

**Senza il sì dell'owner** al commit, alla seconda promozione o alla rimisura il passo non si fa e la chiusura prosegue: la durata va negli stessi tre posti, col nome della leva; se la leva è già in produzione, con «not re-measured». Un commit della leva già unito e non promosso arriva a `main` con la prossima promozione ordinaria.

Le richieste non lanciate in produzione (gli stadi del percorso del consulente non eseguiti, l'estrazione da un incolla, le date dei risultati) sono elencate nella pagina e in `valutazione.md` § 2.9 come «not measured on Vercel», con la durata misurata da localhost dove c'è.

La lista dei controlli su quell'analisi (sostituisce le righe aperte di § 5 dell'indice):

- la riga `Analysis`: `runStatus = 'done'`, `aiModel` e `aiEffort` di oggi, `resultJson` non nullo, `json_extract(resultJson, '$.contract')` = il contratto corrente, almeno tre campioni in `$.run.samples` (cinque attesi; se meno, la pagina lo dice), `$.run.profile` presente, `$.run.failedGates` è un elenco (anche vuoto), `mosPercent` = `$.marginOfSafety.percent` e fra 15 e 40;
- il dataset, quello di `Analysis.datasetId`, non l'ultimo salvato: `origin = 'web'`, `researchJson` con chi ha risposto, nessuna fonte non verificata che la pagina non dichiari;
- la libreria PDF nel pacchetto della funzione (16a § 8): nei log la parte dei bilanci ha `reads=` maggiore di 0 e nessun errore di caricamento di `unpdf`; nel dataset almeno una fonte con `verified: true` è un PDF (si apre l'indirizzo per vederlo: può non finire in `.pdf`). Se il titolo non ne ha, il controllo resta **non fatto** e la pagina lo dice;
- se `DOCUMENT_CONTACT_EMAIL` è su Vercel e il titolo deposita alla SEC: nel dataset almeno una fonte su `sec.gov` ha `verified: true`. Su un titolo che non deposita alla SEC, o senza la variabile, si scrive «non si è presentata»;
- la nota web col blocco dei fatti (i cinque, più il cambio quando bilancio e quotazione sono in valute diverse);
- a schermo: il profilo proposto e confermato; la scheda dei controlli; la scheda del margine coi fattori e il badge dell'affidabilità accanto al verdetto; nel report nessun nome interno; nella sezione 10 del report il tetto del margine è nominato, se i punti lo superano; se il titolo paga dividendi, la scheda dei dividendi, con la stessa copertura del controllo `dividend_coverage`; le lenti con le righe finali; se il metodo è fuori dalla regola del profilo, si legge che cosa ne dice una lente; la pagina del titolo; il prossimo passo che avanza; un avviso, se il caso lo fa nascere. Una condizione che su quel titolo non si presenta si scrive «non si è presentata»;
- la campanella e `/settings`; il tema scelto, senza un secondo dispositivo: nella stessa finestra in cui l'owner è già entrato per l'analisi, si sceglie un tema diverso da quello di casa, si esce (la pagina torna al tema di casa) e si rientra (torna quello scelto): anche questo accesso, il secondo, lo fa l'owner. La sessione rilegge `SELECT "theme", "colorMode", "language" FROM "User"`. Il caso dei due dispositivi è già provato in locale da `e2e/theme.boot.spec.ts` (08b1);
- i due cron, dopo il primo giro serale (20:00 UTC, lun-ven) e il primo delle 08:00 di Roma: `SELECT "securityKey", COUNT(*) FROM "DividendEvent" WHERE "ownerKey" = 'BI' GROUP BY 1` (righe attese solo se c'è un lotto con l'ISIN); una `PortfolioSnapshot` del giorno per ogni utente con lotti aperti e almeno un prezzo letto; `User.digestSentOn` di oggi se un'email è partita; nessun errore nei log dei due cron e la loro durata sotto i 300 s. I log di ciascun cron si leggono subito dopo il suo giro: se non ci sono già più, si legge il giro seguente. Se la sessione chiude prima, il controllo resta fra i passi aperti (§ 4.4), con la query e con l'ora a cui leggere i log.

Se l'esito è «non so valutarla» (`$.run.unvaluable` non vuota) è un esito valido: `mosPercent` 0, `fairValue*` nulli, nessun `$.marginOfSafety`, e a schermo la scheda coi motivi al posto dei valori. Il margine, il badge dell'affidabilità, la scheda dei dividendi, le lenti e le loro durate restano non provati: la sessione lo dice e chiede all'owner un secondo titolo, col costo e un sì suo. Senza quel sì restano **non fatti**, e la pagina lo dice.

### 4.4 Dove va ciò che resta vero

| Dall'indice | Dove |
|---|---|
| Le decisioni dell'owner ancora vere, per tema (non per numero) | la guida dell'area: `valutazione.md` (metodo, margine, affidabilità, «non so valutarla», position-blind), `modelli.md` (chi gira che cosa, effort, tetti, cache), `dataset.md` (ricerca, fonti, controlli, storico), `monitor.md` (avvisi, cron, superata), `portafoglio.md` (valute, dividendi), `advisor.md` (consulente), `shell.md` (temi, impostazioni), `analisi-salvate.md` |
| I contratti (§ 6) | niente: sono nel codice, coi loro nomi; le guide citano i file |
| Le regole della serie ancora utili (§ 7: le due invarianti col «qui vuol dire che»; valute; migrazioni; sotto i 240 s; le prove col comando; nessun campo nuovo senza decisione; il giro e le sue cartelle) | `WORKFLOW.md § 3` (come si lavora); `AGENTS.md` (migrazioni e Turso, valute, position-blind: riscrivendo la riga che già ne tratta, § 5); `doc/guide/valutazione.md` § 2.9 (sotto i 240 s); `doc/guide/collaudo.md` (le prove col comando) |
| I passi di produzione ancora aperti, se ce ne sono | `CLAUDE.md § Known Issues`, una riga per passo, che resta finché il passo non è fatto; il dettaglio (comando, ordine, rilettura) in `SETUP.md § Turso`. `Last Updated` li nomina soltanto, perché la sessione dopo la sostituisce. Se il passo aperto è la migrazione della 24, il suo file resta in `prisma/migrations` |
| `08-audit.md`, `08-ossatura.md` | assorbiti da `DESIGN.md` (08b3): si cancellano con la cartella |
| `.impeccable/mocks/` | `git rm -r`: i temi sono nell'app; restano i fogli `.impeccable/themes/` |

Ogni frase portata in una guida dev'essere vera sul codice di quel giorno: si rilegge sul codice, non si copia dall'indice.

### 4.5 I rimandi e la cartella

- Si riscrivono senza la cartella e senza numeri di decisione: `.claude/commands/deep-value.md`; `CLAUDE.md` (§ Last Updated: che cosa c'è e che cosa viene dopo, senza «serie»; § Project Structure: dalla riga di `doc/guide/` si toglie la sola metà `doc/evoluzioni/  # the spec series (the roadmap)`, la voce delle guide resta; § Known Issues: le durate su Vercel (§ 9) e i passi aperti (§ 4.4); § Next Priorities: «niente in coda», o ciò che l'owner dice; § Not yet present: vuota, con la frase lasciata dalla 24); `WORKFLOW.md § 2` («A step left to production stays in the series index until it is done» diventa «stays in `CLAUDE.md § Known Issues` until it is done»); `WORKFLOW.md § 3` (le tre righe: la promozione ordinaria, senza «a fine serie», e la coda «otherwise it waits in the index» diventa «otherwise it waits in `CLAUDE.md § Known Issues`»; via «how, in this series: 00-INDICE § 8»; «l'ultima spec porta via la cartella» diventa «una serie di spec vive in una cartella sua sotto `doc/` e l'ultima la porta via»; la riga su `CLAUDE.md` perde i rimandi a T-22 e alla regola 3 dell'indice e porta il modo di contare: caratteri Unicode, CR esclusi, mai `wc -c`, col comando `node -e "console.log([...require('fs').readFileSync('CLAUDE.md','utf8').replace(/\r/g,'')].length)"`); `doc/guide/valutazione.md` (la frase su Vercel in fondo alla prosa di § 2.9 si riscrive con le durate, § 9; il `git log` sul file storico resta: è un comando vero); `README.md` e `SETUP.md`: si controlla che la frase sulla sospensione del comando (D-76, ribaltata da D-221) non ci sia più, altrimenti si sostituisce con «The `/deep-value` command runs the app's own code from Claude Code, with no function limit; it writes to an isolated database unless `--produzione` is given.»; `doc/guide/dipendenze.md`: «come per D-78» diventa la decisione che nomina, e i nomi delle spec («della 05c», «della 01») se ne vanno.
- I due grep, da chiudere vuoti: `git grep -n "evoluzioni\|00-INDICE" -- . ":!doc/evoluzioni" | sed 's#git log -- doc/evoluzioni[^`)]*##g' | grep "evoluzioni\|00-INDICE"` (i comandi `git log` scritti nelle guide come storia restano: il `sed` toglie il solo comando, non la riga); `git grep -nE "\b(D|T|C)-[0-9]+\b|\bG-[0-9]+\b" -- . ":!doc/evoluzioni" ":!prisma/migrations"`.
- Un terzo grep, letto a mano: `git grep -niE "series index|the index\b|end of the series|serie due|series two|\bspecs? [0-9]{2}|\b(della|dalla|nella) [0-9]{2}([a-g][0-9]?)?\b" -- "*.md" .claude ":!doc/evoluzioni"` → nessuna riga che rimandi alla serie (la frase di `AGENTS.md` su `CLAUDE.md` come indice resta).
- `git rm -r doc/evoluzioni .impeccable/mocks`. Nessuna storia della serie si scrive (regola 6 dell'indice): sta in `git log -- doc/evoluzioni`.

## 5. Vincoli e trappole

- **Ogni passo di produzione ha il suo sì** (`WORKFLOW.md § 1`, D-212): la promozione, ogni migrazione, lo script dei cambi, la run a pagamento (e la seconda, quando § 4.3 la chiede), il commit di una leva scattata, la seconda promozione e la rimisura (D-315), i log, il ritorno al deploy precedente se una pagina è rotta. Un sì non vale per il passo dopo. Sono passi che fa l'owner di persona: i due accessi all'app in produzione (la password è un segreto suo), `DOCUMENT_CONTACT_EMAIL` su Vercel quando § 4.1 la prevede (l'indirizzo è un dato suo) e la rimozione di `DEEPSEEK_API_KEY`.
- **L'ordine delle migrazioni in produzione non è quello dei nomi dei file**: la 24 è scritta prima della 08b1 e si applica dopo. È per questo che è fatta di sole `DROP COLUMN` (T-274). La 15 invece ricostruisce `User`: dopo la 19b o la 08b1 il suo file, così com'è, ne cancellerebbe le colonne (§ 4.2). `SETUP.md § Turso`, che applica i file in ordine di nome, vale per un database nuovo.
- **In produzione non c'è la tabella `_prisma_migrations`** (`AGENTS.md § Prisma 7 + Turso`): che cosa è applicato lo dice solo la rilettura di § 4.2.
- **Position-blind**: la run di produzione è un'analisi come le altre; il titolo lo sceglie l'owner e nel repo non entra né il suo nome accanto a un valore né una cifra.
- **Il modello dichiara, il codice verifica**: i controlli di § 4.3 sono letture; se uno non torna è un difetto da dire, non da aggiustare in produzione. La sola correzione al codice che questa sessione fa è la costante di una leva (D-315).
- **Se una durata passa i 300 s** la run si interrompe da sola e si riprende dalla fase: è il caso per cui la corsa a fasi esiste. Va detto nella pagina, con la fase, che si riconosce dalla riga e dal risultato che mancano (§ 4.3); poi scatta la sua leva, e per una metà del report ci si ferma.
- **Una leva cambia l'app, non solo la durata**: meno ricerche, meno anni o meno campioni. La pagina dice all'owner, prima del sì al commit, che cosa si perde.
- **Le guide hanno un tetto di 400 righe** e `AGENTS.md` di 600: se portare una regola fa sforare una guida, la sessione spezza la guida per tema (`doc/guide/<tema>.md`) e aggiorna i rimandi; `AGENTS.md` resta a saldo zero.
- **In `AGENTS.md` una regola entra riscrivendo la riga che già tratta quel tema** (migrazioni e Turso, valute, position-blind), senza righe nuove. Una regola che lì non ha una riga va altrove: «sotto i 240 s» in `doc/guide/valutazione.md` § 2.9, le prove col comando in `doc/guide/collaudo.md`, il modo di lavorare in `WORKFLOW.md § 3`.
- **Niente si cancella prima che sia stato portato**: `git rm` è l'ultimo gesto, dopo i tre grep.

## 6. I test

Senza una leva scattata, nessun test nuovo. `npm run ci:local` verde due volte: prima della promozione, e sul commit di chiusura; una terza sul commit della leva, se c'è.

I test di una leva scattata (§ 4.3), nel suo commit:

| Livello | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|
| Il file di test che già fissa la costante: `__tests__/deep-value-route.test.ts` (nota web: il tetto negli strumenti), `__tests__/deep-value-phases.test.ts` (valutazione: la scadenza), `__tests__/verify-route.test.ts` (lenti: tetto delle ricerche ed effort), `__tests__/deep-value-prompts-contract.test.ts` e `__tests__/deep-value-prompts-grounding.test.ts` (lenti: le parole della critica), `__tests__/research-contract.test.ts` (ricerca: `PROFILE_ROWS_YEARS` e le cifre di `RESEARCH_PART_BUDGET` nel prompt) e `__tests__/research-route.test.ts` (ricerca: i tetti nella richiesta), `__tests__/validity-route.test.ts` e `__tests__/validity-prompt.test.ts` (parere), `__tests__/advisor-route-summaries.test.ts`, `__tests__/advisor-route-positions.test.ts` e `__tests__/advisor-prompts.test.ts` (consulente) | il valore nuovo della costante, scritto come cifra e non col suo nome, e che la richiesta lo porta: il tetto delle ricerche negli strumenti, quello delle letture nel `fetchBudget` del ciclo (16a), la scadenza, l'effort, o la cifra nel prompt (gli anni delle righe del profilo, le parole della critica, i tetti che il prompt nomina) | riportare la costante al valore di prima |
| `__tests__/deep-value-prompts-golden.test.ts`, solo se la costante è `UPDATE_MAX_SEARCHES` o `LENS_CRITIQUE_MAX_WORDS` | cambia la sola cifra nei casi della nota web o delle lenti; ogni altro caso è identico | la stessa |

## 7. Il collaudo

La pagina che l'owner guarda, in quest'ordine: l'elenco dei commit promossi; le corse `running` trovate, se ce ne sono (§ 4.1); la tabella dello schema (§ 4.2) prima della promozione; lo stato di `sec.gov` e, se il passo c'è, `DOCUMENT_CONTACT_EMAIL` aggiunta su Vercel, senza il valore; le pagine che rispondono dopo il deploy; i cambi dei lotti riempiti; la tabella delle durate su Vercel (§ 4.3), richiesta per richiesta, e l'elenco delle richieste non misurate; se una leva è scattata, la costante col valore di prima e di dopo, che cosa si perde, la seconda promozione, il costo della rimisura (al più un'altra analisi intera, circa 5–7 $, o la sola richiesta dove si può) e le due durate a fianco; la lista dei controlli sull'analisi di produzione, con gli screenshot; la migrazione della 24, provata sul dump e poi applicata, con lo schema dopo; i diff dei documenti (dove è finita ogni regola); i passi rimasti aperti; i due grep vuoti e il terzo letto; `ls doc/` senza la cartella e `ls .impeccable/` senza `mocks/`.

- **Impatto su chi usa l'app**: è il giorno in cui tutto ciò che la serie ha costruito arriva in produzione.
- **Passi dell'elenco chiuso dell'obbligo 4**: tutti quelli di § 5, compresi i due accessi all'app in produzione, `DOCUMENT_CONTACT_EMAIL` quando è prevista e i sì di una leva scattata, ciascuno nominato nella pagina col suo comando, il suo ordine e la sua rilettura.

## 8. Messa in esercizio

È questa spec.

## 9. Documentazione

§ 4.4 e § 4.5. `CLAUDE.md § Last Updated`: che cosa è in produzione, da quando, che cosa (se qualcosa) resta aperto, col rimando a § Known Issues.

Le durate misurate su Vercel vanno nella tabella di `doc/guide/valutazione.md` § 2.9 e, in una frase con la data, nella prosa dello stesso § 2.9 (al posto di «Vercel itself is measured at the end of the series»), in `SETUP.md § Vercel Hobby`, in `README.md` (§ Vercel Hobby Plan) e in `CLAUDE.md § Known Issues`, al posto di «Vercel itself is read at the end of the series» e «is not measured yet». Una fase non misurata (§ 4.3) si dice non misurata; una oltre i 240 s si nomina in `CLAUDE.md § Known Issues` con la durata e la sua leva, o «no lever».

Se una leva è scattata, le frasi di `valutazione.md` § 2.9 «If … passes 240 s» (e la voce di `doc/guide/modelli.md` § 6 o di `advisor.md` che porta il tetto) dicono che è scattata, la data, il valore nuovo e le due durate: il valore entra col commit della leva, le durate con quello di chiusura.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Qualunque lavoro nuovo sull'app | fuori dalla serie: «almeno per adesso, poi col tempo vedremo» (D-224); una serie nuova nasce con `/pianifica` |
| Portare il commit di chiusura su `main` | la prossima promozione ordinaria, col suo sì |

---

`/implementa doc/evoluzioni/25-chiusura.md` · Opus 5.6 · medium · L · nessun codice, salvo la costante di una leva che scatta, ma produzione vera: una promozione (due, se una leva scatta), migrazioni su Turso (una distruttiva), una run a pagamento da leggere nei log, e una cartella intera da portare nei documenti giusti prima di cancellarla.
