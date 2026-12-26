import type { PlayingCard, RulesConfig, TableMeld } from '@ramino/shared';
import { cardPoints, formatCard } from './cards.js';
import type { PlayerGameView } from './game.js';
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
      if (improvesHand || candidate.isJoker) {
        return {
          kind: 'DRAW_DISCARD',
          cardIds: [candidate.id],
          titleIt: `Prendi ${formatCard(candidate)} dal pozzo (Priorità)`,
          reasonIt: candidate.isJoker
            ? 'È un Jolly: prenderlo dal pozzo ti dà un vantaggio enorme e impedisce agli altri di comprarlo.'
            : opensWithIt
              ? 'Questa carta ti permette di completare subito l’apertura richiesta!'
              : 'Migliora le tue combinazioni e blocca gli acquisti avversari.',
          confidence: 0.9
        };
      }
      return {
        kind: 'DRAW_STOCK',
        titleIt: 'Pesca dal tallone',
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
      if (candidate.isJoker || opensNow || syn >= 18) {
        return {
          kind: 'BUY',
          cardIds: [candidate.id],
          titleIt: `COMPRO ${formatCard(candidate)}!`,
          reasonIt: candidate.isJoker
            ? 'Un Jolly vale molto più della carta di penalità!'
            : opensNow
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
    if (discardTop) {
      const withCard = [...hand, discardTop];
      const opensNow =
        !view.viewerHasOpened && findPossibleOpenings(withCard, contract, rules, 1).length > 0;
      const attNow =
        view.viewerHasOpened && findPossibleAttachments([discardTop], tableMelds, rules).length > 0;
      if (discardTop.isJoker || opensNow || attNow) {
        return {
          kind: 'DRAW_DISCARD',
          cardIds: [discardTop.id],
          titleIt: `Pesca ${formatCard(discardTop)} dal pozzo`,
          reasonIt: discardTop.isJoker
            ? 'Prendi sempre il Jolly dal pozzo.'
            : opensNow
              ? 'Completa subito l’apertura obbligatoria della mano!'
              : 'Puoi attaccarla subito al tavolo.',
          confidence: 0.92
        };
      }
    }
    return {
      kind: 'DRAW_STOCK',
      titleIt: 'Pesca dal tallone',
      reasonIt: 'La carta nel pozzo non completa combinazioni immediate: meglio pescare coperto.',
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
    } else {
      const swaps = findPossibleJokerSwaps(hand, tableMelds);
      if (swaps.length > 0) {
        const s = swaps[0]!;
        return {
          kind: 'SWAP_JOKER',
          meldId: s.meldId,
          jokerCardId: s.jokerCardId,
          cardIds: [s.replacementCardId],
          titleIt: `Sostituisci Jolly con ${formatCard(s.card)}`,
          reasonIt: 'Recuperi un Jolly prezioso dal tavolo (ricorda: dovrai rigiocarlo nello stesso turno).',
          confidence: 0.8
        };
      }

      const freeMelds = findFreeMelds(hand, rules, view.pendingJokers.length > 0);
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

      const atts = findPossibleAttachments(hand, tableMelds, rules);
      if (atts.length > 0 && hand.length > 1) {
        const a = atts[0]!;
        return {
          kind: 'ATTACH',
          meldId: a.meldId,
          cardIds: [a.cardId],
          titleIt: `Attacca ${formatCard(a.card)}`,
          reasonIt: 'Scarichi punti in sicurezza sul tavolo.',
          confidence: 0.82
        };
      }
    }

    // Recommend discarding the lowest-synergy card (avoiding Jokers)
    const candidates = hand.slice().sort((a, b) => {
      if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
      return cardSynergyScore(a, hand, rules) - cardSynergyScore(b, hand, rules);
    });
    const worst = candidates[0]!;
    return {
      kind: 'DISCARD',
      cardIds: [worst.id],
      titleIt: `Scarta ${formatCard(worst)}`,
      reasonIt: `${formatCard(worst)} è la carta meno utile per le combinazioni e pesa ${cardPoints(worst, rules)} punti in mano.`,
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
