import type { PlayingCard, RulesConfig, TableMeld } from '@ramino/shared';
import { cardPoints, formatCard } from './cards.js';
import { checkDiscardAllowed, type PlayerGameView } from './game.js';
import {
  canReplaceJoker,
  findBestHandPartition,
  findFreeMelds,
  findPossibleOpenings,
  validateAttach
} from './melds.js';

export interface TutorSuggestion {
  kind: 'DRAW_DISCARD' | 'DRAW_STOCK' | 'BUY' | 'PASS_BUY' | 'OPEN' | 'MELD' | 'ATTACH' | 'SWAP_JOKER' | 'DISCARD';
  cardIds?: string[];
  meldId?: string;
  jokerCardId?: string;
  groups?: string[][];
  titleIt: string;
  reasonIt: string;
  confidence: number;
}

export function cardSynergyScore(
  card: PlayingCard,
  hand: readonly PlayingCard[],
  rules: RulesConfig
): number {
  if (card.isJoker) return 100;
  if (card.rank === null || card.suit === null) return 0;
  let score = 0;
  for (const other of hand) {
    if (other.id === card.id || other.isJoker || other.rank === null) continue;
    const rankDiff = Math.abs(other.rank - card.rank);
    if (rankDiff === 0) {
      score += other.suit !== card.suit ? 14 : 6;
    } else if (other.suit === card.suit) {
      if (rankDiff === 1) score += 10;
      else if (rankDiff === 2) score += 5;
      else if ((card.rank === 14 && (other.rank === 2 || other.rank === 3)) ||
               (other.rank === 14 && (card.rank === 2 || card.rank === 3))) {
        score += 7;
      }
    } else if (rankDiff === 1) {
      score += 2.5;
    }
  }
  // High deadwood penalty encourages discarding useless high cards
  score -= cardPoints(card, rules, false) * 0.65;
  return score;
}

/**
 * Computes valid single-card attachments for a player's hand against current table melds.
 */
export function findPossibleAttachments(
  hand: readonly PlayingCard[],
  tableMelds: readonly TableMeld[],
  rules: RulesConfig
): Array<{ meldId: string; cardId: string; card: PlayingCard }> {
  const out: Array<{ meldId: string; cardId: string; card: PlayingCard }> = [];
  for (const c of hand) {
    for (const m of tableMelds) {
      if (validateAttach(m, [c], rules)) {
        out.push({ meldId: m.id, cardId: c.id, card: c });
      }
    }
  }
  return out;
}

export function findPossibleJokerSwaps(
  hand: readonly PlayingCard[],
  tableMelds: readonly TableMeld[]
): Array<{ meldId: string; jokerCardId: string; replacementCardId: string; card: PlayingCard }> {
  const out: Array<{ meldId: string; jokerCardId: string; replacementCardId: string; card: PlayingCard }> = [];
  for (const m of tableMelds) {
    for (const s of m.cards) {
      if (!s.card.isJoker) continue;
      for (const c of hand) {
        if (canReplaceJoker(m, s.card.id, c)) {
          out.push({
            meldId: m.id,
            jokerCardId: s.card.id,
            replacementCardId: c.id,
            card: c
          });
        }
      }
    }
  }
  return out;
}

/**
 * Pure deterministic Tutor engine: inspects ONLY masked PlayerGameView.
 */
export function suggestBestMove(view: PlayerGameView): TutorSuggestion {
  const { viewerHand: hand, rules, contract, tableMelds, discardTop, phase, buyWindow } = view;

  // Buy window recommendation
  if (phase === 'BUY_WINDOW' && buyWindow) {
    if (buyWindow.card.isJoker || discardTop?.isJoker) {
      const priority = view.currentTurnPlayerId === view.viewerId;
      return {
        kind: priority ? 'DRAW_STOCK' : 'PASS_BUY',
        titleIt: priority ? 'Pesca dal mazzo' : 'Passa l’acquisto',
        reasonIt: 'Un Jolly scartato non si può pescare né comprare.',
        confidence: 1
      };
    }
    if (view.currentTurnPlayerId === view.viewerId) {
      const candidate = buyWindow.card;
      const withCard = [...hand, candidate];
      const opensWithIt =
        !view.viewerHasOpened && findPossibleOpenings(withCard, contract, rules, 1).length > 0;
      const improvesHand =
        opensWithIt ||
        (view.viewerHasOpened &&
          (findPossibleAttachments([candidate], tableMelds, rules).length > 0 ||
            findBestHandPartition(withCard, rules).deadwoodPoints <
              findBestHandPartition(hand, rules).deadwoodPoints));
      if (improvesHand) {
        return {
          kind: 'DRAW_DISCARD',
          cardIds: [candidate.id],
          titleIt: `Prendi ${formatCard(candidate)} dagli scarti (Priorità)`,
          reasonIt: opensWithIt
              ? 'Questa carta ti permette di aprire subito!'
              : 'Migliora il tuo gioco e blocca gli acquisti avversari.',
          confidence: 0.9
        };
      }
      return {
        kind: 'DRAW_STOCK',
        titleIt: 'Pesca dal mazzo',
        reasonIt: `La carta ${formatCard(candidate)} non migliora subito le tue combinazioni.`,
        confidence: 0.72
      };
    }

    if (buyWindow.eligibleBuyers.includes(view.viewerId)) {
      const candidate = buyWindow.card;
      const withCard = [...hand, candidate];
      const opensNow =
        !view.viewerHasOpened && findPossibleOpenings(withCard, contract, rules, 1).length > 0;
      const syn = cardSynergyScore(candidate, withCard, rules);
      if (opensNow || syn >= 18) {
        return {
          kind: 'BUY',
          cardIds: [candidate.id],
          titleIt: `COMPRO ${formatCard(candidate)}!`,
          reasonIt: opensNow
              ? 'Ti sblocca subito l’apertura di questa mano.'
              : 'Aumenta fortemente le tue probabilità di chiudere la combinazione richiesta.',
          confidence: 0.85
        };
      }
      return {
        kind: 'PASS_BUY',
        titleIt: 'Passa l’acquisto',
        reasonIt: `Non conviene pagare ${rules.buyPenaltyCards} carta/e di penalità per ${formatCard(candidate)}.`,
        confidence: 0.75
      };
    }
  }

  // Draw phase
  if (phase === 'DRAW' && view.currentTurnPlayerId === view.viewerId) {
    if (discardTop && !discardTop.isJoker) {
      const withCard = [...hand, discardTop];
      const opensNow =
        !view.viewerHasOpened && findPossibleOpenings(withCard, contract, rules, 1).length > 0;
      const attNow =
        view.viewerHasOpened && findPossibleAttachments([discardTop], tableMelds, rules).length > 0;
      if (opensNow || attNow) {
        return {
          kind: 'DRAW_DISCARD',
          cardIds: [discardTop.id],
          titleIt: `Pesca ${formatCard(discardTop)} dagli scarti`,
          reasonIt: opensNow
              ? 'Completa subito l’apertura richiesta per questa mano!'
              : 'Puoi legarla subito a un gioco sul tavolo.',
          confidence: 0.92
        };
      }
    }
    return {
      kind: 'DRAW_STOCK',
      titleIt: 'Pesca dal mazzo',
      reasonIt: discardTop?.isJoker
        ? 'Un Jolly scartato non si può pescare né comprare.'
        : 'La carta scartata non ti aiuta subito: meglio pescare una carta coperta.',
      confidence: 0.74
    };
  }

  // Play phase
  if (phase === 'PLAY' && view.currentTurnPlayerId === view.viewerId) {
    if (!view.viewerHasOpened) {
      const openings = findPossibleOpenings(hand, contract, rules, 1);
      if (openings.length > 0) {
        const groups = openings[0]!;
        return {
          kind: 'OPEN',
          groups: groups.map((g) => g.map((c) => c.id)),
          cardIds: groups.flat().map((c) => c.id),
          titleIt: 'Apri subito la mano!',
          reasonIt: 'Hai già le carte per l’apertura richiesta: calarle evita la penalità di +50 punti.',
          confidence: 0.88
        };
      }
    } else if (!(view.viewerOpenedThisTurn && rules.noExtraMeldsOnOpenTurn)) {
      const mustUseJoker = rules.mustPlaySwappedJokerSameTurn && view.pendingJokers.length > 0;
      const swaps = findPossibleJokerSwaps(hand, tableMelds);
      if (swaps.length > 0) {
        const s = swaps[0]!;
        return {
          kind: 'SWAP_JOKER',
          meldId: s.meldId,
          jokerCardId: s.jokerCardId,
          cardIds: [s.replacementCardId],
          titleIt: `Sostituisci Jolly con ${formatCard(s.card)}`,
          reasonIt: rules.mustPlaySwappedJokerSameTurn
            ? 'Recuperi un Jolly prezioso dal tavolo (ricorda: dovrai rigiocarlo nello stesso turno).'
            : 'Recuperi un Jolly prezioso dal tavolo: puoi anche tenerlo in mano per un’altra giocata.',
          confidence: 0.8
        };
      }

      const freeMelds = findFreeMelds(hand, rules, mustUseJoker);
      if (freeMelds.length > 0) {
        const m = freeMelds[0]!;
        return {
          kind: 'MELD',
          cardIds: m.map((c) => c.id),
          titleIt: `Cala combinazione (${m.map(formatCard).join(' ')})`,
          reasonIt: 'Riduci subito i punti in mano e avvicinati alla chiusura.',
          confidence: 0.86
        };
      }

      const allAtts = findPossibleAttachments(hand, tableMelds, rules);
      const atts = hand.length <= 2 ? allAtts : allAtts.filter((a) => !a.card.isJoker);
      if (atts.length > 0 && hand.length > 1) {
        const a = atts[0]!;
        return {
          kind: 'ATTACH',
          meldId: a.meldId,
          cardIds: [a.cardId],
          titleIt: `Lega ${formatCard(a.card)} sul tavolo`,
          reasonIt: 'Scarichi punti in sicurezza su un gioco già aperto.',
          confidence: 0.82
        };
      }
    }

    // Recommend discarding the lowest-synergy allowed card (avoiding Jokers)
    const playerCtx = {
      id: view.viewerId,
      hand,
      hasOpened: view.viewerHasOpened,
      openedThisTurn: view.viewerOpenedThisTurn
    };
    const allowedDiscards = hand.filter((c) => checkDiscardAllowed(view, playerCtx, c.id).allowed);
    const discardPool = allowedDiscards.length > 0 ? allowedDiscards : hand;
    const candidates = discardPool.slice().sort((a, b) => {
      if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
      return cardSynergyScore(a, hand, rules) - cardSynergyScore(b, hand, rules);
    });
    const worst = candidates[0]!;
    const openedJustNow = view.viewerHasOpened && view.viewerOpenedThisTurn && rules.noExtraMeldsOnOpenTurn;
    return {
      kind: 'DISCARD',
      cardIds: [worst.id],
      titleIt: `Scarta ${formatCard(worst)}`,
      reasonIt: openedJustNow
        ? 'Hai appena aperto: in questo primo giro dopo l’apertura si scarta soltanto. Dal prossimo giro potrai calare altre giocate.'
        : `${formatCard(worst)} è la carta meno utile per le combinazioni e pesa ${cardPoints(worst, rules)} punti in mano.`,
      confidence: 0.78
    };
  }

  return {
    kind: 'PASS_BUY',
    titleIt: 'Attendi il tuo turno',
    reasonIt: 'Osserva gli scarti avversari per capire che carte stanno raccogliendo.',
    confidence: 1
  };
}

export type DifficultyReason =
  | 'CRUCIAL_BUY'
  | 'MISSED_OPENING'
  | 'DANGER_HIGH_POINTS'
  | 'HESITATION'
  | 'INVALID_MOVE'
  | 'UNOPENED_PRESSURE';

export interface ProactiveCoachAlert {
  reason: DifficultyReason;
  urgency: 'info' | 'warning' | 'critical';
  headlineIt: string;
  suggestion: TutorSuggestion;
}

const CONTRACT_ERROR_HINTS: Record<string, string> = {
  PAIR: 'Mano 1: serve 1 coppia di figure (J, Q, K) o Assi di semi diversi (senza Jolly).',
  TWO_PAIR: 'Mano 2: servono 2 coppie anche dello stesso valore, con semi diversi in ciascuna. Almeno una deve essere di figure o Assi.',
  THREE_OF_A_KIND: 'Mano 3: serve 1 tris (3 carte stesso valore, semi diversi).',
  FULL_HOUSE: 'Mano 4: serve un tris e una coppia anche dello stesso valore, con semi diversi in ciascun gruppo.',
  STRAIGHT_5: 'Mano 5: serve la Scala 40 (combinazioni valide per almeno 40 punti, senza Jolly).',
  FOUR_OF_A_KIND: 'Mano 6: serve 1 poker (4 carte stesso valore, 4 semi diversi).',
  STRAIGHT_FLUSH_5: 'Mano 7: serve una scala colore di 5 carte consecutive dello stesso seme (senza Jolly).',
  HAND_CLOSE: 'Mano 8: devi calare tutte le combinazioni in una sola volta (massimo 1 carta per scartare).'
};

export function explainContractError(view: PlayerGameView): string {
  return CONTRACT_ERROR_HINTS[view.contract] ?? 'Controlla la combinazione richiesta per aprire questa mano.';
}

/**
 * Proactively detects when the player appears stuck, hesitant, or at risk,
 * returning a targeted Coach alert with the best recommended move.
 */
export function detectPlayerDifficulty(
  view: PlayerGameView,
  context: {
    hesitationSec: number;
    unopenedTurns: number;
    invalidAttempts: number;
    selectedCount?: number;
  }
): ProactiveCoachAlert | null {
  const { viewerId, phase, buyWindow, viewerHand, contract, rules, players } = view;
  const suggestion = suggestBestMove(view);

  // 1. Crucial COMPRO! opportunity during buy window
  if (phase === 'BUY_WINDOW' && buyWindow && buyWindow.eligibleBuyers.includes(viewerId)) {
    const candidate = buyWindow.card;
    const opensWithIt =
      !view.viewerHasOpened && findPossibleOpenings([...viewerHand, candidate], contract, rules, 1).length > 0;
    if (!candidate.isJoker && !view.discardTop?.isJoker && opensWithIt) {
      return {
        reason: 'CRUCIAL_BUY',
        urgency: 'critical',
        headlineIt: 'Compra questa carta: ti fa aprire subito!',
        suggestion
      };
    }
  }

  // Only coach actively on the player's own turn during DRAW / PLAY
  const isMyTurn = view.currentTurnPlayerId === viewerId;
  if (!isMyTurn || (phase !== 'DRAW' && phase !== 'PLAY')) return null;

  // 2. Invalid attempt recovery
  if (context.invalidAttempts >= 1) {
    return {
      reason: 'INVALID_MOVE',
      urgency: 'warning',
      headlineIt: explainContractError(view),
      suggestion
    };
  }

  const opponents = players.filter((p) => p.id !== viewerId && !p.eliminated);
  const minOppCards = opponents.length > 0 ? Math.min(...opponents.map((o) => o.handCount)) : 13;
  const anyOppOpened = opponents.some((o) => o.hasOpened);
  const myPoints = viewerHand.reduce((s, c) => s + cardPoints(c, rules, false), 0);

  // 3. Danger: high deadwood or unopened while an opponent is close to closing (higher urgency than missed opening)
  if (minOppCards <= 5 && (myPoints >= 75 || !view.viewerHasOpened)) {
    return {
      reason: 'DANGER_HIGH_POINTS',
      urgency: 'critical',
      headlineIt: !view.viewerHasOpened
        ? `Attenzione: un avversario ha solo ${minOppCards} carte! Evita il +50 di mancata apertura.`
        : `Attenzione: hai ${myPoints} punti in mano e un avversario sta per chiudere!`,
      suggestion
    };
  }

  // 4. Ready opening sitting in hand (especially while selecting to discard)
  if (phase === 'PLAY' && !view.viewerHasOpened && suggestion.kind === 'OPEN') {
    if ((context.selectedCount ?? 0) === 1 || context.hesitationSec >= 5 || minOppCards <= 7) {
      return {
        reason: 'MISSED_OPENING',
        urgency: 'warning',
        headlineIt: 'Hai già le carte giuste per aprire questa mano!',
        suggestion
      };
    }
  }

  // 5. Unopened pressure after several turns
  if (phase === 'PLAY' && !view.viewerHasOpened && context.unopenedTurns >= 3 && anyOppOpened) {
    return {
      reason: 'UNOPENED_PRESSURE',
      urgency: 'info',
      headlineIt: 'Un avversario ha già aperto: ecco la mossa consigliata per ridurre il rischio.',
      suggestion
    };
  }

  // 6. Player is hesitating on their turn
  if (context.hesitationSec >= 10) {
    return {
      reason: 'HESITATION',
      urgency: 'info',
      headlineIt: 'Serve una mano? Ecco la giocata migliore adesso.',
      suggestion
    };
  }

  return null;
}

/**
 * Generates a calm, human-friendly 1-line prep tip shown while opponents are playing
 * so the player always knows how close they are to opening or closing.
 */
export function buildPreTurnCoachTip(view: PlayerGameView): {
  statusIt: string;
  cardIds: string[];
  readyToOpen: boolean;
} {
  const { viewerHand: hand, contract, rules, viewerHasOpened, tableMelds } = view;
  if (!viewerHasOpened) {
    const openings = findPossibleOpenings(hand, contract, rules, 1);
    if (openings.length > 0) {
      const cards = openings[0]!.flat();
      return {
        statusIt: `Ottimo! Hai già ${cards.map(formatCard).join(' ')} pronte per aprire appena tocca a te.`,
        cardIds: cards.map((c) => c.id),
        readyToOpen: true
      };
    }
    const jokers = hand.filter((c) => c.isJoker);
    if (contract === 'PAIR') {
      const honors = hand.filter((c) => !c.isJoker && c.rank !== null && c.rank >= 11);
      if (honors.length > 0) {
        return {
          statusIt: `Per aprire con una Coppia ti basta un altro ${formatCard(honors[0]!)[0]} di un altro seme: tieni d’occhio gli scarti!`,
          cardIds: [honors[0]!.id],
          readyToOpen: false
        };
      }
      return {
        statusIt: 'Cerca una coppia di figure (J, Q, K) o Assi di semi diversi per aprire la Mano 1.',
        cardIds: [],
        readyToOpen: false
      };
    }
    return {
      statusIt: jokers.length > 0
        ? `Puoi usare i Jolly solo dopo l’apertura.`
        : 'Osserva gli scarti: se esce una carta utile puoi premere COMPRO!',
      cardIds: [],
      readyToOpen: false
    };
  }

  const atts = findPossibleAttachments(hand, tableMelds, rules).filter((a) => !a.card.isJoker);
  if (atts.length > 0) {
    return {
      statusIt: `Al tuo turno puoi legare ${formatCard(atts[0]!.card)} sul tavolo!`,
      cardIds: [atts[0]!.cardId],
      readyToOpen: false
    };
  }

  const freeMelds = findFreeMelds(hand, rules, true);
  if (freeMelds.length > 0) {
    const m = freeMelds[0]!;
    return {
      statusIt: `Hai pronta la combinazione ${m.map(formatCard).join(' ')} da calare!`,
      cardIds: m.map((c) => c.id),
      readyToOpen: false
    };
  }

  return {
    statusIt: 'Sei già aperto! Cerca tris, scale o attacchi per chiudere la mano.',
    cardIds: [],
    readyToOpen: false
  };
}
