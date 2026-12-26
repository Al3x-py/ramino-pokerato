# DECISIONS.md — Scelte Autonome di Progetto

Tutte le decisioni prese autonomamente in assenza di specifiche puntuali nel prompt:

1. **Isolamento Git**: `/Users/ale/Desktop` contiene una repo Git superiore non collegata a questo progetto. È stato eseguito `git init -b main` direttamente in `/Users/ale/Desktop/RAMINO` così da isolare completamente la cronologia.
2. **GitHub CLI (`gh`) non installato**: `gh` non è presente su questa macchina (`command not found: gh`). La repo locale è pronta con `LICENSE` (MIT), `.gitignore`, `.github/workflows/ci.yml` e commit atomici su `main`; il push su GitHub privato richiede solo installazione/autenticazione manuale di `gh`.
3. **Mobbin MCP non disponibile**: il plugin Mobbin ha restituito *"Mobbin MCP requires a paid plan"*. Non è stato ritentato; la progettazione UI si appoggia a StitchMCP (Design System `Royal Emerald & Gold`) e a Modern Web Guidance.
4. **Monorepo**: scelto **npm workspaces** (Node v24.22.0, npm 11.19.1 già presenti, zero strumenti extra da installare).
5. **Regole di default del Ramino Pokerato (`rules.config.ts`)**:
   - **Mano 1 (Coppia)**: richiede figure o assi (`J, Q, K, A`), configurabile a qualsiasi coppia.
   - **Mano 2 (Doppia Coppia)**: almeno una coppia di figure o assi.
   - **Mano 3 (Tris)**: 3 carte dello stesso valore e semi distinti.
   - **Mano 4 (Full)**: 1 tris + 1 coppia (valori distinti).
   - **Mano 5 (Scala)**: 5 carte consecutive (qualsiasi seme di default come scala poker; varianti configurabili: scala colore di 5, scala di 4, o "Scala 40" da 40 punti).
   - **Mano 6 (Poker)**: 4 carte dello stesso valore e semi distinti.
   - **Mano 7 (Scala Colore)**: 5 carte consecutive dello stesso seme, **nessun jolly** ammesso di default.
   - **Mano 8 (Chiusura in mano)**: nessuna apertura consentita nei turni intermedi; si chiude calando tutte le carte in un solo turno (0 o 1 scarto finale).
   - **Jolly**: massimo 1 jolly per combinazione; sostituzione consentita a chi ha aperto con riutilizzo obbligatorio nello stesso turno.
   - **Regola "COMPRARE"**: finestra da 3 secondi dopo ogni scarto (disabilitata in Mano 8 e quando il tallone ha meno di 6 carte), 1 carta di penalità dal tallone, max 3 acquisti per mano, priorità al giocatore di turno che vuole pescare dal pozzo e poi in ordine orario. Il giocatore che ha appena scartato non può ricomprare il proprio scarto.
   - **Punteggio**: chi chiude riceve `-10` (configurabile anche `0`), chi non ha aperto subisce `+50` (configurabile anche `DOUBLE_HAND`), chiusura "in mano" raddoppia i punti di tutti gli avversari.
6. **Card Faces & 300 Avatar Bot**: le immagini principali (icona app, feltro, 2 dorsi carta) sono generate tramite Nano Banana (Image Generator). Le facce delle carte (con modalità accessibile 4 colori) e i 300 avatar dei bot sono resi come SVG deterministici parametrici lato client: nitidi su display Retina iPhone/Mac, peso quasi zero e disponibili al 100% offline nella PWA.
7. **Server Multiplayer & Netlify**: `apps/server` espone un server autoritativo HTTP + WebSocket (`ws`) eseguibile in locale e wrappabile via `netlify/server/index.ts` (`@netlify/server` con `path: ["/api/*", "/ws"]`). L'endpoint `/api/tutor` usa `@google/genai` solo se `GEMINI_API_KEY` è configurato; altrimenti risponde usando il motore euristico deterministico locale (zero errori senza chiave API).
8. **Sentry**: creato il progetto `ramino-pokerato` su Sentry (`sniper-ai-1m`, regione `de.sentry.io`). Il DSN pubblico client è passato via `VITE_SENTRY_DSN` e omesso dallo secrets scanner Netlify in `netlify.toml` con `SECRETS_SCAN_OMIT_KEYS`.
9. **Simulazione CI vs Locale**: `npm run sim` esegue **10.000 partite** bot-vs-bot complete; `npm run sim:ci` esegue 1.000 partite in pochi secondi per non rallentare GitHub Actions.
10. **Nessun gioco con soldi veri / zero pubblicità**: solo punti e fiches virtuali gratuite.
