import { useState } from 'react';
import { formatChips, VIRTUAL_CURRENCY_DISCLAIMER } from '@poker/shared';
import { soundManager } from '../audio/sound-manager.js';
import { useAccountWallet } from '../utils/accountWallet.js';
import { Sheet } from './ui/Sheet.js';

const presets = [1000, 5000, 10000, 25000, 50000, 100000];

export function RebuyModal({ practice = false, onRebuy, onClose }: {
  practice?: boolean;
  onRebuy: (amount: number) => void;
  onClose: () => void;
}) {
  const { coins, reload100kCoins } = useAccountWallet();
  const [entry, setEntry] = useState('1000');
  const amount = Number(entry);
  const maximum = practice ? 50000000 : Math.min(coins, 50000000);
  const valid = Number.isSafeInteger(amount) && amount >= 100 && amount <= maximum;

  return <Sheet title="Add chips" onClose={onClose}>
    <p>{practice ? 'Practice uses a separate stack.' : `${formatChips(coins)} available in your wallet.`}</p>
    {!practice && coins === 0 && <button className="club-button" onClick={reload100kCoins}>Claim free refill</button>}
    <form className="club-form" onSubmit={e => {
      e.preventDefault();
      if (!valid) return;
      soundManager.playCallChips(amount);
      onRebuy(amount);
    }}>
      <label htmlFor="rebuy-amount">Chip amount</label>
      <input id="rebuy-amount" type="number" inputMode="numeric" min={100} max={maximum} step={1} value={entry}
        onChange={e => setEntry(e.target.value)} aria-invalid={!valid} aria-describedby="rebuy-limit" required/>
      <p id="rebuy-limit">{maximum < 100 ? 'You need at least 100 available chips.' : `Enter 100 to ${formatChips(maximum)}.`}</p>
      <div className="club-choice-grid" aria-label="Preset amounts">
        {presets.map(value => <button className="club-button" key={value} type="button" disabled={value > maximum}
          aria-pressed={amount === value} onClick={() => setEntry(String(value))}>{formatChips(value)}</button>)}
      </div>
      <div className="club-inline" aria-label="Increase amount">
        {[500, 1000, 5000, 10000].map(value => <button className="club-button club-increment" key={value} type="button"
          disabled={amount + value > maximum} onClick={() => setEntry(String((amount || 0) + value))}>+{value.toLocaleString('en-IN')}</button>)}
      </div>
      <button className="club-button club-primary" disabled={!valid}>Add {valid ? formatChips(amount) : 'chips'}</button>
      <p>{VIRTUAL_CURRENCY_DISCLAIMER}</p>
    </form>
  </Sheet>;
}
