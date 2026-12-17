import { useState } from 'react';
import { formatChips, type PlayerLedgerEntry, type RoomLedgerSummary } from '@poker/shared';
import { Sheet } from './ui/Sheet.js';

interface Props {
  mode?: 'IN_GAME' | 'LEAVING';
  roomCode: string;
  myPlayerId: string;
  ledger?: PlayerLedgerEntry[];
  ledgerSummary?: RoomLedgerSummary;
  practice?: boolean;
  onClose: () => void;
  pending?: boolean;
  onConfirmLeave: () => void;
}

const signed = (amount: number) => (amount > 0 ? '+' : '') + formatChips(amount);

export function GameSummaryModal({ mode, roomCode, myPlayerId, ledger, ledgerSummary, practice, pending, onClose, onConfirmLeave }: Props) {
  const [copyState, setCopyState] = useState('');
  const leaving = mode === 'LEAVING';
  const mine = ledger?.find(row => row.playerId === myPlayerId);

  async function copy() {
    const lines = (ledger ?? []).map(row => `${row.playerName}: ${formatChips(row.currentChips)} stack, ${signed(row.netProfitLoss)} net`);
    try {
      await navigator.clipboard.writeText([`PokerCircle table ${roomCode}`, ...lines].join('\n'));
      setCopyState('Summary copied.');
    } catch {
      setCopyState('Could not copy the summary.');
    }
  }

  return <Sheet dismissible={!leaving} title={leaving ? 'Leave table?' : 'Table summary'} onClose={onClose}>
    {leaving && <p>{practice ? 'Practice chips are separate from your wallet.' : ledgerSummary?.currentPot ? 'Leaving folds your hand. Your remaining chips return when the hand settles.' : 'Your remaining chips return to your wallet.'}</p>}
    {mine && <dl className="club-summary-values">
      <div><dt>Your stack</dt><dd>{formatChips(mine.currentChips)}</dd></div>
      <div><dt>Net change</dt><dd>{signed(mine.netProfitLoss)}</dd></div>
      <div><dt>Hands won</dt><dd>{mine.handsWon} of {mine.handsPlayed}</dd></div>
    </dl>}
    {!leaving && <section className="club-sheet-section">
      <div className="club-section-head"><h3>Player results</h3>{Boolean(ledger?.length) && <button className="club-button" onClick={copy}>Copy summary</button>}</div>
      {copyState && <p role="status">{copyState}</p>}
      <ul className="club-roster">{ledger?.map(row => <li key={row.playerId}>
        <div><strong>{row.playerName}{row.playerId === myPlayerId ? ' (you)' : ''}</strong><small>{row.status === 'LEFT' ? 'Left table' : row.isBot ? 'Bot' : `${row.handsPlayed} hands`}</small></div>
        <div className="club-roster-amount"><strong>{formatChips(row.currentChips)}</strong><small>{signed(row.netProfitLoss)} net</small></div>
      </li>)}</ul>
      {ledgerSummary && <p>{ledgerSummary.totalHands} hands played · {formatChips(ledgerSummary.biggestPot)} largest pot</p>}
    </section>}
    {leaving && <div className="club-dialog-actions">
      <button className="club-button" onClick={onClose}>Stay at table</button>
      <button className="club-button club-danger" disabled={pending} onClick={onConfirmLeave}>{pending ? 'Leaving…' : 'Confirm and leave table'}</button>
    </div>}
  </Sheet>;
}
