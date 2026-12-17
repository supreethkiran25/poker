import { Bell, Users } from 'lucide-react';
import { GameLobby } from '../components/GameLobby.js';
import { InboxSheet, useInbox } from '../components/InboxSheet.js';
import { PokerTutorial } from '../components/PokerTutorial.js';
import { SoundSettings } from '../components/SoundSettings.js';
import { CHARACTER_REGISTRY } from '../features/table/characterRegistry.js';
import { AppearanceSheet, type Appearance } from '../components/AppearanceSheet.js';
import { HandReplaySheet } from '../components/HandReplaySheet.js';
import { SpectatorSheet } from '../components/SpectatorSheet.js';
import { ClubsSheet } from '../components/ClubsSheet.js';
import { TournamentsSheet } from '../components/TournamentsSheet.js';
import type { Socket } from 'socket.io-client';
import { FriendsSheet } from '../components/FriendsSheet.js';
import { Suspense, lazy, useEffect, useRef, useState, type FormEvent } from 'react';
import { Activity as ActivityIcon, ArrowRight, BookOpen, CircleHelp, Coins, House, LogIn, Plus, Settings2, Spade, Trophy, UserRound } from 'lucide-react';
import { formatChips, type BotDifficulty, type RoomConfig } from '@poker/shared';
import type { Activity, ConnectionState, RoomRequest } from '../hooks/useSocket.js';
import { soundCategories, soundManager } from '../audio/sound-manager.js';
import { useAccountWallet } from '../utils/accountWallet.js';
import { Sheet } from '../components/ui/Sheet.js';
import { isMobileLayout, restoreDestinationScroll } from '../utils/mobileNavigation.js';
import './club.css';

const Rules = lazy(() => import('../components/RulesModal.js').then(module => ({ default: module.RulesModal })));
const destinations = [
  { id: 'home', label: 'Home', icon: House, path: '/' },
  { id: 'tables', label: 'Tables', icon: Spade, path: '/tables' },
  { id: 'activity', label: 'Activity', icon: ActivityIcon, path: '/activity' },
  { id: 'profile', label: 'Profile', icon: UserRound, path: '/profile' },
] as const;
const avatarSymbols = ['♠', '♥', '♣', '♦', '✦', '●'];
const readSection = () => destinations.find(item => item.path === location.pathname)?.id ?? 'home';
export const guestOnboarded = () => localStorage.getItem('pokercircle_onboarded') === 'true';

interface LandingProps {
  friendsSocket?: Socket;
  inboxSocket?: Socket;
  spectatorSocket?: Socket;
  replaySocket?: Socket;
  statisticsAvailable?: boolean;
  appearance?: Appearance;
  saveAppearance: (appearance: Appearance) => Promise<boolean>;
  clubsSocket?: Socket;
  onCreateClubTable?: (id: string) => void;
  onOpenGameNight?: (clubId: string, nightId: string, config: RoomConfig) => void;
  onJoinFriendTable?: (code: string) => void;
  playerName: string;
  guestId: string;
  avatar: string;
  connection: ConnectionState;
  updateProfile: (name: string, avatar: string) => Promise<boolean>;
  submitFeedback: (message: string) => Promise<boolean>;
  voiceAvailable?: boolean;
  loadActivity: () => Promise<Activity>;
  onQuickPlayBots: (botCount: number, difficulty: BotDifficulty | 'mixed', buyIn: number) => void;
  onOpenCreate: () => void;
  onOpenPresets?: () => void;
  onOpenJoin: () => void;
  onReconnect: () => void;
  onRecoverGuest: () => void;
  onStartNewGuest: () => void;
  guestReady: boolean;
  pending?: RoomRequest;
  error?: string | null;
  autoInvite?: boolean;
  inviteCode: string;
  activeTable?: { title: string; resume: () => void };
  onGuestReady: () => void;
}

function Avatar({ avatar, size = 'sm' }: { avatar: string; size?: 'sm' | 'lg' }) {
  const explicit = avatar.match(/^char-(\d+)$/)?.[1];
  const idx = explicit ? (Number(explicit) - 1) % CHARACTER_REGISTRY.length : 0;
  const char = CHARACTER_REGISTRY[idx];
  return (
    <img
      src={char.portrait}
      alt={char.name}
      className={`club-avatar club-avatar-${size}`}
      draggable={false}
    />
  );
}

function GuestForm({ name, avatar, isNew, enabled, update, done }: {
  name: string; avatar: string; isNew: boolean; enabled: boolean;
  update: LandingProps['updateProfile']; done: () => void;
}) {
  const [displayName, setName] = useState(isNew && name === 'Player' ? '' : name);
  const [selectedAvatar, setAvatar] = useState(avatar);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    const ok = await update(displayName.trim(), selectedAvatar);
    setSaving(false);
    if (ok) { setMessage(isNew ? '' : 'Profile saved.'); done(); }
    else setMessage('Could not save your profile. Check your connection and try again.');
  }

  const selectedChar = CHARACTER_REGISTRY.find(c => c.id === selectedAvatar) ?? CHARACTER_REGISTRY[0];
  return <form className="club-form" onSubmit={save}>
    <label htmlFor="guest-name">Display name</label>
    <input id="guest-name" value={displayName} onChange={event => setName(event.target.value)} maxLength={25} required autoComplete="nickname" />
    <div className="club-char-preview">
      <img src={selectedChar.portrait} alt={displayName.trim() || 'Selected avatar'} className="club-char-preview-img" />
      <div>
        <strong>{displayName.trim() || 'Guest'}</strong>
        <span>Selected avatar</span>
      </div>
    </div>
    <fieldset><legend>Choose your avatar (24)</legend><div className="club-avatars club-avatars-24">
      {CHARACTER_REGISTRY.map((char, idx) => (
        <button
          key={char.id}
          type="button"
          className="club-char-tile"
          aria-label={`Avatar ${idx + 1}`}
          aria-pressed={selectedAvatar === char.id}
          onClick={() => setAvatar(char.id)}
        >
          <img src={char.portrait} alt={`Avatar ${idx + 1}`} draggable={false} />
        </button>
      ))}
    </div></fieldset>
    {isNew && <label className="club-toggle"><input type="checkbox" required /> I understand that chips are free virtual credits with no cash value.</label>}
    <button className="club-button club-primary" disabled={!enabled || saving}>{saving ? 'Saving…' : isNew ? 'Continue' : 'Save & apply'}</button>
    {message && <p role="status">{message}</p>}
  </form>;
}

function Practice({ onClose, play, enabled, pending, error }: { onClose: () => void; play: LandingProps['onQuickPlayBots']; enabled: boolean; pending: boolean; error?: string | null }) {
  const [opponents, setOpponents] = useState(3);
  const [difficulty, setDifficulty] = useState<BotDifficulty | 'mixed'>('mixed');
  const [stack, setStack] = useState(10000);
  return <Sheet title="Practice with bots" onClose={onClose}><form className="club-form" onSubmit={event => { event.preventDefault(); play(opponents, difficulty, stack); }}>
    <p>Practice uses a separate chip stack.</p>
    <label htmlFor="practice-opponents">Opponents</label>
    <select id="practice-opponents" value={opponents} onChange={event => setOpponents(Number(event.target.value))}>{Array.from({ length: 7 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select>
    <label htmlFor="practice-difficulty">Difficulty</label>
    <select id="practice-difficulty" value={difficulty} onChange={event => setDifficulty(event.target.value as typeof difficulty)}>
      <option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
    </select>
    <label htmlFor="practice-stack">Starting stack</label>
    <input id="practice-stack" type="number" min={100} max={100000000} value={stack} onChange={event => setStack(Number(event.target.value))} required />
    {error && <p role="alert">{error}</p>}
    <button className="club-button club-primary" disabled={!enabled || pending}>{pending ? 'Starting…' : 'Start practice'} <ArrowRight size={18}/></button>
  </form></Sheet>;
}

function ActivityView({ load, connected, replaySocket }: { load: LandingProps['loadActivity']; connected: boolean; replaySocket?: Socket }) {
  const [selectedHand, setSelectedHand] = useState<string>();
  const [activity, setActivity] = useState<Activity>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!connected) return;
    let active = true;
    setError(false);
    load().then(result => { if (active) setActivity(result); }, () => { if (active) setError(true); });
    return () => { active = false; };
  }, [connected, load, attempt]);

  if (error) return <p role="alert">Activity is unavailable. <button className="club-link" onClick={() => setAttempt(count => count + 1)}>Try again</button></p>;
  if (!connected && !activity) return <p>Connect to view your activity.</p>;
  if (!activity) return <p role="status">Loading activity…</p>;
  const hands = activity.hands;
  return <div className="club-activity">
    <h2>Recent sessions</h2>
    {activity.sessions.length === 0 && <p>No completed sessions yet.</p>}
    {activity.sessions.map(item => <div className="club-record" key={item.room_id}><Spade size={17}/><span>{item.practice ? 'Practice' : `Table ${item.room_code}`}<small>{new Date(item.last_hand).toLocaleDateString()}</small></span><b>{item.hands} {item.hands === 1 ? 'hand' : 'hands'}</b></div>)}
    <h2>Recent hands</h2>
    {hands.length === 0 && <p>No completed hands yet.</p>}
    {hands.map(hand => <div className="club-record" key={hand.id}><Trophy size={17}/><span>{hand.practice ? 'Practice' : `Table ${hand.room_code}`}<small>Hand {hand.hand_number} · {new Date(hand.created_at).toLocaleDateString()}</small></span><b>{formatChips(hand.total_pot)} pot</b>
      {replaySocket && hand.replay_available === 1 && <button className="club-button" onClick={() => setSelectedHand(hand.id)}>Replay hand {hand.hand_number}</button>}
    </div>)}
    <h2>Credit changes</h2>{activity.credits.length === 0 && <p>No credit changes yet.</p>}{activity.credits.map(item => <div className="club-record" key={item.id}><Coins size={17}/><span>{item.reason}<small>{new Date(item.created_at).toLocaleDateString()}</small></span><b>{item.delta > 0 ? '+' : ''}{formatChips(item.delta)}</b></div>)}
    {selectedHand && replaySocket && <HandReplaySheet socket={replaySocket} handId={selectedHand} onClose={() => setSelectedHand(undefined)}/>}
  </div>;
}

function PlayerStatistics({ load, onClose }: { load: LandingProps['loadActivity']; onClose: () => void }) {
  const [data, setData] = useState<Activity>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    load().then(result => { if (active) setData(result); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [load]);
  const stats = data?.statistics;
  const minutes = stats ? Math.floor(stats.playingMs / 60000) : 0;
  return <Sheet title="Player statistics" onClose={onClose}>
    {failed || (data && !stats) ? <p role="alert">Statistics are unavailable.</p> : !stats ? <p role="status">Loading statistics…</p> : <>
      <dl className="club-summary-values">
        <div><dt>Hands played</dt><dd>{stats.hands}</dd></div>
        <div><dt>Hands won</dt><dd>{stats.won}</dd></div>
        <div><dt>Tables with completed hands</dt><dd>{stats.tables}</dd></div>
        <div><dt>Showdowns reached</dt><dd>{stats.showdowns}</dd></div>
        <div><dt>Showdowns won</dt><dd>{stats.showdownWins}</dd></div>
        <div><dt>Recorded hand time</dt><dd>{stats.timedHands ? (minutes ? `${minutes} min` : 'Under 1 min') : 'No timed hands yet'}</dd></div>
      </dl>
      {stats.timedHands < stats.hands && <p>Hand timing is available for newer hands.</p>}
      <section className="club-profile"><h2>Showdown hand types</h2>
        {stats.ranks.length ? <ul>{stats.ranks.map(rank => <li key={rank.name}>{rank.name} · {rank.count}</li>)}</ul> : <p>No showdown hands yet.</p>}
      </section>
      <section className="club-profile"><h2>Recent session summaries</h2>
        {data?.sessions.length ? <ul>{data.sessions.map(session => <li key={session.room_id}>
          {session.practice ? 'Practice' : `Table ${session.room_code}`} · {session.hands} {session.hands === 1 ? 'hand' : 'hands'} · {new Date(session.last_hand).toLocaleDateString()}
        </li>)}</ul> : <p>No sessions with completed hands yet.</p>}
      </section>
    </>}
  </Sheet>;
}

function Preference({ label, setting, changed }: { label: string; setting: string; changed?: (value: boolean) => void }) {
  const [value, setValue] = useState(() => localStorage.getItem(setting) === 'true');
  return <label className="club-toggle club-preference">{label}<input type="checkbox" checked={value} onChange={event => {
    const next = event.target.checked;
    setValue(next);
    localStorage.setItem(setting, String(next));
    changed?.(next);
  }} /></label>;
}

function Feedback({ onClose, connected, submit }: { onClose: () => void; connected: boolean; submit: LandingProps['submitFeedback'] }) {
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  return <Sheet title="Send feedback" onClose={onClose}>
    {status === 'sent' ? <p role="status">Feedback sent.</p> : <form className="club-form" onSubmit={async event => {
      event.preventDefault();
      setStatus('sending');
      setStatus(await submit(message.trim()) ? 'sent' : 'failed');
    }}>
      <label htmlFor="feedback-message">What happened?</label>
      <textarea id="feedback-message" rows={4} value={message} onChange={event => setMessage(event.target.value)} minLength={5} maxLength={1000} required/>
      <p>Avoid including passwords, contact details or private invite links.</p>
      {status === 'failed' && <p role="alert">Could not send feedback. Check your connection or try again later.</p>}
      <button className="club-button club-primary" disabled={!connected || status === 'sending' || message.trim().length < 5}>{status === 'sending' ? 'Sending…' : 'Send feedback'}</button>
    </form>}
  </Sheet>;
}

export function LandingPage(props: LandingProps) {
  const { playerName, avatar, connection, guestReady, onGuestReady } = props;
  const { coins, reload100kCoins } = useAccountWallet();
  const [section, setSection] = useState(readSection);
  const [newInvitation, setNewInvitation] = useState(false);
  useEffect(() => {
    const notice = () => setNewInvitation(true);
    props.friendsSocket?.on('friends:invitation', notice);
    return () => { props.friendsSocket?.off('friends:invitation', notice); };
  }, [props.friendsSocket]);
  const [panel, setPanel] = useState<'practice' | 'rules' | 'privacy' | 'help' | 'reset' | 'feedback' | 'friends' | 'clubs' | 'tournaments' | 'spectate' | 'statistics' | 'appearance' | 'sound' | 'tutorial' | 'inbox' | 'device'>();
  const [queued, setQueued] = useState<(() => void) | null>(null);
  const connected = connection === 'connected';
  const inviteOnboarding = useRef('');
  useEffect(() => {
    if (!props.autoInvite || props.inviteCode === inviteOnboarding.current) return;
    inviteOnboarding.current = props.inviteCode;
    setQueued(() => () => {});
  }, [props.autoInvite, props.inviteCode]);
  const hasActiveTable = Boolean(props.activeTable);
  useEffect(() => {
    if (hasActiveTable) setPanel(undefined);
  }, [hasActiveTable]);
  useEffect(() => {
    const read = () => {
      setSection(readSection());
      setPanel(undefined);
      setQueued(null);
      if (isMobileLayout()) restoreDestinationScroll(location.pathname);
    };
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);

  function navigate(path: string) {
    if (location.pathname === path) return;
    if (isMobileLayout()) sessionStorage.setItem(`pokercircle_scroll_${location.pathname}`, String(window.scrollY));
    history.pushState({}, '', path);
    setSection(readSection());
    if (isMobileLayout()) restoreDestinationScroll(path);
    else window.scrollTo(0, 0);
  }

  function start(callback: () => void) {
    if (guestReady) callback();
    else setQueued(() => callback);
  }

  const watch = new URLSearchParams(location.search).get('watch')?.match(/^(\d{5})\.([A-Za-z0-9_-]{24})$/);

  const inbox = useInbox(props.inboxSocket, connected && guestReady);

  const tools = <div className="club-table-tools">
    <button className="club-option" onClick={() => start(props.onOpenJoin)}><span className="club-option-icon"><LogIn size={22}/></span><span><b>Join a table</b><small>Use a room code or invite link</small></span><ArrowRight size={19}/></button>
    <button className="club-option" onClick={() => start(() => setPanel('practice'))}><span className="club-option-icon"><Spade size={22}/></span><span><b>Practice with bots</b><small>Choose opponents and difficulty</small></span><ArrowRight size={19}/></button>
  </div>;

  return <div className="club-shell">
    <aside className="club-rail" data-onboarding={Boolean(queued)}>
      <button className="club-brand" onClick={() => navigate('/')}><span><Spade size={22} fill="currentColor"/></span>PokerCircle</button>
      <nav aria-label="Main navigation">
        {destinations.map(({id, label, icon: Icon, path}) => <button key={id} className="club-nav" aria-current={section === id ? 'page' : undefined} onClick={() => navigate(path)}><Icon size={20}/>{label}</button>)}
      </nav>
      <button className="club-rail-help" onClick={() => setPanel('rules')}><BookOpen size={17}/> Game rules</button>
    </aside>
    <main className="club-main">
      <header className="club-top">
        <div className="club-top-left">
          <div className="club-brand"><Spade size={18} fill="currentColor"/> PokerCircle</div>
          <nav className="club-top-nav" aria-label="Primary">
            {destinations.map(item => <button key={item.id} className="club-top-tab" aria-current={section === item.id ? 'page' : undefined} onClick={() => navigate(item.path)}><item.icon size={15}/> {item.label}</button>)}
          </nav>
        </div>
        <div className="club-top-right">
          {props.friendsSocket && <button className="club-hud-pill" onClick={() => start(() => setPanel('friends'))} aria-label="Open friends"><Users size={15}/><span>Friends</span></button>}
          {props.inboxSocket && <button className="club-hud-pill" onClick={() => start(() => { void inbox.update(); setPanel('inbox'); })} aria-label="Notifications"><Bell size={15}/>{inbox.unread > 0 && <span className="club-hud-badge">{inbox.unread}</span>}</button>}
          <div className="club-hud-chips" title="Virtual credits"><Coins size={15}/><strong>{connected ? coins.toLocaleString('en-IN') : '—'}</strong></div>
          <button className="club-user" onClick={() => navigate('/profile')} aria-label="Open profile"><Avatar avatar={avatar}/><span>{guestReady ? playerName : 'Guest'}</span></button>
        </div>
      </header>
      {connection === 'inactive' && <div className="club-notice" role="status"><p>Your guest profile, credits and history are saved.</p><button className="club-button club-primary" onClick={props.onRecoverGuest}>Restore guest profile</button></div>}
      {connection === 'expired' && <div className="club-notice" role="status"><p>This browser no longer has a valid credential for your guest profile.</p><button className="club-button" onClick={props.onStartNewGuest}>Start a new guest session</button></div>}
      {connection === 'disconnected' && <div className="club-notice" role="status"><p>Connection unavailable.</p><button className="club-button" onClick={props.onReconnect}>Reconnect</button></div>}
      {watch && props.spectatorSocket && <div className="club-notice">
        <p>Spectator invitation to table {watch[1]}</p>
        <button className="club-button" onClick={() => start(() => setPanel('spectate'))}>Watch table</button>
      </div>}
      {props.inviteCode && props.activeTable && <div className="club-notice"><p>Invite to table {props.inviteCode}</p><button className="club-button club-primary" onClick={() => start(props.onOpenJoin)}>Open invite</button></div>}
      {(section === 'home' || section === 'tables') && <>
        {section === 'home' && connected && coins === 0 && <div className="club-balance"><button className="club-button" onClick={reload100kCoins}>Claim free refill</button></div>}
        {props.activeTable ? <section className="club-hero" aria-labelledby="resume-title"><div className="club-hero-body">
          <h2 id="resume-title">{props.activeTable.title}</h2><p>Your seat is still open.</p>
          <button className="club-button club-primary" onClick={props.activeTable.resume}><ArrowRight size={18}/> Resume table</button>
        </div></section> : section === 'home' ? (
          <GameLobby
            onPlayWithFriends={() => start(props.onOpenCreate)}
            onJoinTable={() => start(props.onOpenJoin)}
            onPractice={() => start(() => setPanel('practice'))}
            onTournaments={() => start(() => setPanel('tournaments'))}
            onClubs={() => start(() => setPanel('clubs'))}
            playerName={guestReady ? playerName : 'Guest'}
            avatar={avatar}
            coins={connected ? coins : 0}
            onOpenProfile={() => navigate('/profile')}
          />
        ) : <><section className="club-hero" aria-labelledby="private-title">
          <div className="club-hero-body"><h2 id="private-title">Private tables</h2><p>Set the blinds, invite your friends and play Texas Hold’em.</p><button className="club-button club-primary" onClick={() => start(props.onOpenCreate)}><Plus size={20}/> Create table</button></div>
          <div className="club-hero-art" aria-hidden="true"><div className="club-hero-oval"/><div className="club-hero-card club-card-heart"><b>K</b><span>♥</span></div><div className="club-hero-card club-card-spade"><b>A</b><span>♠</span></div></div>
        </section>
        {tools}</>}
        {section === 'home' && <button className="club-link club-home-rules" onClick={() => setPanel('rules')}><BookOpen size={16}/> Game rules</button>}
      </>}
      {section === 'activity' && <>
        {props.statisticsAvailable && <button className="club-button" onClick={() => start(() => setPanel('statistics'))}>View statistics</button>}
        <ActivityView load={props.loadActivity} connected={connected} replaySocket={props.replaySocket} />
      </>}
      {props.friendsSocket && newInvitation && localStorage.getItem('pokercircle_quiet_invites') !== 'true' && <div className="club-notice" role="status">
        <p>A friend invited you to a table.</p>
        <button className="club-button" onClick={() => start(() => { setNewInvitation(false); setPanel('friends'); })}>View invitation</button>
      </div>}
      {section === 'tables' && !props.activeTable && props.onOpenPresets && <section className="club-profile">
        <button className="club-button" onClick={() => start(() => props.onOpenPresets?.())}>Table presets</button>
      </section>}
      {section === 'tables' && props.clubsSocket && <section className="club-profile"><h2>Private clubs</h2>
        <button className="club-button" onClick={() => start(() => setPanel('clubs'))}>Open clubs</button>
      </section>}
      {section === 'tables' && props.clubsSocket && <section className="club-profile"><h2>Private tournaments</h2>
        <button className="club-button-secondary" onClick={() => start(() => setPanel('tournaments'))}>Open tournaments</button>
      </section>}
      {section === 'profile' && <>
        {props.statisticsAvailable && <section className="club-profile"><h2>Statistics</h2>
          <button className="club-button" onClick={() => start(() => setPanel('statistics'))}>View statistics</button>
        </section>}
        <section className="club-profile"><h2>Guest profile</h2>
          {props.activeTable ? <p>Leave your active table to edit your name or avatar.</p> : guestReady ? <GuestForm name={playerName} avatar={avatar} isNew={false} enabled={connected} update={props.updateProfile} done={() => {}} /> : <button className="club-button club-primary" onClick={() => start(() => {})}>Set up guest profile</button>}
        </section>
        {props.friendsSocket && <section className="club-profile"><h2>Friends and friend code</h2>
          <button className="club-button" onClick={() => start(() => setPanel('friends'))}>Open friends</button>
        </section>}
        <section className="club-profile"><h2><Settings2 size={18}/> Preferences</h2>
          <button className="club-button" onClick={() => setPanel('sound')}>Sound and haptics</button>
          <button className="club-button" onClick={() => start(() => setPanel('tutorial'))}>Learn Hold’em</button>
          <Preference label="Mute game sounds" setting="poker_muted" changed={value => soundManager.setMuted(value)}/>
          {props.appearance ? <button className="club-button" onClick={() => start(() => setPanel('appearance'))}>Appearance</button> :
            <Preference label="Reduce motion" setting="pokercircle_reduce_motion" changed={value => document.documentElement.classList.toggle('reduce-motion', value)}/>}
          <Preference label="Hide table invitation banners" setting="pokercircle_quiet_invites"/>
          <Preference label="Mute table chat notifications" setting="pokercircle_mute_chat"/>
          {props.voiceAvailable === false ? <p>Voice chat is unavailable in this beta.</p> : <Preference label="Disable voice chat" setting="pokercircle_disable_voice"/>}
        </section>
        <section className="club-profile">
          <h2>Device identity</h2>
          <button className="club-button" onClick={() => setPanel('device')}>Guest session details</button>
          <p>Build {__APP_VERSION__}</p>
        </section>
        <section className="club-profile club-profile-links"><button className="club-button" onClick={() => setPanel('rules')}><BookOpen size={18}/> Game rules</button><button className="club-button" onClick={() => setPanel('privacy')}>Privacy</button><button className="club-button" onClick={() => setPanel('help')}><CircleHelp size={18}/> Help</button><button className="club-button" onClick={() => setPanel('feedback')}>Send feedback</button><button className="club-button" onClick={() => setPanel('reset')}>Reset local preferences</button></section>
      </>}
    </main>
    {queued && <Sheet title="Set up your guest profile" onClose={() => setQueued(null)}><GuestForm name={playerName} avatar={avatar} isNew enabled={connected} update={props.updateProfile} done={() => { onGuestReady(); setQueued(null); queued(); }}/></Sheet>}
    {panel === 'device' && <Sheet title="Guest session details" onClose={() => setPanel(undefined)}>
      <p>{guestReady ? `This browser is using the guest profile ${playerName}.` : 'Set up a guest profile to save your progress.'}</p>
      <p>Your profile is saved to this browser. Devices inactive for seven days are automatically reactivated when you return. Your friend code only lets other guests find you.</p>
      {connection === 'inactive' && <button className="club-button" onClick={props.onRecoverGuest}>Restore guest profile</button>}
    </Sheet>}
    {panel === 'inbox' && <InboxSheet inbox={inbox} onClose={() => setPanel(undefined)}
      onOpen={kind => setPanel(kind === 'night' || kind === 'club' || kind === 'club-update' ? 'clubs' : 'friends')}/>}
    {panel === 'tutorial' && <PokerTutorial playerId={props.guestId} onClose={() => setPanel(undefined)}
      onPractice={connected && !props.pending ? () => {
        setPanel(undefined);
        props.onQuickPlayBots(1, 'easy', 10000);
      } : undefined}/>}
    {panel === 'sound' && <SoundSettings onClose={() => setPanel(undefined)} />}
    {panel === 'appearance' && props.appearance && <AppearanceSheet current={props.appearance} save={props.saveAppearance} onClose={() => setPanel(undefined)} />}
    {panel === 'statistics' && <PlayerStatistics load={props.loadActivity} onClose={() => setPanel(undefined)} />}
    {panel === 'spectate' && watch && props.spectatorSocket && <SpectatorSheet socket={props.spectatorSocket}
      invitation={{ code: watch[1], token: watch[2] }} onClose={() => setPanel(undefined)}/>}
    {panel === 'tournaments' && props.clubsSocket && <TournamentsSheet socket={props.clubsSocket} myPlayerId={props.guestId} onClose={() => setPanel(undefined)}/>}
    {panel === 'clubs' && props.clubsSocket && <ClubsSheet socket={props.clubsSocket}
      initialInvitation={new URLSearchParams(location.search).get('club') ?? ''}
      onCreateTable={props.activeTable ? undefined : id => { setPanel(undefined); props.onCreateClubTable?.(id); }}
      onOpenGameNight={props.activeTable ? undefined : (clubId, nightId, config) => {
        setPanel(undefined);
        props.onOpenGameNight?.(clubId, nightId, config);
      }}
      onJoinTable={props.activeTable ? undefined : code => { setPanel(undefined); props.onJoinFriendTable?.(code); }}
      onClose={() => setPanel(undefined)}/>}
    {panel === 'friends' && props.friendsSocket && <FriendsSheet socket={props.friendsSocket}
      initialCode={new URLSearchParams(location.search).get('friend') ?? ''}
      tableOpen={Boolean(props.activeTable)} onJoin={props.activeTable ? undefined : code => {
        props.onJoinFriendTable?.(code);
        setPanel(undefined);
      }} onClose={() => setPanel(undefined)}/>}
    {panel === 'practice' && <Practice onClose={() => setPanel(undefined)} play={props.onQuickPlayBots} enabled={connected} pending={props.pending === 'practice'} error={props.error}/>}
    {panel === 'rules' && <Suspense fallback={null}><Rules onClose={() => setPanel(undefined)}/></Suspense>}
    {panel === 'privacy' && <Sheet title="Privacy" onClose={() => setPanel(undefined)}><p>Your browser stores a guest session and local preferences. The server stores your guest profile, credit transactions and completed hand history. Other players at your table can see your display name and avatar.</p><p>Table chat stays in server memory while a table is open. Feedback is stored with your guest identity and app version. Voice, when available, uses your microphone only after you enable it.</p><p>Chips are free, non-redeemable virtual credits. Balances from older browser-only wallets are excluded from the server wallet.</p></Sheet>}
    {panel === 'help' && <Sheet title="Help" onClose={() => setPanel(undefined)}><p>Use the five-digit code to join a private table. Reopen PokerCircle on the same browser to resume your seat after a connection drop.</p><p>To install, look for Install in your browser menu. On iPhone, open Share in Safari and choose Add to Home Screen.</p><p>Build {__APP_VERSION__}</p></Sheet>}
    {panel === 'feedback' && <Feedback onClose={() => setPanel(undefined)} connected={connected} submit={props.submitFeedback}/>}
    {panel === 'reset' && <Sheet title="Reset local preferences?" onClose={() => setPanel(undefined)}><p>This resets sound, motion, chat and voice preferences on this browser.</p><button className="club-button club-primary" onClick={() => { for (const key of ['poker_muted','poker_sound_volume','poker_haptics', ...soundCategories.map(category => `poker_sound_${category}`),'pokercircle_reduce_motion','pokercircle_mute_chat','pokercircle_disable_voice','pokercircle_quiet_invites']) localStorage.removeItem(key); soundManager.setMuted(false); document.documentElement.classList.remove('reduce-motion'); location.reload(); }}>Reset preferences</button></Sheet>}
  </div>;
}
