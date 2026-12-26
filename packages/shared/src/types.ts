export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A

export interface PlayingCard {
  id: string;
  deck: 0 | 1;
  suit: Suit | null;
  rank: Rank | null;
  isJoker: boolean;
}

export type OpeningContract =
  | 'PAIR'
  | 'TWO_PAIR'
  | 'THREE_OF_A_KIND'
  | 'FULL_HOUSE'
  | 'STRAIGHT_5'
  | 'FOUR_OF_A_KIND'
  | 'STRAIGHT_FLUSH_5'
  | 'HAND_CLOSE';

export type MeldKind = 'PAIR' | 'SET' | 'RUN' | 'POKER_STRAIGHT';

export interface MeldCardSlot {
  card: PlayingCard;
  /** Logical rank the card represents (for Jokers and low Aces: 1 = A low). */
  asRank: number;
  /** Logical suit the card represents (important for Joker swap in runs/sets). */
  asSuit: Suit | null;
}

export interface TableMeld {
  id: string;
  ownerId: string;
  kind: MeldKind;
  cards: MeldCardSlot[];
  /** Indicates if this meld originated from the owner's opening contract. */
  isOpening?: boolean;
  /** If true, this straight allows mixed suits (Hand 5 poker straight). */
  mixedSuits?: boolean;
  /** Hand index where this meld was played. */
  handNumber: number;
}

export type UnopenedPenaltyMode = 'FIXED_PLUS_50' | 'DOUBLE_HAND';

export interface RulesConfig {
  id: string;
  name: string;
  isSingleMatch?: boolean;
  totalHands: number;
  handContracts: OpeningContract[];
  handSize: number;
  maxPlayers: number;
  pairRequiresHonor: boolean;
  twoPairRequiresOneHonor: boolean;
  setsRequireDistinctSuits: boolean;
  pairsRequireDistinctSuits: boolean;
  straight5RequiresSameSuit: boolean;
  straight5Length: 4 | 5;
  straight5Scala40Points: boolean;
  maxJokersPerMeld: number;
  allowJokerInOpening: boolean;
  allowJokerInStraightFlush: boolean;
  discardPickupBeforeOpenMustOpen: boolean;
  noExtraMeldsOnOpenTurn: boolean;
  mustPlaySwappedJokerSameTurn: boolean;
  buyEnabled: boolean;
  buyWindowMs: number;
  buyPenaltyCards: 1 | 2;
  maxBuysPerHand: number;
  disableBuyInFinalHand: boolean;
  minStockForBuy: number;
  closerBonus: number;
  unopenedPenaltyMode: UnopenedPenaltyMode;
  handCloseMultiplier: number;
  eliminationThreshold: number | null;
  allowCloseWithoutDiscard: boolean;
  turnTimeoutSec: number;
  jokerPoints: number;
  aceHighPoints: number;
  aceLowPoints: number;
}

export type GamePhase =
  | 'BUY_WINDOW'
  | 'DRAW'
  | 'PLAY'
  | 'HAND_END'
  | 'MATCH_END';

export type Locale = 'it' | 'en';

export type LeagueTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND';

export interface LeagueInfo {
  tier: LeagueTier;
  labelIt: string;
  labelEn: string;
  minElo: number;
  color: string;
}

export const LEAGUES: LeagueInfo[] = [
  { tier: 'BRONZE', labelIt: 'Bronzo', labelEn: 'Bronze', minElo: 0, color: '#cd7f32' },
  { tier: 'SILVER', labelIt: 'Argento', labelEn: 'Silver', minElo: 1150, color: '#cbd5e1' },
  { tier: 'GOLD', labelIt: 'Oro', labelEn: 'Gold', minElo: 1350, color: '#fbbf24' },
  { tier: 'PLATINUM', labelIt: 'Platino', labelEn: 'Platinum', minElo: 1600, color: '#38bdf8' },
  { tier: 'DIAMOND', labelIt: 'Diamante', labelEn: 'Diamond', minElo: 1900, color: '#a78bfa' }
];

export function getLeagueForElo(elo: number): LeagueInfo {
  for (let i = LEAGUES.length - 1; i >= 0; i--) {
    const l = LEAGUES[i];
    if (l && elo >= l.minElo) return l;
  }
  return LEAGUES[0]!;
}

export const QUICK_EMOTES = ['👏', '🔥', '😱', '🤔', '🍀', '😎'] as const;
export type QuickEmote = (typeof QUICK_EMOTES)[number];

export type BotArchetype =
  | 'PRINCIPIANTE'
  | 'PRUDENTE'
  | 'ACCUMULATORE'
  | 'COMPRATORE_SERIALE'
  | 'DIFENSORE'
  | 'CHIUSORE_IN_MANO'
  | 'BLUFFATORE'
  | 'CALCOLATORE'
  | 'IMPREVEDIBILE'
  | 'SQUALO';

export interface BotAvatarConfig {
  seed: number;
  skin: string;
  hair: string;
  bg: string;
  shirt: string;
  accessory: 'none' | 'glasses' | 'sunglasses' | 'hat' | 'earring' | 'bowtie' | 'scarf';
  hairStyle: number;
  expression: 'calm' | 'smile' | 'smirk' | 'focused' | 'bold';
}

export interface BotProfile {
  id: string;
  name: string;
  city: string;
  archetype: BotArchetype;
  bio: string;
  avatar: BotAvatarConfig;
  elo: number;
  gamesPlayed: number;
  wins: number;
  skill: number;
  memory: number;
  aggressiveness: number;
  buyTendency: number;
  riskTolerance: number;
  discardStrategy: number;
  jokerHoarding: number;
  speed: number;
  tiltFactor: number;
}

export type DifficultyMode = 'EASY' | 'NORMAL' | 'HARD' | 'ADAPTIVE';

export interface RoomPlayerSummary {
  id: string;
  name: string;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  elo: number;
  botProfileId?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  isEmote: boolean;
  timestamp: number;
}

export type ClientToServerMessage =
  | { type: 'CREATE_ROOM'; playerName: string; playerId?: string; secret?: string; isPrivate: boolean; maxPlayers: number; rules?: Partial<RulesConfig>; ranked?: boolean }
  | { type: 'JOIN_ROOM'; roomCode: string; playerName: string; playerId?: string; secret?: string }
  | { type: 'QUICK_MATCH'; playerName: string; playerId?: string; secret?: string; elo: number }
  | { type: 'START_ROOM'; fillWithBots: boolean }
  | { type: 'GAME_ACTION'; action: SerializedGameAction }
  | { type: 'SEND_EMOTE'; emote: QuickEmote }
  | { type: 'SEND_CHAT'; text: string }
  | { type: 'LEAVE_ROOM' }
  | { type: 'PING' };

export type ServerToClientMessage =
  | { type: 'ROOM_STATE'; roomCode: string; isPrivate: boolean; status: 'WAITING' | 'PLAYING' | 'FINISHED'; players: RoomPlayerSummary[]; rules: RulesConfig; ranked: boolean; yourId: string; secret: string; maxPlayers: number }
  | { type: 'GAME_VIEW'; view: unknown; serverTime: number; turnDeadline: number | null; buyDeadline: number | null }
  | { type: 'CHAT_EVENT'; message: ChatMessage }
  | { type: 'ERROR'; code: string; message: string }
  | { type: 'PONG'; serverTime: number };

export type SerializedGameAction =
  | { type: 'DRAW_STOCK'; playerId: string }
  | { type: 'DRAW_DISCARD'; playerId: string }
  | { type: 'CLAIM_DISCARD_AS_TURN_DRAW'; playerId: string }
  | { type: 'PASS_DISCARD_PRIORITY'; playerId: string }
  | { type: 'REQUEST_BUY'; playerId: string }
  | { type: 'PASS_BUY'; playerId: string }
  | { type: 'RESOLVE_BUY_WINDOW' }
  | { type: 'OPEN_HAND'; playerId: string; groups: string[][] }
  | { type: 'PLAY_MELD'; playerId: string; cardIds: string[] }
  | { type: 'ATTACH_CARDS'; playerId: string; meldId: string; cardIds: string[] }
  | { type: 'REPLACE_JOKER'; playerId: string; meldId: string; jokerCardId: string; replacementCardId: string }
  | { type: 'RESET_TURN'; playerId: string }
  | { type: 'DISCARD'; playerId: string; cardId: string }
  | { type: 'CLOSE_WITHOUT_DISCARD'; playerId: string }
  | { type: 'START_NEXT_HAND' };
