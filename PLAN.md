# PLAN.md — Ramino Pokerato (PWA iPhone & Mac)

Piano sintetico di esecuzione end-to-end in un'unica sessione.

## 1. Architettura Monorepo (npm workspaces)
- `packages/shared`: tipi condivisi, protocollo WebSocket, dizionari i18n (IT/EN), costanti leghe/missioni/achievement.
- `packages/engine`: motore puro TypeScript deterministico con PRNG seedabile, 2 mazzi + 4 jolly (108 carte), 8 aperture progressive di poker, regola "COMPRARE" con finestra 3s e priorità oraria, sostituzione jolly, chiusura in mano 2x, punteggio configurabile (`rules.config.ts`), mascheramento anti-cheat (`PlayerGameView`), solver/tutor e copertura Vitest >= 90%.
- `packages/bots`: generazione procedurale seedata di 300 bot italiani (`roster.json`) su 10 archetipi con 9 parametri continui, AI a informazione imperfetta (outs + Monte Carlo), matchmaking adattivo ELO (±150 + sfida), simulatore headless da 10.000 partite.
- `apps/server` + `netlify/server/index.ts`: server autoritativo HTTP + WebSocket (`ws`) per stanze 2–4 giocatori con codice privato/link WhatsApp, matchmaking pubblico, riconnessione, timeout, sostituzione bot, emote rapide e endpoint `/api/tutor` (Gemini opzionale dietro flag `GEMINI_API_KEY`).
- `apps/web`: PWA Vite + React 19 + TypeScript + Zustand + Framer Motion + VitePWA offline + Sentry + feltro/carte/avatar + safe-area iPhone, scorciatoie Mac, 4 colori daltonici, dark/light mode, replay, statistiche, missioni, torneo 8/16, editor regole della casa, tutorial interattivo.

## 2. Fasi
1. **Setup, Ricerca, Design & Asset**: `git init` isolato, docs (`PLAN.md`, `DECISIONS.md`, `docs/COMPETITOR_ANALYSIS.md`, `docs/RULES.md`), schermate Stitch, progetto Sentry, asset PNG con Nano Banana (`pwa-icon`, dorsi carte, feltro).
2. **Engine & Shared**: modelli, RNG seedabile, `rules.config.ts`, `melds.ts`, `game.ts`, `tutor.ts`, test Vitest (>= 90% coverage).
3. **300 Bot & Simulatore**: `generateRoster.ts` -> `roster.json`, `ai.ts`, `matchmaking.ts`, `simulate.ts` (10.000 partite verificate senza errori né stalli).
4. **Backend Multiplayer**: server autoritativo `ws` + REST, wrapper `@netlify/server`.
5. **Frontend PWA**: design system Royal Emerald & Gold, tavolo touch+drag+keyboard, barra "COMPRO!", scoreboard `<dialog>`, tutor, replay, torneo, editor regole, tutorial.
6. **Verifica & Deploy**: `lint`, `test`, `sim`, `build`, Playwright E2E + screenshot iPhone 15 e MacBook in `docs/screenshots/`, deploy Netlify, commit atomici.
