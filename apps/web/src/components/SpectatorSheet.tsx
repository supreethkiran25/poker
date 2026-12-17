import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { formatChips, type SpectatorHand } from '@poker/shared';
import { CardView } from './CardView.js';
import { Sheet } from './ui/Sheet.js';
import { copyInvite } from '../utils/invite.js';

export function SpectatorControls({ socket }: { socket: Socket }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function manage(action: 'open' | 'revoke') {
    setBusy(true);
    try {
      const reply: { error?: string; code?: string; token?: string; revoked?: boolean } =
        await socket.timeout(4000).emitWithAck('spectate:manage', action);
      if (reply.error) setMessage(reply.error);
      else if (reply.revoked) setMessage('Spectator access revoked.');
      else if (reply.code && reply.token) {
        const url = new URL(`/tables?watch=${reply.code}.${reply.token}`, location.origin).href;
        setMessage(await copyInvite(url) ? 'Spectator link copied.' : url);
      }
    } catch {
      setMessage('Spectator access could not be updated. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button className="club-button" disabled={busy} onClick={() => void manage('open')}>Copy spectator link</button>
    <button className="club-button" disabled={busy} onClick={() => void manage('revoke')}>Revoke spectator access</button>
    {message && <p role="status">{message}</p>}
  </>;
}

export function SpectatorSheet({ socket, invitation, onClose }: {
  socket: Socket; invitation: { code: string; token: string }; onClose: () => void;
}) {
  const [table, setTable] = useState<{ title: string; hand?: SpectatorHand }>();
  const [error, setError] = useState('');
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const reply: { error?: string; title: string; hand?: SpectatorHand } =
          await socket.timeout(4000).emitWithAck('spectate:read', invitation);
        if (stopped) return;
        setError(reply.error ?? '');
        setTable(reply.error ? undefined : reply);
      } catch {
        if (stopped) return;
        setError('Spectator view disconnected. Retrying…');
      }
      if (!stopped) timer = setTimeout(refresh, 3000);
    }
    void refresh();
    return () => { stopped = true; clearTimeout(timer); };
  }, [socket, invitation.code, invitation.token]);
  return <Sheet title={table?.title ?? 'Watch table'} onClose={onClose}>
    {error ? <p role="status">{error}</p> : <>
      <p>Read-only view. Cards and results appear after each hand ends.</p>
      {table?.hand ? <section className="club-form" aria-label={`Hand ${table.hand.number} results`}>
        <h2>Hand {table.hand.number}</h2>
        <div className="felt-hand" aria-label="Final community cards">
          {table.hand.board.map(card => <CardView key={`${card.rank}${card.suit}`} card={card} size="xs"/>)}
        </div>
        <ul>{table.hand.payouts.map((payout, index) => <li key={index}>{payout.name} won {formatChips(payout.amount)}</li>)}</ul>
      </section> : <p>{table ? 'Waiting for the hand to finish.' : 'Connecting to the table…'}</p>}
    </>}
  </Sheet>;
}
