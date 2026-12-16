import type {
  Card,
  GamePhase,
  GamePublicState,
  HandResult,
  HandReplayStep,
  PlayerPublicState,
  RoomConfig,
  ActionType,
  LegalAction,
  SidePot,
  BotPersonality,
  BotDifficulty,
} from '@poker/shared';
import { Deck } from './deck.js';
import { evaluateHand, evaluateOmahaHand } from './evaluator.js';
import { calculatePots, distributePots, type PlayerContribution } from './side-pots.js';
import {
  determinePositions,
  getNextActiveSeat,
  getNextOccupiedSeat,
  type SeatInfo,
} from './table-positions.js';
import {
  getLegalActions,
  validateAction,
  isBettingRoundComplete,
  type BettingPlayerState,
} from './betting.js';

export interface InternalPlayer {
  id: string;
  name: string;
  avatar: string;
  seatIndex: number;
  chips: number;
  currentBet: number;
  totalContributed: number;
  holeCards: Card[];
  hasFolded: boolean;
  sittingOut?: boolean;
  isAllIn: boolean;
  hasActedInRound: boolean;
  isConnected: boolean;
  isReady: boolean;
  isHost: boolean;
  lastAction: { type: ActionType; amount?: number } | null;
  isBot?: boolean;
  personality?: BotPersonality;
  difficulty?: BotDifficulty;
}

export class PokerEngine {
  private config: RoomConfig;
  private deck: Deck;
  private players: (InternalPlayer | null)[] = [];
  private departedContributions: PlayerContribution[] = [];
  private phase: GamePhase = 'WAITING_FOR_PLAYERS';
  private communityCards: Card[] = [];
  private pot: number = 0;
  private replaySteps: HandReplayStep[] = [];
  private sidePots: SidePot[] = [];
  private currentTableBet: number = 0;
  private minRaise: number = 0;
  private lastRaiseDiff: number = 0;
  private activeSeatIndex: number | null = null;
  private dealerSeat: number = 0;
  private smallBlindSeat: number = 0;
  private bigBlindSeat: number = 0;
  private handNumber: number = 0;
  private turnExpiresAt: number | null = null;
  private lastHandResult: HandResult | null = null;

  constructor(config: RoomConfig) {
    this.config = config;
    this.deck = new Deck();
    this.players = new Array(config.maxPlayers).fill(null);
  }

  public getConfig(): RoomConfig {
    return this.config;
  }

  public updateConfig(newConfig: RoomConfig): void {
    if (this.phase !== 'WAITING_FOR_PLAYERS' && this.phase !== 'HAND_COMPLETE') {
      throw new Error('Cannot update configuration during an active hand');
    }
    if (!Number.isInteger(newConfig.maxPlayers) || newConfig.maxPlayers < 2 || newConfig.maxPlayers > 10 ||
        newConfig.maxPlayers < this.players.filter(Boolean).length) {
      throw new Error('Seat capacity must be between 2 and 10 and cover all occupied seats.');
    }
    while (this.players.length < newConfig.maxPlayers) this.players.push(null);
    this.config = newConfig;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getHandNumber(): number {
    return this.handNumber;
  }

  public getActivePlayerId(): string | null {
    if (this.activeSeatIndex === null) return null;
    return this.players[this.activeSeatIndex]?.id ?? null;
  }

  public getPlayers(): readonly (InternalPlayer | null)[] {
    return this.players;
  }

  public getCommunityCards(): readonly Card[] {
    return this.communityCards;
  }

  public addPlayer(
    id: string,
    name: string,
    avatar: string,
    seatIndex?: number,
    buyIn?: number,
    isBot: boolean = false,
    personality?: BotPersonality,
    difficulty?: BotDifficulty
  ): InternalPlayer {
    const existing = this.players.find((p) => p !== null && p.id === id);
    if (existing) {
      existing.isConnected = true;
      return existing;
    }

    if (this.players.filter(Boolean).length >= this.config.maxPlayers) throw new Error('Table is full');

    let targetSeat = seatIndex;
    if (targetSeat === undefined || this.players[targetSeat] !== null) {
      targetSeat = this.players.findIndex((p) => p === null);
    }

    if (targetSeat === -1 || targetSeat >= this.players.length) {
      throw new Error('Table is full');
    }

    const initialChips = buyIn !== undefined && buyIn >= 0 ? buyIn : this.config.startingChips;
    const isFirst = this.players.every((p) => p === null);
    const newPlayer: InternalPlayer = {
      id,
      name,
      avatar,
      seatIndex: targetSeat,
      chips: initialChips,
      currentBet: 0,
      totalContributed: 0,
      holeCards: [],
      hasFolded: this.isHandInProgress(),
      isAllIn: false,
      hasActedInRound: false,
      isConnected: true,
      isReady: isFirst || isBot, // First player (host) and bots are ready
      isHost: isFirst && !isBot,
      lastAction: null,
      isBot,
      personality,
      difficulty,
    };

    this.players[targetSeat] = newPlayer;
    return newPlayer;
  }

  public getPlayer(id: string): InternalPlayer | null {
    return this.players.find((p) => p !== null && p.id === id) ?? null;
  }

  public addChips(id: string, amount: number): boolean {
    const player = this.players.find((p) => p !== null && p.id === id);
    if (!player || amount <= 0) return false;
    player.chips += amount;
    return true;
  }

  public setHost(id: string): void {
    for (const player of this.players) if (player) player.isHost = player.id === id;
  }

  public removePlayer(id: string): number | undefined {
    const idx = this.players.findIndex(player => player?.id === id);
    if (idx === -1) return;
    const player = this.players[idx]!;
    const playing = this.isHandInProgress();
    if (playing && player.totalContributed > 0) {
      const matched = Math.max(0, ...this.contributions().filter(item => item.playerId !== id).map(item => item.totalContributed));
      const refund = Math.max(0, player.totalContributed - matched);
      player.chips += refund;
      player.totalContributed -= refund;
      this.pot -= refund;
      this.departedContributions.push({
        playerId: id, totalContributed: player.totalContributed, hasFolded: true, isAllIn: false,
      });
    }
    this.players[idx] = null;

    if (player.isHost) {
      const next = this.players.find(seat => seat && !seat.isBot) ?? this.players.find(seat => seat);
      if (next) this.setHost(next.id);
    }
    if (playing) {
      this.recordReplayStep({ name: player.name, type: 'leave' });
      this.updatePotsPreview();
      const contenders = this.players.filter(seat => seat && !seat.hasFolded);
      if (contenders.length === 1) this.handleEarlyFoldWin(contenders[0]!);
      else if (contenders.length === 0) {
        this.phase = 'WAITING_FOR_PLAYERS';
        this.activeSeatIndex = null;
        this.pot = 0;
        this.sidePots = [];
      } else this.continueBetting(idx === this.activeSeatIndex);
    }
    return player.chips;
  }

  public setPlayerReady(id: string, ready: boolean): void {
    const p = this.players.find((pl) => pl !== null && pl.id === id);
    if (p) {
      p.isReady = ready;
    }
  }

  public setPlayerConnection(id: string, isConnected: boolean): void {
    const p = this.players.find((pl) => pl !== null && pl.id === id);
    if (p) {
      p.isConnected = isConnected;
    }
  }

  public getPot(): number {
    return this.pot;
  }

  public isHandInProgress(): boolean {
    return (
      this.phase === 'PREFLOP' ||
      this.phase === 'FLOP' ||
      this.phase === 'TURN' ||
      this.phase === 'RIVER'
    );
  }

  /**
   * Starts a new Texas Hold'em hand.
   */
  public setSittingOut(id: string, sittingOut: boolean): void {
    const player = this.getPlayer(id);
    if (player) player.sittingOut = sittingOut;
  }

  public isEligibleForNextHand(id: string): boolean {
    const player = this.getPlayer(id);
    return Boolean(player && player.chips > 0 && !player.sittingOut);
  }

  public startHand(): void {
    const eligiblePlayers = this.players.filter((p) => p !== null && p.chips > 0 && !p.sittingOut);
    if (eligiblePlayers.length < 2) {
      throw new Error('Cannot start hand with fewer than 2 players with chips');
    }

    this.handNumber++;
    this.phase = 'STARTING';
    this.replaySteps = [];
    this.deck.reset();
    this.deck.shuffle();
    this.communityCards = [];
    this.pot = 0;
    this.sidePots = [];
    this.departedContributions = [];
    this.lastHandResult = null;

    // Reset player per-hand state
    for (const p of this.players) {
      if (p !== null) {
        p.holeCards = [];
        p.currentBet = 0;
        p.totalContributed = 0;
        p.hasFolded = p.chips <= 0 || Boolean(p.sittingOut);
        p.isAllIn = false;
        p.hasActedInRound = false;
        p.lastAction = null;
      }
    }

    // Determine positions
    const seatInfos: (SeatInfo | null)[] = this.players.map((p) =>
      p && !p.hasFolded ? { seatIndex: p.seatIndex, playerId: p.id, hasFolded: p.hasFolded, isAllIn: p.isAllIn, chips: p.chips } : null
    );

    const positions = determinePositions(seatInfos, this.handNumber === 1 ? -1 : this.dealerSeat);
    this.dealerSeat = positions.dealerSeat;
    this.smallBlindSeat = positions.smallBlindSeat;
    this.bigBlindSeat = positions.bigBlindSeat;

    // Deal 2 hole cards to each active player
    const cardsPerPlayer = this.config.variant === 'omaha' ? 4 : 2;
    for (let i = 0; i < cardsPerPlayer; i++) {
      for (const p of eligiblePlayers) {
        if (p) {
          p.holeCards.push(this.deck.draw());
        }
      }
    }

    // Post Blinds
    const sbPlayer = this.players[this.smallBlindSeat]!;
    const bbPlayer = this.players[this.bigBlindSeat]!;

    const actualSB = Math.min(sbPlayer.chips, this.config.smallBlind);
    sbPlayer.chips -= actualSB;
    sbPlayer.currentBet = actualSB;
    sbPlayer.totalContributed = actualSB;
    if (sbPlayer.chips === 0) sbPlayer.isAllIn = true;

    const actualBB = Math.min(bbPlayer.chips, this.config.bigBlind);
    bbPlayer.chips -= actualBB;
    bbPlayer.currentBet = actualBB;
    bbPlayer.totalContributed = actualBB;
    if (bbPlayer.chips === 0) bbPlayer.isAllIn = true;

    this.pot = actualSB + actualBB;
    this.currentTableBet = eligiblePlayers.length === 2 ? Math.max(actualSB, actualBB) : this.config.bigBlind;
    this.minRaise = this.currentTableBet + this.config.bigBlind;
    this.lastRaiseDiff = this.config.bigBlind;

    this.phase = 'PREFLOP';
    this.recordReplayStep();
    this.activeSeatIndex = positions.firstToActPreflop;

    // In preflop, BB hasn't acted yet despite posting
    // If first player to act is already all-in, advance
    const currentActive = this.players[this.activeSeatIndex]!;
    if (currentActive.isAllIn || currentActive.chips <= 0) {
      this.advanceTurn();
    }
    if (this.activeSeatIndex === null) this.advanceStreet();
  }

  /**
   * Applies a player action.
   */
  public handleAction(
    playerId: string,
    action: { type: ActionType; amount?: number }
  ): { success: boolean; error?: string } {
    if (!this.isHandInProgress()) {
      return { success: false, error: 'No active hand in progress' };
    }

    if (this.activeSeatIndex === null) {
      return { success: false, error: 'No active player to act' };
    }

    const player = this.players[this.activeSeatIndex];
    if (!player || player.id !== playerId) {
      return { success: false, error: 'Not this player’s turn to act' };
    }

    const bettingState: BettingPlayerState = {
      playerId: player.id,
      chips: player.chips,
      currentBet: player.currentBet,
      totalContributed: player.totalContributed,
      hasFolded: player.hasFolded,
      isAllIn: player.isAllIn,
      hasActedInRound: player.hasActedInRound,
      canRaise: this.raiseIsOpen(player),
    };

    const validation = validateAction(
      bettingState,
      action,
      this.currentTableBet,
      this.minRaise,
      this.config.bigBlind
    );

    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const effectiveAmount = validation.effectiveAmount ?? 0;

    switch (action.type) {
      case 'fold': {
        player.hasFolded = true;
        player.lastAction = { type: 'fold' };
        break;
      }
      case 'check': {
        player.hasActedInRound = true;
        player.lastAction = { type: 'check' };
        break;
      }
      case 'call': {
        player.chips -= effectiveAmount;
        player.currentBet += effectiveAmount;
        player.totalContributed += effectiveAmount;
        this.pot += effectiveAmount;
        if (player.chips === 0) player.isAllIn = true;
        player.hasActedInRound = true;
        player.lastAction = { type: 'call', amount: effectiveAmount };
        break;
      }
      case 'bet': {
        player.chips -= effectiveAmount;
        player.currentBet = effectiveAmount;
        player.totalContributed += effectiveAmount;
        this.pot += effectiveAmount;
        this.increaseWager(player, effectiveAmount);
        if (player.chips === 0) player.isAllIn = true;
        player.hasActedInRound = true;
        player.lastAction = { type: 'bet', amount: effectiveAmount };
        break;
      }
      case 'raise': {
        const targetTotal = action.amount!;

        player.chips -= effectiveAmount;
        player.currentBet += effectiveAmount;
        player.totalContributed += effectiveAmount;
        this.pot += effectiveAmount;

        this.increaseWager(player, targetTotal);
        if (player.chips === 0) player.isAllIn = true;
        player.hasActedInRound = true;
        player.lastAction = { type: 'raise', amount: targetTotal };
        break;
      }
      case 'all-in': {
        const totalWager = player.currentBet + effectiveAmount;
        player.chips = 0;
        player.currentBet = totalWager;
        player.totalContributed += effectiveAmount;
        this.pot += effectiveAmount;
        player.isAllIn = true;

        if (totalWager > this.currentTableBet) this.increaseWager(player, totalWager);
        player.hasActedInRound = true;
        player.lastAction = { type: 'all-in', amount: effectiveAmount };
        break;
      }
    }

    this.recordReplayStep({ name: player.name, type: action.type, amount: player.lastAction?.amount });
    // Re-calculate side pots preview
    this.updatePotsPreview();

    // Check if only 1 player remains un-folded
    const nonFolded = this.players.filter((p) => p !== null && !p.hasFolded);
    if (nonFolded.length === 1) {
      this.handleEarlyFoldWin(nonFolded[0]!);
      return { success: true };
    }

    this.continueBetting(true);
    return { success: true };
  }

  private recordReplayStep(action?: HandReplayStep['action']): void {
    if (this.replaySteps.length > 2048) return;
    this.replaySteps.push({ phase: this.phase, pot: this.pot, board: [...this.communityCards], action });
  }

  public getReplaySteps(): HandReplayStep[] {
    return this.replaySteps.length > 2048 ? [] : this.replaySteps.slice();
  }

  private raiseIsOpen(player: InternalPlayer): boolean {
    return !player.hasActedInRound || this.currentTableBet - player.currentBet >= this.lastRaiseDiff;
  }

  private increaseWager(player: InternalPlayer, target: number): void {
    const increase = target - this.currentTableBet;
    if (increase >= this.lastRaiseDiff) {
      this.lastRaiseDiff = increase;
      for (const other of this.players) {
        if (other && other.id !== player.id && !other.hasFolded && !other.isAllIn) other.hasActedInRound = false;
      }
    }
    this.currentTableBet = target;
    this.minRaise = target + this.lastRaiseDiff;
  }

  private continueBetting(advance: boolean): void {
    const bettingPlayers: BettingPlayerState[] = this.players
      .filter((p) => p !== null)
      .map((p) => ({
        playerId: p!.id,
        chips: p!.chips,
        currentBet: p!.currentBet,
        totalContributed: p!.totalContributed,
        hasFolded: p!.hasFolded,
        isAllIn: p!.isAllIn,
        hasActedInRound: p!.hasActedInRound,
      }));

    if (isBettingRoundComplete(bettingPlayers)) this.advanceStreet();
    else if (advance) this.advanceTurn();
  }

  private contributions(): PlayerContribution[] {
    return [
      ...this.players.flatMap(player => player ? [{
        playerId: player.id, totalContributed: player.totalContributed,
        hasFolded: player.hasFolded, isAllIn: player.isAllIn,
      }] : []),
      ...this.departedContributions,
    ];
  }

  private updatePotsPreview(): void {
    const contributions = this.contributions();
    const { pots } = calculatePots(contributions);
    this.sidePots = pots;
  }

  private advanceTurn(): void {
    if (this.activeSeatIndex === null) return;
    const seatInfos: (SeatInfo | null)[] = this.players.map((p) =>
      p ? { seatIndex: p.seatIndex, playerId: p.id, hasFolded: p.hasFolded, isAllIn: p.isAllIn, chips: p.chips } : null
    );

    const nextSeat = getNextActiveSeat(seatInfos, this.activeSeatIndex);
    this.activeSeatIndex = nextSeat;
  }

  private advanceStreet(): void {
    // Reset round bets
    for (const p of this.players) {
      if (p !== null) {
        p.currentBet = 0;
        p.hasActedInRound = false;
        p.lastAction = null;
      }
    }
    this.currentTableBet = 0;
    this.minRaise = this.config.bigBlind;
    this.lastRaiseDiff = this.config.bigBlind;

    // Check how many players can act postflop
    const canActCount = this.players.filter(
      (p) => p !== null && !p.hasFolded && !p.isAllIn && p.chips > 0
    ).length;

    // Deal community cards according to phase
    if (this.phase === 'PREFLOP') {
      this.phase = 'FLOP';
      // Burn 1, deal 3
      this.deck.draw();
      this.communityCards.push(...this.deck.drawMany(3));
    } else if (this.phase === 'FLOP') {
      this.phase = 'TURN';
      // Burn 1, deal 1
      this.deck.draw();
      this.communityCards.push(this.deck.draw());
    } else if (this.phase === 'TURN') {
      this.phase = 'RIVER';
      // Burn 1, deal 1
      this.deck.draw();
      this.communityCards.push(this.deck.draw());
    } else if (this.phase === 'RIVER') {
      this.phase = 'SHOWDOWN';
      this.handleShowdown();
      return;
    }

    this.recordReplayStep();

    // If 0 or 1 player can act (e.g. all-in runout), fast forward to next street
    if (canActCount <= 1) {
      this.advanceStreet();
      return;
    }

    // Set first to act postflop: first active player clockwise from dealer button
    const seatInfos: (SeatInfo | null)[] = this.players.map((p) =>
      p ? { seatIndex: p.seatIndex, playerId: p.id, hasFolded: p.hasFolded, isAllIn: p.isAllIn, chips: p.chips } : null
    );
    this.activeSeatIndex = getNextActiveSeat(seatInfos, this.dealerSeat);
  }

  private handleEarlyFoldWin(winner: InternalPlayer): void {
    this.phase = 'SHOWDOWN';
    this.activeSeatIndex = null;

    // Refund any uncalled bets and distribute pot
    this.updatePotsPreview();
    const contributions = this.contributions();
    const { refunds } = calculatePots(contributions);
    let totalRefunded = 0;
    for (const ref of refunds) {
      const p = this.players.find((pl) => pl !== null && pl.id === ref.playerId);
      if (p) {
        p.chips += ref.amount;
        totalRefunded += ref.amount;
      }
    }

    const awardAmount = this.pot - totalRefunded;
    // Winner takes remaining contested pot
    winner.chips += awardAmount;

    this.lastHandResult = {
      winners: [
        {
          playerId: winner.id,
          playerName: winner.name,
          amount: awardAmount,
          handName: 'Won by default (all opponents folded)',
          handRank: 'Opponents Folded',
          winningCards: [],
        },
      ],
      potBreakdown: [{ potIndex: 0, amount: awardAmount, winnerIds: [winner.id] }],
      showdownHands: [],
      communityCards: [...this.communityCards],
    };

    this.phase = 'HAND_COMPLETE';
  }

  private handleShowdown(): void {
    this.activeSeatIndex = null;

    // Uncalled bets refund
    const contributions = this.contributions();

    const { pots, refunds } = calculatePots(contributions);
    for (const ref of refunds) {
      const p = this.players.find((pl) => pl !== null && pl.id === ref.playerId);
      if (p) p.chips += ref.amount;
    }

    // Evaluate all non-folded hands
    const nonFolded = this.players.filter((p) => p !== null && !p.hasFolded);
    const evaluations = new Map<string, { category: number; ranks: number[] }>();
    const best5Map = new Map<string, Card[]>();
    const showdownHandsList: HandResult['showdownHands'] = [];

    for (const p of nonFolded) {
      const evaluated = this.config.variant === 'omaha'
        ? evaluateOmahaHand(p!.holeCards, this.communityCards)
        : evaluateHand([...p!.holeCards, ...this.communityCards]);
      evaluations.set(p!.id, {
        category: evaluated.category,
        ranks: evaluated.ranks,
      });
      best5Map.set(p!.id, evaluated.best5);
      showdownHandsList.push({
        playerId: p!.id,
        playerName: p!.name,
        cards: [...p!.holeCards],
        best5: evaluated.best5,
        handRank: evaluated.categoryName,
        handName: evaluated.handDescription,
      });
    }

    const oddChipOrder = Array.from({ length: this.players.length }, (_, index) =>
      this.players[(this.dealerSeat + index + 1) % this.players.length]?.id,
    ).filter((id): id is string => Boolean(id));
    const payouts = distributePots(pots, evaluations, oddChipOrder);

    // Apply chip awards
    const winnersSummary: HandResult['winners'] = [];
    const potBreakdown: HandResult['potBreakdown'] = [];

    for (const payout of payouts) {
      potBreakdown.push({
        potIndex: payout.potIndex,
        amount: payout.amount,
        winnerIds: payout.winners.map((w) => w.playerId),
      });

      for (const w of payout.winners) {
        const player = this.players.find((p) => p !== null && p.id === w.playerId);
        if (player) {
          player.chips += w.amount;
        }

        const handInfo = showdownHandsList.find((h) => h.playerId === w.playerId);
        const existingSummary = winnersSummary.find((ws) => ws.playerId === w.playerId);
        const winningCards = best5Map.get(w.playerId) ?? handInfo?.cards ?? [];
        if (existingSummary) {
          existingSummary.amount += w.amount;
        } else {
          winnersSummary.push({
            playerId: w.playerId,
            playerName: player?.name ?? 'Player',
            amount: w.amount,
            handName: handInfo?.handName ?? 'Winner',
            handRank: handInfo?.handRank ?? 'Winner',
            winningCards,
            holeCards: player ? [...player.holeCards] : [],
          });
        }
      }
    }

    this.lastHandResult = {
      winners: winnersSummary,
      potBreakdown,
      showdownHands: showdownHandsList,
      communityCards: [...this.communityCards],
    };

    this.phase = 'HAND_COMPLETE';
  }

  /**
   * Generates a player-specific sanitized state snapshot.
   * Opponent hole cards are STRICTLY MASKED unless it's showdown.
   */
  public toPublicState(forPlayerId: string): GamePublicState {
    const revealIds = new Set(this.lastHandResult?.showdownHands.map(hand => hand.playerId));

    const publicPlayers: PlayerPublicState[] = [];
    for (const p of this.players) {
      if (!p) continue;

      let holeCards: PlayerPublicState['holeCards'] = [];
      if (p.id === forPlayerId) {
        // Own hole cards are always visible
        holeCards = p.holeCards;
      } else if (revealIds.has(p.id)) {
        // In showdown, active players' cards are visible
        holeCards = p.holeCards;
      } else {
        // Masked for everyone else!
        holeCards = p.holeCards.map(() => ({ hidden: true as const }));
      }

      publicPlayers.push({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        chips: p.chips,
        currentBet: p.currentBet,
        seatIndex: p.seatIndex,
        isHost: p.isHost,
        isReady: p.isReady,
        isConnected: p.isConnected,
        hasFolded: p.hasFolded,
        sittingOut: p.sittingOut,
        isAllIn: p.isAllIn,
        isTurn: this.activeSeatIndex !== null && this.players[this.activeSeatIndex]?.id === p.id,
        holeCards,
        lastAction: p.lastAction,
        isBot: p.isBot,
        personality: p.personality,
        difficulty: p.difficulty,
      });
    }

    // Compute legal actions specifically for forPlayerId
    let legalActions: LegalAction[] = [];
    if (this.activeSeatIndex !== null && this.players[this.activeSeatIndex]?.id === forPlayerId) {
      const activePlayer = this.players[this.activeSeatIndex]!;
      const bettingState: BettingPlayerState = {
        playerId: activePlayer.id,
        chips: activePlayer.chips,
        currentBet: activePlayer.currentBet,
        totalContributed: activePlayer.totalContributed,
        hasFolded: activePlayer.hasFolded,
        isAllIn: activePlayer.isAllIn,
        hasActedInRound: activePlayer.hasActedInRound,
        canRaise: this.raiseIsOpen(activePlayer),
      };
      legalActions = getLegalActions(
        bettingState,
        this.currentTableBet,
        this.minRaise,
        this.config.bigBlind
      );
    }

    return {
      phase: this.phase,
      communityCards: this.communityCards,
      pot: this.pot,
      sidePots: this.sidePots,
      currentBet: this.currentTableBet,
      minRaise: this.minRaise,
      activePlayerId: this.getActivePlayerId(),
      dealerSeat: this.dealerSeat,
      smallBlindSeat: this.smallBlindSeat,
      bigBlindSeat: this.bigBlindSeat,
      players: publicPlayers,
      handNumber: this.handNumber,
      turnExpiresAt: this.turnExpiresAt,
      turnDuration: this.config.turnTimerSeconds,
      lastHandResult: this.lastHandResult,
      legalActions,
    };
  }
}
