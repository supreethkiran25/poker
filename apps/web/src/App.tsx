import { lazy, Suspense, useEffect, useState } from 'react';
import { AlertCircle, WifiOff } from 'lucide-react';
import { useAppUpdate } from './hooks/useAppUpdate.js';
import { useSocket } from './hooks/useSocket.js';
import { useVoiceChat } from './hooks/useVoiceChat.js';
import { LandingPage, guestOnboarded } from './pages/LandingPage.js';
import { parseRoomCode } from './utils/invite.js';
import type { RoomConfig } from '@poker/shared';

const CreateRoomModal = lazy(() => import('./components/CreateRoomModal.js').then(module => ({ default: module.CreateRoomModal })));
const JoinTableModal = lazy(() => import('./components/JoinTableModal.js').then(module => ({ default: module.JoinTableModal })));
const LobbyView = lazy(() => import('./components/LobbyView.js').then(module => ({ default: module.LobbyView })));
const PokerTable = lazy(() => import('./components/PokerTable.js').then(module => ({ default: module.PokerTable })));
const ChatAndReactions = lazy(() => import('./components/ChatAndReactions.js').then(module => ({ default: module.ChatAndReactions })));

const routeInvite = () => location.pathname.startsWith('/room/') ? parseRoomCode(location.pathname) ?? '' : '';

export function App() {
  const game = useSocket();
  const applyUpdate = useAppUpdate();
  const { roomState, gameState, playerId, connection } = game;
  const roomCode = roomState?.code;
  const voiceEnabled = roomState?.config.voiceEnabled && localStorage.getItem('pokercircle_disable_voice') !== 'true';
  const voice = useVoiceChat(game.socket, voiceEnabled && game.voiceAvailable !== false ? roomCode : undefined, game.isConnected);
  const [panel, setPanel] = useState<'create' | 'join'>();
  const [inviteCode, setInviteCode] = useState(routeInvite);
  const [guestReady, setGuestReady] = useState(() => guestOnboarded() || Boolean(
    localStorage.getItem('poker_session_token') && !['', 'Player'].includes(localStorage.getItem('poker_player_name') ?? ''),
  ));
  const [chatOpen, setChatOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [lastRead, setLastRead] = useState('');
  const chatEnabled = roomState?.config.chatEnabled === true;
  const lastMessage = game.chatMessages.at(-1)?.id ?? '';
  const lastReadIndex = game.chatMessages.findIndex(message => message.id === lastRead);
  const unreadCount = chatOpen || localStorage.getItem('pokercircle_mute_chat') === 'true'
    ? 0 : game.chatMessages.slice(lastReadIndex + 1).filter(message => message.playerId !== playerId).length;

  useEffect(() => {
    const onPop = () => {
      if (roomCode && !minimized) {
        history.replaceState({}, '', `/room/${roomCode}`);
        return;
      }
      setInviteCode(routeInvite());
      setPanel(undefined);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [roomCode, minimized]);

  useEffect(() => {
    setPanel(undefined);
    setChatOpen(false);
    setMinimized(false);
    const marker = roomCode ? sessionStorage.getItem(`pokercircle_read_${roomCode}`) : null;
    setLastRead(marker ?? '');
  }, [roomCode]);

  useEffect(() => {
    if (!chatOpen || !roomCode || !lastMessage) return;
    setLastRead(lastMessage);
    sessionStorage.setItem(`pokercircle_read_${roomCode}`, lastMessage);
  }, [chatOpen, roomCode, lastMessage]);

  const openChat = chatEnabled ? () => setChatOpen(true) : undefined;
  const connectionMessages = {
    connecting: 'Connecting…',
    restoring: 'Restoring your session…',
    reconnecting: 'Reconnecting…',
    disconnected: 'Connection lost',
    expired: 'Guest session expired',
  };
  const voiceControls = {
    isVoiceActive: voice.isVoiceActive,
    voiceUnavailable: game.voiceAvailable === false,
    isMuted: voice.isMuted,
    speakingPeers: voice.speakingPeers,
    onToggleMute: voiceEnabled && game.voiceAvailable !== false && game.isConnected ? voice.toggleMute : undefined,
  };
  const tableControls = {
    onLeaveRoom: game.leaveRoom,
    onMinimize: () => {
      setChatOpen(false);
      setMinimized(true);
      history.replaceState({}, '', '/');
      window.scrollTo(0, 0);
    },
    onAddBot: game.addBot,
    onRemoveBot: game.removeBot,
    onFillBots: game.fillBots,
    onClearBots: game.clearBots,
  };

  function enterGuest() {
    localStorage.setItem('pokercircle_onboarded', 'true');
    setGuestReady(true);
  }

  function create(name: string, config: RoomConfig, buyIn?: number) {
    game.createRoom(name, config, undefined, buyIn);
  }

  return <div className="min-h-dvh">
    {connection !== 'connected' && <div className="app-connection" role="status">
      <WifiOff size={15}/> {connectionMessages[connection]}
      {connection === 'disconnected' && roomCode && <button onClick={game.reconnect}>Reconnect</button>}
    </div>}
    {(game.errorNotification || voice.micError) && (!panel || voice.micError) &&
      <div className="app-error" role="alert"><AlertCircle size={17}/>{game.errorNotification || voice.micError}</div>}
    {!roomState && game.isConnected && applyUpdate && <div className="app-connection" role="status">PokerCircle update available <button onClick={applyUpdate}>Update</button></div>}
    {(!roomState || minimized) && <LandingPage
      playerName={game.playerName} avatar={game.avatar} connection={connection}
      updateProfile={game.updateProfile} loadActivity={game.loadActivity} submitFeedback={game.submitFeedback} voiceAvailable={game.voiceAvailable}
      onQuickPlayBots={(count, difficulty, buyIn) => game.quickPlayBots(undefined, count, difficulty, buyIn)}
      onOpenCreate={() => setPanel('create')} onOpenJoin={() => setPanel('join')}
      onReconnect={game.reconnect} onStartNewGuest={game.startNewGuest}
      guestReady={guestReady} onGuestReady={enterGuest} inviteCode={roomState ? '' : inviteCode}
      activeTable={roomState ? {
        title: game.practice ? 'Practice table' : roomState.config.tableName || `Table ${roomState.code}`,
        resume: () => {
          history.replaceState({}, '', `/room/${roomState.code}`);
          setMinimized(false);
          window.scrollTo(0, 0);
        },
      } : undefined}
    />}
    {roomState && !minimized && <Suspense fallback={<p className="app-loading" role="status">Loading table…</p>}>
      {(!gameState || gameState.phase === 'WAITING_FOR_PLAYERS') ?
        <LobbyView roomState={roomState} myPlayerId={playerId} {...voiceControls} {...tableControls}
          connected={game.isConnected} onToggleReady={game.toggleReady} onStartGame={game.startGame} /> :
        <PokerTable roomState={roomState} gameState={gameState} myPlayerId={playerId} {...voiceControls} {...tableControls}
          practice={game.practice} actionBlocked={game.actionPending || !game.isConnected}
          tableAlerts={game.tableAlerts} onAction={game.sendAction} onOpenChat={openChat}
          onRebuyChips={game.rebuyChips} onReadyForNextHand={game.readyForNextHand} onDealNextHand={game.dealNextHand}
          onUpdateConfig={game.updateRoomConfig} unreadChatCount={unreadCount} />}
      {chatEnabled && <ChatAndReactions messages={game.chatMessages} reactions={game.floatingReactions}
        reactionsEnabled={roomState.config.reactionsEnabled} connected={game.isConnected} onSendMessage={game.sendChat} onSendReaction={game.sendReaction} isOpen={chatOpen} onClose={() => setChatOpen(false)} />}
    </Suspense>}
    {panel === 'create' && !roomState && <Suspense fallback={null}><CreateRoomModal initialName={game.playerName} connected={game.isConnected} voiceAvailable={game.voiceAvailable} error={game.errorNotification}
      onClose={() => setPanel(undefined)} onCreate={create} /></Suspense>}
    {panel === 'join' && !roomState && <Suspense fallback={null}><JoinTableModal initialCode={inviteCode}
      playerName={game.playerName} connected={game.isConnected} error={game.errorNotification}
      onClose={() => setPanel(undefined)} onJoin={(code, name, buyIn) => game.joinRoom(code, name, undefined, buyIn)}/></Suspense>}
  </div>;
}
