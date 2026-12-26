import type { BotArchetype, Locale, OpeningContract } from './types.js';

export const CONTRACT_LABELS: Record<OpeningContract, { it: string; en: string; descIt: string; descEn: string }> = {
  PAIR: {
    it: 'Coppia',
    en: 'Pair',
    descIt: '2 carte uguali (figure J-Q-K o Assi)',
    descEn: '2 matching cards (J-Q-K or Aces)'
  },
  TWO_PAIR: {
    it: 'Doppia Coppia',
    en: 'Two Pair',
    descIt: '2 coppie distinte (almeno una di figure/Assi)',
    descEn: '2 distinct pairs (at least one honors/Ace)'
  },
  THREE_OF_A_KIND: {
    it: 'Tris',
    en: 'Three of a Kind',
    descIt: '3 carte dello stesso valore, semi diversi',
    descEn: '3 cards of same rank, distinct suits'
  },
  FULL_HOUSE: {
    it: 'Full House',
    en: 'Full House',
    descIt: '1 Tris + 1 Coppia (valori distinti)',
    descEn: '1 Set + 1 Pair (distinct ranks)'
  },
  STRAIGHT_5: {
    it: 'Scala (5 carte)',
    en: 'Straight (5 cards)',
    descIt: '5 carte consecutive (qualsiasi seme)',
    descEn: '5 consecutive cards (any suit)'
  },
  FOUR_OF_A_KIND: {
    it: 'Poker',
    en: 'Four of a Kind',
    descIt: '4 carte dello stesso valore, 4 semi diversi',
    descEn: '4 cards of same rank, 4 distinct suits'
  },
  STRAIGHT_FLUSH_5: {
    it: 'Scala Colore',
    en: 'Straight Flush',
    descIt: '5 carte consecutive dello stesso seme (no Jolly)',
    descEn: '5 consecutive suited cards (no Joker)'
  },
  HAND_CLOSE: {
    it: 'Chiusura in mano',
    en: 'Hand Close',
    descIt: 'Non si apre prima: chiudi calando tutto in un turno',
    descEn: 'No prior opening: meld everything in one turn'
  }
};

export const ARCHETYPE_LABELS: Record<BotArchetype, { it: string; en: string; color: string }> = {
  PRINCIPIANTE: { it: 'Principiante', en: 'Beginner', color: '#94a3b8' },
  PRUDENTE: { it: 'Prudente', en: 'Cautious', color: '#38bdf8' },
  ACCUMULATORE: { it: 'Accumulatore', en: 'Hoarder', color: '#a78bfa' },
  COMPRATORE_SERIALE: { it: 'Compratore Seriale', en: 'Serial Buyer', color: '#fb923c' },
  DIFENSORE: { it: 'Difensore', en: 'Defender', color: '#22d3ee' },
  CHIUSORE_IN_MANO: { it: 'Chiusore in Mano', en: 'Concealed Closer', color: '#f43f5e' },
  BLUFFATORE: { it: 'Bluffatore', en: 'Bluffer', color: '#e879f9' },
  CALCOLATORE: { it: 'Calcolatore', en: 'Calculator', color: '#34d399' },
  IMPREVEDIBILE: { it: 'Imprevedibile', en: 'Wildcard', color: '#facc15' },
  SQUALO: { it: 'Squalo', en: 'Shark', color: '#fbbf24' }
};

export const UI_STRINGS: Record<Locale, Record<string, string>> = {
  it: {
    appName: 'Ramino Pokerato',
    play: 'Gioca',
    online: 'Online',
    tournament: 'Torneo',
    bots: '300 Bot & Classifica',
    rules: 'Regole & Editor',
    stats: 'Statistiche',
    tutorial: 'Tutorial',
    resumeMatch: 'Riprendi Partita',
    fullMatch: 'Partita Completa (8 Mani)',
    quickMatch: 'Partita Veloce (4 Mani)',
    sortRank: 'Valore',
    sortSuit: 'Seme',
    drawStock: 'Tallone',
    drawDiscard: 'Pozzo',
    buyCta: 'COMPRO!',
    pass: 'Passo',
    openCta: 'Apri / Cala',
    attachCta: 'Attacca',
    discardCta: 'Scarta',
    undoTurn: 'Annulla',
    tutor: 'Tutor',
    scoreboard: 'Punteggi',
    opened: 'APERTO',
    closed: 'CHIUSA',
    challenge: 'Sfida',
    nextHand: 'Prossima Mano',
    backLobby: 'Torna alla Lobby',
    hand: 'Mano',
    openingRequired: 'Apertura'
  },
  en: {
    appName: 'Ramino Pokerato',
    play: 'Play',
    online: 'Online',
    tournament: 'Tournament',
    bots: '300 Bots & Ranks',
    rules: 'Rules & Editor',
    stats: 'Stats',
    tutorial: 'Tutorial',
    resumeMatch: 'Resume Match',
    fullMatch: 'Full Match (8 Hands)',
    quickMatch: 'Quick Match (4 Hands)',
    sortRank: 'Rank',
    sortSuit: 'Suit',
    drawStock: 'Stock',
    drawDiscard: 'Discard',
    buyCta: 'BUY!',
    pass: 'Pass',
    openCta: 'Open / Meld',
    attachCta: 'Lay Off',
    discardCta: 'Discard',
    undoTurn: 'Undo',
    tutor: 'Tutor',
    scoreboard: 'Scores',
    opened: 'OPEN',
    closed: 'CLOSED',
    challenge: 'Challenge',
    nextHand: 'Next Hand',
    backLobby: 'Back to Lobby',
    hand: 'Hand',
    openingRequired: 'Opening'
  }
};

export interface AchievementDef {
  id: string;
  titleIt: string;
  descIt: string;
  icon: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_win', titleIt: 'Prima Vittoria', descIt: 'Vinci la tua prima partita di Ramino Pokerato', icon: '🏆' },
  { id: 'clean_opener', titleIt: 'Apertura Pulita', descIt: 'Apri una mano senza usare Jolly', icon: '✨' },
  { id: 'hand_close_8', titleIt: 'Maestro della Mano 8', descIt: 'Chiudi in mano la Mano 8', icon: '👑' },
  { id: 'no_buy_win', titleIt: 'Mani Pulite', descIt: 'Vinci una partita senza mai comprare carte', icon: '🧘' },
  { id: 'serial_buyer', titleIt: 'Re del Mercato', descIt: 'Compra 3 carte in una singola mano', icon: '🛒' },
  { id: 'joker_thief', titleIt: 'Ladro di Jolly', descIt: 'Sostituisci un Jolly sul tavolo con la carta reale', icon: '🃏' },
  { id: 'beat_shark', titleIt: 'Ammazzasquali', descIt: 'Batti un bot Squalo al tavolo', icon: '🦈' },
  { id: 'poker_opener', titleIt: 'Mano di Poker', descIt: 'Apri la Mano 6 con un Poker', icon: '🎰' },
  { id: 'straight_flush', titleIt: 'Scala Reale', descIt: 'Apri la Mano 7 con una Scala Colore', icon: '💎' },
  { id: 'under_zero', titleIt: 'Sotto Zero', descIt: 'Termina una partita completa con punteggio negativo', icon: '❄️' },
  { id: 'tournament_champ', titleIt: 'Campione del Torneo', descIt: 'Vinci un torneo a eliminazione', icon: '🥇' },
  { id: 'tutorial_done', titleIt: 'Studioso', descIt: 'Completa il tutorial interattivo', icon: '🎓' }
];
