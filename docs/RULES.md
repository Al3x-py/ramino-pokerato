# Regolamento Completo — Ramino Pokerato

Il **Ramino Pokerato** è un gioco di carte della famiglia del Ramino e della Carioca che unisce le **aperture progressive del Poker** alla dinamica tattica degli scarti e dell'acquisto fuori turno.

## Materiale e Giocatori
- **Mazzi**: 2 mazzi francesi da 52 carte + **4 Jolly** = **108 carte**.
- **Giocatori**: da **2 a 4**.
- **Distribuzione**: **13 carte** a testa. Il mazziere ruota in senso orario ad ogni mano. La prima carta del tallone viene scoperta e inaugura il pozzo degli scarti.

## Le 8 Mani e le Aperture Obbligatorie
Una partita completa dura **8 mani** (oppure **4 mani** in modalità Partita Veloce). Per "aprire" (calare carte per la prima volta sul tavolo) bisogna possedere **esattamente** l'apertura richiesta dalla mano:

| Mano | Apertura | Dettaglio (Default) |
|---|---|---|
| 1 | **Coppia** | 2 carte dello stesso valore e di semi diversi (figure `J, Q, K` o Assi `A`) |
| 2 | **Doppia Coppia** | 2 coppie distinte con semi diversi in ciascuna (almeno una di figure o Assi) |
| 3 | **Tris** | 3 carte dello stesso valore e semi diversi |
| 4 | **Full** | 1 Tris + 1 Coppia di semi diversi (valori distinti) |
| 5 | **Scala** | 5 carte consecutive (qualsiasi seme; variante: Scala 40 da 40 punti o scala di 4) |
| 6 | **Poker** | 4 carte dello stesso valore e semi tutti diversi |
| 7 | **Scala Colore** | 5 carte consecutive dello stesso seme (**senza Jolly**) |
| 8 | **Chiusura in mano** | Non si apre nei turni intermedi: si chiude calando tutte le carte in un'unica volta |

## Svolgimento del Turno
1. **Pesca**: scegli tra il **tallone** (carta coperta) oppure la carta in cima al **pozzo degli scarti**.
   - Se non hai ancora aperto e peschi dal pozzo, **devi aprire in quello stesso turno**.
2. **Gioco**:
   - Prima di aprire puoi calare solo l'apertura richiesta (oppure tenere tutto per una *chiusura in mano*).
   - Dopo l'apertura puoi calare nuove combinazioni libere:
     - **Tris / Poker**: 3 o 4 carte dello stesso valore e semi diversi.
     - **Scala**: 3 o più carte consecutive dello stesso seme (`A-2-3` o `Q-K-A`, mai `K-A-2`).
   - Puoi **attaccare** carte compatibili alle combinazioni già presenti sul tavolo (tue o degli avversari).
   - **Sostituzione del Jolly**: se hai già aperto, puoi sostituire un Jolly presente sul tavolo con la carta reale che rappresenta, **ma devi riutilizzare quel Jolly nello stesso turno**.
3. **Scarto**: obbligatorio, una carta nel pozzo (si può chiudere anche restando con 0 carte se la regola della casa lo consente).

## La Regola del "COMPRARE"
Quando un giocatore scarta una carta, chiunque **non sia di turno** (e non abbia appena scartato) può dichiarare **"COMPRO!"** entro la finestra di tempo (default **3 secondi**):
- Chi compra ottiene la **carta scartata + 1 carta coperta di penalità** dal tallone (configurabile a 2).
- **Priorità**: il giocatore di turno ha sempre la precedenza se vuole pescare la carta dal pozzo; tra più compratori vince il più vicino in senso orario al giocatore di turno.
- **Limiti default**: massimo **3 acquisti per giocatore per mano**, disabilitato nella **Mano 8** e quando il tallone ha meno di 6 carte.

## Punteggio e Vittoria
- **Chi chiude**: `0` punti (con bonus default **`-10`**).
- **Carte rimaste in mano agli altri**:
  - **Jolly**: `25` punti
  - **Asso**: `11` punti (`1` se valutato basso in `A-2-3`)
  - **Figure (`J, Q, K`)**: `10` punti
  - **Numeri (`2–10`)**: valore nominale
- **Penalità mancata apertura**: **`+50`** punti (configurabile anche come raddoppio del punteggio in mano).
- **Chiusura "in mano"**: se un giocatore chiude senza aver mai aperto in un turno precedente, i punti degli avversari **raddoppiano**.
- Dopo le 8 mani **vince chi ha il punteggio più basso**. Nella variante eliminazione, chi supera `301` punti è eliminato.
