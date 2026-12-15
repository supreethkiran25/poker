import { useEffect, useState } from 'react';
import type { GamePublicState, RoomPublicState, ActionType, RoomConfig, BotPersonality, BotDifficulty } from '@poker/shared';
import { formatChips } from '@poker/shared';
import { BookOpen, Bot, History, House, LogOut, MessageSquare, Mic, MicOff, MoreHorizontal, Receipt, Settings, Share2 } from 'lucide-react';
import { TableArena } from '../features/table/TableArena.js';
import { ActionBar } from './ActionBar.js';
import { AddBotModal } from './AddBotModal.js';
import { GameSummaryModal } from './GameSummaryModal.js';
import { HandHistoryModal } from './HandHistoryModal.js';
import { RebuyModal } from './RebuyModal.js';
import { RulesModal } from './RulesModal.js';
import { ShowdownBanner } from './ShowdownBanner.js';
import { TableAlertBanner } from './TableAlertBanner.js';
import { TableSettingsModal } from './TableSettingsModal.js';
import { Sheet } from './ui/Sheet.js';
import { copyInvite, roomInvite } from '../utils/invite.js';
import type { TableAlert } from '../hooks/useSocket.js';

interface PokerTableProps {
  roomState: RoomPublicState;
  gameState: GamePublicState;
  myPlayerId: string;
  isVoiceActive?: boolean;
  voiceUnavailable?: boolean;
  isMuted?: boolean;
  speakingPeers?: Record<string, boolean>;
  tableAlerts?: TableAlert[];
  onToggleMute?: () => void;
  onAction: (type: ActionType, amount?: number) => void;
  onLeaveRoom: () => void;
  onMinimize: () => void;
  onOpenChat?: () => void;
  practice?: boolean;
  actionBlocked?: boolean;
  onRebuyChips?: (amount?: number) => void;
  onReadyForNextHand?: (ready: boolean) => void;
  onDealNextHand?: () => void;
  onUpdateConfig?: (config: Partial<RoomConfig>) => void;
  unreadChatCount?: number;
  onAddBot?: (personality?: BotPersonality, name?: string, difficulty?: BotDifficulty) => void;
  onRemoveBot?: (botPlayerId: string) => void;
  onFillBots?: (targetCount?: number, difficulty?: BotDifficulty | 'mixed') => void;
  onClearBots?: () => void;
}

type Panel = 'menu' | 'invite' | 'bots' | 'ledger' | 'leave' | 'history' | 'rebuy' | 'rules' | 'settings' | 'recap';

export function PokerTable({
  roomState, gameState, myPlayerId, isVoiceActive, isMuted, voiceUnavailable, speakingPeers = {}, tableAlerts = [],
  onToggleMute, onAction, onLeaveRoom, onMinimize, onOpenChat, onRebuyChips, onReadyForNextHand,
  onDealNextHand, onUpdateConfig, unreadChatCount = 0, onAddBot, onRemoveBot, onFillBots, onClearBots,
  practice = false, actionBlocked = false,
}: PokerTableProps) {
  const [panel, setPanel] = useState<Panel>();
  const [seconds, setSeconds] = useState<number | null>(null);
  const [copyState, setCopyState] = useState('');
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
    const expiry = gameState.turnExpiresAt;
    if (!expiry) { setSeconds(null); return; }
    const update = () => setSeconds(Math.max(0, Math.ceil((expiry - Date.now()) / 1000)));
    update();
    const timer = setInterval(update, 400);
    return () => clearInterval(timer);
  }, [gameState.turnExpiresAt]);

  useEffect(() => {
    setPanel(current => !complete && current === 'recap' ? undefined : current);
    if (complete && me?.chips === 0) setPanel(current => current ?? 'rebuy');
  }, [complete, me?.chips]);

  async function copyLink() {
    const copied = await copyInvite(roomInvite(roomState.code));
    setCopyState(copied ? 'Invite copied.' : 'Select the link to copy it.');
  }

  return <div className="table-screen">
    <TableAlertBanner alerts={tableAlerts}/>
    <header className="table-toolbar">
      <div><h1>{practice ? 'Practice table' : roomState.config.tableName || `Table ${roomState.code}`}</h1>
        <small>Hand {gameState.handNumber} · {formatChips(roomState.config.smallBlind)} / {formatChips(roomState.config.bigBlind)}</small>
      </div>
      <div className="table-toolbar-actions">
        {onToggleMute && <button className="club-icon" aria-label={isVoiceActive && !isMuted ? 'Mute microphone' : 'Enable microphone'} onClick={onToggleMute}>{isVoiceActive && !isMuted ? <Mic size={18}/> : <MicOff size={18}/>}</button>}
        {onOpenChat && <button className="club-icon" aria-label="Table chat" onClick={onOpenChat}><MessageSquare size={18}/>{unreadChatCount > 0 && <b className="table-unread">{unreadChatCount}</b>}</button>}
        <button className="club-icon" aria-label="Table menu" onClick={() => setPanel('menu')}><MoreHorizontal size={22}/></button>
      </div>
    </header>
    <TableArena game={gameState} myPlayerId={myPlayerId} speakingPeers={speakingPeers} seconds={seconds}/>
    <footer className="table-actions">
      {result && result.result.winners.length > 0 && <div className="table-result" data-complete={complete} role="status">
        <span>Hand {result.hand}{result.result.potBreakdown.some(pot => pot.winnerIds.length > 1) ? ' · Split pot' : ''}</span>
        <ul>{result.result.winners.map(winner => <li key={winner.playerId}>
          <strong>{winner.playerId === myPlayerId ? 'You won' : `${winner.playerName ?? 'Player'} won`} {formatChips(winner.amount)}</strong>
          {complete && winner.handRank && winner.handRank !== 'Opponents Folded' && <small>{winner.handRank}</small>}
        </li>)}</ul>
      </div>}
      {complete ? <div className="table-next"><strong>Hand {gameState.handNumber} complete</strong><div>
        {gameState.lastHandResult && <button className="club-button" onClick={() => setPanel('recap')}>Recap</button>}
        <button className="club-button club-primary" disabled={actionBlocked || (me?.chips ?? 0) <= 0} onClick={() => {
          if (me?.isHost) onDealNextHand?.();
          else onReadyForNextHand?.(!myReady);
        }}>{me?.isHost ? 'Deal next hand' : myReady ? 'Ready ✓' : 'Ready'}</button>
      </div></div> :
        <ActionBar key={gameState.actionRevision ?? gameState.activePlayerId} onAction={onAction} pot={gameState.pot}
          currentBet={gameState.currentBet} legalActions={gameState.legalActions} blocked={actionBlocked}/>}
    </footer>
    {panel === 'menu' && <Sheet title="Table menu" onClose={close}><div className="club-form">
      {voiceUnavailable && <p>Voice chat is unavailable in this beta.</p>}
      {!practice && <button className="club-button" onClick={() => { setCopyState(''); setPanel('invite'); }}><Share2 size={17}/> Invite friends</button>}
      {canRebuy && <button className="club-button" onClick={() => setPanel('rebuy')}>Add chips</button>}
      {me?.isHost && onAddBot && <button className="club-button" onClick={() => setPanel('bots')}><Bot size={17}/> Manage bots</button>}
      <button className="club-button" onClick={() => setPanel('history')}><History size={17}/> Hand history</button>
      <button className="club-button" onClick={() => setPanel('ledger')}><Receipt size={17}/> Game summary</button>
      <button className="club-button" onClick={() => setPanel('rules')}><BookOpen size={17}/> Game rules</button>
      <button className="club-button" onClick={() => setPanel('settings')}><Settings size={17}/> Table settings</button>
      <button className="club-button" onClick={onMinimize}><House size={17}/> Back to home</button>
      <button className="club-button" onClick={() => setPanel('leave')}><LogOut size={17}/> Leave table</button>
    </div></Sheet>}
    {panel === 'invite' && <Sheet title="Invite friends" onClose={close}><div className="club-form">
      <label htmlFor="table-invite">Table {roomState.code} invite link</label><input id="table-invite" value={roomInvite(roomState.code)} readOnly onFocus={event => event.target.select()}/>
      <button className="club-button" onClick={copyLink}>Copy invite link</button>{copyState && <p role="status">{copyState}</p>}
    </div></Sheet>}
    {panel === 'recap' && complete && gameState.lastHandResult && <ShowdownBanner result={gameState.lastHandResult}
      players={gameState.players} myPlayerId={myPlayerId} isHost={Boolean(me?.isHost)} isReadyForNext={myReady}
      readyPlayerCount={roomState.nextHandReadyPlayerIds?.length ?? 0} totalActivePlayerCount={gameState.players.filter(player => player.chips > 0).length}
      onReadyForNext={() => onReadyForNextHand?.(!myReady)} onDealNext={onDealNextHand} onRebuy={() => setPanel('rebuy')} onClose={close}/>}
    {panel === 'rebuy' && <RebuyModal startingChips={roomState.config.startingChips} practice={practice} isOpen onClose={close}
      onRebuy={amount => { close(); onRebuyChips?.(amount); }} onLeave={() => setPanel('leave')}/>}
    {panel === 'history' && <HandHistoryModal roomCode={roomState.code} onClose={close}/>}
    {panel === 'rules' && <RulesModal onClose={close}/>}
    {panel === 'settings' && <TableSettingsModal roomCode={roomState.code} isHost={Boolean(me?.isHost)} currentTurnTimer={gameState.turnDuration}
      isVoiceActive={isVoiceActive} isMuted={isMuted} onToggleMute={onToggleMute} onUpdateConfig={onUpdateConfig}
      onOpenHistory={() => setPanel('history')} onOpenRules={() => setPanel('rules')} onClose={close}/>}
    {(panel === 'ledger' || panel === 'leave') && <GameSummaryModal mode={panel === 'leave' ? 'LEAVING' : 'IN_GAME'}
      roomCode={roomState.code} myPlayerId={myPlayerId} ledger={roomState.ledger} ledgerSummary={roomState.ledgerSummary}
      practice={practice} onClose={close} onConfirmLeave={onLeaveRoom}/>}
    {panel === 'bots' && onAddBot && onFillBots && onClearBots && <AddBotModal isOpen onClose={close} roomState={roomState} isHandInProgress={!complete}
      onAddBot={onAddBot} onFillBots={onFillBots} onClearBots={onClearBots} onRemoveBot={onRemoveBot}/>}
  </div>;
}
