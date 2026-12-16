import { useState } from 'react';
import { formatChips, VIRTUAL_CURRENCY_DISCLAIMER } from '@poker/shared';
import { soundManager } from '../audio/sound-manager.js';
import { useAccountWallet } from '../utils/accountWallet.js';
import { Sheet } from './ui/Sheet.js';

const minimum = 100;

function chipStops(maximum: number) {
  const stops = [minimum];
  for (let step = 100; step < maximum; step *= 10) {
    for (let amount = step; amount < Math.min(step * 10, maximum); amount += step) {
      if (amount > minimum) stops.push(amount);
    }
  }
  if (maximum > minimum) stops.push(maximum);
  return stops;
}

export function RebuyModal({ practice = false, onRebuy, onClose }: {
  practice?: boolean;
  onRebuy: (amount: number) => void;
  onClose: () => void;
}) {
  const { coins, reload100kCoins } = useAccountWallet();
  const [entry, setEntry] = useState('1000');
  const amount = Number(entry);
  const maximum = practice ? 50000000 : Math.min(coins, 50000000);
  const stops = chipStops(maximum);
  const position = stops.reduce((best, value, index) =>
    Math.abs(value - amount) < Math.abs(stops[best] - amount) ? index : best, 0);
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
      {stops.length > 1 && <div className="chip-range">
        <input type="range" className="bet-slider" aria-label="Chip amount slider"
          min={0} max={stops.length - 1} value={position} aria-valuetext={formatChips(stops[position])}
          onChange={e => setEntry(String(stops[Number(e.target.value)]))}/>
        <div aria-hidden="true"><span>{formatChips(minimum)}</span><span>{formatChips(maximum)}</span></div>
      </div>}
      <button className="club-button club-primary" disabled={!valid}>Add {valid ? formatChips(amount) : 'chips'}</button>
      <p>{VIRTUAL_CURRENCY_DISCLAIMER}</p>
    </form>
  </Sheet>;
}
