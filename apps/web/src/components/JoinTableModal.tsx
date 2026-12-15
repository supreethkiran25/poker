import { useState, type FormEvent } from 'react';
import { Clipboard, LogIn } from 'lucide-react';
import { Sheet } from './ui/Sheet.js';
import { parseRoomCode } from '../utils/invite.js';
import { useAccountWallet } from '../utils/accountWallet.js';

interface JoinTableModalProps {
  initialCode?: string;
  playerName: string;
  connected: boolean;
  onClose: () => void;
  onJoin: (code: string, name: string, buyIn?: number) => void;
  error?: string | null;
}

export function JoinTableModal({ initialCode = '', playerName, connected, onClose, onJoin, error }: JoinTableModalProps) {
  const { coins } = useAccountWallet();
  const [entry, setEntry] = useState(initialCode);
  const [stack, setStack] = useState('');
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
    const code = parseRoomCode(entry);
    if (!code) return setMessage('Enter a five-digit room code or a PokerCircle invite link.');
    setMessage('');
    onJoin(code, playerName, stack === '' ? undefined : Number(stack));
  }

  return <Sheet title="Join a private table" onClose={onClose}>
    <form className="club-form" onSubmit={join}>
      <label htmlFor="room-invite">Room code or invite link</label>
      <div className="club-inline">
        <input id="room-invite" value={entry} autoComplete="off" onChange={e => { setEntry(e.target.value); setMessage(''); }} placeholder="Enter code or link" required />
        <button type="button" className="club-icon" onClick={paste} aria-label="Paste invite"><Clipboard size={20}/></button>
      </div>
      <label htmlFor="join-stack">Starting stack</label>
      <input id="join-stack" type="number" min={0} max={coins} step={1} value={stack} onChange={e => setStack(e.target.value)} placeholder="Use the table default" />
      {(message || error) && <p role="alert" className="club-error">{message || error}</p>}
      <button className="club-button club-primary" disabled={!connected}><LogIn size={18}/> Join table</button>
    </form>
  </Sheet>;
}
