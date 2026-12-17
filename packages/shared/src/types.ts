export type Suit = 's' | 'h' | 'd' | 'c';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  suit: Suit;
  rank: Rank;
  id: string; // e.g. "As", "Kh", "2c"
}

export interface MaskedCard {
  hidden: true;
}

export type HoleCardItem = Card | MaskedCard;

export type GamePhase =
  | 'WAITING_FOR_PLAYERS'
  | 'STARTING'
  | 'PREFLOP'
  | 'FLOP'
  | 'TURN'
  | 'RIVER'
  | 'SHOWDOWN'
  | 'HAND_COMPLETE'
  | 'NEXT_HAND';

export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all-in';

export interface LegalAction {
  type: ActionType;
  minAmount?: number;
  maxAmount?: number;
}

export type RoomStatus = 'LOBBY' | 'PLAYING' | 'PAUSED' | 'ENDED';

export interface RoomConfig {
  tableName?: string;
  variant?: 'holdem' | 'omaha';
  maxPlayers: number;
  startingChips: number;
  smallBlind: number;
  bigBlind: number;
  turnTimerSeconds: 15 | 30 | 45 | 60;
  allowSpectators: boolean;
  chatEnabled: boolean;
  reactionsEnabled: boolean;
  voiceEnabled?: boolean;
}

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  variant: 'holdem',
  maxPlayers: 8,
  startingChips: 100000,
  smallBlind: 50,
  bigBlind: 100,
  turnTimerSeconds: 30,
  allowSpectators: true,
  chatEnabled: true,
  reactionsEnabled: true,
  voiceEnabled: true,
};

export type BotPersonality = 'shark' | 'aggressive' | 'passive' | 'balanced';
export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface BotProfile {
  id: string;
  name: string;
  avatar: string;
  personality: BotPersonality;
  difficulty: BotDifficulty;
  title: string;
  bio: string;
}

export const BOT_PROFILES: BotProfile[] = [
  { id: 'char-01', name: 'Marcus Reed', avatar: 'char-01', personality: 'aggressive', difficulty: 'hard', title: 'Club Regular', bio: 'Confident, sharp-eyed strategist who applies pressure on the turn and river.' },
  { id: 'char-02', name: 'Noah Fischer', avatar: 'char-02', personality: 'balanced', difficulty: 'medium', title: 'Steady Contender', bio: 'Warm, patient player who balances value bets with well-timed bluffs.' },
  { id: 'char-03', name: 'Dmitri Volkov', avatar: 'char-03', personality: 'aggressive', difficulty: 'hard', title: 'High-Stakes Tactician', bio: 'Calculated and fearless in big pots.' },
  { id: 'char-04', name: 'Rohan Mehta', avatar: 'char-04', personality: 'aggressive', difficulty: 'medium', title: 'Action Player', bio: 'Likes to keep the table lively with creative raises.' },
  { id: 'char-05', name: 'Adrian Mercer', avatar: 'char-05', personality: 'balanced', difficulty: 'hard', title: 'Lounge Veteran', bio: 'Reads betting patterns closely and rarely tilts.' },
  { id: 'char-06', name: 'Lucas Silva', avatar: 'char-06', personality: 'passive', difficulty: 'easy', title: 'Social Player', bio: 'Plays for the relaxed vibes and loves seeing showdowns.' },
  { id: 'char-07', name: 'Arthur Collins', avatar: 'char-07', personality: 'balanced', difficulty: 'medium', title: 'Classic Gentleman', bio: 'Patient, observant, and disciplined with starting hands.' },
  { id: 'char-08', name: 'Mateo Gomez', avatar: 'char-08', personality: 'aggressive', difficulty: 'medium', title: 'Bold Challenger', bio: 'Enjoys putting opponents to tough decisions.' },
  { id: 'char-09', name: 'Gabriel Dubois', avatar: 'char-09', personality: 'balanced', difficulty: 'hard', title: 'Club Strategist', bio: 'Mixes up his play across every street.' },
  { id: 'char-10', name: 'Alexander Scott', avatar: 'char-10', personality: 'aggressive', difficulty: 'medium', title: 'Fearless Grinder', bio: 'Never backs down from a confrontation.' },
  { id: 'char-11', name: 'Liam Miller', avatar: 'char-11', personality: 'passive', difficulty: 'easy', title: 'Weekend Regular', bio: 'Friendly and relaxed, prefers low-variance pots.' },
  { id: 'char-12', name: 'Nathaniel Ross', avatar: 'char-12', personality: 'balanced', difficulty: 'hard', title: 'Card Counter', bio: 'Calm, analytical, and tough to read.' },
  { id: 'char-13', name: 'Sophia Rivera', avatar: 'char-13', personality: 'aggressive', difficulty: 'hard', title: 'Club Champion', bio: 'Expressive and sharp, always hunting for thin value.' },
  { id: 'char-14', name: 'Elena Rossi', avatar: 'char-14', personality: 'balanced', difficulty: 'medium', title: 'Poised Tactician', bio: 'Sophisticated and composed under pressure.' },
  { id: 'char-15', name: 'Kavita Sharma', avatar: 'char-15', personality: 'aggressive', difficulty: 'hard', title: 'Precision Player', bio: 'Applies relentless pressure in position.' },
  { id: 'char-16', name: 'Sarah Jenkins', avatar: 'char-16', personality: 'passive', difficulty: 'easy', title: 'Recreational Player', bio: 'Plays casually, enjoys seeing flops and keeping pots friendly.' },
  { id: 'char-17', name: 'Jessica Zhang', avatar: 'char-17', personality: 'balanced', difficulty: 'medium', title: 'Sharp Observer', bio: 'Quick to spot patterns and punish over-aggression.' },
  { id: 'char-18', name: 'Chloe Bennett', avatar: 'char-18', personality: 'passive', difficulty: 'easy', title: 'Lounge Regular', bio: 'Bright, friendly presence who enjoys multi-way pots.' },
  { id: 'char-19', name: 'Nadia Laurent', avatar: 'char-19', personality: 'aggressive', difficulty: 'hard', title: 'High Roller', bio: 'Fashionable, fearless, and unpredictable.' },
  { id: 'char-20', name: 'Hannah Brooks', avatar: 'char-20', personality: 'balanced', difficulty: 'medium', title: 'Thoughtful Player', bio: 'Steady and approachable, plays solid fundamentals.' },
  { id: 'char-21', name: 'Grace Taylor', avatar: 'char-21', personality: 'balanced', difficulty: 'medium', title: 'Classic Contender', bio: 'Poised and patient, waits for strong spots.' },
  { id: 'char-22', name: 'Maya Kapoor', avatar: 'char-22', personality: 'aggressive', difficulty: 'medium', title: 'Vibrant Competitor', bio: 'Loves 3-betting and keeping opponents guessing.' },
  { id: 'char-23', name: 'Isabella Costa', avatar: 'char-23', personality: 'passive', difficulty: 'easy', title: 'Social Regular', bio: 'Charismatic and relaxed at the table.' },
  { id: 'char-24', name: 'Olivia Chen', avatar: 'char-24', personality: 'balanced', difficulty: 'hard', title: 'Calm Strategist', bio: 'Observant and disciplined, rarely makes mistakes.' },
];

export interface PlayerPublicState {
  id: string;
  name: string;
  avatar: string;
  chips: number;
  currentBet: number;
  seatIndex: number;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  hasFolded: boolean;
  sittingOut?: boolean;
  isAllIn: boolean;
  isTurn: boolean;
  holeCards: HoleCardItem[];
  lastAction: { type: ActionType; amount?: number } | null;
  isBot?: boolean;
  personality?: BotPersonality;
  difficulty?: BotDifficulty;
}

export interface SidePot {
  amount: number;
  eligiblePlayerIds: string[];
}

export interface HandWinner {
  playerId: string;
  playerName?: string;
  amount: number;
  handName: string;
  handRank?: string;
  winningCards: Card[];
  holeCards?: Card[];
}

export interface ShowdownHand {
  playerId: string;
  playerName?: string;
  cards: Card[];
  best5?: Card[];
  handRank: string;
  handName: string;
}

export interface HandResult {
  winners: HandWinner[];
  potBreakdown: { potIndex: number; amount: number; winnerIds: string[] }[];
  showdownHands: ShowdownHand[];
  communityCards: Card[];
}

export interface GamePublicState {
  actionRevision?: number;
  phase: GamePhase;
  communityCards: Card[];
  pot: number;
  sidePots: SidePot[];
  currentBet: number;
  minRaise: number;
  activePlayerId: string | null;
  dealerSeat: number;
  smallBlindSeat: number;
  bigBlindSeat: number;
  players: PlayerPublicState[];
  handNumber: number;
  turnExpiresAt: number | null;
  turnDuration: number;
  lastHandResult: HandResult | null;
  legalActions: LegalAction[]; // for the calling player only
}

export type PlayerLedgerStatus = 'ACTIVE' | 'BUSTED' | 'LEFT';

export interface PlayerLedgerEntry {
  playerId: string;
  playerName: string;
  avatar: string;
  isBot?: boolean;
  initialBuyIn: number;
  rebuysCount: number;
  rebuysTotal: number;
  totalInvested: number; // initialBuyIn + rebuysTotal
  currentChips: number;  // current chips in play or final chips when leaving
  netProfitLoss: number; // currentChips - totalInvested
  status: PlayerLedgerStatus;
  joinedAt: number;
  leftAt?: number;
  priorCashOuts?: number;
  handsPlayed: number;
  handsWon: number;
}

export interface RoomLedgerSummary {
  totalBuyIns: number;      // sum of all totalInvested across all players (initial + rebuys)
  totalChipsInPlay: number; // sum of current chips of players currently seated
  currentPot: number;       // chips currently in the active pot / bets
  totalCashOuts: number;    // sum of final chips taken by players who left
  discrepancy: number;      // (totalChipsInPlay + currentPot + totalCashOuts) - totalBuyIns (should be 0)
  totalHands: number;
  biggestPot: number;
}

export interface RoomPublicState {
  locked?: boolean;
  code: string;
  status: RoomStatus;
  hostId: string;
  config: RoomConfig;
  players: {
    id: string;
    name: string;
    avatar: string;
    seatIndex: number;
    isHost: boolean;
    isReady: boolean;
    isConnected: boolean;
    chips: number;
    isBot?: boolean;
    personality?: BotPersonality;
    difficulty?: BotDifficulty;
  }[];
  createdAt: number;
  nextHandReadyPlayerIds?: string[];
  pausedBetweenHands?: boolean;
  ledger?: PlayerLedgerEntry[];
  ledgerSummary?: RoomLedgerSummary;
}

export interface ChatMessage {
  id: string;
  playerId?: string;
  playerName: string;
  message: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface ReactionItem {
  id: string;
  playerId: string;
  playerName: string;
  reaction: string;
  timestamp: number;
}

export interface SpectatorHand {
  number: number;
  board: Card[];
  payouts: { name: string; amount: number }[];
}

export interface HandReplayStep {
  phase: GamePhase;
  board: Card[];
  pot: number;
  action?: { name: string; type: ActionType | 'leave'; amount?: number };
}

export interface HandReplayData {
  number: number;
  steps: HandReplayStep[];
  showdown: { name: string; cards: Card[]; handRank: string }[];
  payouts: { name: string; amount: number }[];
}
