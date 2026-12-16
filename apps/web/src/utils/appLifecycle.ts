import type { GamePhase } from '@poker/shared';
import type { ConnectionState, RoomRequest } from '../hooks/useSocket.js';

export function appLifecycle({ connection, online, room, minimized, guest, phase, myTurn, request, unavailable }: {
  connection: ConnectionState;
  online: boolean;
  room: boolean;
  minimized: boolean;
  guest: boolean;
  phase?: GamePhase;
  myTurn: boolean;
  request?: RoomRequest;
  unavailable: boolean;
}) {
  if (!online) return 'offline';
  if (connection === 'inactive') return 'session-inactive';
  if (connection === 'expired') return 'session-expired';
  if (connection === 'connecting') return 'initializing';
  if (connection === 'restoring') return room ? 'restoring-game' : 'restoring-session';
  if (connection !== 'connected') return 'reconnecting';
  if (request === 'leave') return 'leaving-room';
  if (request === 'start') return 'starting-game';
  if (request === 'create' || request === 'practice') return 'creating-room';
  if (request === 'join') return 'joining-room';
  if (unavailable) return 'room-unavailable';
  if (!guest && !room) return 'onboarding-required';
  if (!room || minimized) return 'home';
  if (!phase || phase === 'WAITING_FOR_PLAYERS') return 'lobby';
  if (phase === 'STARTING') return 'starting-game';
  if (phase === 'SHOWDOWN') return 'showdown';
  if (phase === 'HAND_COMPLETE' || phase === 'NEXT_HAND') return 'hand-completed';
  return myTurn ? 'local-turn' : 'waiting-for-action';
}
