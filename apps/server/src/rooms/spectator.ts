import { randomBytes } from 'node:crypto';
import type { GamePublicState, SpectatorHand } from '@poker/shared';

export function spectatorInvite() {
  return randomBytes(18).toString('base64url');
}

export function completedSpectatorHand(state: GamePublicState): SpectatorHand | undefined {
  if (state.phase !== 'HAND_COMPLETE' || !state.lastHandResult) return undefined;
  return {
    number: state.handNumber,
    board: state.lastHandResult.communityCards.map(card => ({ id: card.id, rank: card.rank, suit: card.suit })),
    payouts: state.lastHandResult.winners.map(winner => ({
      name: winner.playerName ?? state.players.find(player => player.id === winner.playerId)?.name ?? 'Player',
      amount: winner.amount,
    })),
  };
}
