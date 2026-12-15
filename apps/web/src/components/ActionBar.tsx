import { useState } from 'react';
import { Coins } from 'lucide-react';
import { formatChips, type ActionType, type LegalAction } from '@poker/shared';

interface ActionBarProps {
  legalActions: LegalAction[];
  pot: number;
  currentBet: number;
  blocked: boolean;
  onAction: (type: ActionType, amount?: number) => void;
}

export function ActionBar({ legalActions, pot, currentBet, blocked, onAction }: ActionBarProps) {
  const raise = legalActions.find(action => action.type === 'raise' || action.type === 'bet');
  const minimum = raise?.minAmount ?? 0;
  const maximum = raise?.maxAmount ?? minimum;
  const [input, setInput] = useState(String(minimum));
  const [confirmAllIn, setConfirmAllIn] = useState(false);
  const amount = Number(input);
  const valid = input !== '' && Number.isInteger(amount) && amount >= minimum && amount <= maximum;
  if (!legalActions.length) return null;
  const check = legalActions.find(action => action.type === 'check');
  const call = legalActions.find(action => action.type === 'call');
  const allIn = legalActions.find(action => action.type === 'all-in');

  const pickAmount = (value: number) => setInput(String(Math.max(minimum, Math.min(maximum, value))));
  if (!raise && !check && !call && !allIn) return null;

  return <section className="bet-controls" aria-label="Betting actions" aria-busy={blocked}>
    {raise && !confirmAllIn && <div className="bet-size-area">
      <div className="bet-sizing">
        <div className="bet-amount-field">
          <label htmlFor="bet-amount">{raise.type === 'raise' ? 'Raise to' : 'Bet amount'}</label>
          <div className="club-chip-input"><Coins size={16} aria-hidden="true"/>
            <input type="number" id="bet-amount" inputMode="numeric" value={input} min={minimum} max={maximum} step={1} onChange={event => setInput(event.target.value)} disabled={blocked}/>
          </div>
        </div>
        <button className="club-button club-primary bet-submit" disabled={blocked || !valid} onClick={() => onAction(raise.type, amount)}>{raise.type === 'raise' ? 'Raise to' : 'Bet'} {valid && formatChips(amount)}</button>
      </div>
      {minimum < maximum && <input
        className="bet-slider"
        type="range"
        aria-label={raise.type === 'raise' ? 'Raise amount slider' : 'Bet amount slider'}
        aria-valuetext={formatChips(valid ? amount : minimum)}
        min={minimum}
        max={maximum}
        step={1}
        value={valid ? amount : minimum}
        onChange={event => pickAmount(Number(event.target.value))}
        disabled={blocked}
      />}
      <div className="bet-presets" aria-label="Bet size shortcuts">
        {[['Min', 0], ['⅓ pot', 1/3], ['½ pot', 1/2], ['¾ pot', 3/4], ['Pot', 1]].map(([label, fraction]) =>
          <button key={label} className="club-button" onClick={() => pickAmount(fraction ? currentBet + Math.round(pot * Number(fraction)) : minimum)} disabled={blocked}>{label}</button>
        )}
      </div>
    </div>}
    {confirmAllIn ? <div className="bet-row">
      <button className="club-button" onClick={() => setConfirmAllIn(false)} disabled={blocked}>Cancel</button>
      <button className="club-button club-primary" onClick={() => onAction('all-in')} disabled={blocked}>Confirm all-in{allIn?.minAmount ? ` ${formatChips(allIn.minAmount)}` : ''}</button>
    </div> : <div className="bet-row">
      {check && <button className="club-button" disabled={blocked} onClick={() => onAction('check')}>Check</button>}
      {call && <button className="club-button" disabled={blocked} onClick={() => onAction('call')}>Call {formatChips(call.minAmount ?? 0)}</button>}
      {allIn && <button className="club-button" disabled={blocked} onClick={() => setConfirmAllIn(true)}>All-in</button>}
    </div>}
  </section>;
}
