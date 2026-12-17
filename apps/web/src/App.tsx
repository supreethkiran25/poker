import { defaultAppearance } from './components/AppearanceSheet.js';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AlertCircle, WifiOff } from 'lucide-react';
import { useAppUpdate } from './hooks/useAppUpdate.js';
import { useSocket } from './hooks/useSocket.js';
import { useVoiceChat } from './hooks/useVoiceChat.js';
import { LandingPage, guestOnboarded } from './pages/LandingPage.js';
import { PrototypeStudio } from './pages/PrototypeStudio.js';
import { parseRoomCode } from './utils/invite.js';
import { appLifecycle } from './utils/appLifecycle.js';
import { browsingPath, isMobileLayout, isTouchLayout, restoreDestinationScroll, tableReturnPath, useMobileLayout } from './utils/mobileNavigation.js';
import type { RoomConfig } from '@poker/shared';

const CreateRoomModal = lazy(() => import('./components/CreateRoomModal.js').then(module => ({ default: module.CreateRoomModal })));
const JoinTableModal = lazy(() => import('./components/JoinTableModal.js').then(module => ({ default: module.JoinTableModal })));
const LobbyView = lazy(() => import('./components/LobbyView.js').then(module => ({ default: module.LobbyView })));
const PokerTable = lazy(() => import('./components/PokerTable.js').then(module => ({ default: module.PokerTable })));
const ChatAndReactions = lazy(() => import('./components/ChatAndReactions.js').then(module => ({ default: module.ChatAndReactions })));

const routeInvite = () => location.pathname.startsWith('/room/') ? parseRoomCode(location.pathname) ?? '' : '';

export function App() {
  const game = useSocket();
  const [legacyReducedMotion] = useState(() => localStorage.getItem('pokercircle_reduce_motion') === 'true');
  const appearance = game.appearance ?? defaultAppearance;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.felt = appearance.felt;
    root.dataset.cardBack = appearance.back;
    root.dataset.fourColor = String(appearance.fourColor);
    root.dataset.largerCards = String(appearance.largerCards);
    root.classList.toggle('reduce-motion', game.appearance?.reducedMotion ?? legacyReducedMotion);
  }, [appearance, game.appearance, legacyReducedMotion]);
  const mobile = useMobileLayout();
  const applyUpdate = useAppUpdate();
  const { roomState, gameState, playerId, connection } = game;
  const roomCode = roomState?.code;
  const voiceEnabled = roomState?.config.voiceEnabled && localStorage.getItem('pokercircle_disable_voice') !== 'true';
  const voiceSupported = window.isSecureContext && typeof RTCPeerConnection === 'function' && Boolean(navigator.mediaDevices?.getUserMedia);
  const voiceAllowed = Boolean(voiceEnabled && game.voiceAvailable === true && voiceSupported);
  const voice = useVoiceChat(game.socket, voiceAllowed ? roomCode : undefined, game.isConnected);
  const [showPresets, setShowPresets] = useState(false);
  const [createClubId, setCreateClubId] = useState<string>();
  const [panel, setPanel] = useState<'create' | 'join'>();
  const [inviteCode, setInviteCode] = useState(routeInvite);
  const [guestReady, setGuestReady] = useState(() => guestOnboarded() || Boolean(
    localStorage.getItem('poker_session_token') && !['', 'Player'].includes(localStorage.getItem('poker_player_name') ?? ''),
  ));
  const [online, setOnline] = useState(() => navigator.onLine);
  const autoInvite = useRef('');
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
      if (isMobileLayout() && roomCode) {
        setChatOpen(false);
        const showingTable = location.pathname === `/room/${roomCode}`;
        setMinimized(!showingTable);
        if (!showingTable) restoreDestinationScroll(browsingPath());
        return;
      }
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

  useEffect(() => {
    const updateNetwork = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateNetwork);
    window.addEventListener('offline', updateNetwork);
    return () => {
      window.removeEventListener('online', updateNetwork);
      window.removeEventListener('offline', updateNetwork);
    };
  }, []);

  useEffect(() => {
    if (!isTouchLayout() || !inviteCode || !guestReady || !game.isConnected || roomCode ||
        autoInvite.current === inviteCode || game.roomRequest || panel) return;
    autoInvite.current = inviteCode;
    game.joinRoom(inviteCode, game.playerName);
    setPanel('join');
  }, [inviteCode, guestReady, game.isConnected, roomCode, game.roomRequest, game.joinRoom, game.playerName, panel]);

  useEffect(() => {
    const recover = () => {
      if (!document.hidden && navigator.onLine && game.connection === 'disconnected') game.reconnect();
    };
    document.addEventListener('visibilitychange', recover);
    window.addEventListener('online', recover);
    return () => {
      document.removeEventListener('visibilitychange', recover);
      window.removeEventListener('online', recover);
    };
  }, [game.connection, game.reconnect]);

  const lifecycle = appLifecycle({
    connection, online, room: Boolean(roomState), minimized, guest: guestReady,
    phase: gameState?.phase, myTurn: gameState?.activePlayerId === playerId,
    request: game.roomRequest, unavailable: Boolean(inviteCode && game.errorNotification && !roomState),
  });
  const restoringSeat = mobile && !roomState && ['connecting','restoring'].includes(connection)
    && Boolean(localStorage.getItem('poker_active_room_code'));
  const openChat = chatEnabled ? () => setChatOpen(true) : undefined;
  const connectionMessages = {
    connecting: 'Connecting…',
    restoring: 'Restoring your session…',
    reconnecting: 'Reconnecting…',
    disconnected: 'Connection lost',
    inactive: 'Guest profile paused after inactivity',
    expired: 'Guest session unavailable',
  };
  const voiceControls = {
    isVoiceActive: voice.isVoiceActive,
    voiceUnavailable: game.voiceAvailable === false || Boolean(voiceEnabled && !voiceSupported),
    voiceConnecting: voice.connecting || (voiceAllowed && !game.isConnected),
    participantAudio: voiceAllowed ? { muted: voice.locallyMuted, toggle: voice.toggleParticipant } : undefined,
    isMuted: voice.isMuted,
    speakingPeers: voice.speakingPeers,
    onToggleMute: voiceAllowed ? voice.toggleMute : undefined,
  };
  const tableControls = {
    hostControlsSocket: game.hostControlsAvailable ? game.socket ?? undefined : undefined,
    spectatorSocket: game.spectatorsAvailable ? game.socket ?? undefined : undefined,
    onLeaveRoom: () => {
      voice.stopVoice();
      game.leaveRoom();
    },
    onMinimize: () => {
      setChatOpen(false);
      setMinimized(true);
      const path = isMobileLayout() ? tableReturnPath() : '/';
      history.replaceState({}, '', path);
      if (isMobileLayout()) restoreDestinationScroll(path);
      else window.scrollTo(0, 0);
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
    game.createRoom(name, config, undefined, buyIn, createClubId);
  }

  return <div className="min-h-dvh" data-app-state={lifecycle}>
    {(!online || connection !== 'connected') && <div className="app-connection" role="status">
      <WifiOff size={15}/> {online ? (connection === 'connected' ? '' : connectionMessages[connection]) : 'Offline. Reconnecting when you’re back online…'}
      {connection === 'disconnected' && roomCode && <button onClick={game.reconnect}>Reconnect</button>}
    </div>}
    {(game.errorNotification || voice.micError || voice.connectionError) && (!panel || voice.micError) &&
      <div className="app-error" role="alert"><AlertCircle size={17}/>{game.errorNotification || voice.micError || 'Voice connection interrupted. Check your network.'}</div>}
    {!roomState && game.isConnected && applyUpdate && <div className="app-connection" role="status">PokerCircle update available <button onClick={applyUpdate}>Update</button></div>}
    {!restoringSeat && <div hidden={Boolean(roomState && !minimized)}><LandingPage
      guestId={playerId} playerName={game.playerName} avatar={game.avatar} connection={connection}
      friendsSocket={game.socialAvailable ? game.socket ?? undefined : undefined}
      onJoinFriendTable={code => game.joinRoom(code, game.playerName)}
      updateProfile={game.updateProfile} loadActivity={game.loadActivity} submitFeedback={game.submitFeedback} voiceAvailable={game.voiceAvailable}
      pending={game.roomRequest} error={game.errorNotification}
      autoInvite={Boolean(inviteCode && isTouchLayout() && !guestReady)}
      onQuickPlayBots={(count, difficulty, buyIn) => game.quickPlayBots(undefined, count, difficulty, buyIn)}
      inboxSocket={game.inboxAvailable ? game.socket ?? undefined : undefined}
      statisticsAvailable={game.statisticsAvailable}
      appearance={game.appearance !== undefined ? appearance : undefined}
      saveAppearance={async settings => {
        try { return Boolean((await game.socket?.timeout(4000).emitWithAck('appearance:save', settings))?.ok); }
        catch { return false; }
      }}
      replaySocket={game.replayAvailable ? game.socket ?? undefined : undefined}
      spectatorSocket={game.spectatorsAvailable ? game.socket ?? undefined : undefined}
      clubsSocket={game.clubsAvailable ? game.socket ?? undefined : undefined}
      onCreateClubTable={clubId => { setCreateClubId(clubId); setShowPresets(false); setPanel('create'); }}
      onOpenGameNight={(clubId, nightId, config) => game.createRoom(game.playerName, config, undefined, config.startingChips, clubId, nightId)}
      onOpenPresets={game.presetsAvailable ? () => { setCreateClubId(undefined); setShowPresets(true); setPanel('create'); } : undefined}
      onOpenCreate={() => { setCreateClubId(undefined); setShowPresets(false); setPanel('create'); }} onOpenJoin={() => setPanel('join')}
      onReconnect={game.reconnect} onRecoverGuest={game.recoverGuest} onStartNewGuest={() => { setGuestReady(false); game.startNewGuest(); }}
      guestReady={guestReady} onGuestReady={enterGuest} inviteCode={roomState ? '' : inviteCode}
      activeTable={roomState ? {
        title: game.practice ? 'Practice table' : roomState.config.tableName || `Table ${roomState.code}`,
        resume: () => {
          const path = `/room/${roomState.code}`;
          if (isMobileLayout()) history.pushState({}, '', path);
          else history.replaceState({}, '', path);
          setMinimized(false);
          window.scrollTo(0, 0);
        },
      } : undefined}
    /></div>}
    {roomState && !minimized && <Suspense fallback={<p className="app-loading" role="status">Loading table…</p>}>
      {(!gameState || gameState.phase === 'WAITING_FOR_PLAYERS') ?
        <LobbyView friendsSocket={game.socialAvailable ? game.socket ?? undefined : undefined} roomState={roomState} myPlayerId={playerId} {...voiceControls} {...tableControls}
          connected={game.isConnected && online} starting={game.roomRequest === 'start'} onToggleReady={game.toggleReady} onStartGame={game.startGame} /> :
        <PokerTable roomState={roomState} gameState={gameState} myPlayerId={playerId} {...voiceControls} {...tableControls}
          onSitOut={game.sitOutAvailable && game.isConnected ? value => game.socket?.emit('player:sit-out', value) : undefined}
          practice={game.practice} actionBlocked={game.actionPending || !game.isConnected || !online}
          actionPending={game.actionPending} leaving={game.roomRequest === 'leave'}
          tableAlerts={game.tableAlerts} onAction={game.sendAction} onOpenChat={openChat}
          onRebuyChips={game.rebuyChips} onReadyForNextHand={game.readyForNextHand} onDealNextHand={game.dealNextHand}
          onUpdateConfig={game.updateRoomConfig} unreadChatCount={unreadCount} />}
      {chatEnabled && <ChatAndReactions messages={game.chatMessages} reactions={game.floatingReactions}
        reactionsEnabled={roomState.config.reactionsEnabled} connected={game.isConnected} onSendMessage={game.sendChat} onSendReaction={game.sendReaction} isOpen={chatOpen} onClose={() => setChatOpen(false)} />}
    </Suspense>}
    {panel === 'create' && !roomState && <Suspense fallback={null}><CreateRoomModal showPresets={showPresets} presetsSocket={game.presetsAvailable ? game.socket ?? undefined : undefined} initialName={game.playerName} connected={game.isConnected && online} pending={game.roomRequest === 'create'} voiceAvailable={game.voiceAvailable} error={game.errorNotification}
      onClose={() => setPanel(undefined)} onCreate={create} /></Suspense>}
    {panel === 'join' && !roomState && <Suspense fallback={null}><JoinTableModal initialCode={inviteCode}
      playerName={game.playerName} connected={game.isConnected && online} pending={game.roomRequest === 'join'} error={game.errorNotification}
      onClose={() => setPanel(undefined)} onJoin={(code, name, buyIn) => game.joinRoom(code, name, undefined, buyIn)}/></Suspense>}
  </div>;
}
