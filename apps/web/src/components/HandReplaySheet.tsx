import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { formatChips, type HandReplayData } from '@poker/shared';
import { CardView } from './CardView.js';
import { Sheet } from './ui/Sheet.js';

const streets: Partial<Record<HandReplayData['steps'][number]['phase'], string>> = {
  PREFLOP: 'Pre-flop', FLOP: 'Flop', TURN: 'Turn', RIVER: 'River',
};

export function HandReplaySheet({ socket, handId, onClose }: {
  socket: Socket; handId: string; onClose: () => void;
}) {
  const [hand, setHand] = useState<HandReplayData>();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const end = hand?.steps.length ?? 0;

  useEffect(() => {
    let current = true;
    socket.timeout(4000).emitWithAck('activity:replay', handId).then(result => {
      if (!current) return;
      if ('error' in result) setError(result.error);
      else setHand(result);
    }, () => { if (current) setError('Could not load this replay. Check your connection and try again.'); });
    return () => { current = false; };
  }, [socket, handId]);

  useEffect(() => {
    if (!playing || step >= end) return;
    const timer = window.setTimeout(() => setStep(step + 1), 950);
    return () => window.clearTimeout(timer);
  }, [playing, step, end]);

  const frame = hand?.steps[step];
  function goTo(position: number) {
    setPlaying(false);
    setStep(position);
  }

  return <Sheet title={hand ? `Hand ${hand.number} replay` : 'Hand replay'} onClose={onClose}>
    {error && <p role="alert">{error}</p>}
    {!hand && !error && <p role="status">Loading hand…</p>}
    {hand && <div className="club-form">
      <p>Step {step + 1} of {end + 1}</p>
      <section aria-label="Replay step" className="club-form">
        <h2>{frame ? streets[frame.phase] ?? frame.phase : 'Settlement'}</h2>
        {frame && <p>{frame.action ? `${frame.action.name} · ${frame.action.type}${frame.action.amount ? ` ${formatChips(frame.action.amount)}` : ''}` : 'Betting street begins'}</p>}
        <div className="felt-hand" aria-label="Community cards">
          {(frame?.board ?? hand.steps.at(-1)?.board ?? []).map(card => <CardView card={card} key={card.id} size="xs"/>)}
        </div>
        {frame ? <strong>{formatChips(frame.pot)} pot</strong> : <>
          <ul>{hand.payouts.map((payout, index) => <li key={index}>{payout.name} won {formatChips(payout.amount)}</li>)}</ul>
          {hand.showdown.map((player, index) => <div className="club-form" key={index}>
            <p>{player.name} · {player.handRank}</p>
            <div className="felt-hand">{player.cards.map(card => <CardView card={card} key={card.id} size="xs"/>)}</div>
          </div>)}
        </>}
      </section>
      <div className="club-profile-links">
        <button className="club-button" disabled={step === 0} onClick={() => goTo(step - 1)}>Previous step</button>
        <button className="club-button" onClick={() => {
          if (step === end) { setStep(0); setPlaying(true); }
          else setPlaying(!playing);
        }}>{playing && step < end ? 'Pause' : 'Play'}</button>
        <button className="club-button" disabled={step === end} onClick={() => goTo(step + 1)}>Next step</button>
      </div>
    </div>}
  </Sheet>;
}
