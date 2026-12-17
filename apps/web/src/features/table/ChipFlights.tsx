import { useEffect, useRef } from 'react';
import { subscribeToChips, type ChipCue } from './chipPresentation.js';

type Flight = ChipCue & { start: number; duration: number };
type Point = { x: number; y: number };

function drawStack(ctx: CanvasRenderingContext2D, x: number, y: number, amount: number, radius: number) {
  const count = Math.min(5, 1 + Math.floor(Math.log10(amount)));
  const color = amount >= 1000 ? '#773f93' : amount >= 100 ? '#226f63' : '#a74439';
  for (let i = 0; i < count; i++) {
    const top = y - i * radius * 0.29;
    ctx.fillStyle = '#231b17';
    ctx.beginPath();
    ctx.ellipse(x, top + radius * 0.27, radius, radius * 0.49, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#eed4a5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, top, radius, radius * 0.49, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.ellipse(x, top, radius * 0.72, radius * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function ChipFlights({ room }: { room: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const stage = canvas?.parentElement;
    const context = canvas?.getContext('2d');
    if (!canvas || !stage || !context) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let flights: Flight[] = [];
    let frame = 0;
    let hand: number | undefined;
    let batchEnd = 0;

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      flights = [];
      batchEnd = 0;
      context?.clearRect(0, 0, canvas!.width, canvas!.height);
    }

    function draw(now: number) {
      frame = 0;
      const area = stage!.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(area.width * scale);
      const height = Math.round(area.height * scale);
      if (canvas!.width !== width) canvas!.width = width;
      if (canvas!.height !== height) canvas!.height = height;
      const ctx = context!;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, area.width, area.height);
      flights = flights.filter(flight => now < flight.start + flight.duration);
      const potRect = stage!.querySelector('[data-chip-pot]')?.getBoundingClientRect();
      if (potRect) {
        const pot = {
          x: potRect.left - area.left + potRect.width / 2,
          y: potRect.top - area.top + potRect.height / 2,
        };
        const seats = Array.from(stage!.querySelectorAll<HTMLElement>('[data-chip-seat]'));
        for (const flight of flights) {
          if (now < flight.start) continue;
          const anchor = seats.find(seat => seat.dataset.chipSeat === flight.playerId)?.getBoundingClientRect();
          if (!anchor) continue;
          const seat = { x: anchor.left - area.left + anchor.width / 2, y: anchor.top - area.top + anchor.height / 2 };
          const bet: Point = { x: seat.x * 0.73 + pot.x * 0.27, y: seat.y * 0.73 + pot.y * 0.27 };
          const from = flight.kind === 'award' ? pot : flight.kind === 'collect' ? bet : seat;
          const to = flight.kind === 'award' ? seat : flight.kind === 'collect' ? pot : bet;
          const progress = (now - flight.start) / flight.duration;
          const eased = progress * progress * (3 - 2 * progress);
          drawStack(ctx, from.x + (to.x - from.x) * eased,
            from.y + (to.y - from.y) * eased - Math.sin(progress * Math.PI) * 20,
            flight.amount, area.width < 500 ? 7 : 10);
        }
      }
      if (flights.length) frame = requestAnimationFrame(draw);
    }

    const unsubscribe = subscribeToChips(room, (cues, nextHand) => {
      if (nextHand !== hand) reset();
      hand = nextHand;
      if (motion.matches || document.hidden) return;
      const now = performance.now();
      let start = Math.max(now, batchEnd);
      for (const kind of ['wager', 'collect', 'award'] as const) {
        const group = cues.filter(cue => cue.kind === kind);
        if (!group.length) continue;
        const duration = kind === 'award' ? 360 : 240;
        flights.push(...group.map(cue => ({ ...cue, start, duration })));
        start += duration;
      }
      batchEnd = start;
      if (flights.length && !frame) frame = requestAnimationFrame(draw);
    });
    document.addEventListener('visibilitychange', reset);
    motion.addEventListener('change', reset);
    return () => {
      unsubscribe();
      reset();
      document.removeEventListener('visibilitychange', reset);
      motion.removeEventListener('change', reset);
    };
  }, [room]);
  return <canvas ref={ref} className="v2-chip-flights" aria-hidden="true" />;
}
