import { useEffect, useRef } from 'react';
import type { GamePublicState } from '@poker/shared';

interface ChipTween {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  color: string;
}

const FELT_PALETTES: Record<string, { felt1: string; felt2: string; rail: string; trim: string }> = {
  classic: { felt1: '#1d5e49', felt2: '#0f3629', rail: '#261d17', trim: '#8b734b' },
  midnight: { felt1: '#1b3559', felt2: '#0d1d33', rail: '#1a202c', trim: '#647d9e' },
  burgundy: { felt1: '#5e1d29', felt2: '#330d14', rail: '#2b1917', trim: '#a67b5b' },
  charcoal: { felt1: '#2a2f33', felt2: '#15181a', rail: '#16181a', trim: '#6b7280' },
};

export function TableCanvas({ game, feltTheme = 'classic' }: { game: GamePublicState; feltTheme?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tweensRef = useRef<ChipTween[]>([]);
  const prevPotRef = useRef<number>(game.pot);
  const prevHandRef = useRef<number>(game.handNumber);

  // Trigger chip-to-pot tween when pot increases
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('poker_animations_enabled') === 'false';
    if (reduced) {
      prevPotRef.current = game.pot;
      prevHandRef.current = game.handNumber;
      return;
    }
    if (game.pot > prevPotRef.current) {
      tweensRef.current.push(
        { fromX: 0.5, fromY: 0.82, toX: 0.5, toY: 0.46, progress: 0, color: '#f0d497' },
        { fromX: 0.46, fromY: 0.8, toX: 0.5, toY: 0.46, progress: 0, color: '#c84b31' },
      );
    }
    if (game.handNumber !== prevHandRef.current) {
      // Deal burst from top-center to seats
      for (let i = 0; i < Math.min(game.players.length, 6); i++) {
        const angle = (i / Math.max(game.players.length, 1)) * Math.PI * 2;
        tweensRef.current.push({
          fromX: 0.5,
          fromY: 0.32,
          toX: 0.5 + Math.cos(angle) * 0.32,
          toY: 0.5 + Math.sin(angle) * 0.28,
          progress: 0,
          color: '#f7f3e8',
        });
      }
    }
    prevPotRef.current = game.pot;
    prevHandRef.current = game.handNumber;
  }, [game.pot, game.handNumber, game.players.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const palette = FELT_PALETTES[feltTheme] ?? FELT_PALETTES.classic;

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const cw = rect.width;
      const ch = rect.height;
      ctx.clearRect(0, 0, cw, ch);

      const cx = cw / 2;
      const cy = ch / 2;
      const rx = Math.max(40, cw * 0.44);
      const ry = Math.max(40, ch * 0.40);

      // Contact shadow
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy + 10, rx + 12, ry + 12, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fill();
      ctx.restore();

      // Padded outer rail
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx + 10, ry + 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = palette.rail;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();
      ctx.restore();

      // Inner felt surface with radial lighting
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(cx, cy * 0.9, rx * 0.1, cx, cy, Math.max(rx, ry));
      grad.addColorStop(0, palette.felt1);
      grad.addColorStop(1, palette.felt2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Brass/gold inner betting line
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.84, ry * 0.8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = palette.trim;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Active tweens (chips & deal particles)
      if (tweensRef.current.length > 0) {
        const next: ChipTween[] = [];
        for (const t of tweensRef.current) {
          t.progress += 0.065;
          if (t.progress < 1) {
            const ease = 1 - Math.pow(1 - t.progress, 3);
            const px = (t.fromX + (t.toX - t.fromX) * ease) * cw;
            const py = (t.fromY + (t.toY - t.fromY) * ease) * ch;
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, Math.PI * 2);
            ctx.fillStyle = t.color;
            ctx.fill();
            ctx.strokeStyle = '#1b160c';
            ctx.lineWidth = 1;
            ctx.stroke();
            next.push(t);
          }
        }
        tweensRef.current = next;
        if (next.length > 0) {
          rafId = requestAnimationFrame(render);
        }
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(render);
    const onResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(render);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [feltTheme, game.pot, game.handNumber]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        zIndex: -1,
        pointerEvents: 'none',
      }}
    />
  );
}
