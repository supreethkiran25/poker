import { useEffect, useState } from 'react';

export function TurnCountdown({ endsAt, playerName }: { endsAt: number; playerName: string }) {
  const remaining = () => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds(remaining()), 250);
    return () => window.clearInterval(timer);
  }, [endsAt]);
  return <span className="felt-turn-clock" role="timer" aria-label={`Turn time remaining for ${playerName}`}>{seconds}s left</span>;
}

