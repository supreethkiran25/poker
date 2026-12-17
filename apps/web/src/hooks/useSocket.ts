import { presentChips } from '../features/table/chipPresentation.js';
import type { Appearance } from '../components/AppearanceSheet.js';
import { createDraftKeys, joinDraftKeys } from './useMobileDraft.js';
import { useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import type {
  RoomPublicState,
  GamePublicState,
  ChatMessage,
  ReactionItem,
  ActionType,
  RoomConfig,
  BotPersonality,
  BotDifficulty,
} from '@poker/shared';
import { isMobileLayout, rememberTableOrigin, tableReturnPath } from '../utils/mobileNavigation.js';
import { soundManager } from '../audio/sound-manager.js';
import { configureWalletReload, receiveWalletBalance } from '../utils/accountWallet.js';

export type RoomRequest = 'create' | 'join' | 'practice' | 'start' | 'leave';
export type ConnectionState = 'connecting' | 'restoring' | 'connected' | 'reconnecting' | 'disconnected' | 'inactive' | 'expired';
export interface Activity {
  statistics?: {
    hands: number; won: number; showdowns: number; showdownWins: number;
    playingMs: number; timedHands: number; tables: number; ranks: { name: string; count: number }[];
  };
  sessions: { room_id: string; room_code: string; practice: number; hands: number; last_hand: number }[];
  hands: { id: string; room_code: string; hand_number: number; total_pot: number; created_at: number; practice: number; replay_available?: number }[];
  credits: { id: number; delta: number; reason: string; created_at: number }[];
}

export interface FloatingReaction extends ReactionItem {
  key: string;
}

export interface TableAlert {
  id: string;
  type: 'INFO' | 'LEAVE' | 'DISCONNECT' | 'RECONNECT' | 'REBUY';
  message: string;
  timestamp: number;
}

export function useSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomPublicState | null>(null);
  const [gameState, setGameState] = useState<GamePublicState | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [errorNotification, setErrorNotification] = useState<string | null>(null);
  const [tableAlerts, setTableAlerts] = useState<TableAlert[]>([]);

  const [playerId, setPlayerId] = useState(() => localStorage.getItem('poker_player_id') || '');
  const [inboxAvailable, setInboxAvailable] = useState(false);
  const [appearance, setAppearance] = useState<Appearance | null>();
  const [hostControlsAvailable, setHostControlsAvailable] = useState(false);
  const [presetsAvailable, setPresetsAvailable] = useState(false);
  const [sitOutAvailable, setSitOutAvailable] = useState(false);
  const [statisticsAvailable, setStatisticsAvailable] = useState(false);
  const [replayAvailable, setReplayAvailable] = useState(false);
  const [spectatorsAvailable, setSpectatorsAvailable] = useState(false);
  const [clubsAvailable, setClubsAvailable] = useState(false);
  const [socialAvailable, setSocialAvailable] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState<boolean>();
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [practice, setPractice] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const actionPendingRef = useRef(false);
  const [roomRequest, setRoomRequest] = useState<RoomRequest>();
  const requestRef = useRef<RoomRequest>();
  const requestTimer = useRef<ReturnType<typeof setTimeout>>();
  const finishRequest = useCallback(() => {
    clearTimeout(requestTimer.current);
    requestRef.current = undefined;
    setRoomRequest(undefined);
  }, []);
  const beginRequest = useCallback((request: RoomRequest) => {
    if (!socketRef.current?.connected || !readyRef.current || requestRef.current) return false;
    requestRef.current = request;
    setRoomRequest(request);
    setErrorNotification(null);
    requestTimer.current = setTimeout(() => {
      finishRequest();
      setErrorNotification('No response from the table. Check your connection before retrying.');
    }, 10000);
    return true;
  }, [finishRequest]);
  const readyRef = useRef(false);
  const foregroundLaunch = useRef(true);
  const resumeToken = useRef<string | undefined>(undefined);
  const [sessionToken, setSessionToken] = useState<string>(() => localStorage.getItem('poker_session_token') || '');
  const [playerName, setPlayerName] = useState<string>(() => localStorage.getItem('poker_player_name') || 'Player');
  const [avatar, setAvatar] = useState<string>(() => localStorage.getItem('poker_avatar') || 'avatar-1');

  // Track turn to play sound only on transition to my turn
  const prevIsTurnRef = useRef(false);
  const roomStateRef = useRef<RoomPublicState | null>(null);
  const prevGameStateRef = useRef<GamePublicState | null>(null);

  useEffect(() => {
    const serverUrl = import.meta.env.VITE_SERVER_URL || window.location.origin;
    const socket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });
    socketRef.current = socket;

    let authTimer: ReturnType<typeof setTimeout> | undefined;
    let errorTimer: ReturnType<typeof setTimeout> | undefined;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    function later(callback: () => void, delay: number) {
      const timer = setTimeout(() => { timers.delete(timer); callback(); }, delay);
      timers.add(timer);
      return timer;
    }
    function report(message: string) {
      clearTimeout(errorTimer);
      setErrorNotification(message);
      errorTimer = later(() => setErrorNotification(null), 6000);
    }
    function ready() {
      clearTimeout(authTimer);
      readyRef.current = true;
      setConnection('connected');
      setIsConnected(true);
    }
    let retriedRecovery = false;
    function authenticate() {
      retriedRecovery = false;
      readyRef.current = false;
      setConnection('restoring');
      const pendingRecovery = localStorage.getItem('poker_guest_recovery_pending');
      const presenting = pendingRecovery || (resumeToken.current ?? localStorage.getItem('poker_session_token'));
      const foreground = foregroundLaunch.current && !document.hidden;
      socket.emit('auth:handshake', { sessionToken: presenting || null, foreground });
      clearTimeout(authTimer);
      authTimer = setTimeout(() => {
        setConnection('disconnected');
        report('Could not restore your session. Reconnect to try again.');
      }, 10000);
    }
    function clearRoom() {
      roomStateRef.current = null;
      prevGameStateRef.current = null;
      prevIsTurnRef.current = false;
      setRoomState(null);
      setGameState(null);
      setChatMessages([]);
      setFloatingReactions([]);
      setTableAlerts([]);
      setPractice(false);
      localStorage.removeItem('poker_active_room_code');
    }

    let lastInteraction = 0;
    function markInteraction(event: Event) {
      if (!event.isTrusted || document.hidden || !readyRef.current || Date.now() - lastInteraction < 60_000) return;
      lastInteraction = Date.now();
      socket.emit('auth:activity');
    }
    window.addEventListener('pointerdown', markInteraction, true);
    window.addEventListener('keydown', markInteraction, true);
    socket.on('connect', authenticate);
    socket.on('connect_error', () => setConnection('reconnecting'));
    socket.on('disconnect', (reason) => {
      finishRequest();
      readyRef.current = false;
      clearTimeout(authTimer);
      setIsConnected(false);
      setActionPending(false);
      actionPendingRef.current = false;
      setConnection(reason === 'io server disconnect' ? 'disconnected' : 'reconnecting');
    });
    socket.on('session:replaced', () => report('Your seat is open in another tab.'));
    configureWalletReload(() => {
      if (socket.connected && readyRef.current) socket.emit('wallet:reload');
    });
    socket.on('table:recovered', () => report('The server restarted. Your credits were restored from the last completed hand.'));
    socket.on('wallet:balance', ({ chips }: { chips: number }) => receiveWalletBalance(chips));

    socket.on('friends:invitation', () => soundManager.playInvitation());
    socket.on('appearance:updated', (settings: Appearance | null) => setAppearance(settings));

    socket.on('auth:success', (data: { playerId: string; sessionToken: string; name: string; avatar: string; activeRoomCode?: string; voiceAvailable?: boolean; socialAvailable?: boolean; clubsAvailable?: boolean; spectatorsAvailable?: boolean; replayAvailable?: boolean; statisticsAvailable?: boolean; sitOutAvailable?: boolean; presetsAvailable?: boolean; hostControlsAvailable?: boolean; inboxAvailable?: boolean }) => {
      if (typeof data.inboxAvailable === 'boolean') setInboxAvailable(data.inboxAvailable);
      if (typeof data.hostControlsAvailable === 'boolean') setHostControlsAvailable(data.hostControlsAvailable);
      if (typeof data.presetsAvailable === 'boolean') setPresetsAvailable(data.presetsAvailable);
      if (typeof data.sitOutAvailable === 'boolean') setSitOutAvailable(data.sitOutAvailable);
      if (typeof data.statisticsAvailable === 'boolean') setStatisticsAvailable(data.statisticsAvailable);
      if (typeof data.replayAvailable === 'boolean') setReplayAvailable(data.replayAvailable);
      if (typeof data.spectatorsAvailable === 'boolean') setSpectatorsAvailable(data.spectatorsAvailable);
      if (typeof data.clubsAvailable === 'boolean') setClubsAvailable(data.clubsAvailable);
      if (typeof data.socialAvailable === "boolean") setSocialAvailable(data.socialAvailable);
      if (typeof data.voiceAvailable === 'boolean') setVoiceAvailable(data.voiceAvailable);
      setPlayerId(data.playerId);
      setSessionToken(data.sessionToken);
      setPlayerName(data.name);
      setAvatar(data.avatar);
      foregroundLaunch.current = false;
      resumeToken.current = data.sessionToken;
      localStorage.setItem('poker_player_id', data.playerId);
      localStorage.setItem('poker_session_token', data.sessionToken);
      localStorage.removeItem('poker_guest_recovery_pending');
      localStorage.setItem('poker_player_name', data.name);
      localStorage.setItem('poker_avatar', data.avatar);
      if (!data.activeRoomCode) {
        if (roomStateRef.current || localStorage.getItem('poker_active_room_code')) {
          clearRoom();
          report('Your previous table is no longer available.');
        }
        ready();
      }
    });

    const acceptRoom = (data: { roomCode: string; roomState: RoomPublicState; gameState: GamePublicState; chatMessages?: ChatMessage[]; practice?: boolean }) => {
      const joining = requestRef.current === 'join';
      if (requestRef.current === 'create') createDraftKeys.forEach(key => sessionStorage.removeItem(key));
      if (requestRef.current === 'join') joinDraftKeys.forEach(key => sessionStorage.removeItem(key));
      finishRequest();
      if (roomStateRef.current?.code !== data.roomCode) {
        setFloatingReactions([]);
        setTableAlerts([]);
      }
      setChatMessages(data.chatMessages ?? []);
      setPractice(Boolean(data.practice));
      setRoomState(data.roomState);
      roomStateRef.current = data.roomState;
      prevGameStateRef.current = data.gameState;
      setGameState(data.gameState);
      localStorage.setItem('poker_active_room_code', data.roomCode);
      const path = `/room/${data.roomCode}`;
      const currentPath = window.location.pathname;
      if (isMobileLayout() && joining && currentPath === path) {
        history.replaceState({}, '', tableReturnPath());
        history.pushState({}, '', path);
      } else if (currentPath === path && history.state?.pokerSheet) {
        history.replaceState({}, '', path);
      }
      if (currentPath !== path) {
        if (/^\/room\/\d{5}\/?$/.test(currentPath)) sessionStorage.setItem('pokercircle_pending_invite', currentPath);
        if (isMobileLayout()) rememberTableOrigin();
        if (isMobileLayout() && history.state?.pokerSheet) history.replaceState({}, '', path);
        else window.history.pushState({}, '', path);
      }
      ready();
    };
    socket.on('room:created', acceptRoom);
    socket.on('room:joined', acceptRoom);
    socket.on('room:left', (payload?: { reason?: string }) => {
      finishRequest();
      clearRoom();
      if (payload?.reason) {
        setErrorNotification(payload.reason);
      }
      const pendingInvite = sessionStorage.getItem('pokercircle_pending_invite');
      sessionStorage.removeItem('pokercircle_pending_invite');
      window.history.replaceState({}, '', pendingInvite || (isMobileLayout() ? tableReturnPath() : '/'));
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    socket.on('room:state', (state: RoomPublicState) => {
      if (roomStateRef.current?.code !== state.code) return;
      setRoomState(state);
      roomStateRef.current = state;
    });

    socket.on('disconnect', () => {
      actionPendingRef.current = false;
      setActionPending(false);
    });

    socket.on('game:state', (state: GamePublicState) => {
      if (!roomStateRef.current) return;
      if (actionPendingRef.current && state.actionRevision !== prevGameStateRef.current?.actionRevision) {
        actionPendingRef.current = false;
        setActionPending(false);
      }
      if (requestRef.current === 'start' && state.phase !== 'WAITING_FOR_PLAYERS') finishRequest();
      const prevState = prevGameStateRef.current;
      prevGameStateRef.current = state;
      if (prevState) presentChips(roomStateRef.current.code, prevState, state);
      setGameState(state);

      const myId = localStorage.getItem('poker_player_id');
      const me = state.players.find((p) => p.id === myId);

      // Turn alert: Gentle casino chime when action lands on me
      if (prevState && state.handNumber !== prevState.handNumber) {
        soundManager.playShuffle();
        if (me?.holeCards.length) soundManager.playCardDeal();
      }
      if (prevState && me?.isTurn && !prevIsTurnRef.current) {
        soundManager.playTurnAlert();
        soundManager.pulseTurn();
      }
      prevIsTurnRef.current = me?.isTurn ?? false;

      // Realistic Acoustic Logic: Detect opponents/bots calls, raises, all-ins, checks, folds
      if (prevState && state.handNumber === prevState.handNumber) {
        for (const player of state.players) {
          if (player.id !== myId && player.lastAction) {
            const prevPlayer = prevState.players.find((p) => p.id === player.id);
            const prevAction = prevPlayer?.lastAction;
            const isNewAction =
              !prevAction ||
              prevAction.type !== player.lastAction.type ||
              prevAction.amount !== player.lastAction.amount ||
              player.currentBet > (prevPlayer?.currentBet || 0);

            if (isNewAction) {
              if (player.isAllIn) {
                soundManager.playAllInChips();
              } else if (player.lastAction.type === 'raise' || player.lastAction.type === 'bet') {
                soundManager.playRaiseChips(player.lastAction.amount);
              } else if (player.lastAction.type === 'call') {
                soundManager.playCallChips(player.lastAction.amount);
              } else if (player.lastAction.type === 'check') {
                soundManager.playCheck();
              } else if (player.lastAction.type === 'fold') {
                soundManager.playFold();
              }
              break;
            }
          }
        }
      }

      // Community cards dealt / street change: Card deal sound & pot collection
      if (prevState && state.communityCards.length > prevState.communityCards.length) {
        soundManager.playCardDeal();
        soundManager.playPotCollect();
      }

      // Showdown / Pot award
      if (state.phase === 'HAND_COMPLETE' && prevState?.phase !== 'HAND_COMPLETE' && state.lastHandResult) {
        soundManager.playPotCollect();
      }
    });

    socket.on('chat:message', (msg: ChatMessage) => {
      setChatMessages((prev) => prev.some(item => item.id === msg.id) ? prev : [...prev.slice(-99), msg]);
    });

    socket.on('reaction:received', (reaction: ReactionItem) => {
      const key = `${reaction.id}-${Date.now()}`;
      setFloatingReactions((prev) => [...prev, { ...reaction, key }]);
      later(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.key !== key));
      }, 2500);
    });

    socket.on('table:alert', (alert: { id: string; type: any; message: string }) => {
      const item: TableAlert = { ...alert, timestamp: Date.now() };
      setTableAlerts((prev) => [...prev.slice(-3), item]);
      later(() => {
        setTableAlerts((prev) => prev.filter((a) => a.id !== alert.id));
      }, 5000);
    });

    socket.on('error:notification', (err: { code: string; message: string }) => {
      finishRequest();
      if (err.code === 'SESSION_EXPIRED' || err.code === 'SESSION_INACTIVE') {
        clearTimeout(authTimer);
        readyRef.current = false;
        setIsConnected(false);
        const recovery = localStorage.getItem('poker_guest_recovery_pending');
        const previous = localStorage.getItem('poker_session_token');
        if (recovery && previous && err.code === 'SESSION_EXPIRED' && !retriedRecovery) {
          retriedRecovery = true;
          socket.emit('auth:handshake', { sessionToken: previous, recovery });
          return;
        }
        setConnection(err.code === 'SESSION_INACTIVE' ? 'inactive' : 'expired');
      }
      if (err.code === 'AUTH_UNAVAILABLE') {
        clearTimeout(authTimer);
        setConnection('disconnected');
      }
      report(err.message);
    });

    return () => {
      clearTimeout(authTimer);
      clearTimeout(requestTimer.current);
      window.removeEventListener('pointerdown', markInteraction, true);
      window.removeEventListener('keydown', markInteraction, true);
      for (const timer of timers) clearTimeout(timer);
      configureWalletReload(undefined);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      readyRef.current = false;
    };
  }, [finishRequest]);

  const reconnect = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.disconnect();
    setConnection('connecting');
    socket.connect();
  }, []);

  const recoverGuest = useCallback(() => {
    const previous = localStorage.getItem('poker_session_token');
    if (!previous) return;
    const replacement = crypto.randomUUID();
    localStorage.setItem('poker_guest_recovery_pending', replacement);
    reconnect();
  }, [reconnect]);

  const startNewGuest = useCallback(() => {
    resumeToken.current = '';
    localStorage.removeItem('poker_session_token');
    localStorage.removeItem('poker_player_id');
    localStorage.removeItem('poker_guest_recovery_pending');
    localStorage.removeItem('pokercircle_onboarded');
    const socket = socketRef.current;
    if (socket?.connected) socket.emit('auth:handshake', {});
    else reconnect();
  }, [reconnect]);

  const updateProfile = useCallback(async (name: string, avatar: string) => {
    const socket = socketRef.current;
    if (!socket?.connected || !readyRef.current) return false;
    try {
      const result = await socket.timeout(5000).emitWithAck('profile:update', { name, avatar });
      return result?.ok === true;
    } catch {
      return false;
    }
  }, []);

  const submitFeedback = useCallback(async (message: string) => {
    const socket = socketRef.current;
    if (!socket?.connected || !readyRef.current) return false;
    try {
      const response = await socket.timeout(5000).emitWithAck('feedback:submit', { message, build: __APP_VERSION__ });
      return response?.ok === true;
    } catch {
      return false;
    }
  }, []);

  const loadActivity = useCallback(async (): Promise<Activity> => {
    const socket = socketRef.current;
    if (!socket?.connected || !readyRef.current) throw new Error('Connect to load your activity.');
    return socket.timeout(5000).emitWithAck('activity:get');
  }, []);

  const rebuyChips = useCallback((amount?: number) => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    socketRef.current.emit('player:rebuy', {
      roomCode: roomState.code,
      amount,
    });
  }, [roomState]);

  const readyForNextHand = useCallback((ready: boolean = true) => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    socketRef.current.emit('player:ready-next', {
      roomCode: roomState.code,
      ready,
    });
  }, [roomState]);

  const dealNextHand = useCallback(() => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    socketRef.current.emit('game:next-hand', {
      roomCode: roomState.code,
    });
  }, [roomState]);

  const updateRoomConfig = useCallback((config: Partial<RoomConfig>) => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    socketRef.current.emit('room:update-config', {
      roomCode: roomState.code,
      config: { ...roomState.config, ...config },
    });
  }, [roomState]);

  const createRoom = useCallback(
    (hostName: string, config?: RoomConfig, selectedAvatar?: string, buyIn?: number, clubId?: string, gameNightId?: string) => {
      if (!beginRequest('create')) return;
      const av = selectedAvatar || avatar;
      setPlayerName(hostName);
      setAvatar(av);
      localStorage.setItem('poker_player_name', hostName);
      localStorage.setItem('poker_avatar', av);

      socketRef.current?.emit('room:create', {
        hostName,
        avatar: av,
        config,
        buyIn,
        clubId,
        gameNightId,
      });
    },
    [avatar, beginRequest]
  );

  const quickPlayBots = useCallback(
    (customName?: string, botCount: number = 4, difficulty: BotDifficulty | 'mixed' = 'mixed', buyIn?: number) => {
      if (!beginRequest('practice')) return;
      const storedName = localStorage.getItem('poker_player_name');
      const finalName = customName || storedName || playerName || 'Player';
      const av = localStorage.getItem('poker_avatar') || avatar;

      setPlayerName(finalName);
      setAvatar(av);
      localStorage.setItem('poker_player_name', finalName);
      localStorage.setItem('poker_avatar', av);

      socketRef.current?.emit('room:quick-play-bots', {
        playerName: finalName,
        avatar: av,
        botCount,
        difficulty,
        buyIn,
      });
    },
    [avatar, playerName, beginRequest]
  );

  const joinRoom = useCallback(
    (roomCode: string, name: string, selectedAvatar?: string, buyIn?: number) => {
      if (!beginRequest('join')) return;
      const av = selectedAvatar || avatar;
      socketRef.current?.emit('room:join', {
        roomCode: roomCode.trim().toUpperCase(),
        playerName: name,
        avatar: av,
        buyIn,
      });
    },
    [avatar, beginRequest]
  );

  const leaveRoom = useCallback(() => {
    if (!roomState) return;
    if (!socketRef.current?.connected || !readyRef.current) {
      setErrorNotification('Reconnect before leaving so the server can return your chips.');
      return;
    }
    if (!beginRequest('leave')) return;
    socketRef.current?.emit('room:leave', { roomCode: roomState.code });
  }, [roomState, beginRequest]);

  const toggleReady = useCallback((ready: boolean) => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    socketRef.current.emit('player:ready', { roomCode: roomState.code, ready });
  }, [roomState]);

  const startGame = useCallback(() => {
    if (!roomState || !beginRequest('start')) return;
    socketRef.current?.emit('game:start', { roomCode: roomState.code });
  }, [roomState, beginRequest]);

  const sendAction = useCallback((type: ActionType, amount?: number) => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    const socket = socketRef.current;
    const state = prevGameStateRef.current;
    if (actionPendingRef.current || !state?.legalActions.some(action => action.type === type)) return;
    actionPendingRef.current = true;
    setActionPending(true);
    const actionId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    socket.timeout(5000).emit('game:action', {
      roomCode: roomState.code,
      actionId,
      revision: state.actionRevision,
      type,
      amount,
    }, (error: Error | null, result?: { ok: boolean }) => {
      actionPendingRef.current = false;
      setActionPending(false);
      if (error) {
        setErrorNotification('Action confirmation timed out. Check the current table before trying again.');
      } else if (result?.ok) {
        if (type === 'check') soundManager.playCheck();
        else if (type === 'fold') soundManager.playFold();
        else if (type === 'all-in') soundManager.playAllInChips();
        else if (type === 'raise' || type === 'bet') soundManager.playRaiseChips(amount);
        else soundManager.playCallChips(amount);
        soundManager.playActionConfirm();
      }
    });
  }, [roomState]);

  const sendChat = useCallback((message: string) => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState || !message.trim()) return;
    socketRef.current.emit('game:chat', {
      roomCode: roomState.code,
      message: message.trim(),
    });
  }, [roomState]);

  const sendReaction = useCallback((reaction: string) => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    socketRef.current.emit('game:reaction', {
      roomCode: roomState.code,
      reaction,
    });
  }, [roomState]);

  const rematch = useCallback(() => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    socketRef.current.emit('game:rematch', { roomCode: roomState.code });
  }, [roomState]);

  const addBot = useCallback(
    (personality?: BotPersonality, name?: string, difficulty?: BotDifficulty) => {
      if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
      socketRef.current.emit('room:bot-add', {
        roomCode: roomState.code,
        personality,
        name,
        difficulty,
      });
    },
    [roomState]
  );

  const removeBot = useCallback(
    (botPlayerId: string) => {
      if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
      socketRef.current.emit('room:bot-remove', {
        roomCode: roomState.code,
        botPlayerId,
      });
    },
    [roomState]
  );

  const fillBots = useCallback(
    (targetCount?: number, difficulty?: BotDifficulty | 'mixed') => {
      if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
      socketRef.current.emit('room:bot-fill', {
        roomCode: roomState.code,
        targetCount,
        difficulty,
      });
    },
    [roomState]
  );

  const clearBots = useCallback(() => {
    if (!socketRef.current?.connected || !readyRef.current || !roomState) return;
    socketRef.current.emit('room:bot-clear', {
      roomCode: roomState.code,
    });
  }, [roomState]);

  return {
    isConnected,
    connection,
    practice,
    actionPending,
    roomRequest,
    reconnect,
    startNewGuest,
    recoverGuest,
    loadActivity,
    submitFeedback,
    voiceAvailable,
    socialAvailable,
    clubsAvailable,
    spectatorsAvailable,
    replayAvailable,
    statisticsAvailable,
    sitOutAvailable,
    presetsAvailable,
    hostControlsAvailable,
    inboxAvailable,
    appearance,
    updateProfile,
    playerId,
    sessionToken,
    playerName,
    avatar,
    roomState,
    gameState,
    chatMessages,
    floatingReactions,
    errorNotification,
    createRoom,
    quickPlayBots,
    joinRoom,
    leaveRoom,
    toggleReady,
    startGame,
    sendAction,
    sendChat,
    sendReaction,
    rematch,
    rebuyChips,
    readyForNextHand,
    dealNextHand,
    updateRoomConfig,
    tableAlerts,
    addBot,
    removeBot,
    fillBots,
    clearBots,
    socket: socketRef.current,
  };
}
