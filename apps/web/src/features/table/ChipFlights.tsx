import { useEffect, useRef } from 'react';
import { soundManager } from '../../audio/sound-manager.js';
import { chipLayout, chipSpriteSources } from './chipArtwork.js';
import { subscribeToChips, type ChipCue } from './chipPresentation.js';

type Point = { x: number; y: number };
type Flight = ChipCue & {
  start: number;
  duration: number;
  from: Point;
  to: Point;
  artwork: ReturnType<typeof chipLayout>;
  started: boolean;
};

export function ChipFlights({ room, onCollectingChange }: {
  room: string;
  onCollectingChange?: (collecting: boolean) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const stage = canvas?.parentElement;
    const context = canvas?.getContext('2d');
    if (!canvas || !stage || !context) return;
    const sprites = new Map(chipSpriteSources.map(src => {
      const image = new Image();
      image.src = src;
      return [src, image];
    }));
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let flights: Flight[] = [];
    let frame = 0;
    let hand: number | undefined;
    let batchEnd = 0;
    let collecting = false;

    const setCollecting = (value: boolean) => {
      if (value === collecting) return;
      collecting = value;
      onCollectingChange?.(value);
    };

    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      flights = [];
      batchEnd = 0;
      setCollecting(false);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
    };

    const draw = (now: number) => {
      frame = 0;
      const area = stage.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(area.width * scale);
      const height = Math.round(area.height * scale);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, area.width, area.height);
      flights = flights.filter(flight => {
        const progress = (now - flight.start) / flight.duration;
        if (progress < 0) return true;
        if (progress >= 1) {
          if (flight.started) soundManager.playChipSlide(true);
          return false;
        }
        if (!flight.started) {
          soundManager.playChipSlide(false);
          flight.started = true;
        }
        const ease = 1 - Math.pow(1 - progress, 3);
        const x = (flight.from.x + (flight.to.x - flight.from.x) * ease) * area.width;
        const y = (flight.from.y + (flight.to.y - flight.from.y) * ease) * area.height;
        const chipWidth = 30;
        const chipHeight = chipWidth * 200 / 256;
        context.save();
        context.shadowColor = 'rgba(0, 0, 0, 0.45)';
        context.shadowBlur = 6;
        context.shadowOffsetY = 3;
        for (const chip of flight.artwork) {
          const sprite = sprites.get(chip.src);
          if (sprite?.complete && sprite.naturalWidth) {
            context.drawImage(sprite, x + (chip.x - .5) * chipWidth,
              y + (chip.y - .5) * chipHeight, chipWidth, chipHeight);
          }
        }
        context.restore();
        return true;
      });
      if (collecting && !flights.some(flight => flight.kind === 'collect')) setCollecting(false);
      if (flights.length) frame = requestAnimationFrame(draw);
    };

    const unsubscribe = subscribeToChips(room, (cues, nextHand) => {
      if (nextHand !== hand) reset();
      hand = nextHand;
      if (document.hidden) return;
      if (motion.matches || localStorage.getItem('poker_animations_enabled') === 'false') {
        if (cues.length) soundManager.playChipSlide(true);
        return;
      }
      const area = stage.getBoundingClientRect();
      const locate = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return {
          x: (rect.left + rect.width / 2 - area.left) / area.width,
          y: (rect.top + rect.height / 2 - area.top) / area.height,
        };
      };
      const potAnchor = stage.querySelector('[data-chip-pot]');
      if (!potAnchor || !area.width || !area.height) return;
      const pot = locate(potAnchor.querySelector('.v2-chips') ?? potAnchor);
      const seats = Array.from(stage.querySelectorAll<HTMLElement>('[data-chip-seat]'));
      let start = Math.max(performance.now(), batchEnd);
      for (const kind of ['wager', 'collect', 'award'] as const) {
        const nextFlights = cues.filter(cue => cue.kind === kind).flatMap((cue, index): Flight[] => {
          const seatNode = seats.find(seat => seat.dataset.chipSeat === cue.playerId);
          if (!seatNode) return [];
          const balanceAnchor = seatNode.querySelector('[data-chip-balance]') ?? seatNode;
          const seat = locate(balanceAnchor.querySelector('.v2-chips') ?? balanceAnchor);
          const wagerAnchor = seatNode.querySelector('[data-chip-wager]');
          const bet = wagerAnchor ? locate(wagerAnchor.querySelector('.v2-chips') ?? wagerAnchor) : {
            x: seat.x * .86 + pot.x * .14,
            y: seat.y * .86 + pot.y * .14,
          };
          const from = kind === 'award' ? pot : kind === 'collect' ? bet : seat;
          const to = kind === 'award' ? seat : kind === 'collect' ? pot : bet;
          const distance = Math.hypot((from.x - to.x) * area.width, (from.y - to.y) * area.height);
          const duration = kind === 'wager' ? Math.min(450, 300 + distance * .5) : Math.min(770, 450 + distance * .55);
          return [{ ...cue, from, to, artwork: chipLayout(cue.amount, kind !== 'wager'),
            start: start + index * 38, duration, started: false }];
        });
        if (nextFlights.length) {
          flights.push(...nextFlights);
          start = Math.max(...nextFlights.map(flight => flight.start + flight.duration));
        }
      }
      batchEnd = start;
      if (flights.some(flight => flight.kind === 'collect')) setCollecting(true);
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
  }, [room, onCollectingChange]);

  return <canvas ref={ref} className="v2-chip-flights" aria-hidden="true" />;
}
