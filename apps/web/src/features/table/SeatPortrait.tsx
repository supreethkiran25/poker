import type { PlayerPublicState } from '@poker/shared';
import { resolveCharacterForPlayer } from './characterRegistry.js';

export function SeatPortrait({
  player,
  talking,
  usedIndices,
}: {
  player: PlayerPublicState;
  talking: boolean;
  usedIndices?: Set<number>;
}) {
  const pool = usedIndices ?? new Set<number>();
  const character = resolveCharacterForPlayer(player.id, player.name, player.avatar, pool);

  return (
    <img
      src={character.portrait}
      alt={player.name}
      className="v2-portrait"
      data-speaking={talking}
      data-character={character.id}
      draggable={false}
    />
  );
}
