import { useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { RoomPublicState } from '@poker/shared';
import { Sheet } from './ui/Sheet.js';

export function HostControls({ room, socket, onClose }: { room: RoomPublicState; socket: Socket; onClose: () => void }) {
  const [pending, setPending] = useState(false);
  const [paused, setPaused] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmation, setConfirmation] = useState<{ action: 'remove' | 'transfer'; target: string; name: string }>();
  async function submit(payload: { action: 'capacity'; seats: number } | { action: 'lock'; locked: boolean } | { action: 'pause'; paused: boolean } | { action: 'remove' | 'transfer'; target: string }) {
    setPending(true);
    try {
      const reply = await socket.timeout(4000).emitWithAck('room:host-control', payload);
      if (reply.error) setMessage(reply.error);
      else {
        setConfirmation(undefined);
        if (payload.action === 'transfer') onClose();
        else if (payload.action === 'pause') {
          setPaused(payload.paused);
          setMessage(payload.paused ? 'Paused between hands.' : 'Resumed.');
        } else setMessage(payload.action === 'lock' ? (payload.locked ? 'Table locked.' : 'Table unlocked.') : payload.action === 'capacity' ? 'Seat capacity updated.' : 'Guest removed.');
      }
    } catch {
      setMessage('The table could not be updated.');
    } finally {
      setPending(false);
    }
  }
  return <Sheet title="Host controls" onClose={onClose}>
    <div className="club-form">
      <button className="club-button" disabled={pending} onClick={() => void submit({ action: 'lock', locked: !room.locked })}>
        {room.locked ? 'Unlock table' : 'Lock table'}
      </button>
      <button className="club-button" disabled={pending} onClick={() => void submit({ action: 'pause', paused: !paused })}>
        {paused ? 'Resume between hands' : 'Pause between hands'}
      </button>
      <label htmlFor="host-seat-capacity">Seat capacity</label>
      <select id="host-seat-capacity" value={room.config.maxPlayers} disabled={pending || room.status === 'PLAYING'}
        onChange={event => void submit({ action: 'capacity', seats: Number(event.target.value) })}>
        {Array.from({ length: 9 }, (_, index) => index + 2).filter(count => count >= room.players.length)
          .map(count => <option key={count} value={count}>{count}</option>)}
      </select>
      {!!room.locked && <p>New guests cannot take a seat.</p>}
      {room.players.filter(player => player.id !== room.hostId && !player.isBot).map(player => <section className="club-form" key={player.id}>
        <strong>{player.name}</strong>
        <button className="club-button" disabled={pending || !player.isConnected} onClick={() => setConfirmation({ action: 'transfer', target: player.id, name: player.name })}>Transfer host to {player.name}</button>
        <button className="club-button" disabled={pending || room.status === 'PLAYING'} onClick={() => setConfirmation({ action: 'remove', target: player.id, name: player.name })}>Remove {player.name}</button>
      </section>)}
      {confirmation && <>
        <p>{confirmation.action === 'transfer' ? `Transfer host to ${confirmation.name}?` : `Remove ${confirmation.name} from this table?`}</p>
        <button className="club-button" disabled={pending} onClick={() => setConfirmation(undefined)}>Cancel</button>
        <button className="club-button club-primary" disabled={pending} onClick={() => void submit(confirmation)}>Confirm</button>
      </>}
      {message && <p role="status">{message}</p>}
    </div>
  </Sheet>;
}
