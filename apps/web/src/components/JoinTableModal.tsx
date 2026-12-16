import { useMobileDraft, joinDraftKeys } from '../hooks/useMobileDraft.js';
import { useState, type FormEvent } from 'react';
import { Clipboard, LogIn } from 'lucide-react';
import { Sheet } from './ui/Sheet.js';
import { parseRoomCode } from '../utils/invite.js';
import { useAccountWallet } from '../utils/accountWallet.js';

interface JoinTableModalProps {
  initialCode?: string;
  playerName: string;
  connected: boolean;
  pending?: boolean;
  onClose: () => void;
  onJoin: (code: string, name: string, buyIn?: number) => void;
  error?: string | null;
}

export function JoinTableModal({ initialCode = '', playerName, connected, pending, onClose, onJoin, error }: JoinTableModalProps) {
  const { coins } = useAccountWallet();
  const [draft, setDraft] = useMobileDraft(joinDraftKeys[0], () => '');
  const [inviteEntry, setInviteEntry] = useState(initialCode);
  const entry = initialCode ? inviteEntry : draft;
  const setEntry = initialCode ? setInviteEntry : setDraft;
  const [stack, setStack] = useMobileDraft(joinDraftKeys[1], () => '');
  const [message, setMessage] = useState('');

  async function paste() {
    try {
      setEntry(await navigator.clipboard.readText());
      setMessage('');
    } catch {
      setMessage('Paste the invite into the room code field.');
    }
  }

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !connected) return;
    const code = parseRoomCode(entry);
    if (!code) return setMessage('Enter a five-digit room code or a PokerCircle invite link.');
    setMessage('');
    onJoin(code, playerName, stack === '' ? undefined : Number(stack));
  }

  return <Sheet title="Join a private table" onClose={onClose}>
    <form className="club-form" onSubmit={join}>
      <label htmlFor="room-invite">Room code or invite link</label>
      <div className="club-inline">
        <input id="room-invite" value={entry} autoComplete="off" inputMode="numeric" aria-invalid={Boolean(message || error)} onChange={e => { setEntry(e.target.value); setMessage(''); }} placeholder="Enter code or link" required />
        <button type="button" className="club-icon" onClick={paste} aria-label="Paste invite"><Clipboard size={20}/></button>
      </div>
      <label htmlFor="join-stack">Starting stack</label>
      <input id="join-stack" type="number" min={0} max={coins} step={1} value={stack} onChange={e => setStack(e.target.value)} placeholder="Use the table default" />
      {(message || error) && <p role="alert" className="club-error">{message || error}</p>}
      <button className="club-button club-primary" disabled={!connected || pending}><LogIn size={18}/> {pending ? 'Joining…' : 'Join table'}</button>
    </form>
  </Sheet>;
}
