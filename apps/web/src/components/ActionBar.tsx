import { useEffect, useState } from 'react';
import { Sheet } from './ui/Sheet.js';
import { TurnCountdown } from '../features/table/TurnCountdown.js';
import { Coins } from 'lucide-react';
import { formatChips, type ActionType, type LegalAction } from '@poker/shared';

interface ActionBarProps {
  legalActions: LegalAction[];
  pot: number;
  currentBet: number;
  smallBlind: number;
  blocked: boolean;
  mobile?: boolean;
  contextual?: boolean;
  endsAt?: number | null;
  onAction: (type: ActionType, amount?: number) => void;
}

export function ActionBar({ legalActions, pot, currentBet, smallBlind, blocked, mobile, contextual, endsAt, onAction }: ActionBarProps) {
  const useSizingSheet = mobile || contextual;
  const raise = legalActions.find(action => action.type === 'raise' || action.type === 'bet');
  const minimum = raise?.minAmount ?? 0;
  const maximum = raise?.maxAmount ?? minimum;
  const [input, setInput] = useState(String(minimum));
  const [expanded, setExpanded] = useState(false);
  const [confirmAllIn, setConfirmAllIn] = useState(false);
  useEffect(() => {
    if (blocked) {
      setExpanded(false);
      setConfirmAllIn(false);
    }
  }, [blocked]);
  const amount = Number(input);
  const valid = input !== '' && Number.isInteger(amount) && amount >= minimum && amount <= maximum;
  // The final stop is the stack cap, even when it falls between blind increments.
  const lastFullStep = Math.floor((maximum - minimum) / smallBlind);
  const lastStep = Math.ceil((maximum - minimum) / smallBlind);
  const nearestFullStep = Math.min(lastFullStep, Math.round((amount - minimum) / smallBlind));
  const sliderPosition = !valid ? 0 : maximum - amount <= Math.abs(minimum + nearestFullStep * smallBlind - amount)
    ? lastStep : nearestFullStep;
  const sliderAmount = Math.min(maximum, minimum + sliderPosition * smallBlind);
  if (!legalActions.length) return null;
  const fold = legalActions.some(action => action.type === 'fold');
  const check = legalActions.find(action => action.type === 'check');
  const call = legalActions.find(action => action.type === 'call');
  const allIn = legalActions.find(action => action.type === 'all-in');

  const pickAmount = (value: number) => setInput(String(Math.max(minimum, Math.min(maximum, value))));
  if (!raise && !check && !call && !allIn && !fold) return null;

  const sizing = raise && !confirmAllIn && <div className="bet-size-area">
      <div className="bet-sizing">
        <div className="bet-amount-field">
          <label htmlFor="bet-amount">{raise.type === 'raise' ? 'Raise to' : 'Bet amount'}</label>
          <div className="club-chip-input"><Coins size={16} aria-hidden="true"/>
            <input type="number" id="bet-amount" inputMode="numeric" value={input} min={minimum} max={maximum} step={1} onChange={event => setInput(event.target.value)} disabled={blocked}/>
          </div>
        </div>
        <button className="club-button club-primary bet-submit" disabled={blocked || !valid} onClick={() => { onAction(raise.type, amount); setExpanded(false); }}>{raise.type === 'raise' ? 'Raise to' : 'Bet'} {valid && formatChips(amount)}</button>
      </div>
      <div className="bet-size-options">
      {minimum < maximum && <input
        className="bet-slider"
        type="range"
        aria-label={raise.type === 'raise' ? 'Raise amount slider' : 'Bet amount slider'}
        aria-valuetext={formatChips(sliderAmount)}
        min={0}
        max={lastStep}
        step={1}
        value={sliderPosition}
        onChange={event => pickAmount(minimum + Number(event.target.value) * smallBlind)}
        disabled={blocked}
      />}
      <div className="bet-presets" aria-label="Bet size shortcuts">
        {[['Min', 0], ['⅓ pot', 1/3], ['½ pot', 1/2], ['¾ pot', 3/4], ['Pot', 1]].map(([label, fraction]) =>
          <button key={label} className="club-button" onClick={() => pickAmount(fraction ? currentBet + Math.round(pot * Number(fraction)) : minimum)} disabled={blocked}>{label}</button>
        )}
      </div>
      </div>
    </div>;

  return <section className="bet-controls" aria-label="Betting actions" aria-busy={blocked}>
    {!useSizingSheet && sizing}
    {useSizingSheet && expanded && raise && !blocked && <Sheet title={raise.type === 'raise' ? 'Choose raise amount' : 'Choose bet amount'}
      onClose={() => setExpanded(false)}>
      <p>Allowed range {formatChips(minimum)} to {formatChips(maximum)}</p>
      {endsAt && <TurnCountdown endsAt={endsAt} playerName="You"/>}
      {sizing}
    </Sheet>}
    {confirmAllIn ? <div className="bet-row">
      <button className="club-button" onClick={() => setConfirmAllIn(false)} disabled={blocked}>Cancel</button>
      <button className="club-button club-primary" onClick={() => onAction('all-in')} disabled={blocked}>Confirm all-in{allIn?.minAmount ? ` ${formatChips(allIn.minAmount)}` : ''}</button>
    </div> : <div className="bet-row bet-quick-actions">
      {fold && <button className="club-button bet-fold" disabled={blocked} onClick={() => onAction('fold')}>Fold</button>}
      {!mobile && allIn && <button className="club-button bet-all-in" disabled={blocked} onClick={() => setConfirmAllIn(true)}>All-in</button>}
      {check && <button className="club-button bet-match" disabled={blocked} onClick={() => onAction('check')}>Check</button>}
      {call && <button className="club-button bet-match" disabled={blocked} onClick={() => onAction('call')}>Call {formatChips(call.minAmount ?? 0)}</button>}
      {useSizingSheet && raise && <button className="club-button club-primary bet-open" disabled={blocked} onClick={() => setExpanded(true)}>{raise.type === 'raise' ? 'Raise' : 'Bet'}</button>}
      {mobile && allIn && <button className="club-button bet-all-in" disabled={blocked} onClick={() => setConfirmAllIn(true)}>All-in</button>}
    </div>}
  </section>;
}
