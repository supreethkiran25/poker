import { PracticeGuide } from './PokerTutorial.js';
import { HostControls } from './HostControls.js';
import { SpectatorControls } from './SpectatorSheet.js';
import type { Socket } from 'socket.io-client';
import { VoiceParticipants, type ParticipantAudio } from './VoiceParticipants.js';
import { TurnCountdown } from '../features/table/TurnCountdown.js';
import { HandRecap } from '../features/table/HandRecap.js';
import { useMobileLayout } from '../utils/mobileNavigation.js';
import { useEffect, useState } from 'react';
import type { GamePublicState, RoomPublicState, ActionType, RoomConfig, BotPersonality, BotDifficulty } from '@poker/shared';
import { formatChips } from '@poker/shared';
import { ArrowLeft, BookOpen, Bot, History, House, LoaderCircle, LogOut, MessageSquare, Mic, MicOff, MoreHorizontal, Receipt, Settings, Share2 } from 'lucide-react';
import { soundManager } from '../audio/sound-manager.js';
import { TableArena } from '../features/table/TableArena.js';
import { GameArenaV2 } from '../features/table/GameArenaV2.js';

import { ActionBar } from './ActionBar.js';
import { AddBotModal } from './AddBotModal.js';
import { GameSummaryModal } from './GameSummaryModal.js';
import { HandHistoryModal } from './HandHistoryModal.js';
import { RebuyModal } from './RebuyModal.js';
import { RulesModal } from './RulesModal.js';
import { TableAlertBanner } from './TableAlertBanner.js';
import { TableSettingsModal } from './TableSettingsModal.js';
import { Sheet } from './ui/Sheet.js';
import { copyInvite, roomInvite } from '../utils/invite.js';
import type { TableAlert } from '../hooks/useSocket.js';

interface PokerTableProps {
  roomState: RoomPublicState;
  spectatorSocket?: Socket;
  hostControlsSocket?: Socket;
  gameState: GamePublicState;
  myPlayerId: string;
  isVoiceActive?: boolean;
  voiceUnavailable?: boolean;
  voiceConnecting?: boolean;
  participantAudio?: ParticipantAudio;
  isMuted?: boolean;
  speakingPeers?: Record<string, boolean>;
  tableAlerts?: TableAlert[];
  onToggleMute?: () => void;
  onAction: (type: ActionType, amount?: number) => void;
  onLeaveRoom: () => void;
  onMinimize: () => void;
  onOpenChat?: () => void;
  practice?: boolean;
  actionPending?: boolean;
  leaving?: boolean;
  actionBlocked?: boolean;
  onRebuyChips?: (amount?: number) => void;
  onSitOut?: (value: boolean) => void;
  onReadyForNextHand?: (ready: boolean) => void;
  onDealNextHand?: () => void;
  onUpdateConfig?: (config: Partial<RoomConfig>) => void;
  unreadChatCount?: number;
  onAddBot?: (personality?: BotPersonality, name?: string, difficulty?: BotDifficulty) => void;
  onRemoveBot?: (botPlayerId: string) => void;
  onFillBots?: (targetCount?: number, difficulty?: BotDifficulty | 'mixed') => void;
  onClearBots?: () => void;
}

type Panel = 'menu' | 'invite' | 'bots' | 'ledger' | 'leave' | 'history' | 'rebuy' | 'rules' | 'settings' | 'recap' | 'players' | 'voice' | 'host' | 'guide';

export function PokerTable({
  roomState, spectatorSocket, hostControlsSocket, gameState, myPlayerId, isVoiceActive, isMuted, voiceUnavailable, voiceConnecting, participantAudio, speakingPeers = {}, tableAlerts = [],
  onSitOut, actionPending, leaving, onToggleMute, onAction, onLeaveRoom, onMinimize, onOpenChat, onRebuyChips, onReadyForNextHand,
  onDealNextHand, onUpdateConfig, unreadChatCount = 0, onAddBot, onRemoveBot, onFillBots, onClearBots,
  practice = false, actionBlocked = false,
}: PokerTableProps) {
  const mobile = useMobileLayout();
  const [inspectedId, setInspectedId] = useState<string>();
  const someoneSpeaking = Object.values(speakingPeers).some(Boolean);
  useEffect(() => {
    soundManager.setVoiceDucking(someoneSpeaking);
  }, [someoneSpeaking]);
  const inspected = gameState.players.find(player => player.id === inspectedId);
  const [panel, setPanel] = useState<Panel>();
  const [copyState, setCopyState] = useState('');
  const micLabel = voiceConnecting ? 'Connecting microphone…' : !isMuted ? 'Mute microphone' : isVoiceActive ? 'Unmute microphone' : 'Enable microphone';
  const me = gameState.players.find(player => player.id === myPlayerId);
  const complete = gameState.phase === 'HAND_COMPLETE';
  const [previousResult, setPreviousResult] = useState<{ hand: number; result: NonNullable<GamePublicState['lastHandResult']> }>();
  const result = complete && gameState.lastHandResult
    ? { hand: gameState.handNumber, result: gameState.lastHandResult }
    : previousResult;
  useEffect(() => {
    if (complete && gameState.lastHandResult) setPreviousResult({ hand: gameState.handNumber, result: gameState.lastHandResult });
  }, [complete, gameState.handNumber, gameState.lastHandResult]);
  const myReady = roomState.nextHandReadyPlayerIds?.includes(myPlayerId) ?? false;
  const canRebuy = Boolean(me && (me.chips === 0 || me.hasFolded || complete));
  const close = () => setPanel(undefined);

  useEffect(() => {
    if (!mobile && complete && me?.chips === 0) setPanel(current => current ?? 'rebuy');
  }, [complete, me?.chips, mobile]);

  async function copyLink() {
    const copied = await copyInvite(roomInvite(roomState.code));
    setCopyState(copied ? 'Invite copied.' : 'Select the link to copy it.');
  }

  const actingPlayer = gameState.players.find(player => player.id === gameState.activePlayerId);

  const legacy = typeof localStorage !== 'undefined' && localStorage.getItem('poker_legacy_arena') === 'true';
  return <div className="table-screen" data-mobile={mobile} data-scene={!legacy}>
    <TableAlertBanner alerts={tableAlerts}/>
    <header className="table-toolbar">
      {mobile && <button className="club-icon" aria-label="Back to lobby screens" onClick={onMinimize}><ArrowLeft size={18}/></button>}
      <div className="table-title"><h1>{practice ? 'Practice table' : roomState.config.tableName || `Table ${roomState.code}`}</h1>
        <small>Hand {gameState.handNumber} · {formatChips(roomState.config.smallBlind)} / {formatChips(roomState.config.bigBlind)}</small>
      </div>
      <div className="table-toolbar-actions">
        {onToggleMute && <button className="club-icon table-microphone" aria-label={micLabel} title={micLabel}
          disabled={voiceConnecting} aria-busy={voiceConnecting} onClick={onToggleMute}>
          {voiceConnecting ? <LoaderCircle size={18}/> : isMuted ? <MicOff size={18}/> : <Mic size={18}/>}
        </button>}
        {onOpenChat && <button className="club-icon" aria-label="Table chat" onClick={onOpenChat}><MessageSquare size={18}/>{unreadChatCount > 0 && <b className="table-unread">{unreadChatCount}</b>}</button>}
        <button className="club-icon" aria-label="Table menu" onClick={() => setPanel('menu')}><MoreHorizontal size={22}/></button>
        <button className={mobile ? 'club-icon' : 'club-button table-leave'} aria-label="Leave table" title="Leave table" onClick={() => setPanel('leave')}>
          <LogOut size={18} aria-hidden="true"/>{!mobile && ' Leave'}
        </button>
      </div>
    </header>
    {legacy ? (
      <TableArena roomCode={roomState.code} game={gameState} myPlayerId={myPlayerId} speakingPeers={speakingPeers} mutedPeers={participantAudio?.muted} mobile={mobile} onInspect={player => setInspectedId(player.id)}/>
    ) : (
      <GameArenaV2 roomCode={roomState.code} game={gameState} myPlayerId={myPlayerId} speakingPeers={speakingPeers} mutedPeers={participantAudio?.muted} mobile={mobile} onInspect={player => setInspectedId(player.id)}/>
    )}
    <footer className="table-actions" data-complete={complete} data-acting={gameState.legalActions.length > 0}>
      {legacy && mobile && !complete && actingPlayer && <div className="table-waiting">
        <span role={actionPending ? 'status' : undefined}>{actionPending ? 'Sending action…' : actingPlayer.id === myPlayerId ? 'Your turn' : `${actingPlayer.name} to act`}</span>
        {gameState.turnExpiresAt && <TurnCountdown key={gameState.turnExpiresAt} endsAt={gameState.turnExpiresAt} playerName={actingPlayer.id === myPlayerId ? 'You' : actingPlayer.name}/>}
      </div>}
      {actionPending && (!mobile || !legacy) && <p className="table-pending" role="status">Sending action…</p>}
      {(!mobile || complete) && result && result.result.winners.length > 0 && <div className="table-result" data-complete={complete} role="status">
        <span>Hand {result.hand}{result.result.potBreakdown.some(pot => pot.winnerIds.length > 1) ? ' · Split pot' : ''}</span>
        <ul>{result.result.winners.map(winner => <li key={winner.playerId}>
          <strong>{winner.playerId === myPlayerId ? 'You won' : `${winner.playerName ?? 'Player'} won`} {formatChips(winner.amount)}</strong>
          {complete && winner.handRank && winner.handRank !== 'Opponents Folded' && <small>{winner.handRank}</small>}
        </li>)}</ul>
      </div>}
      {complete ? <div className="table-next"><strong>Hand {gameState.handNumber} complete</strong><div>
        {gameState.lastHandResult && <button className="club-button" onClick={() => setPanel('recap')}>Recap</button>}
        {mobile && me?.chips === 0 ?
          <button className="club-button club-primary" onClick={() => setPanel('rebuy')}>Add chips</button> :
          <button className="club-button club-primary" disabled={actionBlocked || (me?.chips ?? 0) <= 0} onClick={() => {
          if (me?.isHost) onDealNextHand?.();
          else onReadyForNextHand?.(!myReady);
        }}>{me?.isHost ? 'Deal next hand' : myReady ? 'Ready ✓' : 'Ready'}</button>}
      </div></div> :
        <ActionBar key={gameState.actionRevision ?? gameState.activePlayerId} onAction={onAction} pot={gameState.pot}
          mobile={mobile} contextual={!legacy} endsAt={gameState.turnExpiresAt} currentBet={gameState.currentBet} smallBlind={roomState.config.smallBlind} legalActions={gameState.legalActions} blocked={actionBlocked}/>}
    </footer>
    {panel === 'menu' && <Sheet title="Table menu" onClose={close}><div className="club-form">
      {practice && <button className="club-button" onClick={() => setPanel('guide')}>Practice guide</button>}
      {voiceUnavailable && <p>Voice chat is unavailable in this beta.</p>}
      {!practice && <button className="club-button" onClick={() => { setCopyState(''); setPanel('invite'); }}><Share2 size={17}/> Invite friends</button>}
      {!practice && me?.isHost && hostControlsSocket && <button className="club-button" onClick={() => setPanel('host')}>Host controls</button>}
      {onSitOut && me && <button className="club-button" onClick={() => { onSitOut(!me.sittingOut); close(); }}>
        {me.sittingOut ? 'Return next hand' : 'Sit out next hand'}
      </button>}
      {canRebuy && <button className="club-button" onClick={() => setPanel('rebuy')}>Add chips</button>}
      {me?.isHost && onAddBot && <button className="club-button" onClick={() => setPanel('bots')}><Bot size={17}/> Manage bots</button>}
      <button className="club-button" onClick={() => setPanel('settings')}><Settings size={17}/> Table settings</button>
      {mobile && result && !complete && <button className="club-button" onClick={() => setPanel('recap')}>Previous hand</button>}
      <details className="club-advanced"><summary>History and table information</summary><div className="club-form">
      {mobile && <button className="club-button" onClick={() => setPanel('players')}>Players</button>}
      <button className="club-button" onClick={() => setPanel('history')}><History size={17}/> Hand history</button>
      <button className="club-button" onClick={() => setPanel('ledger')}><Receipt size={17}/> Game summary</button>
      <button className="club-button" onClick={() => setPanel('rules')}><BookOpen size={17}/> Game rules</button>
      {participantAudio && !practice && gameState.players.some(player => player.id !== myPlayerId && !player.isBot) && <button className="club-button" onClick={() => setPanel('voice')}>Voice participants</button>}
      </div></details>
      {!mobile && <button className="club-button" onClick={onMinimize}><House size={17}/> Back to home</button>}
    </div></Sheet>}
    {panel === 'guide' && <PracticeGuide game={gameState} onClose={close}/>}
    {panel === 'host' && hostControlsSocket && me?.isHost && <HostControls room={roomState} socket={hostControlsSocket} onClose={close}/>}
    {panel === 'voice' && participantAudio && <VoiceParticipants players={gameState.players.filter(player => !player.isBot && player.id !== myPlayerId)} audio={participantAudio} onClose={close}/>}
    {inspected && <Sheet title={inspected.id === myPlayerId ? 'Your seat' : inspected.name} onClose={() => setInspectedId(undefined)}>
      <dl className="club-summary-values">
        <div><dt>Stack</dt><dd>{formatChips(inspected.chips)}</dd></div>
        <div><dt>Committed</dt><dd>{formatChips(inspected.currentBet)}</dd></div>
        <div><dt>Status</dt><dd>{inspected.hasFolded ? 'Folded' : inspected.isAllIn ? 'All-in' :
          !inspected.isConnected ? 'Disconnected' : inspected.isTurn ? 'To act' : 'At table'}</dd></div>
      </dl>
      {participantAudio && !inspected.isBot && inspected.id !== myPlayerId && (
        <div className="club-actions">
          <button
            type="button"
            className="club-button"
            onClick={() => participantAudio.toggle(inspected.id)}
          >
            {participantAudio.muted[inspected.id] ? 'Unmute voice' : 'Mute voice'}
          </button>
        </div>
      )}
    </Sheet>}
    {panel === 'players' && <Sheet title="Players" onClose={close}>
      <ul className="club-roster">{gameState.players.map(player =>
        <li key={player.id}>
          <div><strong>{player.id === myPlayerId ? 'You' : player.name}</strong>
            <small>{player.hasFolded ? 'Folded' : player.isTurn ? 'To act' : player.isConnected ? 'At table' : 'Disconnected'}</small></div>
          <strong>{formatChips(player.chips)}</strong>
        </li>
      )}</ul>
    </Sheet>}
    {panel === 'invite' && <Sheet title="Invite friends" onClose={close}><div className="club-form">
      <label htmlFor="table-invite">Table {roomState.code} invite link</label><input id="table-invite" value={roomInvite(roomState.code)} readOnly onFocus={event => event.target.select()}/>
      <button className="club-button" onClick={copyLink}>Copy invite link</button>{copyState && <p role="status">{copyState}</p>}
      {me?.isHost && spectatorSocket && <SpectatorControls socket={spectatorSocket}/>}
    </div></Sheet>}
    {panel === 'recap' && result?.result &&
      <HandRecap result={result.result} localId={myPlayerId} onClose={close}/>}
    {panel === 'rebuy' && <RebuyModal practice={practice} onClose={close}
      onRebuy={amount => { close(); onRebuyChips?.(amount); }}/>}
    {panel === 'history' && <HandHistoryModal roomCode={roomState.code} onClose={close}/>}
    {panel === 'rules' && <RulesModal onClose={close}/>}
    {panel === 'settings' && <TableSettingsModal config={roomState.config} isHost={Boolean(me?.isHost)}
      isVoiceActive={isVoiceActive} isMuted={isMuted} onToggleMute={voiceConnecting ? undefined : onToggleMute} onUpdateConfig={onUpdateConfig}
      onClose={close}/>}
    {(panel === 'ledger' || panel === 'leave') && <GameSummaryModal mode={panel === 'leave' ? 'LEAVING' : 'IN_GAME'}
      roomCode={roomState.code} myPlayerId={myPlayerId} ledger={roomState.ledger} ledgerSummary={roomState.ledgerSummary}
      practice={practice} pending={leaving} onClose={close} onConfirmLeave={onLeaveRoom}/>}
    {panel === 'bots' && onAddBot && onFillBots && onClearBots && <AddBotModal isOpen onClose={close} roomState={roomState} isHandInProgress={!complete}
      onAddBot={onAddBot} onFillBots={onFillBots} onClearBots={onClearBots} onRemoveBot={onRemoveBot}/>}
  </div>;
}
