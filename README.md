# Ramino Pokerato — Royal Monte Carlo PWA

Webapp (PWA installabile su **iPhone** e **Mac**) dedicata al vero **Ramino Pokerato** italiano con:
- **8 mani progressive** con aperture di poker (`Coppia` → `Doppia Coppia` → `Tris` → `Full` → `Scala` → `Poker` → `Scala Colore` → `Chiusura in mano`).
- **Regola "COMPRO!" fuori turno**: finestra di 3 secondi dopo ogni scarto, carta di penalità dal tallone, priorità al giocatore di turno e poi in ordine orario, limite di 3 acquisti per mano.
- **300 bot italiani unici** in `packages/bots/roster.json` su **10 archetipi** con 9 parametri continui, AI a informazione imperfetta (nessun cheating verificato da test) e matchmaking adattivo `±150 ELO`.
- **Multiplayer online autoritativo** fino a 4 giocatori via WebSocket (`apps/server` + `netlify/server/index.ts`) con stanze private, link WhatsApp, riconnessione e bot takeover.
- **Extra**: Modalità Tutor, Replay seedati, Statistiche, Missioni giornaliere, 12 Achievement, Torneo 8/16 a eliminazione, Editor Regole della Casa, Tutorial interattivo, 4 colori daltonici, dark/light mode, i18n (IT/EN).
- **Zero pubblicità e zero soldi veri.**

## Architettura Monorepo
```
packages/
  shared/   # Tipi TypeScript, protocollo WS, leghe, i18n, achievement
  engine/   # Motore deterministico seedabile, regole configurabili, Tutor solver
  bots/     # Generatore 300 bot, roster.json, AI imperfetta, simulatore 10.000 partite
apps/
  server/   # Server autoritativo HTTP + WebSocket (ws) + /api/tutor (Gemini opzionale)
  web/      # PWA Vite + React 19 + Zustand + VitePWA + Sentry
netlify/
  server/   # Adapter Netlify Server per /api/* e /ws
docs/       # RULES.md, COMPETITOR_ANALYSIS.md, screenshots/
```

## Avvio in Locale
```bash
npm install
npm run bots:generate   # Genera i 300 bot in packages/bots/roster.json
npm run build           # Compila tutti i package e la PWA
npm run dev             # Avvia il frontend su http://localhost:5173
npm run dev:server      # Avvia il server multiplayer su http://localhost:3001
```

## Script di Verifica
```bash
npm run lint            # ESLint strict
npm test                # Vitest + copertura v8 sul motore
npm run sim             # Simulazione headless di 10.000 partite bot vs bot
npm run e2e             # Playwright su viewport iPhone 15 e MacBook Pro
```

## Regolamento
Consulta il regolamento completo in [docs/RULES.md](docs/RULES.md), le decisioni architetturali in [DECISIONS.md](DECISIONS.md) e l'analisi competitor in [docs/COMPETITOR_ANALYSIS.md](docs/COMPETITOR_ANALYSIS.md).

## Scorciatoie da Tastiera (Mac)
- `S`: ordina la mano (`Shift+S` per valore)
- `P`: pesca dal tallone
- `C`: compra la carta durante la finestra `COMPRO!`
- `Enter`: apri con combinazione pronta o scarta la carta selezionata
- `Z`: annulla le mosse del turno corrente

## Organizzare la mano e giocare sul tavolo

- Tocca almeno due carte e scegli **Raggruppa**. Puoi preparare più gruppi anche durante il turno degli avversari. I colori e gli spazi distinguono i blocchi.
- Per sciogliere un gruppo, tocca una carta del blocco e scegli **Separa**. Ordinare per seme o valore mantiene i gruppi uniti.
- Dopo la pesca trascina al centro un gruppo o le carte selezionate per aprire o calare. Per legare una carta, trascinala sulla combinazione di destinazione. Valgono le stesse regole dei pulsanti.
- Per scartare una carta del gruppo, selezionala singolarmente e tocca gli scarti. Un gruppo intero non può essere scartato.
- Quando la mano è più larga dello schermo, scorri in orizzontale. Per portare le carte al tavolo inizia il gesto verso l'alto.
