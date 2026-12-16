import { HostControls } from './HostControls.js';
import { SpectatorControls } from './SpectatorSheet.js';
import type { Socket } from 'socket.io-client';
import { FriendsSheet } from './FriendsSheet.js';
import { VoiceParticipants, type ParticipantAudio } from './VoiceParticipants.js';
import { useState } from 'react';
import type { RoomPublicState, BotPersonality, BotDifficulty } from '@poker/shared';
import { formatChips } from '@poker/shared';
import { Bot, Check, CircleDot, Crown, House, Link2, LogOut, Mic, MicOff, Play, Users, WifiOff } from 'lucide-react';
import { AddBotModal } from './AddBotModal.js';
import { Sheet } from './ui/Sheet.js';
import { copyInvite, roomInvite } from '../utils/invite.js';

interface LobbyViewProps {
  roomState: RoomPublicState;
  spectatorSocket?: Socket;
  hostControlsSocket?: Socket;
  friendsSocket?: Socket;
  myPlayerId: string;
  isVoiceActive?: boolean;
  voiceUnavailable?: boolean;
  voiceConnecting?: boolean;
  participantAudio?: ParticipantAudio;
  isMuted?: boolean;
  speakingPeers?: Record<string, boolean>;
  onToggleMute?: () => void;
  onToggleReady: (ready: boolean) => void;
  starting?: boolean;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onMinimize: () => void;
  onAddBot: (personality?: BotPersonality, name?: string, difficulty?: BotDifficulty) => void;
  onRemoveBot: (botPlayerId: string) => void;
  onFillBots: (targetCount?: number, difficulty?: BotDifficulty | 'mixed') => void;
  onClearBots: () => void;
  connected?: boolean;
}

export function LobbyView({
  roomState, spectatorSocket, hostControlsSocket, friendsSocket, myPlayerId, isVoiceActive, isMuted, voiceUnavailable, voiceConnecting, participantAudio, speakingPeers = {}, onToggleMute,
  onToggleReady, onStartGame, onLeaveRoom, onMinimize, onAddBot, onRemoveBot, onFillBots, onClearBots, connected = true, starting = false,
}: LobbyViewProps) {
  const [panel, setPanel] = useState<'invite' | 'bots' | 'leave' | 'voice' | 'friends' | 'host'>();
  const [copied, setCopied] = useState('');
  const micLabel = voiceConnecting ? 'Connecting microphone…' : !isMuted ? 'Mute microphone' : isVoiceActive ? 'Unmute microphone' : 'Enable microphone';
  const me = roomState.players.find(player => player.id === myPlayerId);
  let vacancies = roomState.config.maxPlayers - roomState.players.length;
  const seats = Array.from({ length: 10 }, (_, index) => ({
    index, player: roomState.players.find(player => player.seatIndex === index),
  })).filter(seat => seat.player || vacancies-- > 0);
  const canStart = connected && Boolean(me?.isHost) && roomState.players.length > 1 && roomState.players.every(player => player.isReady && player.isConnected);
  const link = roomInvite(roomState.code);

  async function copy(value: string, label: string) {
    setCopied(await copyInvite(value) ? `${label} copied.` : 'Select the invite link to copy it.');
  }

  async function share() {
    try {
      await navigator.share({ title: 'PokerCircle invite', url: link });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) void copy(link, 'Link');
    }
  }

  return <main className="club-lobby">
    <header className="club-lobby-head"><div><p>Private table · {roomState.code}</p><h1>{roomState.config.tableName || 'Waiting room'}</h1></div>
      <div className="lobby-header-controls"><button className="club-icon" aria-label="Back to home" onClick={onMinimize}><House size={19}/></button><button className="club-icon" aria-label="Leave table" onClick={() => setPanel('leave')}><LogOut size={19}/></button></div>
    </header>
    <div className="lobby-grid">
      <section aria-label="Seats" className="lobby-seats">
        <h2><Users size={18}/> {roomState.players.length} of {roomState.config.maxPlayers} seats filled</h2>
        <ol>{seats.map(({ player, index: i }) => <li key={i}>
          <span className="club-avatar" data-speaking={Boolean(player && speakingPeers[player.id])} aria-hidden="true">{player?.isBot ? <Bot size={18}/> : player ? ['♠','♥','♣','♦','✦','●'][Number(player.avatar.match(/^avatar-([1-6])$/)?.[1] ?? 1) - 1] : <CircleDot size={15}/>}</span>
          <span><b>{player?.name ?? 'Open seat'}</b><small>{player ? `Seat ${i + 1} · ${formatChips(player.chips)} chips` : `Seat ${i + 1}`}</small></span>
          {player && <div className="lobby-seat-status">
            {player.isHost && <span><Crown size={14}/> Host</span>}
            {!player.isConnected ? <span><WifiOff size={14}/> Away</span> : player.isReady && <span><Check size={14}/> Ready</span>}
            {speakingPeers[player.id] && <span className="voice-sr-only">Speaking</span>}
          </div>}
        </li>)}</ol>
      </section>
      <section className="lobby-controls" aria-label="Table controls">
        <dl><div><dt>Blinds</dt><dd>{formatChips(roomState.config.smallBlind)} / {formatChips(roomState.config.bigBlind)}</dd></div>
          <div><dt>Variant</dt><dd>{roomState.config.variant === 'omaha' ? 'Omaha' : 'Texas Hold’em'}</dd></div>
          <div><dt>Default stack</dt><dd>{formatChips(roomState.config.startingChips)}</dd></div></dl>
        <button className="club-button" onClick={() => { setCopied(''); setPanel('invite'); }}><Link2 size={18}/> Invite friends</button>
        {voiceUnavailable && <p>Voice chat is unavailable in this beta.</p>}
        {onToggleMute && <button className="club-button" disabled={voiceConnecting} onClick={onToggleMute}>{isMuted ? <MicOff size={18}/> : <Mic size={18}/>} {micLabel}</button>}
        {participantAudio && <button className="club-button" onClick={() => setPanel('voice')}>Voice participants</button>}
        {me?.isHost ? <>
          {hostControlsSocket && <button className="club-button" onClick={() => setPanel('host')}>Host controls</button>}
          <button className="club-button" disabled={!connected} onClick={() => setPanel('bots')}><Bot size={18}/> Manage bots</button>
          <button className="club-button club-primary" disabled={!canStart || starting} onClick={onStartGame}><Play size={18}/> {starting ? 'Starting…' : 'Start game'}</button>
          {!canStart && <p>At least two connected players must be ready.</p>}
        </> : <button className="club-button club-primary" disabled={!connected} aria-pressed={Boolean(me?.isReady)} onClick={() => onToggleReady(!me?.isReady)}><Check size={18}/> {me?.isReady ? 'Ready ✓' : 'I’m ready'}</button>}
      </section>
    </div>
    {panel === 'voice' && participantAudio && <VoiceParticipants players={roomState.players.filter(player => !player.isBot && player.id !== myPlayerId)} audio={participantAudio} onClose={() => setPanel(undefined)}/>}
    {panel === 'bots' && <AddBotModal isOpen roomState={roomState} onClose={() => setPanel(undefined)} onAddBot={onAddBot} onRemoveBot={onRemoveBot} onFillBots={onFillBots} onClearBots={onClearBots}/>}
    {panel === 'host' && hostControlsSocket && me?.isHost && <HostControls room={roomState} socket={hostControlsSocket} onClose={() => setPanel(undefined)}/>}
    {panel === 'friends' && friendsSocket && <FriendsSheet socket={friendsSocket} tableOpen initialCode="" onClose={() => setPanel('invite')}/>}
    {panel === 'invite' && <Sheet title="Invite friends" onClose={() => setPanel(undefined)}><div className="club-form">
      <label htmlFor="lobby-invite">Invite link</label><input id="lobby-invite" readOnly value={link} onFocus={event => event.target.select()}/>
      {friendsSocket && <button className="club-button" onClick={() => setPanel('friends')}>Invite a friend</button>}
      <button className="club-button" onClick={() => copy(link, 'Link')}>Copy link</button>
      <button className="club-button" onClick={() => copy(roomState.code, 'Room code')}>Copy room code</button>
      {typeof navigator.share === 'function' && <button className="club-button" onClick={share}>Share invite</button>}
      {copied && <p role="status">{copied}</p>}
      {me?.isHost && spectatorSocket && <SpectatorControls socket={spectatorSocket}/>}
    </div></Sheet>}
    {panel === 'leave' && <Sheet title="Leave this table?" onClose={() => setPanel(undefined)}><p>Your remaining stack returns to your virtual credits.</p>
      <button className="club-button club-primary" disabled={!connected} onClick={onLeaveRoom}>Leave table</button></Sheet>}
  </main>;
}
