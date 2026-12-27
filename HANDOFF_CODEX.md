# HANDOFF_CODEX — Registro Cumulativo Modifiche Locali

- **Progetto**: Ramino Pokerato (`/Users/ale/Desktop/RAMINO`)
- **Repository**: `https://github.com/Al3x-py/ramino-pokerato` (branch: `main`)
- **Hosting produzione**: `https://ramino-pokerato.onrender.com`
- **Commit di base (`origin/main`)**: `645ebd8` (*Refresh club lobby and landscape table, clarify opening cues and streamline dealing*)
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
