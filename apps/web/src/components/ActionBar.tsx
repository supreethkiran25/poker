import { useState } from 'react';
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
  return <section className="bet-controls" aria-label="Betting actions" aria-busy={blocked}>
    {raise && <div className="bet-sizing">
      <label htmlFor="bet-amount">{raise.type === 'raise' ? 'Raise to' : 'Bet amount'}</label>
      <input type="number" id="bet-amount" value={input} min={minimum} max={maximum} step={1} onChange={event => setInput(event.target.value)} disabled={blocked}/>
      <div className="bet-presets">
        <button className="club-button" onClick={() => pickAmount(minimum)} disabled={blocked}>Min</button>
        <button className="club-button" onClick={() => pickAmount(currentBet + Math.round(pot / 3))} disabled={blocked}>⅓ pot</button>
        <button className="club-button" onClick={() => pickAmount(currentBet + Math.round(pot / 2))} disabled={blocked}>½ pot</button>
        <button className="club-button" onClick={() => pickAmount(currentBet + Math.round(3 * pot / 4))} disabled={blocked}>¾ pot</button>
        <button className="club-button" onClick={() => pickAmount(currentBet + pot)} disabled={blocked}>Pot</button>
      </div>
    </div>}
    {confirmAllIn ? <div className="bet-row">
      <button className="club-button" onClick={() => setConfirmAllIn(false)} disabled={blocked}>Cancel</button>
      <button className="club-button club-primary" onClick={() => onAction('all-in')} disabled={blocked}>Confirm all-in{allIn?.minAmount ? ` ${formatChips(allIn.minAmount)}` : ''}</button>
    </div> : <div className="bet-row">
      <button className="club-button" disabled={blocked || !legalActions.some(action => action.type === 'fold')} onClick={() => onAction('fold')}>Fold</button>
      {check && <button className="club-button" disabled={blocked} onClick={() => onAction('check')}>Check</button>}
      {call && <button className="club-button" disabled={blocked} onClick={() => onAction('call')}>Call {formatChips(call.minAmount ?? 0)}</button>}
      {raise && <button className="club-button club-primary" disabled={blocked || !valid} onClick={() => onAction(raise.type, amount)}>{raise.type === 'raise' ? 'Raise to' : 'Bet'} {valid && formatChips(amount)}</button>}
      {allIn && <button className="club-button" disabled={blocked} onClick={() => setConfirmAllIn(true)}>All-in</button>}
    </div>}
  </section>;
}
