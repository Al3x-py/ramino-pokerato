import type { BotArchetype, Locale, OpeningContract } from './types.js';

export const CONTRACT_LABELS: Record<OpeningContract, { it: string; en: string; descIt: string; descEn: string }> = {
  PAIR: {
    it: 'Coppia',
    en: 'Pair',
    descIt: 'Due J, Q, K o Assi di pari valore e semi diversi',
    descEn: '2 matching face cards (J, Q, K) or Aces of different suits'
  },
  TWO_PAIR: {
    it: 'Doppia Coppia',
    en: 'Two Pair',
    descIt: 'Due coppie anche dello stesso valore, con semi diversi in ciascuna. Almeno una di figure o Assi',
    descEn: 'Two pairs, even of the same rank, with different suits in each. At least one pair of face cards or Aces'
  },
  THREE_OF_A_KIND: {
    it: 'Tris',
    en: 'Three of a Kind',
    descIt: '3 carte dello stesso valore e semi diversi',
    descEn: '3 cards of same rank, distinct suits'
  },
  FULL_HOUSE: {
    it: 'Full',
    en: 'Full House',
    descIt: 'Tris e coppia anche dello stesso valore, con semi diversi in ciascun gruppo',
    descEn: 'Three of a kind and a pair, even of the same rank, with different suits in each group'
  },
  STRAIGHT_5: {
    it: 'Scala 40',
    en: 'Scala 40 (40 pts)',
    descIt: 'Combinazioni valide (tris/scale dello stesso seme) per almeno 40 punti (senza Jolly)',
    descEn: 'Valid sets/suited runs totaling at least 40 points (no Joker)'
  },
  FOUR_OF_A_KIND: {
    it: 'Poker',
    en: 'Four of a Kind',
    descIt: '4 carte dello stesso valore, 4 semi diversi',
    descEn: '4 cards of same rank, 4 distinct suits'
  },
  STRAIGHT_FLUSH_5: {
    it: 'Scala Colore (5 carte)',
    en: 'Straight Flush (5 cards)',
    descIt: '5 carte consecutive dello stesso seme (senza Jolly)',
    descEn: '5 consecutive suited cards (no Joker)'
  },
  HAND_CLOSE: {
    it: 'Chiusura in mano',
    en: 'Hand Close',
    descIt: 'Non si apre prima: si cala tutto in un solo turno',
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
    singleMatch: 'Partita Singola (1 Mano)',
    singlePrefix: 'Singola',
    sortRank: 'Valore',
    sortSuit: 'Seme',
    drawStock: 'Mazzo',
    drawDiscard: 'Scarti',
    discardedJoker: 'Un Jolly scartato non si può pescare né comprare.',
    buyCta: 'COMPRO!',
    pass: 'Lascia',
    openCta: 'Apri il gioco',
    attachCta: 'Lega carta',
    meldCta: 'Cala tris o scala',
    discardCta: 'Scarta',
    undoTurn: 'Annulla',
    tutor: 'Tutor',
    scoreboard: 'Punteggi',
    opened: 'APERTO',
    closed: 'NON APERTO',
    challenge: 'Sfida',
    nextHand: 'Prossima Mano',
    backLobby: 'Torna alla Lobby',
    hand: 'Mano',
    openingRequired: 'Obiettivo',
    yourTurn: 'È IL TUO TURNO!',
    waitingTurn: 'Turno di',
    cardsDealt: 'Carte distribuite: guarda bene la tua mano!',
    buysLabel: 'Acquisti',
    clearedPokersBadge: 'Poker',
    pokerClearedNotice: 'Poker completato e raggruppato sul tavolo',
    chips: 'Fiches',
    freeBonusReady: 'Bonus Gratis +500',
    freeBonusWait: 'Prossimo bonus tra',
    level: 'Livello',
    trophies: 'Trofei',
    entryFee: 'Ingresso',
    potentialWin: 'Premio Tavolo',
    levelBonus: 'Bonus Livello',
    lockedLevel: 'Richiede Lv.'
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
    singleMatch: 'Single Match (1 Hand)',
    singlePrefix: 'Single',
    sortRank: 'Rank',
    sortSuit: 'Suit',
    drawStock: 'Deck',
    drawDiscard: 'Discard',
    discardedJoker: 'A discarded Joker cannot be drawn or bought.',
    buyCta: 'BUY!',
    pass: 'Pass',
    openCta: 'Open hand',
    attachCta: 'Lay off',
    meldCta: 'Lay meld',
    discardCta: 'Discard',
    undoTurn: 'Undo',
    tutor: 'Tutor',
    scoreboard: 'Scores',
    opened: 'OPEN',
    closed: 'NOT OPEN',
    challenge: 'Challenge',
    nextHand: 'Next Hand',
    backLobby: 'Back to Lobby',
    hand: 'Hand',
    openingRequired: 'Goal',
    yourTurn: 'YOUR TURN!',
    waitingTurn: 'Turn:',
    cardsDealt: 'Cards dealt: check your hand!',
    buysLabel: 'Buys',
    clearedPokersBadge: 'Pokers',
    pokerClearedNotice: 'Poker completed and grouped on table',
    chips: 'Chips',
    freeBonusReady: 'Free Bonus +500',
    freeBonusWait: 'Next bonus in',
    level: 'Level',
    trophies: 'Trophies',
    entryFee: 'Entry Fee',
    potentialWin: 'Table Prize',
    levelBonus: 'Level Bonus',
    lockedLevel: 'Requires Lv.'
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
