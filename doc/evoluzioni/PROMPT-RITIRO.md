# Prompt di ritiro di una spec in esercizio — serie `doc/evoluzioni/`

> Generato il 2026-11-29 da 08_CREA_RITIRO_SPEC. Chi lo usa dopo un ritiro aggiorna i precedenti e le
> misure e lascia il corpo com'è; il ritiro dell'ultima spec porta via questo file con la cartella.
>
> Nato il 2026-10-11 e aggiornato in loco a ogni ritiro fino alla 07a (2026-11-28). Il 2026-11-29 i
> parametri sono rimisurati sul repo per le undici spec vive (indice § 3.22) e il corpo è riallineato
> al testo di `08` di quel giorno. Si usa UNA volta per spec, dopo che è in esercizio.

---
SPEC DA RITIRARE: doc/evoluzioni/NN-nome.md      <- l'unico punto da compilare

Ritira la spec scritta qui sopra. Nel resto di questo prompt <SPEC> è quel percorso, <NN>
il suo numero (con la lettera e, dove c'è, la cifra: `09a`, `09d1`, `07b`) e <SLUG> il resto del nome
senza «.md»: ricavali tu, non chiedermeli. Se il file non esiste, FERMATI e dimmelo prima di fare
qualsiasi cosa. Le spec vive della serie sono undici (2026-11-29, `00-INDICE.md § 5`) e si ritirano in
quest'ordine, ognuna prima che parta la seguente: 09a, 09b, 09c, 09d1, 09d2, 09e, 09f, 09g (la revisione
del modello; la 09d è divisa in due, D-189: `09d-margine-affidabilita-cifre.md` non esiste più), poi 07b,
08a, 08b. Quelle tre una sessione di pianificazione le riscrive prima di implementarle: qui si dice solo
che esistono, e le loro misure (DDL, run reali, documenti toccati) si leggono nella spec riscritta.
`09-revisione-del-modello.md` non è una spec e non si ritira da solo: va via col ritiro della 09g (passo 4).

PREREQUISITO, da misurare e non da assumere: la spec è IN ESERCIZIO, cioè (regola 5 dell'indice) la PR
della spec è mergiata in `develop` (`git log --merges --oneline develop | grep <il branch della riga
«Branch» in testa alla spec>`, o il numero di PR scritto nella riga di stato) E `npm run ci:local` è verde
su `develop` (lo rilanci tu, dopo il conteggio dei processi a zero: § CANCELLI) E, se la spec ha DDL, la
migrazione è applicata a Turso con il controllo di lettura scritto nella sua § 8. NON sono segnali, e non
si aspettano: la promozione di `develop` a `main` e il deploy su Vercel, che si fanno una volta sola a
fine serie (regola 12, D-159); le durate lette nei log di Vercel (D-123, D-143); la «prima analisi nuova
in produzione» che la § 8 di una spec nomina come controllo — la produzione è vuota fino a fine serie
(D-98): quel controllo si scrive con la sua attesa nella riga di stato di § 5, in sospeso. Il
caso reale NON è un prerequisito: dove è a portata di giorni lo si cerca e lo si scrive,
ma non lo si aspetta mai — ciò che l'uso vero insegnerà diventa feedback e poi una spec
nuova, e quando il caso arriva si annota nella riga di stato della spec ritirata, come
storia. Il collaudo della sessione di implementazione vale come prova della spec, non
come segnale. DDL (regola 12 dell'indice, T-19, D-159): nessuna delle otto 09x ne porta — misurato il
2026-11-29, ognuna scrive «nessuna DDL» o «nessuna migrazione» nella § 4 o nella § 8 (`grep -c -i -E
"nessuna DDL|nessuna migrazione" doc/evoluzioni/09[a-g]*.md`). La prova è che l'implementazione non ne ha
aggiunta una: `ls -d prisma/migrations/*/ | wc -l` → 25 il 2026-11-29 (l'ultima
`20261128174103_default_model_opus_5_5`) e `git diff <commit prima della spec>..develop --
prisma/schema.prisma` senza colonne né tabelle nuove. Se invece c'è, vale la regola 12: una migrazione
additiva si applica su Turso alla fine della sessione che la porta, prima del deploy; una che ricostruisce
una tabella o toglie colonne ha un dump FUORI dal repo e i conteggi di tutte le tabelle prima e dopo, e si
applica da sola, dopo il deploy del codice che non legge più ciò che toglie (il precedente è la 01,
`bc672d1`, 2026-10-29). La prova che è stata spesa è la query di lettura della § 8 (PRAGMA/SELECT) con
l'esito atteso, eseguita da te in sola lettura con `@libsql/client` (il checkout Windows non ha il CLI
`turso`, 2026-11-22). Se un
criterio non regge, un segnale manca o uno script non è stato speso, FERMATI e dillo: una spec si
ritira intera, mai a metà, e non si ritira una spec la cui implementazione ha lasciato un «da decidere».

LETTURE OLTRE AL PROMPT STANDARD (WORKFLOW.md, AGENTS.md, CLAUDE.md, COMMENTS.md,
DEVELOPMENT_GUIDELINES.md, le guide del dominio in `doc/guide/`, elencate in AGENTS.md § Guides —
`valutazione.md` e, dalla 09a, `dataset.md`, che nasce spostando lì il § 5 di `valutazione.md`, T-102):
README § Documentation (una riga sola, la 474 il 2026-11-29: `grep -n "Documentation" README.md`; rimanda
a CLAUDE.md, AGENTS.md e alle guide, e della serie non dice nulla) · l'indice
`doc/evoluzioni/00-INDICE.md` per intero (846 righe il 2026-11-29: decisioni D-N in § 3, scelte T-N in
§ 4, ordine e stato in § 5, contratti condivisi C-N in § 6, regole della serie in § 7; del § 3.22 la
tabella «Ciò che i contratti nuovi rompono») · la spec INTERA, compresa l'intestazione (le righe `Stato`,
`Branch` · `Dipende da` · `La leggono`, `Indice`) con lo stato scritto dalla sessione che l'ha implementata
e le divergenze dichiarate lì · `git log --format="%h %s" -- <SPEC>` · per una 09x anche
`09-revisione-del-modello.md` e, fuori dal repo, `misure-09x.md` nella cartella del giro (passo 1) · i
precedenti da imitare, una riga ciascuno (`git log -i --grep="retire spec" --format="%h %ad %s"
--date=short` li elenca; il testo di una spec ritirata: `git log --diff-filter=D -- doc/evoluzioni/<file>`;
che cosa ha trovato ogni ritiro: la sua riga di stato in § 5 dell'indice):
- `c325e24` (07a, 2026-11-28) — l'ultimo con la serie viva e l'ultimo che ha corretto codice: un difetto
  che c'era da prima nel file toccato dalla spec corretto per decisione dell'owner, sei buchi di test
  chiusi con quindici mutanti uccisi, le frasi provvisorie («fino alla 07b») date in consegna per nome al
  § 9 della spec che le toglie.
- `bde889a` (2026-10-11) — l'unico che ha chiuso una serie con la sua cartella (`docs/`): travaso in
  CLAUDE.md e AGENTS.md prima di cancellare, ogni divergenza dell'audit corretta.
- `937907d` (06, 2026-11-23) — le decisioni dell'owner prese all'implementazione e scritte solo in prosa
  numerate in un § nuovo dell'indice; un prompt che descriveva al modello una formula diversa dal codice.
- `409ca20` (05f, 2026-11-22) — una mutazione dichiarata dalla spec provata davvero; una misura copiata in
  tre posti con tre valori riallineata su una tabella sola; la riga `Stato` mai scritta dall'implementazione.
- `f48df40` (05e) ed `e96578b` (05d), 2026-11-22 — ritiri senza codice: le regole nate al collaudo e
  scritte solo nel codice portate nella guida, un rinvio senza erede portato dove qualcuno lo eredita.
- `f447e40` (05c, 2026-11-20) — un limite sforato (`AGENTS.md` a 601 righe) scorporato nel ritiro solo per
  decisione dell'owner; le etichette della serie in `.claude/commands/deep-value.md` riscritte in loco.
- `bb27ffb` (05b, 2026-11-09) — id unici per gruppo di voci (`UI-`, `PR-`, `RT-`, `DEC-`, `DOC-`, `CON-`),
  così i verdetti si abbinano per id; i punti aperti decisi dall'owner a gruppi di quattro.
- `73cea49` (05a, 2026-10-30) — un punto che la spec prescriveva contro una decisione dell'owner corretto
  nel codice; i nomi nuovi che le spec vive devono usare scritti nell'indice.
- `02207e2` (04, 2026-10-30) — il DDL riletto su Turso in sola `SELECT`/`PRAGMA`; le spec vive riallineate
  al codice, e dove il codice lasciava aperta una scelta ha deciso l'owner.
- `abd6b7b` (03, 2026-10-29) — la CLASSE di un difetto cercata con un grep su tutto il repo prima del fix
  (un controllo di valuta mancante ha portato `sameCurrency` su ogni confronto prezzo↔valore); il seed e2e
  allineato quando una regola nuova lo rende muto.
- `7ce4009` (02) e `b193247` (01), 2026-10-29 — i primi spec per spec: ogni correzione con un test provato
  portante per mutazione; un controllo impossibile sulla produzione vuota scritto con la sua query nella
  riga di stato.
Le verifiche di quei ritiri hanno letto da 110 a 249 voci per spec e ne hanno segnalate da 9 a 76.
Ogni riferimento nel codice a un documento ritirato si riscrive in loco perché il perché resti in piedi
da solo, tenendo le date.

ORDINE DI LAVORO

1) VERIFICA CRITERIO PER CRITERIO, prima di cancellare qualsiasi cosa: per ogni criterio
   di accettazione, esiste nel codice? e la prova è quella che il criterio nomina (il test
   con la sua prova di portanza, la misura del collaudo)? Le decisioni sono state
   rispettate una per una, e le scelte «ribaltabili» sono rimaste com'erano o il
   ribaltamento è scritto? Le divergenze dichiarate sono ancora vere? La documentazione
   della spec è stata fatta (guide, README, CLAUDE.md, i totali rimisurati)? E ogni
   RINVIO («la spec successiva lo eredita», «fuori ambito, dichiarato») ha un erede: il
   codice, una spec viva per esteso, l'indice o CLAUDE.md § Not yet present.
   In questa serie ogni spec ha le stesse undici sezioni: i criteri con la loro prova sono la § 2, le
   decisioni e le scelte la § 3, i test e le mutazioni dichiarate la § 6, il collaudo la § 7, la messa
   in esercizio la § 8, la documentazione la § 9, i rinvii la § 10. Fra i totali rimisurati: «N gates»
   in `CLAUDE.md § Current Features` conta i codici `GateCode` (T-119: 17 il 2026-11-29, 21 dopo la 09b,
   24 dopo la 09f, 25 dopo la 09g); il golden è rigenerato nei soli casi che la regola 8 dell'indice
   dichiara per quella spec, col diff letto a mano; ogni richiesta AI aggiunta o cambiata ha la durata
   misurata e, sopra i 240 s, la leva scattata (regola 16).
   ⚠️ Nessuna attesa senza tempo massimo: ogni ciclo `until`/`while` che aspetta un log o un servizio ha un limite di tempo e
   un'uscita se l'evento non arriva (un server chiuso non scrive più nulla), e a fine lavoro non resta nessuna shell in background.
   La verifica si fa CON UN WORKFLOW, in sola lettura: un agente `cercatore` per
   gruppo di criteri, uno per le decisioni e le scelte, uno per la documentazione e i
   rinvii, uno per i contratti condivisi; a ciascuno la lista e la richiesta di
   percorso:riga per ogni voce, mai una conferma; poi un agente `verificatore` per
   segnalazione. Nello script sono `agentType: 'cercatore'` e `agentType:
   'verificatore'`, senza `model`: il modello e l'effort stanno nella loro definizione
   in ~/.claude/agents/, non qui. Se una delle due non è fra gli agenti della sessione
   (per esempio in una sessione cloud), fermati e dimmelo: non sostituirla a occhio.
   Sotto i dieci agenti, nessuno scrive file. I punti che reggono li rileggi in proprio
   prima di correggere; correzione, travaso e tutto ciò che segue li fai tu.
   ⚠️ Una divergenza si CORREGGE o si SCRIVE, mai si accetta in silenzio: è l'ultima
   occasione, dopo il testo sparisce.
   ⚠️ Un difetto trovato: prima la sua CLASSE con un grep su tutto il repo; ogni fix
   vuole il test che lo fissa, provato portante rimettendo il difetto.
   ⚠️ I COMMENTI CHE CONTANO: una spec che AGGIUNGE un ramo lascia indietro i conti e gli
   elenchi chiusi scritti accanto ai nomi che tocca («le due scritture», «i quattro
   gesti», «solo i certificati»), nei commenti e nelle frasi delle guide; nessun cancello
   li legge. Si cercano lì, nei file del commit della spec, e si riscrivono nella forma
   aperta (COMMENTS.md § Keep Comments Updated; nell'Hub, 2026-10-26, quattro commenti e
   una frase di guida in un ritiro solo).
   ⚠️ I CONTRATTI CONDIVISI: ciò che questa spec doveva creare per le successive esiste
   con QUEL nome e quella firma? Se no, si aggiornano l'indice e OGNI spec viva che lo
   cita (testo e prompt in fondo).
   Vale anche per 07b, 08a e 08b, che la lettura del 2026-11-29 non ha corretto: al ritiro di ogni 09x
   si portano in quelle tre le voci della tabella «Ciò che i contratti nuovi rompono» (indice § 3.22)
   che hanno la spec ritirata nella colonna «Dalla», cioè quelle che lei ha reso vere — 09a: la lettura
   da `readValuation` (C-28) al posto di C-2 e C-12; 09b: il conto dei gate; 09d1: il margine della
   watchlist e la zona watch; 09d2: affidabilità, intervallo dei campioni, tre cifre; 09e: il consenso
   e il suo colore; 09f: Haiku 5.5 e il conto dei gate; 09g: le azioni di oggi, i grafici per profilo,
   i gate nascosti. Nome e firma si verificano sul codice quel giorno, non sulla tabella, e nella
   tabella la voce si segna «portata il <data>». Se la spec di destinazione è già stata riscritta, la
   voce si verifica lì.
   ⚠️ LA RUN DI CONFRONTO (regola 17 dell'indice): vale per ogni spec da 09b a 09g, non per la 09a. La
   run che la § 7 della spec dichiara è stata fatta sul DB isolato, mai in produzione, con
   `scripts/comparison-run.ts` (D-194: lo scrive la 09b, le spec seguenti gli aggiungono un comando), sul
   dataset esportato del giro; è esportata FUORI dal repo, nella cartella del giro
   (`C:\Users\Giuseppe\Documents\stock-analysis-runs\giro-2026-11-28\`), col suffisso della spec; le
   cifre sono in `misure-09x.md` lì (T-101) e nel repo c'è solo la frase con l'esito (la riga di stato in
   § 5): nessuna cifra della run in un file tracciato, nessuna cifra né ticker nello script. La cifra di
   `confronto.json` che la spec dichiarava di muovere si è mossa di quanto dichiarato, o la spec (con
   `misure-09x.md` e la frase d'esito) dice perché no. Due eccezioni dichiarate: la 09d2 non fa
   richieste (T-132: il comando `reliability` sugli export della 09c e della 09d1); la 09g rifà la
   ricerca su quattro ticker (D-210). Questa voce la leggi tu, non un agente: `ls` della cartella, gli
   export, `misure-09x.md`; non si copia nulla nel repo. Run mancante, o cifra ferma senza un perché
   scritto: è un segnale che manca, FERMATI.

2) MISURA I RIFERIMENTI, non stimarli:
   `grep -rnI --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=generated --exclude-dir=.git -e "doc/evoluzioni" -e "evoluzioni/<NN>" .`
   (la cartella: fuori da lei, il 2026-11-29, la citano solo `CLAUDE.md` in due righe, `WORKFLOW.md` in una
   e `.claude/commands/deep-value.md` in una),
   `grep -rnI --exclude-dir=node_modules --exclude-dir=.git -E "\b<NN>\b" --include='*.md' .` (il numero:
   fuori dalla cartella oggi solo `CLAUDE.md`, nelle righe `Last Updated` e `Next Priorities`),
   `grep -rnI --exclude-dir=node_modules --exclude-dir=.git -e "<SLUG>" --include='*.md' .` (il titolo a
   parole: oggi solo l'indice e la spec stessa),
   `grep -rnI -E "\b(D|T|C)-[0-9]+\b|spec 0[1-9][a-g]?[12]?\b|\bv3\b" app components lib types __tests__ e2e scripts prisma .claude`
   (orfani numerici: la regola 1 della serie vieta le etichette `D-N`/`T-N`/`C-N`, «spec NN» e «v3» nel
   codice, nei test, nei commenti e nei nomi dei file, quindi ogni esito è un difetto da riscrivere in
   loco con il perché e la data; `-I` salta le baseline PNG di `e2e/`, che senza rispondono per caso).
   Un solo esito atteso, misurato il 2026-11-29: `app/globals.css:9`, l'import di
   `tailwind-v3-palette.css`, che è la palette di Tailwind 3 e non un'etichetta della serie. Dalla 09b la
   cartella `scripts/` porta `comparison-run.ts`, che il grep legge come il resto. Nessuna etichetta
   della serie resta viva nel codice; finché vive l'indice restano vive nell'indice, nelle spec, nelle
   voci di stato di `CLAUDE.md` e in `WORKFLOW.md § 3` (D-N, T-N, C-N, «regola N», «§ 3.N»). Tre categorie, tre trattamenti: CODICE,
   TEST e COMMENTI → riscritti in loco, veri e autosufficienti senza il documento, con
   le date; SPEC ANCORA VIVE → ripuntate al codice (percorso e nome verificati adesso),
   alla guida o alla regola dove la decisione ora vive; SPEC che la citano come
   appuntamento («dopo la NN») → lasciate.

3) TRAVASA ciò che è ancora operativo, prima di cancellare: il perché di una scelta,
   una decisione precedente RIBALTATA con la data, un limite dichiarato, una trappola
   misurata al collaudo. Un pezzo in UN posto solo: un pattern o un gotcha che vale per tutto il repo →
   `AGENTS.md` (regola + data + dove è fissata; tetto 600 righe e saldo zero per ogni spec, D-22, con una
   sola eccezione dichiarata: una riga in più con la 09a, T-102; un file nuovo entra nella riga del suo
   gruppo in § Directory Structure); una narrazione di dominio → la guida del tema in `doc/guide/`:
   prompt, contratto JSON, lenti, modelli → `valutazione.md`; dataset, gate, ricerca, dividendi →
   `dataset.md` dalla 09a (T-102), prima il § 5 di `valutazione.md`; le altre pagine → la loro guida
   (AGENTS.md § Guides); oltre le 400 righe il file si spezza per tema (D-57); un'invariante dura o lo
   stato → `CLAUDE.md` (con il saldo in caratteri, regola 3); una regola visiva → `DESIGN.md` SOLO tramite
   la skill impeccable (mai a mano); una regola di sessione → `WORKFLOW.md`; una misura di collaudo → il
   messaggio del commit e, dove insegna qualcosa, la guida dell'area (le run reali: `doc/guide/collaudo.md
   § 6`), con l'esito in una riga della voce `Last Updated` di `CLAUDE.md`, che SOSTITUISCE la precedente
   (D-21, regola 11, ≤ 1.100 caratteri); le cifre di una run di confronto → da nessuna parte nel repo:
   restano in `misure-09x.md` (T-101); una cosa lasciata fuori dalla serie → `CLAUDE.md § Not yet present`
   (una riga, T-21); documentazione utente/setup → `README.md`/`SETUP.md`; il perché di una riga → un
   commento in loco (`COMMENTS.md`).
   Sostituire, mai accumulare.
   In CLAUDE.md una riga di modulo resta la domanda e il rimando: la data, il tipo nuovo,
   il dettaglio vanno nella guida, mai in coda alla riga (nell'Hub, 2026-10-12 → 2026-10-17,
   così CLAUDE.md è tornato da 20k a 27k caratteri).
   Il prompt, il modello e l'effort in fondo alla spec NON si travasano.

4) CANCELLA la spec (`git rm <SPEC>`): testo, criteri, stato e divergenze restano in
   `git log`, che si cita come archivio. L'indice RESTA finché vive un'altra spec della
   serie.
   Col ritiro della 09g va via anche `09-revisione-del-modello.md` (la sua riga `Stato` lo dice: non è
   una spec, l'ultima spec ritirata della revisione lo cancella): prima, ciò che di quel documento deve
   restare si travasa nelle guide con le regole del passo 3.
   ⚠️ SE È L'ULTIMA SPEC DELLA SERIE, si ritira la CARTELLA INTERA — l'indice, il README,
   i file di riferimento, questo stesso prompt — e PRIMA di cancellarla tutto ciò che vi
   vive ancora operativo si travasa nella documentazione del repo con le regole del
   passo 3 e del prompt di fine sessione: le decisioni e le regole della serie che
   valgono ancora → AGENTS.md (regola + data + dove è fissata) o la guida del dominio;
   una regola di sessione nata nella serie → WORKFLOW.md; lo stato → CLAUDE.md; i
   contratti condivisi → le guide delle aree che li usano, per nome. NESSUNA storia
   della serie si scrive, né nel README né altrove: le date, i master e che cosa ha
   corretto ogni ritiro stanno in `git log -- doc/evoluzioni`. Quel giorno le etichette della serie citate nel
   codice si riscrivono in loco con uno script di sostituzioni esatte che rispetta i
   fine riga per file, e una revisione a campione prima di fidarsi; `git log -- doc/evoluzioni`
   resta l'archivio, e ogni rimando alla cartella nel repo si riscrive verso di lui.
   L'ultima è la 08b (indice § 5); dopo di lei resta il riallineamento di `/deep-value` (D-76), una
   sessione senza spec. I rimandi alla cartella da riscrivere quel giorno, oltre al codice: `CLAUDE.md`
   (§ Project Structure, § Next Priorities), `WORKFLOW.md § 3` (T-22 e la regola 3 dell'indice) e
   `.claude/commands/deep-value.md`.

5) AGGIORNA indici e stato — lo stato vive in PIÙ punti che possono divergere e si
   chiude con un grep, non con una riga: la riga `> **Stato**: …` in testa alla spec (la riga 3; sparisce
   con lei); la riga della spec nella tabella § 5 di `doc/evoluzioni/00-INDICE.md` (la prima colonna passa
   dal link a «NN-slug (`git log -- doc/evoluzioni/NN-slug.md`)», lo stato a «**ritirata il <data>**
   (branch `chore/retire-spec-<NN>`); implementata in `<hash>` (PR #N), …» con ciò che il ritiro ha
   corretto, ciò che resta in sospeso con la sua query e, da 09b a 09g, la frase con l'esito della run di
   confronto); nello stesso indice l'intestazione («Le vive sono …», riga 41 il 2026-11-29) e la riga
   «Ordine di implementazione» sotto la tabella; le spec sorelle che la citano come prerequisito (la riga
   `Dipende da` in testa a ognuna e la colonna «Dipende da» di § 5: «NN» → «NN ritirata il <data>»);
   `CLAUDE.md` in due punti: la voce `Last Updated` di § Version & Status (quella di questa sessione, che
   SOSTITUISCE la precedente — D-21, regola 11, in inglese — e dice che la spec NN è ritirata e qual è la
   prossima; le misure vanno nel messaggio del commit) e l'elenco «Live: …» di § Next Priorities;
   `CLAUDE.md § Not yet present`, se la spec toglie una riga o ne lascia una. `README.md` non porta lo
   stato della serie (2026-11-29: nessuna occorrenza di «evoluzioni»).
   Se era l'ultima spec (la 08b), dillo esplicitamente e chiudi la serie come `bde889a`.
   `grep -n "Stato" doc/evoluzioni/*.md`, `grep -n -E "[Ll]e vive (sono|erano)|Ordine di implementazione"
   doc/evoluzioni/00-INDICE.md` e `grep -n -E "evoluzioni|Live:" CLAUDE.md` devono dire la stessa cosa
   ovunque.

CANCELLI: prima di tutto `node ~/.claude/processi-collaudo.mjs` a zero (gli script di collaudo e i server
Next dimenticati: zero, o i cancelli non partono; 0 il 2026-11-29), poi `npm run ci:local`
(`scripts/ci-local.sh`, fail-fast, in quest'ordine: 1/4 `npm run test` → 2/4 `npm run typecheck` → 3/4 il
build isolato, `npx tsx e2e/prepare-db.ts` e `npx tsx e2e/run-isolated.ts npm run build` → 4/4
`E2E_SERVER=start npm run e2e`, la suite Playwright contro quel build: 43 test in 22 s il 2026-11-28, un
worker). Nessuno stadio di lint né di audit: `npm audit` si confronta a inizio sessione con
`doc/guide/dipendenze.md` (WORKFLOW.md regola 8; 7 avvisi accettati il 2026-11-29, invariati dal
2026-11-22). Il visual (`npm run e2e:visual`) non è un cancello ma va rilanciato prima/dopo se il
ritiro tocca una pagina. La suite intera si lancia per ULTIMA, quando nessun file del repo resta da
cambiare (la cancellazione di `SESSION_NOTES.md` compresa), in background con un monitor ogni cinque
minuti, e si rilancia se un file cambia dopo (WORKFLOW.md § 2). Il build di verifica si fa SEMPRE
sull'ambiente isolato (`.env` punta a Turso di produzione): mai `npm run build` né `npm run dev` nudi. Le
righe di una run reale sul DB isolato si esportano PRIMA di un cancello: `npm run e2e` e `ci:local`
ricreano `.e2e/e2e.db`.
LIMITI (misurati il 2026-11-29, prima della 09a): `CLAUDE.md` 14.615 caratteri su un tetto di 40.000, nella
misura della regola 3 dell'indice (caratteri Unicode senza CR, mai `wc -c`: `node -e
"console.log([...require('fs').readFileSync('CLAUDE.md','utf8').replace(/\r/g,'')].length)"`); è un
indice: una spec vi scrive una riga per funzione e il dettaglio va nella guida (regola 3). Ogni spec
dichiara nel § 9 i caratteri aggiunti e tolti, e la voce `Last Updated` sostituisce la precedente (1.081
caratteri oggi su un tetto di 1.100, regola 11) — la catena regge solo se ogni spec rispetta il suo
saldo, quindi si rimisura a ogni ritiro; `AGENTS.md` 487 righe (`wc -l AGENTS.md`; tetto 600 e saldo
zero, D-22; una riga in più è ammessa solo alla 09a, T-102; tiene l'albero dei file, una riga per gruppo:
un file nuovo entra nella riga del suo gruppo); le guide in `doc/guide/` hanno un tetto di 400 righe per
file (`wc -l doc/guide/*.md`: `valutazione.md` 356, la più vicina al tetto finché la 09a non ne sposta il
§ 5, righe 211–303 oggi, in `dataset.md`; poi `portafoglio.md` 81, `monitor.md` 72, `collaudo.md` 59,
`yahoo.md` 37, `dipendenze.md` 31, `shell.md` 24, `analisi-salvate.md` 21, `advisor.md` 16; D-57: oltre,
la spec che sfora spezza per tema); `DESIGN.md` 312 righe e `PRODUCT.md` 55 righe, rigenerati nella 08b
(DESIGN.md solo dalla skill); senza tetto `README.md` (500 righe) e l'indice (846 righe). Se sfori, NON
tagliare in chiusura: dimmelo e proponi lo scorporo come sessione a parte.

⚠️ NON: riassumere una spec dentro un documento che resta · lasciare un rimando a un
file che non esiste più · cancellare date · ritirare senza i segnali (e senza il DDL
speso) · ritirare l'indice finché una spec vive · cominciare la spec successiva prima di
aver ritirato questa · lasciare un dubbio: ogni domanda si fa SUBITO con AskUserQuestion.

Alla fine: riassumi il diff; le occorrenze riscritte per categoria; che cosa hai
travasato e dove; che cosa ha trovato la verifica; l'esito del grep dello stato; qual è
la prossima spec e se i suoi prerequisiti sono in piedi. Se hai corretto codice,
scrivilo anche in CLAUDE.md § Last Updated: i segnali passati valgono per il codice di PRIMA,
e sul nuovo sono da rifare dopo il deploy. Poi chiedimi l'OK per il commit: sul branch di sessione,
aperto da quello attivo prima della prima modifica (WORKFLOW.md), un solo commit. Qui il branch è
`chore/retire-spec-<NN>` da `develop`, la PR va su `develop` e mai su `main`, e la riga «Model: … · effort
…» del commit porta la stessa coppia del commit d'implementazione (WORKFLOW.md regola 10).
---
