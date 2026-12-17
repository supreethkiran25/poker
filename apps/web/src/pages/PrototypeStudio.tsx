import React, { useState, useEffect, useCallback } from 'react';
import { Bot, Crown, Mic, MicOff, Pause, Play, Sparkles, Trophy, Users, Volume2 } from 'lucide-react';
import { CardView } from '../components/CardView.js';
import { soundManager } from '../audio/sound-manager.js';
import type { Card } from '@poker/shared';

type VenueId = 'emerald' | 'midnight' | 'heritage' | 'rooftop' | 'obsidian';

const VENUES: { id: VenueId; name: string; subtitle: string; felt: string; rail: string; glow: string }[] = [
  { id: 'emerald', name: 'The Emerald Room', subtitle: 'Classic baize & brass', felt: 'radial-gradient(ellipse at 50% 45%, #1c5b47 0%, #123e30 70%, #0b291f 100%)', rail: '#2b2018', glow: 'rgba(94, 234, 212, 0.12)' },
  { id: 'midnight', name: 'The Midnight Lounge', subtitle: 'Deep indigo & slate', felt: 'radial-gradient(ellipse at 50% 45%, #1a3357 0%, #11223b 70%, #0a1526 100%)', rail: '#1c2330', glow: 'rgba(96, 165, 250, 0.14)' },
  { id: 'heritage', name: 'The Heritage Club', subtitle: 'Burgundy & mahogany', felt: 'radial-gradient(ellipse at 50% 45%, #5c1c28 0%, #3d121a 70%, #260a10 100%)', rail: '#331c18', glow: 'rgba(240, 212, 151, 0.14)' },
  { id: 'rooftop', name: 'The Rooftop', subtitle: 'Duskteal & warm amber', felt: 'radial-gradient(ellipse at 50% 45%, #1f4b4f 0%, #143236 70%, #0c1f22 100%)', rail: '#2b2623', glow: 'rgba(251, 191, 36, 0.14)' },
  { id: 'obsidian', name: 'The Obsidian Room', subtitle: 'Charcoal & brushed steel', felt: 'radial-gradient(ellipse at 50% 45%, #2a2f33 0%, #1c2023 70%, #121417 100%)', rail: '#181a1c', glow: 'rgba(226, 232, 240, 0.1)' },
];

type Street = 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER' | 'SHOWDOWN';

interface ProtoPlayer {
  id: string;
  name: string;
  initials: string;
  chips: number;
  bet: number;
  folded: boolean;
  speaking: boolean;
  isDealer?: boolean;
  blind?: 'SB' | 'BB';
  action?: string;
  cards: Card[];
}

const DECK_SAMPLE: Card[] = [
  { id: 'c1', suit: 's', rank: 14 },
  { id: 'c2', suit: 'h', rank: 13 },
  { id: 'c3', suit: 'd', rank: 14 },
  { id: 'c4', suit: 'c', rank: 11 },
  { id: 'c5', suit: 'h', rank: 10 },
];

function makePlayers(count: 4 | 8): ProtoPlayer[] {
  const names = ['You', 'Elena', 'Marcus', 'Devon', 'Sora', 'Liam', 'Aria', 'Noah'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p-${i}`,
    name: names[i],
    initials: names[i].slice(0, 2).toUpperCase(),
    chips: 2500 - i * 120,
    bet: i === 1 ? 25 : i === 2 ? 50 : 0,
    folded: false,
    speaking: i === 1,
    isDealer: i === 0,
    blind: i === 1 ? 'SB' : i === 2 ? 'BB' : undefined,
    action: i === 1 ? 'SB 25' : i === 2 ? 'BB 50' : undefined,
    cards: [
      { id: `h-${i}-1`, suit: i % 2 === 0 ? 's' : 'h', rank: (14 - (i % 4)) as Card['rank'] },
      { id: `h-${i}-2`, suit: i % 2 === 0 ? 'h' : 'd', rank: (13 - (i % 5)) as Card['rank'] },
    ],
  }));
}

export function PrototypeStudio() {
  const [tab, setTab] = useState<'lobby' | 'arena4' | 'arena8'>('lobby');
  const [venue, setVenue] = useState<VenueId>('emerald');
  const [street, setStreet] = useState<Street>('PREFLOP');
  const [players, setPlayers] = useState<ProtoPlayer[]>(() => makePlayers(4));
  const [pot, setPot] = useState(75);
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [raiseAmount, setRaiseAmount] = useState(150);
  const [paused, setPaused] = useState(false);
  const [reaction, setReaction] = useState<string | null>(null);

  const activeVenue = VENUES.find((v) => v.id === venue) ?? VENUES[0];

  const resetHand = useCallback((count: 4 | 8) => {
    setPlayers(makePlayers(count));
    setStreet('PREFLOP');
    setPot(75);
    setRaiseOpen(false);
    soundManager.playShuffle();
    soundManager.playCardDeal();
  }, []);

  useEffect(() => {
    if (tab === 'arena4') resetHand(4);
    if (tab === 'arena8') resetHand(8);
  }, [tab, resetHand]);

  const advanceStreet = () => {
    if (paused) return;
    soundManager.playPotCollect();
    setPlayers((prev) => prev.map((p) => ({ ...p, bet: 0, action: p.folded ? 'Folded' : undefined })));
    if (street === 'PREFLOP') {
      setStreet('FLOP');
      soundManager.playCardDeal();
    } else if (street === 'FLOP') {
      setStreet('TURN');
      soundManager.playCardDeal();
    } else if (street === 'TURN') {
      setStreet('RIVER');
      soundManager.playCardDeal();
    } else if (street === 'RIVER') {
      setStreet('SHOWDOWN');
      soundManager.playWin();
    } else {
      resetHand(tab === 'arena8' ? 8 : 4);
    }
  };

  const handlePlayerAction = (type: 'fold' | 'call' | 'raise') => {
    if (paused) return;
    const amount = type === 'call' ? 50 : type === 'raise' ? raiseAmount : 0;
    if (type === 'fold') soundManager.playFold();
    else if (type === 'call') soundManager.playCallChips(amount);
    else soundManager.playRaiseChips(amount);
    soundManager.playActionConfirm();

    setPlayers((prev) =>
      prev.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              folded: type === 'fold',
              chips: p.chips - amount,
              bet: p.bet + amount,
              action: type === 'fold' ? 'Folded' : type === 'call' ? `Call ${amount}` : `Raise ${amount}`,
            }
          : p
      )
    );
    setPot((prev) => prev + amount);
    setRaiseOpen(false);
  };

  const boardCount = street === 'PREFLOP' ? 0 : street === 'FLOP' ? 3 : street === 'TURN' ? 4 : 5;

  return (
    <div style={{ minHeight: '100dvh', background: '#0e1311', color: '#eef2ee', fontFamily: 'system-ui, -apple-system, sans-serif', display: 'flex', flexDirection: 'column' }}>
      {/* Studio Top Bar */}
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)', background: '#131a17' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <strong style={{ fontSize: 16, letterSpacing: '-0.02em', color: '#f0d497' }}>PokerCircle 2.0</strong>
          <span style={{ fontSize: 12, color: '#9ab0a2' }}>Playable Studio Prototype</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['lobby', 'arena4', 'arena8'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.12)',
                background: tab === t ? '#f0d497' : '#1b2420',
                color: tab === t ? '#1b160c' : '#dce7de',
                fontWeight: 650,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {t === 'lobby' ? '1. Game Lobby' : t === 'arena4' ? '2. 4P Desktop Arena' : '3. 8P Mobile Arena'}
            </button>
          ))}
        </div>
      </header>

      {/* Prototype 1: Main Game Lobby */}
      {tab === 'lobby' && (
        <main style={{ flex: 1, maxWidth: 1080, width: '100%', margin: '0 auto', padding: '24px 16px', display: 'grid', gap: 24 }}>
          <section style={{ display: 'grid', gap: 12, padding: 24, borderRadius: 18, background: 'linear-gradient(135deg, #16241e 0%, #101815 100%)', border: '1px solid rgba(240,212,151,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h1 style={{ margin: 0, fontSize: 26, fontWeight: 750 }}>Private Poker Night, Anywhere</h1>
                <p style={{ margin: '6px 0 0', color: '#a8bbb0', fontSize: 14 }}>Free social poker with friends. No downloads, no accounts, no real money.</p>
              </div>
              <button type="button" onClick={() => setTab('arena4')} style={{ padding: '10px 18px', borderRadius: 10, background: '#f0d497', color: '#1b160c', border: 0, fontWeight: 750, cursor: 'pointer' }}>
                Launch 4P Table
              </button>
            </div>
          </section>

          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            {[
              { title: 'Play with Friends', desc: 'Instant private room & voice chat', icon: Users, action: () => setTab('arena4') },
              { title: '8-Player Mobile', desc: 'Compact portrait table', icon: Sparkles, action: () => setTab('arena8') },
              { title: 'Practice', desc: 'Learn with guided bots', icon: Bot, action: () => setTab('arena4') },
              { title: 'Tournaments', desc: 'Scheduled club brackets', icon: Trophy, action: () => setTab('arena4') },
            ].map((mode) => (
              <button
                key={mode.title}
                type="button"
                onClick={mode.action}
                style={{ textAlign: 'left', padding: 16, borderRadius: 14, background: '#161f1b', border: '1px solid rgba(255,255,255,0.08)', color: '#eef2ee', cursor: 'pointer', display: 'grid', gap: 8 }}
              >
                <mode.icon size={20} color="#f0d497" />
                <strong style={{ fontSize: 15 }}>{mode.title}</strong>
                <span style={{ fontSize: 12, color: '#9ab0a2' }}>{mode.desc}</span>
              </button>
            ))}
          </section>

          <section style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 16, color: '#dce7de' }}>Select Poker Venue</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              {VENUES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVenue(v.id)}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: '#161f1b',
                    border: venue === v.id ? '2px solid #f0d497' : '1px solid rgba(255,255,255,0.08)',
                    color: '#eef2ee',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  <div style={{ height: 36, borderRadius: 8, background: v.felt, border: `3px solid ${v.rail}` }} />
                  <strong style={{ fontSize: 13 }}>{v.name}</strong>
                  <span style={{ fontSize: 11, color: '#9ab0a2' }}>{v.subtitle}</span>
                </button>
              ))}
            </div>
          </section>
        </main>
      )}

      {/* Prototype 2 & 3: 4-Player Desktop & 8-Player Mobile Arenas */}
      {(tab === 'arena4' || tab === 'arena8') && (
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: 12, gap: 12 }}>
          <div
            style={{
              width: tab === 'arena8' ? 360 : 'min(100%, 960px)',
              maxWidth: '100%',
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: 12,
              borderRadius: 20,
              background: `radial-gradient(circle at 50% 40%, ${activeVenue.glow}, transparent 70%), #111715`,
              border: '1px solid rgba(255,255,255,0.08)',
              position: 'relative',
            }}
          >
            {/* Top Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
              <span style={{ color: '#f0d497', fontWeight: 650 }}>{activeVenue.name} · {street}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" onClick={() => setPaused((p) => !p)} style={{ padding: '4px 8px', borderRadius: 6, background: '#1c2622', color: '#eef2ee', border: '1px solid rgba(255,255,255,0.12)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                  {paused ? <Play size={12} /> : <Pause size={12} />} {paused ? 'Resume' : 'Pause'}
                </button>
                <button type="button" onClick={advanceStreet} style={{ padding: '4px 8px', borderRadius: 6, background: '#26352f', color: '#f0d497', border: '1px solid rgba(240,212,151,0.3)', cursor: 'pointer' }}>
                  Next Street →
                </button>
              </div>
            </div>

            {/* Opponents Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: tab === 'arena8' ? 'repeat(3, minmax(0, 1fr))' : 'repeat(3, 1fr)', gap: 8, marginTop: 10 }}>
              {players.slice(1).map((p) => (
                <div
                  key={p.id}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 10,
                    background: street === 'SHOWDOWN' && !p.folded && p.id === 'p-1' ? '#30291a' : '#18231e',
                    border: street === 'SHOWDOWN' && !p.folded && p.id === 'p-1' ? '1px solid #f0d497' : '1px solid rgba(255,255,255,0.1)',
                    opacity: p.folded ? 0.55 : 1,
                    minWidth: 0,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#2c3d35', display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700, boxShadow: p.speaking ? '0 0 0 2px #5eead4' : undefined }}>
                      {p.initials}
                    </span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 650, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: '#a8bbb0' }}>{p.chips}</div>
                    </div>
                    {p.speaking ? <Mic size={12} color="#5eead4" /> : <MicOff size={12} color="#64746b" />}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 10, color: '#f0d497' }}>
                    <span>{p.blind ?? (p.isDealer ? 'D' : '')}</span>
                    <span>{p.action ?? (p.bet > 0 ? `Bet ${p.bet}` : '')}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Felt Table */}
            <div
              style={{
                margin: '16px auto',
                width: '100%',
                maxWidth: tab === 'arena8' ? 320 : 620,
                padding: '20px 14px',
                borderRadius: '44% / 48%',
                background: activeVenue.felt,
                border: `10px solid ${activeVenue.rail}`,
                boxShadow: 'inset 0 8px 24px rgba(0,0,0,0.4), 0 14px 32px rgba(0,0,0,0.45)',
                display: 'grid',
                justifyItems: 'center',
                gap: 10,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 750, color: '#f0d497', background: 'rgba(0,0,0,0.35)', padding: '4px 12px', borderRadius: 999 }}>
                Pot: {pot} {reaction ? `· ${reaction}` : ''}
              </div>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                {Array.from({ length: 5 }, (_, i) =>
                  i < boardCount ? (
                    <CardView key={i} card={DECK_SAMPLE[i]} size={tab === 'arena8' ? 'xs' : 'sm'} animate="reveal" />
                  ) : (
                    <span key={i} style={{ width: tab === 'arena8' ? 30 : 42, height: tab === 'arena8' ? 44 : 60, borderRadius: 5, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(0,0,0,0.18)' }} />
                  )
                )}
              </div>
            </div>

            {/* Local Player Hand + Contextual Action Dock */}
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  {players[0].cards.map((c, idx) => (
                    <CardView key={c.id} card={c} size={tab === 'arena8' ? 'sm' : 'md'} isDimmed={players[0].folded} animate="deal" dealDelayMs={idx * 70} />
                  ))}
                </div>
                <div style={{ fontSize: 12 }}>
                  <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Crown size={13} color="#f0d497" /> You · {players[0].chips}
                  </div>
                  <div style={{ color: '#9ab0a2' }}>{players[0].action ?? 'Your turn'}</div>
                </div>
              </div>

              {raiseOpen && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 8, borderRadius: 10, background: '#18231e', border: '1px solid rgba(240,212,151,0.3)' }}>
                  <input type="range" min={50} max={players[0].chips} step={25} value={raiseAmount} onChange={(e) => setRaiseAmount(Number(e.target.value))} style={{ flex: 1 }} />
                  <button type="button" onClick={() => handlePlayerAction('raise')} style={{ padding: '6px 12px', borderRadius: 8, background: '#f0d497', color: '#1b160c', border: 0, fontWeight: 750, cursor: 'pointer' }}>
                    Confirm {raiseAmount}
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => handlePlayerAction('fold')} style={{ padding: '9px 16px', borderRadius: 10, background: '#261c1e', color: '#f3b8c0', border: '1px solid rgba(243,184,192,0.25)', fontWeight: 650, cursor: 'pointer' }}>
                  Fold
                </button>
                <button type="button" onClick={() => handlePlayerAction('call')} style={{ padding: '9px 16px', borderRadius: 10, background: '#1d2d26', color: '#eef2ee', border: '1px solid rgba(255,255,255,0.15)', fontWeight: 650, cursor: 'pointer' }}>
                  Call 50
                </button>
                <button type="button" onClick={() => setRaiseOpen((r) => !r)} style={{ padding: '9px 16px', borderRadius: 10, background: '#f0d497', color: '#1b160c', border: 0, fontWeight: 750, cursor: 'pointer' }}>
                  Raise
                </button>
                <button type="button" onClick={() => { setReaction('👏 Nice hand'); setTimeout(() => setReaction(null), 2000); }} style={{ padding: '9px 12px', borderRadius: 10, background: '#18231e', color: '#dce7de', border: '1px solid rgba(255,255,255,0.12)', cursor: 'pointer' }} title="Send reaction">
                  <Volume2 size={15} />
                </button>
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
