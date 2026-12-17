import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { Sheet } from './ui/Sheet.js';
import { copyInvite } from '../utils/invite.js';

type Guest = { code: string; name: string };
type Relationship = Guest & { online?: boolean; status: 'friend' | 'incoming' | 'outgoing' };
type Snapshot = { invitations: { id: string; name: string }[]; code: string; relationships: Relationship[]; blocked: Guest[] };
type Reply = Snapshot | { error: string };

export function FriendsSheet({ socket, initialCode, onClose, tableOpen = false, onJoin }: {
  socket: Socket; initialCode: string; onClose: () => void; tableOpen?: boolean; onJoin?: (code: string) => void;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [code, setCode] = useState(initialCode);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(true);

  function apply(reply: Reply) {
    if ('error' in reply) setMessage(reply.error);
    else setSnapshot(reply);
  }

  useEffect(() => {
    let current = true;
    function refresh() {
      socket.timeout(4000).emit('friends:list', (error: Error | null, reply: Reply) => {
        if (!current) return;
        setBusy(false);
        if (error) setMessage('Friends could not be loaded. Reopen this panel to retry.');
        else apply(reply);
      });
    }
    refresh();
    socket.on('connect', refresh);
    socket.on('friends:invitation', refresh);
    return () => { current = false; socket.off('connect', refresh); socket.off('friends:invitation', refresh); };
  }, [socket]);

  async function change(action: string, target: string) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const reply: Reply = await socket.timeout(4000).emitWithAck('friends:change', { action, code: target });
      apply(reply);
      if (action === 'request' && !('error' in reply)) setCode('');
    } catch {
      setMessage('Friends could not be updated. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }

  async function inviteRequest(event: 'friends:invite' | 'friends:invitation-response', payload: unknown) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const reply: Reply | { ok: true } | { roomCode: string } = await socket.timeout(4000).emitWithAck(event, payload);
      if ('ok' in reply) setMessage('Invitation sent.');
      else if ('roomCode' in reply) onJoin?.(reply.roomCode);
      else apply(reply);
    } catch {
      setMessage('The invitation could not be updated. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }

  const link = snapshot ? new URL(`/profile?friend=${snapshot.code}`, location.origin).href : '';
  return <Sheet title="Friends" onClose={onClose}>
    <div className="club-form">
      {snapshot && <>
        <div><strong>Your friend code</strong><p>{snapshot.code}</p></div>
        <button className="club-button" onClick={async () => setMessage(await copyInvite(snapshot.code) ? 'Friend code copied.' : snapshot.code)}>Copy friend code</button>
        {typeof navigator.share === 'function' && <button className="club-button" onClick={async () => {
          try { await navigator.share({ title: 'PokerCircle friend link', url: link }); }
          catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage(link);
          }
        }}>Share friend link</button>}
        <button className="club-button" onClick={async () => setMessage(await copyInvite(link) ? 'Friend link copied.' : link)}>Copy friend link</button>
      </>}
      <form className="club-form" onSubmit={event => { event.preventDefault(); void change('request', code); }}>
        <label htmlFor="friend-code">Friend code</label>
        <input id="friend-code" value={code} onChange={event => setCode(event.target.value)} maxLength={12}
          autoCapitalize="characters" autoComplete="off" required />
        <button className="club-button club-primary" disabled={busy}>Send friend request</button>
      </form>
      {message && <p role="status">{message}</p>}
      {snapshot?.invitations.map(invitation => <section className="club-profile" key={invitation.id}>
        <strong>{invitation.name} invited you to a table</strong>
        {onJoin && <button className="club-button" disabled={busy} onClick={() => void inviteRequest('friends:invitation-response', { id: invitation.id, action: 'join' })}>Join invited table</button>}
        <button className="club-button" disabled={busy} onClick={() => void inviteRequest('friends:invitation-response', { id: invitation.id, action: 'dismiss' })}>Dismiss invitation</button>
      </section>)}
      {snapshot?.relationships.map(friend => <section className="club-profile" key={friend.code}>
        <strong>{friend.name}</strong>
        <p>{friend.status === 'incoming' ? 'Friend request' : friend.status === 'outgoing' ? 'Request sent' : friend.online ? 'Friend · Online' : 'Friend'}</p>
        {friend.status === 'incoming' ? <>
          <button className="club-button" disabled={busy} onClick={() => void change('accept', friend.code)}>Accept</button>
          <button className="club-button" disabled={busy} onClick={() => void change('decline', friend.code)}>Decline</button>
        </> : <button className="club-button" disabled={busy} onClick={() => void change('remove', friend.code)}>
          {friend.status === 'friend' ? 'Remove friend' : 'Cancel request'}
        </button>}
        {friend.status === 'friend' && tableOpen && <button className="club-button" disabled={busy}
          onClick={() => void inviteRequest('friends:invite', friend.code)}>Invite to table</button>}
        <button className="club-button" disabled={busy} onClick={() => void change('block', friend.code)}>Block</button>
      </section>)}
      {snapshot?.blocked.map(guest => <section className="club-profile" key={guest.code}>
        <strong>{guest.name}</strong><p>Blocked</p>
        <button className="club-button" disabled={busy} onClick={() => void change('unblock', guest.code)}>Unblock</button>
      </section>)}
    </div>
  </Sheet>;
}
