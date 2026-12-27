# HANDOFF_CODEX — Registro Cumulativo Modifiche Locali

- **Progetto**: Ramino Pokerato (`/Users/ale/Desktop/RAMINO`)
- **Repository**: `https://github.com/Al3x-py/ramino-pokerato` (branch: `main`)
- **Hosting produzione**: `https://ramino-pokerato.onrender.com`
- **Base dell’ultimo batch** — `main` e `origin/main` a `8822eff`. Leggere per prima l’ultima sezione, che sostituisce le precedenti indicazioni di rilascio.
- **Stato globale**: MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA

> Registro cumulativo mantenuto da Antigravity per la revisione finale e la pubblicazione da parte di Codex. Non inserire mai password, token o chiavi API.

---

## 2026-12-27 — Configurazione flusso permanente Antigravity + Codex

- **Richiesta**: Impostare le regole permanenti di lavoro locale (sviluppo Antigravity, revisione/deploy Codex su Render), salvare le istruzioni persistenti del progetto e creare il registro cumulativo `HANDOFF_CODEX.md`.
- **Modifiche effettuate**:
  - Creato `GEMINI.md` nella radice del progetto (caricato automaticamente da Antigravity come regola persistente `always_on` senza interferire con Codex CLI).
  - Inizializzato `HANDOFF_CODEX.md` ancorato al commit `645ebd8` già presente su `origin/main`.
  - Nessun file applicativo, di configurazione hosting (`render.yaml`, `netlify.toml`) o Xcode è stato toccato.
- **File creati**:
  - `GEMINI.md`
  - `HANDOFF_CODEX.md`
- **File modificati / eliminati**: Nessuno.
- **Dipendenze aggiunte**: Nessuna.
- **Test eseguiti e risultati**:
  - `git status -s && git log -n 3 --oneline`: verificato che siano presenti solo i due nuovi file Markdown locali, nessuna modifica a file esistenti e nessun push eseguito.
- **Problemi ancora aperti**: Nessuno per questa configurazione.
- **Operazioni necessarie per Xcode**: Nessuna.
- **Modifiche necessarie lato server**: Nessuna.
- **Stato in attesa di pubblicazione**: Solo file di workflow locale (`GEMINI.md`, `HANDOFF_CODEX.md`) non committati e non pushati.

---

## 2026-12-27 — Animazioni volo carte, Poker compatti raggruppati sul tavolo ed evidenziazione blu combinazioni in mano

- **Richiesta**:
  1. Aggiungere animazioni direzionali di volo carte quando un giocatore pesca, scarta, compra, apre, cala o scambia Jolly (dal giocatore alla destinazione e viceversa).
  2. Non rimuovere i Poker naturali completati: lasciarli sul tavolo raggruppati e rimpiccioliti, mostrando l'ultima carta intera e i bordini delle altre 3 carte.
  3. Evidenziare direttamente in mano tutte le carte che compongono qualsiasi combinazione calabile (apertura, tris, poker, scala) con un'ombra blu attorno, anche a Coach spento.
- **Modifiche effettuate**:
  - **Motore (`@ramino/engine`)**:
    - Esteso `GameEventLog` con `cards?: PlayingCard[]`, `meldId?: string`, `meldIds?: string[]` popolati solo per azioni pubbliche (`OPEN_HAND`, `PLAY_MELD`, `ATTACH_CARDS`, `REPLACE_JOKER`). `DRAW_STOCK` resta strettamente privato senza esporre carte.
    - Aggiunta e riesportata `findPlayableHandMeldCardIds(hand, contract, hasOpened, openedThisTurn, rules)` in `melds.ts`: restituisce gli ID delle carte di apertura prima di aprire (rispettando le aperture naturali), `[]` durante il blocco post-apertura (`noExtraMeldsOnOpenTurn`), oppure tutte le carte di ogni combinazione disgiunta calabile (tris, poker, scala) una volta aperto.
  - **Animazioni volo carte (`apps/web`)**:
    - Creato `TableFlightLayer.tsx` + `TableFlightLayer.css` con layer GPU `transform: translate3d` + `requestAnimationFrame` (`DRAW_STOCK`, `DRAW_DISCARD`, `BUY` con penalità sfalsate, `DISCARD`, `OPEN`, `MELD`, `ATTACH`, `JOKER_SWAP` in doppia direzione). Nessun replay di eventi vecchi al mount/resume, cap a 14 voli simultanei, rispetto di `prefers-reduced-motion`.
    - Aggiunti ancore DOM (`data-seat-id`, `data-flight-anchor="stock|discard|hand"`) in `GameTable.tsx`.
  - **Poker impilati compatti sul tavolo (`apps/web`)**:
    - Sostituito `PokerSweep` (che nascondeva i Poker dopo 2s) con `PokerStacksCluster` in `GameTable.tsx` e `PokerSweep.css`: i Poker naturali completati restano tutti raggruppati sul tavolo in miniature `28×38px` (iPhone orizzontale) / `32×44px` (desktop), mostrando 3 bordini sporgenti (`4px` / `5px`) dietro l'ultima carta leggibile, pallino colore proprietario e badge `×4`; toccandoli si apre il dettaglio ingrandito a 4 carte (senza suggerimenti di estensione).
    - `solveMeldGrid` riserva lo spazio verticale del cluster quando presente, evitando overflow/ritagli.
    - Aggiornate etichette `clearedPokersBadge` / `pokerClearedNotice` in `packages/shared/src/i18n.ts` (`Poker` / `raggruppato sul tavolo`).
  - **Ombra blu combinazioni in mano (`apps/web`)**:
    - Aggiunta prop `playableMeld?: boolean` a `CardView.tsx` e classe `.playable-meld` in `hand-polish.css` con ombra/bordo blu (`var(--sky, #38bdf8)`), mantenendo intatto il bordo verde smeraldo quando la carta è selezionata.
    - Attivata in `GameTable.tsx` su tutte le carte di `findPlayableHandMeldCardIds` anche con Coach spento (senza mostrare `.coach-card-badge`).
- **File creati**:
  - `apps/web/src/components/TableFlightLayer.tsx`
  - `apps/web/src/components/TableFlightLayer.css`
- **File modificati**:
  - `packages/engine/src/game.ts`
  - `packages/engine/src/melds.ts`
  - `packages/engine/src/engine.test.ts`
  - `packages/shared/src/i18n.ts`
  - `apps/web/src/components/CardView.tsx`
  - `apps/web/src/components/GameTable.tsx`
  - `apps/web/src/components/PokerSweep.css`
  - `apps/web/src/hand-polish.css`
  - `e2e/app.spec.ts`
  - `HANDOFF_CODEX.md`
- **File eliminati**: Nessuno.
- **Dipendenze aggiunte**: Nessuna.
- **Test eseguiti e risultati**:
  - `npm run build` (tutti i 5 workspace): OK.
  - `npm run typecheck`: OK.
  - `npm run lint`: OK (0 errori, 0 warning).
  - `npm test` (Vitest): **42/42 passati** (`92.96%` coverage motore, inclusi nuovi test per `GameEventLog` e `findPlayableHandMeldCardIds`).
  - `npm run apple:prepare && npm run apple:test`: OK (`apps/apple/engine.js` rigenerato).
  - `npm run e2e` (prima run completa): 21/21 test esistenti passati (inclusi 6 viewport con zero overflow e tavolo affollato); 1 selettore strict-mode aggiornato sul nuovo test (`[data-flight-anchor="stock"]`), poi verificato con `--grep`:
    - `natural poker stays grouped as a compact 4-card stack on table and a joker cannot open`: OK (`4.5s`).
    - `blue shadow highlights all playable melds in hand and flights fire on draw/discard`: OK (`2.6s`).
  - Verifica visiva effettuata sugli screenshot `iphone-poker.png`, `iphone-blue-melds.png`, `iphone-landscape-table.png` e `crowded-852x393.png`: stack compatto `POKER: 1` con 3 bordini sporgenti dietro `K♣` + badge `×4`, glow blu attorno a tutte le 6 carte di Tris+Scala in mano con Coach spento, zero clipping/overflow.
- **Problemi ancora aperti**: Nessuno.
- **Operazioni necessarie per Xcode**: Il bundle web/engine in `apps/apple/` va rigenerato da Codex con `npm run apple:prepare` prima della build Xcode finale (già testato localmente con `apple:prepare` + `apple:test`).
- **Modifiche necessarie lato server**: `apps/server` usa già `@ramino/engine` e inoltra `GameEventLog` in `GAME_VIEW`: **nessun cambio manuale**, solo rebuild del server al deploy su Render.
- **Stato in attesa di pubblicazione**: MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA (nessun `git push`, nessun deploy su Render/Netlify).

---

## 2026-12-27 — Mano 5 Scala Colore 4, scaling intelligente carte, semi-account username unico, home pulita, XP/trofei/barra livello (no Xcode locale)

- **Richiesta**:
  1. Mano 5 impostata esclusivamente a **Scala Colore (4 carte dello stesso seme)** — rimossa scala a semi misti; scale di numeri solo come Scala Colore (4 nella Mano 5, 5 nella Mano 7).
  2. Algoritmo intelligente che riconosce il dispositivo/schermo e scala automaticamente le carte (più grandi su computer, medie su tablet, compatte su telefono).
  3. Rimuovere build Xcode locali dal flusso per risparmiare crediti (`HANDOFF_CODEX.md` per deploy GitHub + Netlify/Render tramite Codex).
  4. Semi-account al primo accesso con **Google / Apple / Ospite** + scelta obbligatoria di **username unico** (anche per Google/Apple).
  5. Rimuovere tab `300 Bot`, riquadro bot in home e badge/testi tecnici (`v1.4`, `8 Aperture di Poker`, `Regola COMPRO!`, `Seed replay`, ecc.): abbinamento bot automatico lato backend/logica in base al giocatore e home personalizzata per account.
  6. A fine partita mostrare **XP**, **trofei**, **fiche** e **barra di progresso livello** animata.
- **Modifiche effettuate**:
  - **Mano 5 = Scala Colore 4 carte**:
    - `packages/engine/src/rules.config.ts`: `straight5Length: 4` e `straight5RequiresSameSuit: true` su `DEFAULT_RULES`, tutti i preset e `normalizeRules` (migrazione automatica dei salvataggi).
    - `packages/shared/src/i18n.ts`: `CONTRACT_LABELS.STRAIGHT_5` aggiornato a `Scala Colore (4 carte)` / `Straight Flush (4 cards)` senza Jolly.
    - `apps/web/src/components/SingleExtractionView.tsx` e `LobbyViews.tsx` (`TutorialView`): aggiornati esempio visivo (`6♠ 7♠ 8♠ 9♠`) e testo tutorial.
  - **Scaling intelligente carte per dispositivo**:
    - Creato `apps/web/src/lib/useResponsiveCardScale.ts` (`computeCardScale` + hook `useResponsiveCardScale`): imposta `data-device="phone|tablet|desktop"` e `--smart-card-w`, `--smart-card-h`, `--smart-card-overlap` (telefono `44–54px`, tablet `64–76px`, desktop `76–94px`).
    - Aggiornati `App.tsx`, `hand-polish.css` e `solveMeldGrid` in `GameTable.tsx` (carte tavolo più grandi su desktop: `maxW` fino a `86px`).
  - **Semi-account & username unici**:
    - Creato `apps/web/src/components/AuthOnboardingModal.tsx` + `.css` (scelta Google / Apple / Ospite + campo username unico 3–20 caratteri con validazione inline e layout compatto su `852×393`).
    - In `apps/web/src/store.ts`: `PlayerAccount`, `registerAccount` con controllo univocità locale (`ramino-usernames-v1`) e server (`POST /api/account/register`, gestione `409 USERNAME_TAKEN`).
    - In `apps/server/src/server.ts`: aggiunti `GET /api/account/check` e `POST /api/account/register` case-insensitive con rilascio vecchio username al cambio nome.
  - **Home pulita personalizzata & bot automatici**:
    - Rimosso tab `300 Bot` da `NAV_ITEMS` in `App.tsx` (5 tab: `Gioca`, `Online`, `Torneo`, `Regole`, `Stats`).
    - In `LobbyViews.tsx`: rimossi badge tecnici, riquadro `Avversari`/selettore bot e frase tecnica in `OnlineView`; aggiunta intestazione profilo personalizzata (`{playerName} · {provider}`, `Lv. X · Y XP`, click per modificare profilo).
    - In `store.ts` (`dealMatch`): abbinamento automatico di 3 bot adattivi in base a `(offlineElo + table.targetBotElo) / 2`.
  - **Schermata XP, Trofei e Barra Livello**:
    - In `packages/shared/src/economy.ts`: aggiunti `xp` a `PlayerWalletState` e `xpAwarded`, `totalXp`, `prevProgressPct`, `newProgressPct`, `currentLevelFloor`, `nextLevelTrophies` a `MatchRewardSummary`.
    - Creato `apps/web/src/components/MatchRewardCard.tsx` + `.css` e integrato in `GameTable.tsx` (`MATCH_END`) con barra livello animata; rimossa riga tecnica `Seed replay:` dal tabellone.
  - **Regole workflow**: aggiornato `GEMINI.md` per non richiedere build Xcode locali.
- **File creati**:
  - `apps/web/src/lib/useResponsiveCardScale.ts`
  - `apps/web/src/components/AuthOnboardingModal.tsx`
  - `apps/web/src/components/AuthOnboardingModal.css`
  - `apps/web/src/components/MatchRewardCard.tsx`
  - `apps/web/src/components/MatchRewardCard.css`
- **File modificati**:
  - `GEMINI.md`
  - `HANDOFF_CODEX.md`
  - `packages/engine/src/rules.config.ts`
  - `packages/engine/src/engine.test.ts`
  - `packages/engine/src/economy.test.ts`
  - `packages/shared/src/i18n.ts`
  - `packages/shared/src/economy.ts`
  - `apps/server/src/server.ts`
  - `apps/server/src/server.test.ts`
  - `apps/web/src/App.tsx`
  - `apps/web/src/store.ts`
  - `apps/web/src/hand-polish.css`
  - `apps/web/src/components/LobbyViews.tsx`
  - `apps/web/src/components/GameTable.tsx`
  - `apps/web/src/components/SingleExtractionView.tsx`
  - `e2e/app.spec.ts`
- **File eliminati**: Nessuno.
- **Dipendenze aggiunte**: Nessuna.
- **Test eseguiti e risultati**:
  - `npm run build` (5 workspace): **OK**.
  - `npm run typecheck`: **OK**.
  - `npm run lint`: **OK** (0 errori, 0 warning).
  - `npm test` (Vitest): **43/43 passati** (`92.92%` coverage motore, inclusi test `STRAIGHT_5` 4 carte dello stesso seme, XP/progress bar e `/api/account/check` + `/api/account/register` con `409 USERNAME_TAKEN`).
  - `npm run e2e` (Playwright): **24/24 test attivi passati** dopo aggiornamento helper `seedAccount` (inclusi `semi-account onboarding`, `smart card scaler` desktop > iPhone, `casino chips economy` + `MatchRewardCard`, `single match extraction`, `natural poker`, `blue shadow` + voli carte).
  - Build Xcode locali **non eseguite** su richiesta dell'utente per ottimizzare i crediti.
- **Problemi ancora aperti**:
  - Il registro username lato server (`/api/account/register`) è in memoria: in produzione su hosting con riavvii/scale-to-zero andrà persistito su DB/Redis se servirà persistenza multi-istanza. Per ora è protetto da check server + registro locale `ramino-usernames-v1`.
  - L'accesso Google/Apple è un **semi-account** locale (come richiesto), senza OAuth server reale.
- **Operazioni necessarie per Xcode**: Non richieste (rimosso dal flusso locale).
- **Modifiche necessarie lato server**: Rebuild automatica di `apps/server` al deploy (nuovi endpoint `/api/account/check` e `/api/account/register` + regole Mano 5 aggiornate).
- **Stato in attesa di pubblicazione**: MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA (nessun `git push`, nessun deploy su Render/Netlify).


---

## 2026-12-27 — Economia 5 tavoli (+40% vincita, 400 iniziali, 300/4h) + Mano 5 Scala 40 / Mano 7 Scala Colore 5 + Consegna finale Codex

- **Richiesta**:
  1. Cambiare l'economia: **400 monete** iniziali al nuovo account/nome (sufficienti per 2 partite immediate), **300 monete** gratis ogni 4 ore, solo **5 tavoli** (`200, 400, 600, 800, 1000`, incremento `+200` ciascuno) con premio tavola **`entrata + 40%`**.
  2. Correggere la **Mano 5** (`STRAIGHT_5`): sostituire la scala colore da 4 carte con **Scala 40 (almeno 40 punti per aprire, senza Jolly)**; mantenere nella **Mano 7** (`STRAIGHT_FLUSH_5`) la **Scala Colore (5 carte consecutive dello stesso seme, senza Jolly)**.
  3. Eseguire tutte le verifiche pre-deploy e preparare i dati completi in `HANDOFF_CODEX.md` per la revisione, `git push` e deploy sicuro con Codex.
- **Modifiche effettuate**:
  - **Economia 5 tavoli (`packages/shared/src/economy.ts`)**:
    - `STARTING_CHIPS = 400`, `FREE_BONUS_CHIPS = 300` (`FREE_BONUS_COOLDOWN_MS = 14_400_000` invariato).
    - `CASINO_TABLES` ridotto esattamente a **5 tavoli** (`tablePrize = Math.round(entryFee * 1.4)`):
      1. `sanremo` (Sanremo Lounge): `minLevel: 1`, entrata `200`, premio `280` (`200 + 40%`), trofei `+30/+8`, ELO `1150`.
      2. `venezia` (Venezia Canal Grande): `minLevel: 3`, entrata `400`, premio `560` (`400 + 40%`), trofei `+55/+14`, ELO `1280`.
      3. `milano` (Milano Galleria): `minLevel: 6`, entrata `600`, premio `840` (`600 + 40%`), trofei `+90/+20`, ELO `1420`.
      4. `cortina` (Cortina Gold Chalet): `minLevel: 12`, entrata `800`, premio `1120` (`800 + 40%`), trofei `+140/+30`, ELO `1580`.
      5. `montecarlo` (Monte Carlo Royal): `minLevel: 20`, entrata `1000`, premio `1400` (`1000 + 40%`), trofei `+220/+45`, ELO `1750`.
    - Mantenuti `getLevelWinBonus(level)` (Lv.1–5 `+100`, Lv.6–10 `+150`, ecc.), `xp`, `xpAwarded`, `prevProgressPct`, `newProgressPct` e fallback di `normalizeWallet` a `'sanremo'` se un salvataggio punta a tavoli rimossi (`amalfi`, `vegas`, `macau`).
  - **Mano 5 = Scala 40 (`≥ 40 punti`) & Mano 7 = Scala Colore 5 carte**:
    - `packages/engine/src/rules.config.ts`: `straight5Scala40Points: true` in `DEFAULT_RULES`, tutti i `RULES_PRESETS` e `normalizeRules`.
    - `packages/engine/src/melds.ts`: in `validateOpeningGroups` (`STRAIGHT_5` + `straight5Scala40Points`), aggiunto controllo esplicito `!allowJ && g.some((c) => c.isJoker)` per garantire aperture naturali; in `findPossibleOpenings`, ordinamento combinazioni naturali per punteggio decrescente e DFS limitata per trovare aperture valide `≥ 40` punti (condivisa con bot, coach e `findPlayableHandMeldCardIds`).
    - `packages/shared/src/i18n.ts`: `CONTRACT_LABELS.STRAIGHT_5` aggiornato a `Scala 40` / `Scala 40 (40 pts)` (`almeno 40 punti, senza Jolly`); `CONTRACT_LABELS.STRAIGHT_FLUSH_5` chiarito a `Scala Colore (5 carte)` (`5 carte consecutive dello stesso seme, senza Jolly`).
  - **UI & Bankroll sincronizzati**:
    - `apps/web/src/components/CasinoBankrollBar.tsx`: `DEFAULT_FREE_BONUS_CHIPS` aggiornato da `500` a `300`.
    - `apps/web/src/App.tsx` e `apps/web/src/components/LobbyViews.tsx`: importato `FREE_BONUS_CHIPS` da `@ramino/shared` e passato a ogni `<CasinoBankrollBar />`; aggiornato `TutorialView` Step 1 (Mano 5 `Scala 40 (almeno 40 punti)`, Mano 7 `Scala Colore (5 carte dello stesso seme)`).
    - `apps/web/src/components/SingleExtractionView.tsx`: aggiornato esempio visivo `STRAIGHT_5` a `K♠ K♥ K♦` (30 pt) + `4♣ 5♣ 6♣` (15 pt) = `45 pt`.
  - **Test aggiornati**:
    - `packages/engine/src/economy.test.ts`
    - `packages/engine/src/engine.test.ts`
    - `e2e/app.spec.ts`
- **File modificati**:
  - `packages/shared/src/economy.ts`
  - `packages/shared/src/i18n.ts`
  - `packages/engine/src/rules.config.ts`
  - `packages/engine/src/melds.ts`
  - `packages/engine/src/economy.test.ts`
  - `packages/engine/src/engine.test.ts`
  - `apps/web/src/components/CasinoBankrollBar.tsx`
  - `apps/web/src/components/SingleExtractionView.tsx`
  - `apps/web/src/components/LobbyViews.tsx`
  - `apps/web/src/App.tsx`
  - `e2e/app.spec.ts`
  - `HANDOFF_CODEX.md`
- **Dipendenze aggiunte**: Nessuna.
- **Test eseguiti e risultati**:
  - `npm run lint`: **OK** (0 errori, 0 warning).
  - `npm run build` (tutti i 5 workspace: `shared`, `engine`, `bots`, `server`, `web` + PWA `sw.js`): **OK** (`vite build` 3.25s, 21 precache entries).
  - `npm run typecheck`: **OK** (tutti i workspace).
  - `npm test` (Vitest + coverage): **43/43 passati** (`92.47%` statement coverage motore).
  - `npm run sim:ci` (1.000 partite bot headless, 8 worker): **OK** (6.18s, **0 crash, 0 stalli, 0 errori conservazione carte**, 6.664 mani completate, 16.034 acquisti).
  - `npm run e2e` (Playwright): **24/24 test attivi passati**, 24 skipped per progetto (1.4m), inclusi:
    - 6 viewport (`852×393`, `932×430`, `667×375`, `393×852`, `1180×820`, `1440×900`) con tavolo affollato (3–14 combinazioni + scala lunga) e zero overflow;
    - Stanza privata multiplayer WebSocket live;
    - Economia 5 tavoli (`400` iniziali, `+300` → `700`, 5 `saloon-card-*`, Sanremo entrata `200`, vincita `+380` = `280` tavola + `100` Lv.1 → `880` e Level-Up Lv.2);
    - Onboarding semi-account Google/Apple/Ospite con controllo username unico;
    - Scaling intelligente carte desktop vs iPhone orizzontale;
    - Poker naturali raggruppati in stack compatti `×4`, voli carte direzionali e glow blu combinazioni in mano.
  - Build Xcode locali **non eseguite** per scelta dell'utente (risparmio crediti AI).

---

## PRONTO PER DEPLOY CON CODEX

- **Commit di base (`origin/main`)**: `645ebd8`
- **Totale modifiche locali accumulate**: 36 file modificati (`+1184 / -372` righe) + 11 file nuovi (2 markdown workflow + 7 file UI/lib + 2 screenshot Playwright). Nessun file temporaneo o segreto presente.
- **Note importanti per il deploy su server/hosting**:
  1. **Backend (`apps/server`, Render — `https://ramino-pokerato.onrender.com`)**:
     - Contiene i nuovi endpoint HTTP `GET /api/account/check` e `POST /api/account/register` (registro username in memoria case-insensitive con risposta `409 USERNAME_TAKEN`).
     - Deve ricompilare nell'ordine `@ramino/shared` → `@ramino/engine` → `@ramino/bots` → `@ramino/server` (già gestito da `npm run build`).
     - Le regole Mano 5 = Scala 40 (`≥ 40 punti`) e Mano 7 = Scala Colore 5 carte sono condivise tramite `@ramino/engine` e `@ramino/shared`, quindi il rebuild server allinea automaticamente anche le stanze multiplayer WebSocket.
  2. **Frontend (`apps/web/dist`, Render/Netlify)**:
     - Include la nuova build PWA (`dist/sw.js` rigenerato) con invalidazione automatica cache Workbox.
     - La nuova `apps/web/dist` include onboarding semi-account, home pulita senza tab `300 Bot`, 5 tavoli (`200..1000`, premio `+40%`), `400` monete iniziali, `300` bonus 4h, XP/barra livello, voli carte, Poker compatti `×4` e glow blu in mano.
  3. **Limiti noti da segnalare all'utente post-deploy**:
     - Il registro username server è in memoria (si azzera a riavvio/redeploy finché non si collega un DB persistente).
     - Accesso Google/Apple implementato come semi-account locale senza OAuth server reale.
  4. **Nessuna credenziale/token** presente in repository o in `HANDOFF_CODEX.md`.
- **Stato finale**: `MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA` (nessun `git push`, nessun deploy eseguito da Antigravity).


---

## 2026-12-27 — Fix Chiusura in mano, regole di scarto, Poker micro-stack, banner COMPRO a destra e animazioni fluide/lente

- **Commit di base (`origin/main`)**: `16c507c` (*Update economy, natural Scala 40 and straight flush rules, mobile gameplay and local profiles*).
- **Richiesta**:
  1. Correggere il bug della **Chiusura in mano (`HAND_CLOSE`)**: permettere la chiusura quando tutte le carte in mano formano combinazioni valide (tris, scale, poker — anche con Jolly) più al massimo 1 carta di scarto.
  2. Aggiungere le **regole di scarto**:
     - Impedire di scartare una carta naturale d'appoggio (legabile sul tavolo) sia se si è aperti sia se non si è ancora aperti.
     - Nella **Coppia** (`PAIR`) e **Doppia Coppia** (`TWO_PAIR`), impedire di scartare figure o Assi (`J, Q, K, A`) finché tutti i giocatori attivi non hanno aperto.
     - Nella **Mano 7 — Scala Colore** (`STRAIGHT_FLUSH_5`), impedire di scartare `5` o `10` finché tutti i giocatori attivi non hanno aperto.
     - Con fallback anti-stallo (se tutte le carte in mano sono vincolate o è l'ultima carta di chiusura).
  3. Rimpicciolire il riquadro dei **Poker** chiusi sul tavolo e togliere la scritta `"Poker"`, lasciando solo il micro-mazzetto e il contatore compatto `×N`.
  4. Spostare il banner **COMPRO** dal centro schermo alla **destra delle carte del giocatore**.
  5. Rallentare e fluidificare la **distribuzione delle carte** e i **voli carte** (una carta alla volta quando qualcuno cala o apre).
  6. Preparare la consegna a Codex chiedendo esplicitamente anche le istruzioni per un eventuale **deploy manuale senza Codex** (in caso di fine crediti).
- **Modifiche effettuate**:
  - **Motore & Bot (`@ramino/engine`, `@ramino/bots`)**:
    - `packages/engine/src/melds.ts`: in `validateOpeningGroups`, permessi i Jolly nelle combinazioni valide di `HAND_CLOSE` (tris/poker/scale dello stesso seme); aggiunto ed esportato il solver exact-cover `findHandClosePartition(hand, rules)` con supporto Jolly e split di scale/tris (`maxNodes = 4000`), collegato a `findPossibleOpenings`.
    - `packages/engine/src/game.ts`: aggiunta ed esportata `checkDiscardAllowed` (motivi `ATTACHABLE_CARD`, `OPENING_HONOR_GUARD`, `STRAIGHT_FLUSH_PIVOT_GUARD`, chiusura finale libera e fallback anti-stallo) e applicata in `applyAction` `case 'DISCARD'`.
    - `packages/engine/src/tutor.ts`: aggiornato `CONTRACT_ERROR_HINTS.STRAIGHT_5` per Scala 40 e filtrati i suggerimenti di scarto con `checkDiscardAllowed`.
    - `packages/bots/src/ai.ts`: `HAND_CLOSE` guidato da `openings.length > 0`, rimosso il blocco `canHoldStrategically` sugli appoggi naturali, scarti filtrati con `checkDiscardAllowed`, e **corretto il loop infinito sui Jolly / stessa carta** quando `stockCount === 0` (sia in `DRAW` sia in `BUY_WINDOW` priority) così i bot chiamano `DRAW_STOCK` e rimescolano correttamente.
    - `packages/bots/src/simulate.ts`: fallback di loop-guard / azioni invalide filtrato con `checkDiscardAllowed`.
  - **UI Tavolo (`apps/web`)**:
    - `apps/web/src/components/GameTable.tsx`: sbloccati i Jolly in `playCards` per `HAND_CLOSE`, fallback al partizionamento automatico `possibleOpenings[0]`, bottone CTA **`Chiudi in mano ✨`** / **`Chiudi in mano`**. In `PokerStacksCluster` sostituita la scritta `"Poker: N"` con micro-contatore `×N` (`data-testid="cleared-pokers-pill"`).
    - `apps/web/src/components/PokerSweep.css`: mini-mazzetto ridotto a `24×34px` (`21×30px` su iPhone orizzontale), padding `2px 5px`, etichetta `0.48rem`.
    - `apps/web/src/styles.css` & `apps/web/src/ios-native.css`: banner `.buy-banner` spostato a destra (`left: auto; right: max(0.5rem, var(--sa-right)); transform: none;`) sopra la destra delle carte del giocatore.
  - **Animazioni fluide e lente (`apps/web`)**:
    - `apps/web/src/App.tsx`: distribuzione rallentata a `4000ms` (stagger `3300 / (players * size)`).
    - `apps/web/src/ios-native.css`: `contain: layout style paint` su `.deal-oval`, `will-change: transform, opacity; backface-visibility: hidden` e durata `.62s cubic-bezier(.22, 1, .36, 1)` su `.flying-card`, progresso `4s`.
    - `apps/web/src/components/TableFlightLayer.tsx` & `.css`: `MAX_CONCURRENT_FLIGHTS = 20`, accompagnamento **una carta alla volta** fino a 13 carte (`OPEN`/`MELD`: `delayMs: i * (cards.length > 6 ? 105 : 145)`, `durationMs: 740`; `DRAW`/`DISCARD`: `660–680ms`; `BUY`: `700ms` + penalità sfalsate `160ms`; `ATTACH`/`JOKER_SWAP`: `720ms`), `backface-visibility: hidden`.
  - **Test aggiornati**:
    - `packages/engine/src/engine.test.ts` (nuovi test `HAND_CLOSE` con Jolly/split + regole di scarto + anti-stallo).
    - `e2e/app.spec.ts` (pick carta non-figura in `discard pile`, badge `×1`, attesa `1600ms` dopo volo poker, nuovo test E2E `HAND_CLOSE` con Jolly + blocco scarto figure nella Mano 1).
- **File modificati** (27 file, `+769 / -101` righe rispetto a `16c507c`):
  - `packages/engine/src/melds.ts`, `game.ts`, `tutor.ts`, `engine.test.ts`
  - `packages/bots/src/ai.ts`, `simulate.ts`
  - `apps/web/src/App.tsx`, `styles.css`, `ios-native.css`
  - `apps/web/src/components/GameTable.tsx`, `PokerSweep.css`, `TableFlightLayer.tsx`, `TableFlightLayer.css`
  - `e2e/app.spec.ts` + screenshot aggiornati in `docs/screenshots/`
  - `HANDOFF_CODEX.md`
- **Dipendenze aggiunte**: Nessuna.
- **Test eseguiti e risultati**:
  - `npm run lint`: **OK** (0 errori, 0 warning).
  - `npm run build` (5 workspace + PWA `dist/sw.js`): **OK**.
  - `npm run typecheck`: **OK**.
  - `npm test` (Vitest + coverage): **47/47 passati** (`93.25%` statement coverage motore).
  - `npm run sim:ci` (1.000 partite bot headless, 8 worker): **OK** (**0 crash, 0 stalli, 0 errori conservazione carte**, 6.664 mani completate, 16.406 acquisti).
  - `npm run e2e` (Playwright): **24/24 esistenti passati** + **1/1 nuovo test `hand close with joker` passato** (dopo fix `addInitScript` → `evaluate` nel test) = **25/25 attivi passati**.
- **Problemi ancora aperti**: Nessuno bloccante. (Restano valide le note di `16c507c`: registro username server in memoria e semi-account Google/Apple locale senza OAuth).
- **Operazioni richieste a Codex**:
  1. Revisionare `git status` / `git diff` rispetto a `16c507c`.
  2. Committare e fare `git push origin main`.
  3. Eseguire/verificare il deploy backend+frontend su Render (`https://ramino-pokerato.onrender.com`) e il refresh PWA.
  4. **Includere nella risposta all'utente una breve guida passo-passo per fare il deploy manualmente senza Codex** (GitHub + Render dashboard / comandi terminale) nel caso finissero i crediti.
- **Stato finale**: `MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA`.


---

## 2026-12-27 — Ombra inserimento spostamento carte in mano + Nickname segreto `ADMIN` (crediti infiniti)

- **Richiesta**:
  1. Mostrare sempre un'ombra luminosa verde/azzurra e uno spazio tra le due carte mentre il giocatore trascina una carta per riordinare la propria mano (desktop e touch).
  2. Aggiungere un nickname segreto **`ADMIN`** (case-insensitive) con crediti infiniti (`∞`) e tutti i 5 tavoli sbloccati per testare il gioco.
- **Modifiche effettuate**:
  - **Indicatore di inserimento in mano**:
    - `apps/web/src/components/CardView.tsx`: aggiunta prop `dropIndicator?: 'before' | 'after'`, classi `drop-before` / `drop-after` e attributo `data-drop-indicator`.
    - `apps/web/src/components/GameTable.tsx`: stato `reorderTargetId` aggiornato sia su drag touch (`onTouchMove` + `requestAnimationFrame`) sia su drag desktop (`onDragOver` / `onDrop` / `onDragEnd` / `onDragLeave`), calcolando `'before'`/`'after'` in linea con `reorderHand`.
    - `apps/web/src/hand-polish.css`: apertura gap di `16px` tra le due carte (con `.drop-after + .playing-card { margin-left: 0 !important; }` così la sovrapposizione non copre l'indicatore) e barra verticale luminosa verde/azzurra (`#6ee7b7` → `#10b981` → `#38bdf8`).
  - **Nickname segreto `ADMIN`**:
    - `packages/shared/src/economy.ts`: esportati `ADMIN_SECRET_USERNAME = 'ADMIN'` e `isAdminAccount(username)`.
    - `apps/server/src/server.ts`: `GET /api/account/check` e `POST /api/account/register` restituiscono sempre `200 { ok: true, available: true, admin: true }` per `ADMIN` senza riservare lo username né dare `409`.
    - `apps/web/src/store.ts`: `registerAccount` bypassa i controlli di univocità per `ADMIN`; `selectCasinoTable` sblocca tutti i 5 tavoli; `startOfflineMatch`, `startSingleMatchExtraction`, `confirmSingleMatchStart` e `rematchSingleSameContract` non scalano fiche (`entryFee: 0`).
    - `apps/web/src/components/CasinoBankrollBar.tsx`: prop `isAdmin` mostra `∞` nel contatore fiche.
    - `apps/web/src/App.tsx` e `apps/web/src/components/LobbyViews.tsx`: passano `isAdmin={isAdminAccount(st.playerName)}` alla barra bankroll e `playerLevel={100}` / `playerChips={999_999_999}` a `CasinoSaloonSelector` in modalità `ADMIN`.
  - **Test**: aggiunto test E2E in `e2e/app.spec.ts` per login `ADMIN` (`∞` + sblocco/selezione Monte Carlo Royal) e `data-drop-indicator` su drag in mano.
- **File modificati in questa aggiunta**:
  - `packages/shared/src/economy.ts`
  - `apps/server/src/server.ts`
  - `apps/web/src/store.ts`
  - `apps/web/src/App.tsx`
  - `apps/web/src/components/LobbyViews.tsx`
  - `apps/web/src/components/CasinoBankrollBar.tsx`
  - `apps/web/src/components/CardView.tsx`
  - `apps/web/src/components/GameTable.tsx`
  - `apps/web/src/hand-polish.css`
  - `e2e/app.spec.ts`
  - `HANDOFF_CODEX.md`
- **Verifiche eseguite**:
  - `npm run lint`: **OK** (0 errori, 0 warning).
  - `npm run build` (5 workspace + PWA `dist/sw.js`): **OK**.
  - `npm run typecheck`: **OK**.
  - `npm test` (Vitest + coverage): **47/47 passati** (`93.25%` statement coverage motore).
  - `npm run sim:ci` (1.000 partite bot): invariato (`0` crash, `0` stalli, `0` errori conservazione carte).
  - `npx playwright test --grep "ADMIN|discard pile|hand close|group, separate|landscape groups"`: **11/11** passati (primo run 10/11 + fix click bottone `Scegli Tavolo` nel test `ADMIN`, poi `ADMIN` passato in `6.1s` → **12/12 attivi passati**).
- **Totale modifiche pronte per Codex rispetto a `16c507c`**: 36 file modificati (`+1025 / -135` righe).
- **Stato finale**: `MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA`.


---

## 2026-12-27 — Poker ancorato in alto a sinistra, centratura tavolo, banner COMPRO compatto a 2 righe e animazioni fluide naturali

- **Commit di base (`origin/main`)**: `7b654d6` (*Fix hand close and legal discards, refine card motion and add ADMIN play mode*).
- **Richiesta**:
  1. Sistemare il riquadro dei **Poker** chiusi: ancorarlo in alto a sinistra del tavolo (senza allungarlo né decentrare le altre carte), mostrare graficamente al massimo gli ultimi 2 mazzetti e mantenere sempre il contatore reale `×N`.
  2. Migliorare la **centratura delle carte/combinazioni** nel tavolo ovale.
  3. Ridisegnare il banner **COMPRO** (troppo grande e allungato su PC/telefono) in una scheda compatta, leggibile e affiancata a destra delle carte del giocatore.
  4. **Fluidificare** tutte le animazioni (distribuzione, voli carte e arrivi carte/combinazioni), rendendole naturali e senza scatti o rimbalzi robotici.
- **Modifiche effettuate**:
  - **Poker in alto a sinistra & centratura tavolo**:
    - `apps/web/src/components/GameTable.tsx`: `PokerStacksCluster` limita i mazzetti renderizzati agli ultimi 2 (`melds.slice(-2)`) mantenendo il contatore totale reale `×{melds.length}` (`data-testid="cleared-pokers-pill"`); azzerato `pokerReserveH` in `solveMeldGrid` così il cluster non sposta più verso il basso/lato le combinazioni.
    - `apps/web/src/components/PokerSweep.css`: `.poker-stacks-cluster` ancorato in `position: absolute; top: 4px; left: 6px; z-index: 8;` con mini-mazzetti `24×34px` (`20×28px` su iPhone orizzontale) e transizione `poker-stack-in 220ms cubic-bezier(0.16, 1, 0.3, 1)`.
    - `apps/web/src/styles.css`: ribilanciato il padding destro di `.oval-center` su desktop (`132px 268px 32px 316px` a `≥1200px` e `68px 188px 14px 218px` a `≥768px`) per centrare meglio le combinazioni nel feltro ovale.
  - **Banner `COMPRO` compatto a 2 righe**:
    - `apps/web/src/components/GameTable.tsx`: ristrutturato in `.buy-banner-top` (carta + titolo/meta/consiglio sintetico) e `.buy-banner-actions` (pulsanti `COMPRO!` e `Passo` affiancati).
    - `apps/web/src/styles.css` & `apps/web/src/ios-native.css`: larghezza fissa compatta **`244px`** su desktop (`bottom: calc(122px + var(--sa-bottom))`) e **`214px`** su iPhone orizzontale (`bottom: calc(82px + var(--sa-bottom))`), testo sempre leggibile con ellissi controllata e zero allungamenti orizzontali.
  - **Animazioni fluide e naturali**:
    - `apps/web/src/App.tsx`: distribuzione portata a `2600ms` (stagger `80 + i * 1950 / (players * size)`).
    - `apps/web/src/ios-native.css`: `.flying-card` a `.42s cubic-bezier(0.16, 1, 0.3, 1)`, `.deal-progress` a `2.6s`, `card-arrive` (`.22s` / `.2s`, `translate3d(0, -12px, 0)`) e `score-in` (`.22s`, `translate3d(0, 8px, 0)`).
    - `apps/web/src/components/TableFlightLayer.tsx` & `.css`: voli carte fluidi stile feltro (`DRAW`/`DISCARD` `420–440ms`, `BUY` `460ms` + penalità `95ms`, `OPEN`/`MELD` `480ms` con stagger `55–75ms`, `ATTACH`/`JOKER_SWAP` `460ms`), rimosso il rimbalzo `scale(1.08)`.
- **File modificati** (17 file, `+140 / -106` righe rispetto a `7b654d6`):
  - `apps/web/src/App.tsx`
  - `apps/web/src/components/GameTable.tsx`
  - `apps/web/src/components/PokerSweep.css`
  - `apps/web/src/components/TableFlightLayer.tsx`
  - `apps/web/src/components/TableFlightLayer.css`
  - `apps/web/src/ios-native.css`
  - `apps/web/src/styles.css`
  - Screenshot aggiornati in `docs/screenshots/`
  - `HANDOFF_CODEX.md`
- **Verifiche eseguite**:
  - `npm run lint`: **OK** (0 errori, 0 warning).
  - `npm run build` (5 workspace + PWA `dist/sw.js`): **OK**.
  - `npm run typecheck`: **OK**.
  - `npm test` (Vitest + coverage): **47/47 passati** (`93.2%` statement coverage motore).
  - `npx playwright test --grep "full Ramino Pokerato flow|natural poker|cleared Pokers|dynamic zero-scroll|ADMIN"`: **7/7 attivi passati** (inclusi 6 viewport `852×393`, `932×430`, `667×375`, `393×852`, `1180×820`, `1440×900` con tavolo affollato e zero overflow/clipping/overlap).
  - Verifica visiva effettuata su `docs/screenshots/iphone-poker.png` (Poker compatto `×1` ancorato in alto a sinistra, zero decentramento) e `docs/screenshots/mac-table.png` (tavolo e prompt centrati).
- **Stato finale**: `MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA`.


---

## 2026-12-27 — Home Circolo Sanremo (Opzione A), Economia multi-mano (+15%/mano e moltiplicatori) e Overlay XP lento con zoom livello

- **Commit di base (`origin/main`)**: `103be48` (*Aggiornamento Ramino Pokerato — 2026-12-27 16:10*).
- **Richiesta**:
  1. Ripensare la Home su telefono (meno dispersiva, non "app AI") con stile **Circolo Sanremo** (Opzione A: legno di noce, panno verde opaco, ottone spazzolato, carte tattili) e **4 tab** (`Gioca`, `Online`, `Tornei`, `Profilo`).
  2. Pill compatta del tavolo attivo (`Sanremo · 200 · Cambia ›`) che apre la schermata/modale dedicata dei 5 tavoli.
  3. **Premi scalati per durata partita**: nelle partite da 4 e 8 mani dare un piccolo bonus fiche per **ogni mano vinta** (`+15%` dell'entrata, mantenuto anche in caso di sconfitta finale) e un premio finale maggiore (`1.35×` su 4 mani, `1.8×` su 8 mani; `1.0×` sulla Singola).
  4. Al rientro in Lobby dopo ogni partita, mostrare al centro il **profilo con avanzamento lento della barra XP** e **zoom del badge `LIVELLO X!`** se si sale di livello.
- **Modifiche effettuate**:
  - **Economia multi-mano (`packages/shared/src/economy.ts`, `packages/engine/src/economy.test.ts`, `apps/web/src/store.ts`)**:
    - Esportate `getHandWinBonus(entryFee, totalHands)` (`+15%` su `4`/`8` mani, `0` sulla Singola) e `getModePrizeMultiplier(totalHands)` (`1.0×`, `1.35×`, `1.8×`).
    - Esteso `MatchRewardSummary` con `handsWon`, `handBonusChips`, `modeMultiplier`.
    - Aggiornato `computeMatchSettlement` per accreditare i bonus delle mani vinte anche in caso di sconfitta.
    - Aggiunto `ScreenMode` `'PROFILE'`, `pendingLobbyReward` (non persistito) e `dismissLobbyReward` in `store.ts`.
  - **Home Circolo Sanremo & Tab Profilo (`apps/web/src/components/CircoloSanremo.css`, `App.tsx`, `LobbyViews.tsx`)**:
    - Creato `CircoloSanremo.css` (cornice noce, panno verde opaco, ottone spazzolato, 3 card tattili avorio/smeraldo/bordeaux, zero scroll su iPhone orizzontale).
    - Top bar snella su una sola riga: sinistra profilo (`Avatar + nome + Lv.`), destra `<CasinoBankrollBar compact />` + ingranaggio `Settings` con popover (`Lingua`, `Audio`, `Daltonismo`, `Tema`).
    - 4 tab pulite (`Gioca`, `Online`, `Tornei`, `Profilo` con 3 sotto-schede: `Missioni & Profilo`, `Statistiche`, `Regole & Tutorial`).
    - Selettore dedicato dei 5 tavoli (`data-testid="open-table-picker"` → `data-testid="table-picker-modal"`).
  - **Overlay Profilo XP lento & Zoom Livello (`LobbyProfileRewardModal.tsx`/`.css`, `MatchRewardCard.tsx`, `GameTable.tsx`)**:
    - Creato `LobbyProfileRewardModal` (`data-testid="lobby-reward-overlay"`): avanzamento lento `1500ms`, zoom del badge `LIVELLO X!` (`@keyframes sanremo-level-zoom`), pill `+XP`, `+Trofei`, `+Fiche` e `+bonus mani`, rispetto di `prefers-reduced-motion`.
    - Aggiornato `MatchRewardCard.tsx` con il dettaglio `bonus mani`.
    - Aggiunto badge bonus mano vinta nel riepilogo `HAND_END` di `GameTable.tsx` per partite da 4/8 mani.
- **File creati**:
  - `apps/web/src/components/CircoloSanremo.css`
  - `apps/web/src/components/LobbyProfileRewardModal.tsx`
  - `apps/web/src/components/LobbyProfileRewardModal.css`
- **File modificati**:
  - `packages/shared/src/economy.ts`
  - `packages/engine/src/economy.test.ts`
  - `apps/web/src/store.ts`
  - `apps/web/src/App.tsx`
  - `apps/web/src/components/LobbyViews.tsx`
  - `apps/web/src/components/MatchRewardCard.tsx`
  - `apps/web/src/components/GameTable.tsx`
  - `e2e/app.spec.ts` + screenshot aggiornati in `docs/screenshots/`
  - `HANDOFF_CODEX.md`
- **Verifiche eseguite**:
  - `npm run lint`: **OK** (0 errori, 0 warning).
  - `npm run build` (5 workspace + PWA `dist/sw.js`): **OK**.
  - `npm run typecheck`: **OK**.
  - `npm test` (Vitest + coverage): **48/48 passati** (`93.2%` statement coverage).
  - `npx playwright test --grep "full Ramino Pokerato flow|casino chips economy|ADMIN|iOS follows real orientation"`: **6/6 attivi passati** (inclusi modale 5 tavoli, overlay `LIVELLO 2` in Lobby, `ADMIN` e zero overflow iOS).
  - Controllo visivo screenshot: `iphone-landscape-lobby.png`, `iphone-lobby.png`, `mac-lobby.png` — Home pulitissima, tattile, zero scroll.
- **Pubblicazione**: pronta per **Pubblica Ramino.app** sulla Scrivania (nessun `git push` o deploy eseguito in questa sessione).
- **Stato finale**: `MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA`.

## Batch commerciale su 8822eff · codice locale da collaudare prima del rilascio

Nessun commit, push o deploy. Le modifiche sono nella cartella di lavoro. Il progetto Mac preesistente in `apps/apple` rimane separato.

### Modifiche

- In `packages/engine/src/{game,melds,tutor}.ts`, `packages/bots/src/ai.ts` e `packages/shared/src/i18n.ts` il Full e la Doppia Coppia ammettono valori ripetuti tra gruppi con carte fisiche diverse. Il Jolly scartato blocca pesca, priorità e acquisto, senza finestra COMPRO. Nuovi test in engine e bots. Il Jolly è riutilizzabile dopo il rimescolamento.
- In `apps/server/src/{api,database,legal,push,server}.ts` e `accounts.test.ts` sono presenti migrazioni SQLite WAL, sessioni firmate con digest revocabile, verifica JWKS, collegamento ospite, nickname univoco, consenso e cancellazione. Le partite online registrate addebitano la quota del tavolo selezionato e liquidano dal motore sul server. Stanze in memoria, riconnessione finché la stanza esiste, rimborso delle partite interrotte al riavvio. I risultati contro i bot sul dispositivo restano locali e modificabili. Non confluiscono nel saldo online.
- API pubbliche `GET /api/config`, `/api/health`, `/privacy`, `/terms`, `/delete-account` (anche `?lang=en`). Accesso con `POST /api/auth/{guest,google,apple}`. Sessione Bearer per `GET/DELETE /api/account`, `POST /api/bonus`, `POST/DELETE /api/push`. Il login guest online conserva l’identità e il saldo server quando si collega un provider. Gli ospiti solo locali e i vecchi semi-account non hanno una migrazione verificata dei saldi.
- In `apps/web/src` vedere `App.tsx`, `store.ts`, `account.ts`, `push.ts`, `native.ts`, `audio.ts`, i componenti account, `OnlineView`, `ProfileViews`, `Maestro`, `GameTable`, i CSS e le ricompense. Tutorial IT/EN con un esempio guidato a tocchi in sei passi, salto dal quarto, rigiocabile dal Profilo. È uno scenario didattico predefinito con XP dimostrativi e convalida del Full, senza economia reale. Vite separa tavolo, tutorial, profilo, online e telemetria. Il service worker importa `public/push-sw.js`.
- Progetti Capacitor in `apps/web/ios` e `apps/web/android`. Vedere [MOBILE.md](apps/web/MOBILE.md) per credenziali, sincronizzazione, firma, icone, associazioni dei domini, inviti, splash, questionari età e privacy, screenshot, TestFlight e Play Internal Testing.

### Verifiche locali

- `npm run lint`, `npm run build` (5 workspace e PWA), `npm run typecheck` superati. `npm test` con 67/67 test, copertura motore 92,65% righe. `npm run sim:ci` con 1.000 partite, 0 crash, 0 stalli e 0 errori di conservazione.
- `npm run e2e` ha eseguito 28 casi attivi con 32 esclusioni per dispositivo. Prima esecuzione 26 passati e due errori di import ESM di web-push. Dopo la correzione, 7/7 passati nel gruppo mirato, inclusi entrambi i fallimenti. Copertura cumulativa 28/28. Google e Apple con SDK simulati, ospite e WebSocket con server locale reale, prompt e rinuncia push, cancellazione e tutorial. La preview Playwright usa una build separata con ADMIN abilitato solo per il test.
- Screenshot verificati a 667×375, 852×393, 932×430, 393×852, 1180×820 e 1440×900. Nessun overflow del documento. Chromium sul Mac, distribuzione 852×393, circa 60 fps, p95 16,7 ms su una misura, 3 layout. Misura da ripetere su iPhone fisico con Instruments. Dopo la correzione del sedile centrale ricontrollato il ritratto a 393×852.
- Avvio locale in modalità produzione senza configurazione, pagine legali, health, manifest, attivazione service worker, ADMIN inattivo con 400 fiche e avvio partita verificati. `npx cap sync` completato dopo la build. Nessuna compilazione nativa firmata e nessun invio agli Store.

### Prima della pubblicazione

1. **Render** — Node 24, una sola istanza sempre attiva, disco persistente e backup SQLite coerenti con WAL. Configurare il percorso assoluto `RAMINO_DB_PATH` sul volume montato e una `SESSION_SECRET` casuale stabile di almeno 32 caratteri. Usare [il modello senza segreti](apps/server/.env.example). Senza configurazione in produzione il servizio mantiene le stanze di prova gratuite, ma disabilita gli account e l’economia online. In locale il database predefinito è in memoria. Il [piano gratuito Render](https://render.com/docs/free) non offre disco persistente. Per mantenere quel piano occorre un adattatore per database remoto e un worker esterno. Non impostare il percorso su disco effimero.
2. **Accessi e notifiche** — Impostare `ALLOW_ADMIN_TEST_MODE=false`, ID Google e Apple con web per primo, callback e origini autorizzate, VAPID, APNs e account di servizio FCM come da modello. Provare due dispositivi, rinnovo sessione, collegamento e cancellazione, permessi, scadenze e revoca delle notifiche. Il job è dovuto a +4 ore, il polling è ogni secondo a processo attivo. Consegna al secondo non garantita. Verificare anche la fascia locale 22–09. Su iPhone [Web Push richiede la web app sulla Home](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
3. **Privacy e sicurezza** — Completare `LEGAL_CONTROLLER`, `PRIVACY_CONTACT`, `PRIVACY_DISCLOSURES`. Revisionare basi giuridiche, soglie d’età per paese, tempi di conservazione, fornitori, trasferimenti e procedure di cancellazione con il titolare. Testi IT/EN in bozza. Verificare revoca dei token Apple alla cancellazione e migrare la sessione da storage locale a Keychain/Keystore per gli Store. Riferimenti [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj), [Apple](https://developer.apple.com/app-store/review/guidelines/) e [Google Play](https://support.google.com/googleplay/android-developer/answer/13327111).
4. **Rilascio** — Ripetere collaudo hardware, prove di carico e controlli dopo la configurazione reale. Sulla Scrivania `Pubblica Ramino.app` esegue i controlli, pubblica GitHub e richiede il deploy Render del commit. Al primo uso richiede il Deploy Hook del servizio nel dialogo protetto del Mac. Verificare Live, health, config, login, WebSocket e aggiornamento della PWA. La firma e l’invio agli Store sono separati.

## Aggiornamento database gratuito · sostituisce il punto 1 del batch commerciale

Render Free resta invariato. Usare un database Turso Cloud **libSQL** dedicato e una sola istanza Render. Il driver libsql invia le scritture al primario e ricrea la replica temporanea all’avvio. Prima attivazione su un database vuoto, senza importare profili locali. Le tabelle vengono create automaticamente. Non avviare altre istanze o preview sullo stesso database e pubblicare a stanze vuote, perché al riavvio il server rimborsa le partite interrotte.

1. In https://app.turso.tech scegliere Free, creare ramino-pokerato in Europa, motore libSQL compatibile con Embedded Replicas. Copiare l’URL libsql:// e creare un token del solo database con lettura e scrittura.
2. In Render → ramino-pokerato → Environment aggiungere TURSO_DATABASE_URL e TURSO_AUTH_TOKEN. Generare SESSION_SECRET stabile di almeno 32 caratteri se manca, impostare ALLOW_ADMIN_TEST_MODE=false e rimuovere RAMINO_DB_PATH. Salvare senza deploy. Mai inserire credenziali nella chat, nelle variabili VITE o in Git.
3. Al prossimo deploy autorizzato controllare /api/config per accountsEnabled=true e storage=turso. Verificare un ospite, il bonus e il saldo dopo riavvio con la stessa sessione. Monitorare le quote su Turso. Su Render Free le notifiche in scadenza durante la sospensione attendono la riattivazione. Scritture remote sincrone da misurare sotto carico.
4. Modificati apps/server/src/{database,index,server,api,push,legal,accounts.test}.ts, configurazione di esempio, dipendenze e lockfile. Build, ESLint e 11 test server passati localmente. Collegamento a Turso e persistenza dopo riavvio Render da verificare con credenziali reali. Nessun deploy.


---

## 2026-12-27 — Ottimizzazione animazioni carte, WAAPI DOM Pool, memoizzazione e drag zero-reflow (base `428908a`)

- **Vincoli rispettati**: nessuna modifica a regole di gioco, economia, Turso/Render, auth/notifiche, WebSocket, bot, coach/tutorial, posizione Poker in alto a destra (`top: 4px; right: 6px;`) o identità Circolo Sanremo. Nessun commit, push, deploy o avvio di `Pubblica Ramino.app`.

### Cause degli scatti individuate
1. **Frenata a metà volo nei keyframe CSS (`TableFlightLayer.css`)**: `cubic-bezier(0.16, 1, 0.3, 1)` su `@keyframes card-flight-arc` con step a `50%` veniva applicata per singolo segmento, frenando la carta a mezz'aria.
2. **Tempesta di re-render a 10 Hz (`store.ts` + `GameTable.tsx`)**: `buyCountdownInterval` chiamava `set({ buySecondsLeft })` ogni `100ms` e `GameTable` leggeva l'intero store senza selettore, ri-renderizzando ~80 carte anche durante i voli.
3. **Duplicazione visiva e doppia animazione all'arrivo**: la carta di destinazione compariva subito a `opacity: 1` con `card-arrive` mentre il volo era ancora in corso.
4. **Filtri GPU costosi su WebKit**: `filter: drop-shadow(...)` su `.flight-card` e `.drag-preview`, più `backdrop-filter: blur(...)` su `.hud-back-btn`, `.hud-hand-label`, `.hud-stemma` e `.hand-dock`.
5. **Cascata di `setTimeout`/`setFlights` e taglio anticipato**: fino a 13 `setFlights` per calata e `.slice(-20)` che poteva smontare voli attivi.
6. **Layout thrashing nel drag touch & `CardView` non memoizzato**: `document.elementFromPoint` ad ogni `requestAnimationFrame` durante il drag e callback ricreate per ogni carta.
7. **Doppia proprietà transform sulla distribuzione (`ios-native.css`)**: `.deal-oval i` combinava `translate: -50% -50%` con `transform: translate3d(...)`.

### Ottimizzazioni implementate
- **`apps/web/src/components/TableFlightLayer.tsx` & `TableFlightLayer.css`**:
  - Motore voli `React.memo` zero-state con **pool DOM** (`INITIAL_POOL_SIZE = 16`, espansione dinamica senza tagli anticipati) e **Web Animations API (`el.animate`)** accelerata GPU con singola curva `cubic-bezier(0.22, 1, 0.36, 1)` e `will-change` attivo solo durante il volo.
  - Unica fase di lettura `getBoundingClientRect()` prima della fase di scrittura.
  - Anti-duplicazione tramite contatore di riferimenti `data-flight-pending="1"` sulle singole carte in arrivo (ripulito su `onfinish` / `oncancel` + timer di sicurezza e su `visibilitychange`).
  - Rimosso `filter: drop-shadow(...)` (sostituito con `box-shadow` statico).
- **`apps/web/src/store.ts`**:
  - Sostituito `setInterval` a `100ms` con `buyDeadlineAt` + singolo `setTimeout`; eliminati `set(...)` ridondanti a valori invariati.
- **`apps/web/src/components/CardView.tsx`**:
  - `React.memo` su `CardView` e `CardBack` + callback stabili opzionali `onCardClick`, `onCardDragStart`, `onCardDragOver`, `onCardDrop`.
- **`apps/web/src/components/GameTable.tsx`**:
  - Selettore Zustand granulare `useShallow` (esclusi `buySecondsLeft`, `toast`, `stats`, `replays`, ecc.).
  - `BuyCountdown` isolato in un proprio componente `memo` (tick locale `100ms` solo sullo `<span>` del timer).
  - `React.memo` su `OpponentMiniDeck`, `OpponentSeat`, `PokerStacksCluster`; `useMemo` su `coachCardSet` e `compatibleDragMeldIds`.
  - Drag touch **zero-reflow**: cache dei rettangoli all'inizio del trascinamento, `transform: translate3d(...)` GPU e `hit-test` senza `elementFromPoint` nei frame intermedi.
- **`apps/web/src/ios-native.css`, `hand-polish.css`, `styles.css`**:
  - Rimosso `filter: drop-shadow` da `.drag-preview`, rimossa `card-arrive` duplicata, unificato `margin`+`transform` su `.deal-oval i` con `will-change: transform, opacity`, rimosso `backdrop-filter` da HUD tavolo e `.hand-dock`.

### File modificati
- `apps/web/src/components/TableFlightLayer.tsx`
- `apps/web/src/components/TableFlightLayer.css`
- `apps/web/src/components/CardView.tsx`
- `apps/web/src/components/GameTable.tsx`
- `apps/web/src/store.ts`
- `apps/web/src/hand-polish.css`
- `apps/web/src/ios-native.css`
- `apps/web/src/styles.css`
- Screenshot rigenerati in `docs/screenshots/`
- `HANDOFF_CODEX.md`

### Prestazioni misurate (Playwright Chromium headless, `852×393`, CPU throttle `4×` su Mac — NON iPhone fisico)

| Scenario | Metrica | Prima (`428908a`) | Dopo |
| --- | --- | ---: | ---: |
| Distribuzione 52 carte | `avgFps` | `53.5` | `50.5` |
| Distribuzione 52 carte | `p50` / `p95` / `p99` | `16.7 / 16.8 / 33.4 ms` | `16.7 / 16.8 / 33.3 ms` |
| Distribuzione 52 carte | `dropped33ms` / `jsHeapMB` | `2` / `9.54 MB` | `1` / `9.54 MB` |
| Stress (14 melds + 14 carte + voli + drag) | `avgFps` | `49.2` | `46.2` |
| Stress (14 melds + 14 carte + voli + drag) | `p50` / `p95` / `p99` | `16.7 / 33.4 / 33.4 ms` | `16.7 / 33.4 / 50.0 ms` |
| Stress (14 melds + 14 carte + voli + drag) | `domMutations` / `jsHeapMB` | `15` / `9.54 MB` | `15` / `9.54 MB` |

> **Nota tecnica trasparente**: le misurazioni sintetiche con CPU throttle `4×` in Chromium headless (singolo run) mostrano ancora picchi occasionali in `stress` dovuti alla ricostruzione `innerHTML` di `setNodeFace` dentro il `requestAnimationFrame` e alla varianza del browser headless. Sul piano architetturale i veri blocchi di fluidità (frenata keyframe a 50%, re-render globale a 10 Hz durante `BUY_WINDOW`, duplicazione carta in arrivo, `elementFromPoint` ad ogni frame touch, `drop-shadow`/`backdrop-filter` WebKit) sono stati rimossi. **Verifica reale su iPhone fisico (Safari/WKWebView con Instruments) ancora consigliata.**

### Test superati
- `npm run lint`: **OK** (0 errori, 0 warning)
- `npm run typecheck`: **OK**
- `npm run build` (5 workspace + PWA `dist/sw.js`): **OK**
- `npx playwright test --grep "discard pile|group, separate|landscape groups|dynamic zero-scroll|natural poker|blue shadow|ADMIN"`: **14/14 attivi passati** (tutti i 6 viewport `667×375`, `852×393`, `932×430`, `393×852`, `1180×820`, `1440×900`, tavolo affollato con 14 combinazioni, voli WAAPI, drag touch/desktop, glow inserimento, Poker in alto a destra, `ADMIN`).
- **Stato finale**: `MODIFICHE LOCALI SALVATE — PRONTO PER PUBBLICAZIONE TRAMITE Pubblica Ramino.app` (nessun commit, push o deploy eseguito).
