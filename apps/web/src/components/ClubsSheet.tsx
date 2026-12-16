import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { Sheet } from './ui/Sheet.js';
import { copyInvite } from '../utils/invite.js';

type ClubSummary = { id: string; name: string; owner: boolean };
type Club = ClubSummary & {
  invitation?: string;
  members: { id: string; name: string; owner: boolean; you: boolean }[];
  tables: { id: string; code: string }[];
  history: { id: string; hands: number; playedAt: number }[];
};
type Reply = { error: string } | { club: Club } | { clubs: ClubSummary[] };

export function ClubsSheet({ socket, initialInvitation, onClose, onCreateTable, onJoinTable }: {
  socket: Socket; initialInvitation: string; onClose: () => void;
  onCreateTable?: (clubId: string) => void; onJoinTable?: (code: string) => void;
}) {
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [club, setClub] = useState<Club>();
  const [name, setName] = useState('');
  const [invitation, setInvitation] = useState(initialInvitation);
  const [message, setMessage] = useState('');
  const [confirmTransfer, setConfirmTransfer] = useState<string>();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);

  async function command(action: string, values: Record<string, string> = {}) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    setConfirmTransfer(undefined);
    try {
      const reply: Reply = await socket.timeout(4000).emitWithAck('clubs:command', { action, ...values });
      if ('error' in reply) setMessage(reply.error);
      else if ('club' in reply) setClub(reply.club);
      else { setClubs(reply.clubs); setClub(undefined); }
    } catch {
      setMessage('Could not update clubs. Check your connection and try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  useEffect(() => { void command('list'); }, [socket]);
  const link = club?.invitation ? new URL(`/tables?club=${club.invitation}`, location.origin).href : '';

  return <Sheet title={club?.name ?? 'Private clubs'} onClose={onClose}>
    <div className="club-form">
      {message && <p role="status">{message}</p>}
      {!club ? <>
        {clubs.map(item => <button className="club-button" key={item.id} disabled={busy} onClick={() => void command('details', { clubId: item.id })}>{item.name}</button>)}
        <form className="club-form" onSubmit={event => { event.preventDefault(); void command('create', { name }); }}>
          <label htmlFor="new-club-name">Club name</label>
          <input id="new-club-name" minLength={2} maxLength={40} value={name} onChange={event => setName(event.target.value)} required />
          <button className="club-button club-primary" disabled={busy}>Create club</button>
        </form>
        <form className="club-form" onSubmit={event => { event.preventDefault(); void command('join', { invitation: invitation.trim() }); }}>
          <label htmlFor="club-invitation">Club invite code</label>
          <input id="club-invitation" maxLength={32} value={invitation} onChange={event => setInvitation(event.target.value)} required />
          <button className="club-button" disabled={busy}>Join club</button>
        </form>
      </> : <>
        <button className="club-button" disabled={busy} onClick={() => void command('list')}>All clubs</button>
        {link && <>
          <button className="club-button" onClick={async () => setMessage(await copyInvite(link) ? 'Club link copied.' : link)}>Copy club link</button>
          <button className="club-button" disabled={busy} onClick={() => void command('rotate', { clubId: club.id })}>Replace club link</button>
        </>}
        <section className="club-profile"><h2>Club tables</h2>
          {onCreateTable && <button className="club-button club-primary" onClick={() => onCreateTable(club.id)}>Create club table</button>}
          {club.tables.map(table => <button className="club-button" key={table.id} disabled={!onJoinTable} onClick={() => onJoinTable?.(table.code)}>Join table {table.code}</button>)}
        </section>
        <section className="club-profile"><h2>Members</h2>
          {club.members.map(member => <div className="club-form" key={member.id}>
            <p>{member.name} · {member.owner ? 'Owner' : 'Member'}{member.you ? ' · You' : ''}</p>
            {club.owner && !member.you && <>
              <button className="club-button" disabled={busy} onClick={() => void command('remove', { clubId: club.id, target: member.id })}>Remove {member.name}</button>
              <button className="club-button" disabled={busy} onClick={() => {
                if (confirmTransfer === member.id) void command('transfer', { clubId: club.id, target: member.id });
                else setConfirmTransfer(member.id);
              }}>{confirmTransfer === member.id ? 'Confirm transfer' : `Transfer ownership to ${member.name}`}</button>
            </>}
          </div>)}
        </section>
        <section className="club-profile"><h2>Completed hands by table</h2>
          {club.history.length ? <ul>{club.history.map(table => <li key={table.id}>
            {new Date(table.playedAt).toLocaleDateString()} · {table.hands} {table.hands === 1 ? 'hand' : 'hands'}
          </li>)}</ul> : <p>No completed hands yet.</p>}
        </section>
        {!club.owner && <button className="club-button" disabled={busy} onClick={() => void command('leave', { clubId: club.id })}>Leave club</button>}
      </>}
    </div>
  </Sheet>;
}
