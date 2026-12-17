import { acceptClubInvitation, inboxFor, notifyNewClubOwner, sendClubInvitation, updateInbox } from '../db/inbox.js';
import { appearanceSchema, getAppearance, saveAppearance } from '../db/appearance.js';
import { deleteTablePreset, saveTablePreset, tablePresets } from '../db/presets.js';
import { completedSpectatorHand, spectatorInvite } from '../rooms/spectator.js';
import { createGameNight, gameNightFor, listGameNights, respondToGameNight, setGameNightTable } from '../db/game-nights.js';
import { clubDetails, clubsFor, createClub, isClubMember, joinClub, linkClubTable, manageClub, ownsClub } from '../db/clubs.js';
import { changeFriendship, createTableInvite, dismissTableInvite, friendsSnapshot, readTableInvite } from '../db/social.js';
import { createHmac } from 'node:crypto';
import { CONFIG } from '../config.js';
import { z } from 'zod';
import type { Server, Socket } from 'socket.io';
import {
  CreateRoomSchema,
  RoomConfigSchema,
  JoinRoomSchema,
  PlayerReadySchema,
  StartGameSchema,
  GameActionSchema,
  ChatMessageSchema,
  ReactionSchema,
  UpdateConfigSchema,
  AddBotSchema,
  RemoveBotSchema,
  FillBotsSchema,
  ClearBotsSchema,
  DEFAULT_ROOM_CONFIG,
  type ChatMessage,
  type ReactionItem,
} from '@poker/shared';
import { balance, fundedRoom, fundSeat, reloadWallet, reverseRebuy, settleSeat, walletActivity } from '../db/wallet.js';
import { getDatabase, getGuestStatistics, getHandReplay, getPlayerHands, getPlayerSessions, getSession, recordBetaFeedback, revokeGuestCredential, touchGuestSession } from '../db/database.js';
import { createTournament, getTournamentDetails, joinTournamentByCode, setTournamentReady, startTournament } from '../db/tournaments.js';
import { sendPushToPlayer } from '../db/push.js';
import { roomManager, type Room } from '../rooms/room-manager.js';
import { authenticateSession, guestIsInactive, GuestAuthError, type AuthenticatedPlayer } from '../auth/session.js';

const handshakeSchema = z.object({
  sessionToken: z.string().min(1).max(128).nullish(),
  name: z.string().trim().min(1).max(25).nullish(),
  avatar: z.string().min(1).max(32).nullish(),
  foreground: z.boolean().optional(),
  recovery: z.uuidv4().optional(),
});
const roomCodeSchema = z.string().trim().min(3).max(10).toUpperCase();
const voiceRoomSchema = z.object({ roomCode: roomCodeSchema });
const voiceSignalSchema = z.object({
  toSocketId: z.string().max(64),
  signal: z.object({
    description: z.object({ type: z.enum(['offer', 'answer']), sdp: z.string().max(16384) }).optional(),
    candidate: z.object({
      candidate: z.string().max(4096),
      sdpMid: z.string().max(256).nullish(),
      sdpMLineIndex: z.number().int().nonnegative().nullish(),
      usernameFragment: z.string().max(256).nullish(),
    }).optional(),
  }).refine(signal => Boolean(signal.description) !== Boolean(signal.candidate)),
});

interface SocketSessionData {
  player: AuthenticatedPlayer;
  currentRoomCode?: string;
  lastMessageTime?: number;
  messageCount?: number;

}

const turnCredentialTimesByPlayer = new Map<string, number[]>();

export function registerSocketHandlers(io: Server): void {
  io.on('connection', (socket: Socket) => {
    // Session state attached to socket
    let guest: AuthenticatedPlayer | undefined;
    const sessionData: SocketSessionData = {
      get player() { return guest ??= authenticateSession(); },
      set player(value) { guest = value; },
      messageCount: 0,
    };
    let handshakeComplete = false;
    let requiresAuthentication = false;
    let lastActivity = 0;

    function hasActiveSeat(playerId: string) {
      const room = roomManager.findRoomByPlayerId(playerId);
      return Boolean(room && (room.engine.isHandInProgress() || room.players.get(playerId)?.socketId));
    }

    function recordActivity() {
      const now = Date.now();
      if (!guest || now - lastActivity < 60_000) return;
      try {
        touchGuestSession(guest.sessionToken, now);
        lastActivity = now;
      } catch {
        console.error(JSON.stringify({ event: 'guest.activity_write_failed' }));
      }
    }

    socket.use(([event], next) => {
      if (requiresAuthentication && !handshakeComplete && event !== 'auth:handshake') return;
      if (handshakeComplete && guest && event !== 'auth:handshake' && guestIsInactive(lastActivity) && !hasActiveSeat(guest.playerId)) {
        let saved: ReturnType<typeof getSession>;
        try {
          saved = getSession(guest.sessionToken);
        } catch {
          socket.emit('error:notification', { code: 'AUTH_UNAVAILABLE', message: 'Could not check your guest profile. Reconnect to try again.' });
          return;
        }
        if (!saved || guestIsInactive(saved.last_active_at)) {
          handshakeComplete = false;
          socket.leave(`wallet:${guest.playerId}`);
          if (sessionData.currentRoomCode) socket.leave(`room:${sessionData.currentRoomCode}`);
          sessionData.currentRoomCode = undefined;
          guest = undefined;
          socket.emit('error:notification', { code: saved ? 'SESSION_INACTIVE' : 'SESSION_EXPIRED', message: 'Restore your guest profile to continue.' });
          return;
        }
        lastActivity = Number(saved.last_active_at);
      }
      next();
    });

    socket.on('auth:activity', () => {
      if (handshakeComplete && checkRateLimit()) recordActivity();
    });

    socket.on('auth:revoke', (reply: unknown) => {
      if (!handshakeComplete || !guest || sessionData.currentRoomCode || typeof reply !== 'function') return;
      try {
        revokeGuestCredential(guest.sessionToken);
      } catch {
        reply({ ok: false });
        return;
      }
      const sockets = io.sockets.adapter.rooms.get(`wallet:${guest.playerId}`);
      for (const id of [...(sockets ?? [])]) {
        if (id !== socket.id) io.sockets.sockets.get(id)?.disconnect(true);
      }
      socket.leave(`wallet:${guest.playerId}`);
      handshakeComplete = false;
      guest = undefined;
      reply({ ok: true });
    });
    const chatTimes: number[] = [];
    const reactionTimes: number[] = [];
    const signalTimes: number[] = [];
    const turnTimes: number[] = [];
    const friendChanges: number[] = [];

    function allowMessage(times: number[], limit: number): boolean {
      const now = Date.now();
      while (times.length && now - times[0] >= 3000) times.shift();
      if (times.length >= limit) return false;
      times.push(now);
      return true;
    }

    function seatedRoom(code?: string): Room | null {
      if (!code || sessionData.currentRoomCode !== code) return null;
      const room = roomManager.getRoomByCode(code);
      return room?.players.get(sessionData.player.playerId)?.socketId === socket.id ? room : null;
    }

    // Helper: broadcast personalized game state so no hole cards are leaked!
    const broadcastGameState = (room: Room) => {
      for (const player of room.players.values()) {
        if (player.socketId) {
          const personalizedState = room.getGamePublicState(player.id);
          io.to(player.socketId).emit('game:state', personalizedState);
        }
      }
      if (CONFIG.SPECTATORS_ENABLED && room.spectatorToken) {
        const state = completedSpectatorHand(room.getGamePublicState(''));
        if (state) room.lastSpectatorHand = state;
      }
    };

    const broadcastRoomState = (room: Room) => {
      io.to(`room:${room.code}`).emit('room:state', room.getPublicState());
    };

    // Rate limiter helper
    const checkRateLimit = (): boolean => {
      const now = Date.now();
      if (!sessionData.lastMessageTime || now - sessionData.lastMessageTime > 1000) {
        sessionData.lastMessageTime = now;
        sessionData.messageCount = 1;
        return true;
      }
      sessionData.messageCount = (sessionData.messageCount || 0) + 1;
      if (sessionData.messageCount > 20) {
        socket.emit('error:notification', {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please slow down.',
        });
        return false;
      }
      return true;
    };

    function bindRoom(room: Room): void {
      const playerId = sessionData.player.playerId;
      const previousId = room.players.get(playerId)?.socketId;
      sessionData.currentRoomCode = room.code;
      socket.join(`room:${room.code}`);
      room.setPlayerConnection(playerId, true, socket.id);
      if (previousId && previousId !== socket.id) {
        const previous = io.sockets.sockets.get(previousId);
        previous?.emit('session:replaced');
        previous?.disconnect(true);
      }
      room.onStateChanged = () => {
        broadcastGameState(room);
        broadcastRoomState(room);
      };
      room.onWalletSettled = (id) => io.to(`wallet:${id}`).emit('wallet:balance', { chips: balance(id) });
      room.onChatMessage = (message) => io.to(`room:${room.code}`).emit('chat:message', message);
    }

    function sendWallet() {
      socket.emit('wallet:balance', { chips: balance(sessionData.player.playerId) });
    }

    socket.on('wallet:reload', () => {
      if (!checkRateLimit() || !handshakeComplete) return;
      const room = seatedRoom(sessionData.currentRoomCode);
      if (room && !room.isPractice && (room.engine.getPlayer(sessionData.player.playerId)?.chips ?? 0) > 0) return;
      reloadWallet(sessionData.player.playerId);
      sendWallet();
    });

    socket.on('activity:get', (reply: unknown) => {
      if (!checkRateLimit() || !handshakeComplete || typeof reply !== 'function') return;
      const playerId = sessionData.player.playerId;
      reply({
        hands: getPlayerHands(playerId), sessions: getPlayerSessions(playerId), credits: walletActivity(playerId),
        statistics: CONFIG.STATISTICS_ENABLED ? getGuestStatistics(playerId) : undefined,
      });
    });

    const inboxCommand = z.discriminatedUnion('action', [
      z.object({ action: z.literal('list') }),
      z.object({ action: z.enum(['read', 'dismissed', 'accept-club']), id: z.string().min(1).max(80) }),
    ]);
    socket.on('inbox:command', (payload: unknown, reply: unknown) => {
      if (!CONFIG.INBOX_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!checkRateLimit()) return reply({ error: 'Please wait before refreshing.' });
      const parsed = inboxCommand.safeParse(payload);
      if (!parsed.success) return reply({ error: 'Invalid inbox request.' });
      const playerId = sessionData.player.playerId;
      if (parsed.data.action === 'accept-club') {
        if (!CONFIG.CLUBS_ENABLED || !acceptClubInvitation(playerId, parsed.data.id)) return reply({ error: 'This club invitation is unavailable.' });
      } else if (parsed.data.action !== 'list') updateInbox(playerId, parsed.data.id, parsed.data.action);
      reply({ events: inboxFor(playerId) });
    });

    socket.on('appearance:save', (payload: unknown, reply: unknown) => {
      if (!CONFIG.APPEARANCE_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!checkRateLimit()) return reply({ ok: false });
      const parsed = appearanceSchema.safeParse(payload);
      if (!parsed.success) return reply({ ok: false });
      saveAppearance(sessionData.player.playerId, parsed.data);
      io.to(`wallet:${sessionData.player.playerId}`).emit('appearance:updated', parsed.data);
      reply({ ok: true });
    });

    const presetName = z.string().trim().min(1).max(32);
    const presetCommand = z.discriminatedUnion('action', [
      z.object({ action: z.literal('list') }),
      z.object({ action: z.literal('save'), name: presetName, config: RoomConfigSchema }),
      z.object({ action: z.literal('delete'), name: presetName }),
    ]);
    socket.on('presets:command', (payload: unknown, reply: unknown) => {
      if (!CONFIG.PRESETS_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!checkRateLimit()) return reply({ error: 'Please wait before trying again.' });
      const parsed = presetCommand.safeParse(payload);
      if (!parsed.success) return reply({ error: 'Check the name and table settings.' });
      const playerId = sessionData.player.playerId;
      const command = parsed.data;
      if (command.action === 'save' && !saveTablePreset(playerId, command.name, command.config)) {
        return reply({ error: 'Remove a preset before saving another.' });
      }
      if (command.action === 'delete') deleteTablePreset(playerId, command.name);
      reply({ presets: tablePresets(playerId) });
    });

    socket.on('activity:replay', (payload: unknown, reply: unknown) => {
      if (!CONFIG.REPLAY_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!checkRateLimit()) return reply({ error: 'Please wait before opening another hand.' });
      const id = z.string().max(65).regex(/^[0-9a-f-]{36}:[0-9]+$/i).safeParse(payload);
      const replay = id.success && getHandReplay(sessionData.player.playerId, id.data);
      reply(replay || { error: 'This hand replay is unavailable.' });
    });

    const friendPresence = (id: string) => Boolean(io.sockets.adapter.rooms.get(`wallet:${id}`)?.size);

    socket.on('friends:list', (reply: unknown) => {
      if (!CONFIG.SOCIAL_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!checkRateLimit()) return reply({ error: 'Please wait before refreshing.' });
      reply(friendsSnapshot(sessionData.player.playerId, friendPresence));
    });

    socket.on('tournaments:command', (payload: unknown, reply: unknown) => {
      if (!handshakeComplete || typeof reply !== 'function') return;
      const input = z.object({
        action: z.enum(['list', 'create', 'join', 'ready', 'start', 'details']),
        name: z.string().max(40).optional(),
        startingChips: z.number().int().min(1000).max(1000000).optional(),
        code: z.string().max(16).optional(),
        tournamentId: z.string().max(64).optional(),
        ready: z.boolean().optional(),
      }).safeParse(payload);
      if (!input.success) return reply({ error: 'Invalid tournament request.' });
      const db = getDatabase();
      const playerId = sessionData.player.playerId;
      const { action } = input.data;
      if (action === 'list') {
        const rows = db.prepare(`
          SELECT t.* FROM tournaments t
          JOIN tournament_players tp ON tp.tournament_id = t.id
          WHERE tp.player_id = ?
          ORDER BY t.created_at DESC LIMIT 20
        `).all(playerId);
        return reply({ tournaments: rows });
      }
      if (action === 'create') {
        const t = createTournament(db, playerId, sessionData.player.name, sessionData.player.avatar, input.data.name || 'Private Tournament', input.data.startingChips || 10000);
        return reply(getTournamentDetails(db, t.id));
      }
      if (action === 'join' && input.data.code) {
        const t = joinTournamentByCode(db, input.data.code, playerId, sessionData.player.name, sessionData.player.avatar);
        if (!t) return reply({ error: 'Tournament not found or already started.' });
        return reply(getTournamentDetails(db, t.id));
      }
      if (action === 'ready' && input.data.tournamentId) {
        setTournamentReady(db, input.data.tournamentId, playerId, Boolean(input.data.ready));
        return reply(getTournamentDetails(db, input.data.tournamentId));
      }
      if (action === 'start' && input.data.tournamentId) {
        if (!startTournament(db, input.data.tournamentId, playerId)) return reply({ error: 'Only the host can start a lobby tournament.' });
        return reply(getTournamentDetails(db, input.data.tournamentId));
      }
      if (action === 'details' && input.data.tournamentId) {
        return reply(getTournamentDetails(db, input.data.tournamentId));
      }
      return reply({ error: 'Invalid tournament action.' });
    });

    socket.on('friends:change', (payload: unknown, reply: unknown) => {
      if (!CONFIG.SOCIAL_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!allowMessage(friendChanges, 4)) return reply({ error: 'Please wait before trying again.' });
      const input = z.object({
        code: z.string().trim().toUpperCase().regex(/^[A-F0-9]{12}$/),
        action: z.enum(['request', 'accept', 'decline', 'remove', 'block', 'unblock']),
      }).safeParse(payload);
      if (!input.success) return reply({ error: 'Enter a valid friend code.' });
      const playerId = sessionData.player.playerId;
      const error = changeFriendship(playerId, input.data.code, input.data.action);
      reply(error ? { error } : friendsSnapshot(playerId, friendPresence));
    });

    socket.on('friends:invite', (payload: unknown, reply: unknown) => {
      if (!CONFIG.SOCIAL_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!allowMessage(friendChanges, 4)) return reply({ error: 'Please wait before sending another invitation.' });
      const target = z.string().regex(/^[A-F0-9]{12}$/).safeParse(payload);
      const room = seatedRoom(sessionData.currentRoomCode);
      if (!target.success || !room || room.isPractice) return reply({ error: 'Open a private table to invite a friend.' });
      const invite = createTableInvite(sessionData.player.playerId, target.data, room);
      if (!invite) return reply({ error: 'This guest cannot be invited.' });
      if (invite.created) {
        io.to(`wallet:${invite.recipient}`).emit('friends:invitation');
        void sendPushToPlayer(getDatabase(), invite.recipient, {
          title: 'Table invitation',
          body: `${sessionData.player.name} invited you to table ${room.code}`,
          url: `/room/${room.code}`,
          tag: `invite:${room.id}`,
        });
      }
      reply({ ok: true });
    });

    socket.on('friends:invitation-response', (payload: unknown, reply: unknown) => {
      if (!CONFIG.SOCIAL_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!allowMessage(friendChanges, 4)) return reply({ error: 'Please wait before trying again.' });
      const input = z.object({ id: z.uuid(), action: z.enum(['join', 'dismiss']) }).safeParse(payload);
      if (!input.success) return reply({ error: 'Invalid invitation.' });
      const playerId = sessionData.player.playerId;
      if (input.data.action === 'dismiss') {
        dismissTableInvite(playerId, input.data.id);
        return reply(friendsSnapshot(playerId, friendPresence));
      }
      const invite = readTableInvite(playerId, input.data.id);
      const room = invite && roomManager.getRoomByCode(invite.roomCode);
      if (!invite || !room || room.id !== invite.roomId || !room.players.has(invite.senderId) || (room.clubId && !isClubMember(room.clubId, playerId)) || (room.gameNightId && !gameNightFor(playerId, room.gameNightId))) {
        return reply({ error: 'That table invitation is no longer available.' });
      }
      reply({ roomCode: room.code });
    });

    const clubCommand = z.discriminatedUnion('action', [
      z.object({ action: z.literal('list') }),
      z.object({ action: z.literal('details'), clubId: z.uuid() }),
      z.object({ action: z.literal('create'), name: z.string().trim().min(2).max(40) }),
      z.object({ action: z.literal('invite-friend'), clubId: z.uuid(), code: z.string().trim().toUpperCase().regex(/^[A-F0-9]{12}$/) }),
      z.object({ action: z.literal('schedule'), clubId: z.uuid(), startsAt: z.number().int(), config: RoomConfigSchema, guests: z.array(z.uuid()).max(100) }),
      z.object({ action: z.literal('rsvp'), clubId: z.uuid(), nightId: z.uuid(), response: z.enum(['going', 'maybe', 'declined']) }),
      z.object({ action: z.literal('join'), invitation: z.string().regex(/^[a-f0-9]{32}$/) }),
      z.object({ action: z.enum(['transfer', 'remove', 'leave', 'rotate']), clubId: z.uuid(), target: z.uuid().optional() }),
    ]);

    socket.on('clubs:command', (payload: unknown, reply: unknown) => {
      if (!CONFIG.CLUBS_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!checkRateLimit()) return reply({ error: 'Please wait before trying again.' });
      const input = clubCommand.safeParse(payload);
      if (!input.success) return reply({ error: 'Check the club information and try again.' });
      const playerId = sessionData.player.playerId;
      const command = input.data;
      if (command.action === 'list') return reply({ clubs: clubsFor(playerId) });
      let clubId: string | undefined;
      if (command.action === 'create') clubId = createClub(playerId, command.name);
      else if (command.action === 'join') clubId = joinClub(playerId, command.invitation);
      else {
        clubId = command.clubId;
        if (command.action === 'invite-friend') {
          const recipient = CONFIG.INBOX_ENABLED && sendClubInvitation(playerId, clubId, command.code);
          if (!recipient) return reply({ error: 'Only a club owner can invite an accepted friend.' });
          io.to(`wallet:${recipient}`).emit('inbox:updated');
        } else if (command.action === 'schedule' || command.action === 'rsvp') {
          if (!CONFIG.GAME_NIGHTS_ENABLED) return reply({ error: 'Game nights are unavailable.' });
          const changed = command.action === 'schedule'
            ? createGameNight(playerId, clubId, command.startsAt, command.config, command.guests)
            : gameNightFor(playerId, command.nightId)?.club_id === clubId &&
              respondToGameNight(playerId, command.nightId, command.response);
          if (!changed) return reply({ error: 'That game night could not be updated.' });
        } else if (command.action !== 'details') {
          const authorized = command.action === 'leave' ? isClubMember(clubId, playerId) : ownsClub(clubId, playerId);
          if (!authorized) return reply({ error: 'This club change is unavailable.' });
          const target = command.action === 'leave' ? playerId : command.target;
          const active = target ? roomManager.findRoomByPlayerId(target) : undefined;
          if (['remove', 'leave'].includes(command.action) && active?.clubId === clubId) {
            return reply({ error: 'That member must leave their club table first.' });
          }
          if (!manageClub(playerId, clubId, command.action, command.target)) {
            return reply({ error: 'This club change is unavailable. Owners must transfer ownership before leaving.' });
          }
          if (command.action === 'transfer' && command.target && CONFIG.INBOX_ENABLED) {
            notifyNewClubOwner(clubId, command.target);
            io.to(`wallet:${command.target}`).emit('inbox:updated');
          }
          if (command.action === 'leave') return reply({ clubs: clubsFor(playerId) });
        }
      }
      const details = clubId && clubDetails(playerId, clubId);
      if (!details) return reply({ error: 'That club or invitation is unavailable.' });
      reply({ club: {
        ...details,
        canInviteFriend: CONFIG.INBOX_ENABLED && details.owner,
        tables: details.tables.filter(table => {
          const room = roomManager.getRoomByCode(table.code);
          return room?.id === table.id && (!room.gameNightId || Boolean(gameNightFor(playerId, room.gameNightId)));
        }),
        gameNights: CONFIG.GAME_NIGHTS_ENABLED ? listGameNights(playerId, details.id).map(night => ({
          ...night, roomCode: night.roomCode && roomManager.getRoomByCode(night.roomCode)?.id === night.roomId ? night.roomCode : null,
        })) : undefined,
      } });
    });

    socket.on('spectate:manage', (payload: unknown, reply: unknown) => {
      if (!CONFIG.SPECTATORS_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!checkRateLimit()) return reply({ error: 'Please wait before trying again.' });
      const action = z.enum(['open', 'revoke']).safeParse(payload);
      const room = seatedRoom(sessionData.currentRoomCode);
      if (!action.success || !room || room.isPractice || room.hostId !== sessionData.player.playerId) {
        return reply({ error: 'Only the host of a private table can manage spectator access.' });
      }
      if (action.data === 'revoke') {
        room.spectatorToken = undefined;
        room.lastSpectatorHand = undefined;
        return reply({ revoked: true });
      }
      if (!room.config.allowSpectators) return reply({ error: 'Enable spectators in the table settings first.' });
      room.spectatorToken ??= spectatorInvite();
      room.lastSpectatorHand ??= completedSpectatorHand(room.getGamePublicState(''));
      reply({ code: room.code, token: room.spectatorToken });
    });

    socket.on('spectate:read', (payload: unknown, reply: unknown) => {
      if (!CONFIG.SPECTATORS_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      const parsed = z.object({ code: roomCodeSchema, token: z.string().regex(/^[A-Za-z0-9_-]{24}$/) }).safeParse(payload);
      const room = parsed.success ? roomManager.getRoomByCode(parsed.data.code) : undefined;
      if (!parsed.success || !room || !room.config.allowSpectators || room.spectatorToken !== parsed.data.token) {
        return reply({ error: 'This spectator link is unavailable.' });
      }
      if (!checkRateLimit()) return reply({ error: 'Please wait before refreshing.' });
      const playerId = sessionData.player.playerId;
      if (roomManager.findRoomByPlayerId(playerId) || (room.clubId && !isClubMember(room.clubId, playerId)) ||
        (room.gameNightId && !gameNightFor(playerId, room.gameNightId))) {
        return reply({ error: 'This guest cannot watch the table.' });
      }
      reply({ title: room.config.tableName || `Table ${room.code}`, hand: room.lastSpectatorHand });
    });

    function roomSnapshot(room: Room) {
      return {
        roomCode: room.code,
        practice: room.isPractice,
        roomState: room.getPublicState(),
        gameState: room.getGamePublicState(sessionData.player.playerId),
        chatMessages: room.config.chatEnabled ? room.chatMessages : [],
        sessionToken: sessionData.player.sessionToken,
        playerId: sessionData.player.playerId,
      };
    }

    socket.on('auth:handshake', (payload: unknown) => {
      if (!checkRateLimit() || handshakeComplete || sessionData.currentRoomCode) return;
      requiresAuthentication = true;
      const result = handshakeSchema.safeParse(payload);
      if (!result.success) {
        socket.emit('error:notification', { code: 'AUTH_ERROR', message: 'Invalid guest profile.' });
        return;
      }
      const { sessionToken, name, avatar, foreground, recovery } = result.data;
      try {
        sessionData.player = authenticateSession(sessionToken ?? undefined, name ?? undefined, avatar ?? undefined, { activeSeat: hasActiveSeat, foreground, recovery });
      } catch (error) {
        const code = error instanceof GuestAuthError ? error.code : 'AUTH_UNAVAILABLE';
        socket.emit('error:notification', { code, message: error instanceof GuestAuthError ? error.message : 'Could not restore your guest profile. Try again.' });
        return;
      }
      handshakeComplete = true;
      lastActivity = Number(getSession(sessionData.player.sessionToken)?.last_active_at ?? 0);
      if (recovery) {
        const peers = io.sockets.adapter.rooms.get(`wallet:${sessionData.player.playerId}`);
        for (const id of [...(peers ?? [])]) io.sockets.sockets.get(id)?.disconnect(true);
      }
      const room = roomManager.findRoomByPlayerId(sessionData.player.playerId);
      const playerId = sessionData.player.playerId;
      const funded = fundedRoom(playerId);
      if (!room && funded && !roomManager.getRoomById(funded)) {
        settleSeat(playerId, funded, undefined, 'Restart recovery');
        socket.emit('table:recovered');
      }
      socket.join(`wallet:${playerId}`);
      socket.emit('auth:success', { ...sessionData.player, activeRoomCode: room?.code, voiceAvailable: CONFIG.VOICE_ENABLED, socialAvailable: CONFIG.SOCIAL_ENABLED, clubsAvailable: CONFIG.CLUBS_ENABLED, spectatorsAvailable: CONFIG.SPECTATORS_ENABLED, replayAvailable: CONFIG.REPLAY_ENABLED, statisticsAvailable: CONFIG.STATISTICS_ENABLED, sitOutAvailable: CONFIG.SIT_OUT_ENABLED, presetsAvailable: CONFIG.PRESETS_ENABLED, hostControlsAvailable: CONFIG.HOST_CONTROLS_ENABLED, inboxAvailable: CONFIG.INBOX_ENABLED });
      if (CONFIG.APPEARANCE_ENABLED) socket.emit('appearance:updated', getAppearance(playerId));
      sendWallet();
      if (room) {
        bindRoom(room);
        socket.emit('room:joined', roomSnapshot(room));
        broadcastRoomState(room);
        broadcastGameState(room);
      }
    });

    const feedbackSchema = z.object({
      message: z.string().trim().min(5).max(1000),
      build: z.string().regex(/^[a-z0-9-]{1,32}$/i),
    });
    socket.on('feedback:submit', (payload: unknown, reply: unknown) => {
      if (typeof reply !== 'function') return;
      const parsed = feedbackSchema.safeParse(payload);
      if (!handshakeComplete || !checkRateLimit() || !parsed.success) return reply({ ok: false });
      try {
        reply({ ok: recordBetaFeedback(sessionData.player.playerId, parsed.data.message, parsed.data.build) });
      } catch {
        console.error(JSON.stringify({ event: 'feedback.write_failed' }));
        reply({ ok: false });
      }
    });

    socket.on('profile:update', (payload: unknown, reply?: (result: { ok: boolean }) => void) => {
      const profile = handshakeSchema.pick({ name: true, avatar: true }).safeParse(payload);
      const respond = (ok: boolean) => { if (typeof reply === 'function') reply({ ok }); };
      if (!checkRateLimit() || !handshakeComplete || sessionData.currentRoomCode || !profile.success || !profile.data.name) {
        return respond(false);
      }
      const { name, avatar } = profile.data;
      sessionData.player = authenticateSession(sessionData.player.sessionToken, name, avatar ?? undefined);
      socket.emit('auth:success', sessionData.player);
      respond(true);
    });

    function confirmRoomAvailable(code?: string): boolean {
      const existing = roomManager.findRoomByPlayerId(sessionData.player.playerId);
      if (!existing) {
        const funded = fundedRoom(sessionData.player.playerId);
        if (!funded) return true;
        if (!roomManager.getRoomById(funded)) {
          settleSeat(sessionData.player.playerId, funded, undefined, 'Recovered table stack');
          return true;
        }
        socket.emit('error:notification', { code: 'SETTLEMENT_PENDING', message: 'Your previous hand is still settling. Try again when it ends.' });
        return false;
      }
      if (existing.code === code) return true;
      socket.emit('error:notification', { code: 'ALREADY_SEATED', message: 'Leave your current table before opening another.' });
      return false;
    }

    // 2. Create Room
    socket.on('room:create', (payload: unknown) => {
      if (!checkRateLimit() || !confirmRoomAvailable()) return;
      const parsed = CreateRoomSchema.safeParse(payload);
      if (!parsed.success) {
        socket.emit('error:notification', {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.issues[0].message,
        });
        return;
      }

      sessionData.player.name = parsed.data.hostName;
      sessionData.player.avatar = parsed.data.avatar;

      const playerId = sessionData.player.playerId;
      const clubId = parsed.data.clubId;
      if (clubId && (!handshakeComplete || !CONFIG.CLUBS_ENABLED || !isClubMember(clubId, playerId))) {
        socket.emit('error:notification', { code: 'CLUB_REQUIRED', message: 'Club membership is required.' });
        return;
      }
      const nightId = parsed.data.gameNightId;
      const night = nightId ? gameNightFor(playerId, nightId) : undefined;
      if (nightId && (!CONFIG.GAME_NIGHTS_ENABLED || !clubId || !ownsClub(clubId, playerId) || !night ||
        night.club_id !== clubId || Number(night.starts_at) > Date.now() || (night.room_id && roomManager.getRoomById(night.room_id)))) {
        socket.emit('error:notification', { code: 'GAME_NIGHT_UNAVAILABLE', message: 'That scheduled table cannot be opened now.' });
        return;
      }
      const config = night ? RoomConfigSchema.parse(JSON.parse(night.config)) : parsed.data.config;
      const buyIn = (night ? config?.startingChips : parsed.data.buyIn ?? config?.startingChips) ?? DEFAULT_ROOM_CONFIG.startingChips;
      const room = roomManager.createRoom(playerId, sessionData.player.name, sessionData.player.avatar, config, buyIn);
      try {
        if (clubId) {
          room.clubId = clubId;
          room.gameNightId = night?.id;
          linkClubTable(clubId, room.id, room.code);
        }
        if (night && clubId) setGameNightTable(night.id, clubId, room);
        fundSeat(playerId, room.id, buyIn, 'Entry');
      } catch (error) {
        roomManager.removeRoom(room.code);
        socket.emit('error:notification', { code: 'CREATE_FAILED', message: (error as Error).message });
        return;
      }
      sessionData.player = authenticateSession(sessionData.player.sessionToken, parsed.data.hostName, parsed.data.avatar);
      sendWallet();
      bindRoom(room);
      socket.emit('room:created', roomSnapshot(room));

      broadcastRoomState(room);
    });

    // 2b. Quick Play with Bots (1-Click Instant Game)
    socket.on('room:quick-play-bots', (payload: unknown) => {
      if (!checkRateLimit() || !confirmRoomAvailable()) return;

      const data = (payload && typeof payload === 'object') ? (payload as Record<string, any>) : {};
      const playerName =
        typeof data.playerName === 'string' && data.playerName.trim().slice(0, 25)
          ? data.playerName.trim().slice(0, 25)
          : sessionData.player.name || 'Player';
      const avatar = typeof data.avatar === 'string' && data.avatar.length <= 32 ? data.avatar : sessionData.player.avatar;

      sessionData.player.name = playerName;
      sessionData.player.avatar = avatar;

      const difficulty =
        typeof data.difficulty === 'string' &&
        ['easy', 'medium', 'hard', 'mixed'].includes(data.difficulty)
          ? (data.difficulty as any)
          : 'mixed';

      const botCount =
        typeof data.botCount === 'number' && Number.isInteger(data.botCount) && data.botCount >= 1 && data.botCount <= 7
          ? data.botCount
          : 4;

      const totalSeats = botCount + 1;

      const buyIn =
        typeof data.buyIn === 'number' && Number.isSafeInteger(data.buyIn) && data.buyIn >= 100 && data.buyIn <= 100_000_000
          ? Math.round(data.buyIn)
          : 100000;
      const smallBlind = Math.max(5, Math.floor(buyIn / 100));
      const bigBlind = Math.max(10, Math.floor(buyIn / 50));

      const room = roomManager.createRoom(
        sessionData.player.playerId,
        sessionData.player.name,
        sessionData.player.avatar,
        {
          ...DEFAULT_ROOM_CONFIG,
          smallBlind,
          bigBlind,
          turnTimerSeconds: 30,
          maxPlayers: Math.max(6, totalSeats),
          startingChips: buyIn,
        },
        buyIn
      );

      room.isPractice = true;
      bindRoom(room);

      // Fill with bots of chosen difficulty (e.g. 1 human + N bots)
      room.fillBots(totalSeats, difficulty);

      // Start the hand immediately so user lands directly at live felt
      try {
        room.startGame();
      } catch (err: any) {
        console.error('Failed to auto-start quick play bots game:', err);
      }

      socket.emit('room:created', roomSnapshot(room));

      broadcastRoomState(room);
      broadcastGameState(room);
    });

    // 3. Join Room
    socket.on('room:join', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = JoinRoomSchema.safeParse(payload);
      if (!parsed.success) {
        socket.emit('error:notification', {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.issues[0].message,
        });
        return;
      }

      const room = roomManager.getRoomByCode(parsed.data.roomCode);
      if (!room) {
        socket.emit('error:notification', {
          code: 'ROOM_NOT_FOUND',
          message: 'Room not found. Check the code and try again.',
        });
        return;
      }

      if ((room.clubId && (!handshakeComplete || !isClubMember(room.clubId, sessionData.player.playerId))) ||
        (room.gameNightId && !gameNightFor(sessionData.player.playerId, room.gameNightId))) {
        socket.emit('error:notification', { code: 'CLUB_REQUIRED', message: 'Club membership is required.' });
        return;
      }
      const joiningId = sessionData.player.playerId;
      if (room.removedGuests.has(joiningId) || (room.locked && !room.players.has(joiningId))) {
        socket.emit('error:notification', { code: 'ROOM_CLOSED', message: 'This table is closed to you.' });
        return;
      }

      if (!confirmRoomAvailable(room.code)) return;
      sessionData.player = authenticateSession(sessionData.player.sessionToken, parsed.data.playerName, parsed.data.avatar);

      try {
        const { playerId, name, avatar } = sessionData.player;
        const buyIn = parsed.data.buyIn ?? room.config.startingChips;
        const isNew = !room.players.has(playerId);
        if (room.isPractice && isNew) throw new Error('This practice table is private.');
        if (isNew) fundSeat(playerId, room.id, buyIn, 'Entry');
        try {
          room.addPlayer(playerId, name, avatar, undefined, buyIn);
        } catch (error) {
          if (isNew) settleSeat(playerId, room.id, buyIn, 'Reversal');
          throw error;
        }
        sendWallet();
        bindRoom(room);
        socket.emit('room:joined', roomSnapshot(room));

        broadcastRoomState(room);
        broadcastGameState(room);
      } catch (err: any) {
        socket.emit('error:notification', { code: 'JOIN_FAILED', message: err.message });
      }
    });

    // 4. Ready Check
    socket.on('player:ready', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = PlayerReadySchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room) return;

      room.setPlayerReady(sessionData.player.playerId, parsed.data.ready);
      broadcastRoomState(room);
    });

    const hostCommand = z.discriminatedUnion('action', [
      z.object({ action: z.literal('lock'), locked: z.boolean() }),
      z.object({ action: z.literal('pause'), paused: z.boolean() }),
      z.object({ action: z.literal('capacity'), seats: z.number().int().min(2).max(10) }),
      z.object({ action: z.enum(['remove', 'transfer']), target: z.uuid() }),
    ]);
    socket.on('room:host-control', (payload: unknown, reply: unknown) => {
      if (!CONFIG.HOST_CONTROLS_ENABLED || !handshakeComplete || typeof reply !== 'function') return;
      if (!checkRateLimit()) return reply({ error: 'Please wait before trying again.' });
      const parsed = hostCommand.safeParse(payload);
      const room = seatedRoom(sessionData.currentRoomCode);
      if (!parsed.success || !room || room.isPractice || room.hostId !== sessionData.player.playerId) {
        return reply({ error: 'Only the private-table host can make this change.' });
      }
      const change = parsed.data;
      if (change.action === 'lock') {
        room.locked = change.locked;
      } else if (change.action === 'pause') {
        room.setPausedBetweenHands(change.paused);
      } else if (change.action === 'capacity') {
        if (room.engine.isHandInProgress()) return reply({ error: 'Wait until the hand ends before changing seat capacity.' });
        if (change.seats < room.players.size) return reply({ error: 'Capacity cannot be below the occupied seat count.' });
        const config = { ...room.config, maxPlayers: change.seats };
        room.engine.updateConfig(config);
        room.config = config;
      } else {
        const target = room.players.get(change.target);
        if (!target || target.isBot || target.id === room.hostId) return reply({ error: 'Select another guest.' });
        if (change.action === 'transfer') {
          if (!room.transferHost(target.id)) return reply({ error: 'Host can only be transferred to a connected guest.' });
        } else {
          room.removePlayer(target.id, true);
          room.removedGuests.add(target.id);
          const peer = target.socketId ? io.sockets.sockets.get(target.socketId) : undefined;
          if (peer) {
            peer.leave(`room:${room.code}`);
            peer.leave(`voice:${room.code}`);
            peer.to(`voice:${room.code}`).emit('voice:peer-left', { playerId: target.id, socketId: peer.id });
            peer.emit('room:left', { reason: 'You were removed from the table by the host.' });
          }
          io.to(`wallet:${target.id}`).emit('wallet:balance', { chips: balance(target.id) });
        }
      }
      broadcastRoomState(room);
      broadcastGameState(room);
      reply({ ok: true });
    });

    // 4b. Update Room Config (Host only)
    socket.on('room:update-config', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = UpdateConfigSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room || room.hostId !== sessionData.player.playerId) return;

      if (room.engine.isHandInProgress() || parsed.data.config.maxPlayers !== room.config.maxPlayers) {
        socket.emit('error:notification', { code: 'CONFIG_UNAVAILABLE', message: 'Settings can change between hands. Seat capacity is fixed.' });
        return;
      }
      const config = { ...parsed.data.config, voiceEnabled: CONFIG.VOICE_ENABLED && parsed.data.config.voiceEnabled };
      room.engine.updateConfig(config);
      room.config = config;
      broadcastRoomState(room);
      broadcastGameState(room);
      io.to(`room:${room.code}`).emit('table:alert', {
        id: crypto.randomUUID(),
        type: 'INFO',
        message: '⚙️ Table settings updated by host',
      });
    });

    // 5. Start Game (Host only)
    socket.on('game:start', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = StartGameSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room) return;

      if (room.hostId !== sessionData.player.playerId) {
        socket.emit('error:notification', {
          code: 'UNAUTHORIZED',
          message: 'Only the host can start the game.',
        });
        return;
      }

      try {
        room.startGame();
        broadcastRoomState(room);
        broadcastGameState(room);
      } catch (err: any) {
        socket.emit('error:notification', { code: 'START_FAILED', message: err.message });
      }
    });

    // 6. Game Action (Betting)
    socket.on('game:action', (payload: unknown, reply?: (result: { ok: boolean }) => void) => {
      const respond = (ok: boolean) => { if (typeof reply === 'function') reply({ ok }); };
      const fail = (code: string, message: string) => {
        socket.emit('error:notification', { code, message });
        respond(false);
      };
      if (!checkRateLimit()) return respond(false);
      const parsed = GameActionSchema.safeParse(payload);
      if (!parsed.success) return fail('INVALID_ACTION', parsed.error.issues[0].message);

      const { roomCode, actionId, type, amount, revision } = parsed.data;
      const room = seatedRoom(roomCode);
      if (!room) return fail('UNAUTHORIZED', 'An active seat is required.');
      if ((handshakeComplete || revision !== undefined) && revision !== room.actionRevision) {
        return fail('STALE_ACTION', 'The table has advanced. Check the current action.');
      }

      const result = room.handlePlayerAction(sessionData.player.playerId, actionId, type, amount);
      if (!result.success) return fail('ILLEGAL_ACTION', result.error || 'Illegal action');
      if (handshakeComplete) recordActivity();
      broadcastGameState(room);
      broadcastRoomState(room);
      respond(true);
    });

    // 7. Room Chat
    socket.on('game:chat', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = ChatMessageSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room || !room.config.chatEnabled || !allowMessage(chatTimes, 4)) return;

      const chatMsg: ChatMessage = {
        id: crypto.randomUUID(),
        playerId: sessionData.player.playerId,
        playerName: sessionData.player.name,
        message: parsed.data.message,
        timestamp: Date.now(),
      };

      room.chatMessages.push(chatMsg);
      if (room.chatMessages.length > 100) room.chatMessages.shift();

      io.to(`room:${room.code}`).emit('chat:message', chatMsg);
    });

    // 8. Reactions
    socket.on('game:reaction', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = ReactionSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room || !room.config.reactionsEnabled || !allowMessage(reactionTimes, 6)) return;

      const reactionItem: ReactionItem = {
        id: crypto.randomUUID(),
        playerId: sessionData.player.playerId,
        playerName: sessionData.player.name,
        reaction: parsed.data.reaction,
        timestamp: Date.now(),
      };

      io.to(`room:${room.code}`).emit('reaction:received', reactionItem);
    });

    // 9. Rematch
    socket.on('game:rematch', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const room = seatedRoom(sessionData.currentRoomCode);
      if (!room) return;

      if (room.hostId !== sessionData.player.playerId) {
        socket.emit('error:notification', {
          code: 'UNAUTHORIZED',
          message: 'Only the host can start a rematch.',
        });
        return;
      }

      try {
        room.startGame();
        broadcastRoomState(room);
        broadcastGameState(room);
      } catch (err: any) {
        socket.emit('error:notification', { code: 'REMATCH_FAILED', message: err.message });
      }
    });

    // 9b. Bot Management (Add, Remove, Fill, Clear)
    socket.on('room:bot-add', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = AddBotSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room) return;

      // Allow host or solo human player to add bots
      const humanCount = Array.from(room.players.values()).filter((p) => !p.isBot).length;
      if (room.hostId !== sessionData.player.playerId && humanCount > 1) {
        socket.emit('error:notification', {
          code: 'UNAUTHORIZED',
          message: 'Only the host can add bots.',
        });
        return;
      }

      try {
        const bot = room.addBot(
          parsed.data.personality,
          parsed.data.name,
          parsed.data.difficulty
        );
        broadcastRoomState(room);
        broadcastGameState(room);

        io.to(`room:${room.code}`).emit('table:alert', {
          id: crypto.randomUUID(),
          type: 'INFO',
          message: `🤖 ${bot.name} joined the table!`,
        });
      } catch (err: any) {
        socket.emit('error:notification', { code: 'ADD_BOT_FAILED', message: err.message });
      }
    });

    socket.on('room:bot-remove', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = RemoveBotSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room) return;

      const humanCount = Array.from(room.players.values()).filter((p) => !p.isBot).length;
      if (room.hostId !== sessionData.player.playerId && humanCount > 1) {
        socket.emit('error:notification', {
          code: 'UNAUTHORIZED',
          message: 'Only the host can remove bots.',
        });
        return;
      }

      try {
        const bot = room.players.get(parsed.data.botPlayerId);
        const botName = bot?.name || 'Bot';
        room.removeBot(parsed.data.botPlayerId);
        broadcastRoomState(room);
        broadcastGameState(room);

        io.to(`room:${room.code}`).emit('table:alert', {
          id: crypto.randomUUID(),
          type: 'INFO',
          message: `🤖 ${botName} left the table.`,
        });
      } catch (err: any) {
        socket.emit('error:notification', {
          code: 'REMOVE_BOT_FAILED',
          message: err.message || 'Cannot remove bot',
        });
      }
    });

    socket.on('room:bot-fill', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = FillBotsSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room) return;

      const humanCount = Array.from(room.players.values()).filter((p) => !p.isBot).length;
      if (room.hostId !== sessionData.player.playerId && humanCount > 1) {
        socket.emit('error:notification', {
          code: 'UNAUTHORIZED',
          message: 'Only the host can fill table with bots.',
        });
        return;
      }

      const added = room.fillBots(parsed.data.targetCount, parsed.data.difficulty);
      if (added.length > 0) {
        broadcastRoomState(room);
        broadcastGameState(room);

        io.to(`room:${room.code}`).emit('table:alert', {
          id: crypto.randomUUID(),
          type: 'INFO',
          message: `🤖 Added ${added.length} bot${added.length > 1 ? 's' : ''} to the table!`,
        });
      }
    });

    socket.on('room:bot-clear', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const parsed = ClearBotsSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = seatedRoom(parsed.data.roomCode);
      if (!room) return;

      const humanCount = Array.from(room.players.values()).filter((p) => !p.isBot).length;
      if (room.hostId !== sessionData.player.playerId && humanCount > 1) {
        socket.emit('error:notification', {
          code: 'UNAUTHORIZED',
          message: 'Only the host can remove bots.',
        });
        return;
      }

      room.clearBots();
      broadcastRoomState(room);
      broadcastGameState(room);

      io.to(`room:${room.code}`).emit('table:alert', {
        id: crypto.randomUUID(),
        type: 'INFO',
        message: '🤖 All bots have been removed.',
      });
    });

    // 10. Voice Signaling (WebRTC Mesh Audio)
    socket.on('voice:join', async (payload: { roomCode: string }) => {
      const parsed = voiceRoomSchema.safeParse(payload);
      if (!parsed.success || !checkRateLimit()) return;
      const { roomCode } = parsed.data;
      if (!CONFIG.VOICE_ENABLED || !seatedRoom(roomCode)?.config.voiceEnabled) return;

      const channel = `voice:${roomCode}`;
      const alreadyJoined = socket.rooms.has(channel);
      socket.join(channel);
      socket.data.playerId = sessionData.player.playerId;

      // Send existing peers in this voice room to the joiner
      const voiceRoom = io.sockets.adapter.rooms.get(`voice:${roomCode}`);
      const peers: { playerId: string; socketId: string }[] = [];
      if (voiceRoom) {
        for (const peerSocketId of voiceRoom) {
          if (peerSocketId !== socket.id) {
            const peerSocket = io.sockets.sockets.get(peerSocketId);
            const peerPlayerId = peerSocket?.data.playerId || peerSocketId;
            peers.push({ playerId: peerPlayerId, socketId: peerSocketId });
          }
        }
      }

      let iceServers: { urls: string | string[]; username?: string; credential?: string }[] = [];
      const playerTurnAllowed = allowMessage(
        turnCredentialTimesByPlayer.get(sessionData.player.playerId) ?? (() => {
          const arr: number[] = [];
          turnCredentialTimesByPlayer.set(sessionData.player.playerId, arr);
          return arr;
        })(),
        5
      );
      if (CONFIG.CLOUDFLARE_TURN_KEY_ID && CONFIG.CLOUDFLARE_TURN_API_TOKEN && allowMessage(turnTimes, 3) && playerTurnAllowed) {
        try {
          const response = await fetch(
            `https://rtc.live.cloudflare.com/v1/turn/keys/${CONFIG.CLOUDFLARE_TURN_KEY_ID}/credentials/generate-ice-servers`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${CONFIG.CLOUDFLARE_TURN_API_TOKEN}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ ttl: 3600 }),
              signal: AbortSignal.timeout(3000),
            }
          );
          if (response.ok) {
            const data = (await response.json()) as { iceServers?: { urls: string | string[]; username?: string; credential?: string }[] };
            if (Array.isArray(data.iceServers)) {
              iceServers = data.iceServers;
            }
          }
        } catch {
          // Fall back to STUN-only or static TURN if Cloudflare API is unreachable
        }
      } else if (CONFIG.METERED_TURN_DOMAIN && CONFIG.METERED_TURN_API_KEY && allowMessage(turnTimes, 3) && playerTurnAllowed) {
        try {
          const response = await fetch(
            `https://${CONFIG.METERED_TURN_DOMAIN}/api/v1/turn/credentials?apiKey=${encodeURIComponent(CONFIG.METERED_TURN_API_KEY)}`,
            {
              method: 'GET',
              signal: AbortSignal.timeout(3000),
            }
          );
          if (response.ok) {
            const data = (await response.json()) as { urls: string | string[]; username?: string; credential?: string }[];
            if (Array.isArray(data)) {
              iceServers = data;
            }
          }
        } catch {
          // Fall back to STUN-only if Metered API is unreachable
        }
      } else if (CONFIG.VOICE_TURN_URLS.length && CONFIG.VOICE_TURN_SECRET) {
        const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60;
        const username = `${expiresAt}:${sessionData.player.playerId}`;
        iceServers = [{
          urls: CONFIG.VOICE_TURN_URLS,
          username,
          credential: createHmac('sha1', CONFIG.VOICE_TURN_SECRET).update(username).digest('base64'),
        }];
      }

      socket.emit('voice:peers', { peers, iceServers });
      if (!alreadyJoined) socket.to(channel).emit('voice:peer-joined', {
        playerId: sessionData.player.playerId,
        socketId: socket.id,
      });
    });

    socket.on('voice:signal', (payload: unknown) => {
      const body = voiceSignalSchema.safeParse(payload);
      const roomCode = sessionData.currentRoomCode;
      if (!CONFIG.VOICE_ENABLED || !body.success || !allowMessage(signalTimes, 120) || !seatedRoom(roomCode)?.config.voiceEnabled || !socket.rooms.has(`voice:${roomCode}`)) return;
      const { toSocketId, signal } = body.data;
      if (!io.sockets.sockets.get(toSocketId)?.rooms.has(`voice:${roomCode}`)) return;
      io.to(toSocketId).emit('voice:signal', {
        fromPlayerId: sessionData.player.playerId,
        fromSocketId: socket.id,
        signal,
      });
    });

    socket.on('voice:speaking', (payload: { roomCode: string; isSpeaking: boolean }) => {
      const parsed = voiceRoomSchema.safeParse(payload);
      if (!parsed.success) return;
      const { roomCode } = parsed.data;
      if (!seatedRoom(roomCode) || !socket.rooms.has(`voice:${roomCode}`)) return;
      io.to(`voice:${roomCode}`).emit('voice:player-speaking', {
        playerId: sessionData.player.playerId,
        isSpeaking: !!payload.isSpeaking,
      });
    });

    socket.on('voice:state', (payload: { roomCode: string; isMuted: boolean }) => {
      const parsed = voiceRoomSchema.safeParse(payload);
      if (!parsed.success) return;
      const { roomCode } = parsed.data;
      if (!seatedRoom(roomCode) || !socket.rooms.has(`voice:${roomCode}`)) return;
      io.to(`voice:${roomCode}`).emit('voice:player-state', {
        playerId: sessionData.player.playerId,
        isMuted: !!payload.isMuted,
      });
    });

    socket.on('voice:leave', (payload: { roomCode: string }) => {
      const parsed = voiceRoomSchema.safeParse(payload);
      if (!parsed.success) return;
      const { roomCode } = parsed.data;
      if (!seatedRoom(roomCode) || !socket.rooms.has(`voice:${roomCode}`)) return;
      socket.leave(`voice:${roomCode}`);
      socket.to(`voice:${roomCode}`).emit('voice:peer-left', {
        playerId: sessionData.player.playerId,
        socketId: socket.id,
      });
    });

    // 11. Leave Room
    socket.on('room:leave', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const data = payload as { roomCode?: string };
      const code = roomCodeSchema.safeParse(data?.roomCode ?? sessionData.currentRoomCode).data;
      const room = seatedRoom(code);
      if (room) {
        const playerName = sessionData.player.name;
        const playerId = sessionData.player.playerId;
        room.removePlayer(playerId, !room.isPractice);
        sendWallet();
        socket.emit('room:left');
        socket.leave(`room:${room.code}`);

        // Also leave voice room and notify voice peers
        socket.leave(`voice:${room.code}`);
        socket.to(`voice:${room.code}`).emit('voice:peer-left', {
          playerId: sessionData.player.playerId,
          socketId: socket.id,
        });

        sessionData.currentRoomCode = undefined;

        // If no human players remain connected in the room, pause bots
        const activeHumans = Array.from(room.players.values()).filter(
          (p) => !p.isBot && p.isConnected
        );
        if (activeHumans.length === 0) room.clearBotTimer();
        if (![...room.players.values()].some(player => !player.isBot)) roomManager.removeRoom(room.code);

        broadcastRoomState(room);
        broadcastGameState(room);

        io.to(`room:${room.code}`).emit('table:alert', {
          id: crypto.randomUUID(),
          type: 'LEAVE',
          message: `⚠️ ${playerName} has left the table.`,
        });
      }
    });

    // 12. Player Rebuy (when chips reach 0)
    socket.on('player:rebuy', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const data = payload as { roomCode?: string; amount?: number };
      const code = roomCodeSchema.safeParse(data?.roomCode ?? sessionData.currentRoomCode).data;
      const room = seatedRoom(code);
      if (!room) return;

      const playerId = sessionData.player.playerId;
      const amount = data?.amount ?? (room.config.startingChips || 100000);
      if (!Number.isSafeInteger(amount) || amount < 100 || amount > 50_000_000) {
        socket.emit('error:notification', { code: 'REBUY_DENIED', message: 'Enter a valid rebuy amount.' });
        return;
      }
      const player = room.engine.getPlayer(playerId);
      const inHand = room.engine.isHandInProgress() && player && player.chips > 0 && !player.hasFolded;
      if (!room.isPractice && !inHand) {
        try {
          fundSeat(playerId, room.id, amount, 'Rebuy');
        } catch (error) {
          socket.emit('error:notification', { code: 'REBUY_DENIED', message: (error as Error).message });
          return;
        }
      }
      const result = room.rebuyPlayer(playerId, amount);
      if (!room.isPractice && !inHand) {
        if (!result.success) reverseRebuy(playerId, room.id, amount);
        sendWallet();
      }
      if (!result.success) {
        socket.emit('table:alert', {
          id: crypto.randomUUID(),
          type: 'INFO',
          message: `⚠️ Rebuy rejected: ${result.reason || 'Rebuy not allowed.'}`,
        });
        socket.emit('error:notification', {
          code: 'REBUY_DENIED',
          message: result.reason || 'Rebuy not allowed.',
        });
        return;
      }

      broadcastRoomState(room);
      broadcastGameState(room);

      const rebuyAmt = data?.amount || room.config.startingChips;
      io.to(`room:${room.code}`).emit('table:alert', {
        id: crypto.randomUUID(),
        type: 'REBUY',
        message: `🪙 ${sessionData.player.name} bought ₹${rebuyAmt.toLocaleString('en-IN')} chips!`,
      });
    });

    // 13. Ready for Next Hand
    socket.on('player:sit-out', (value: unknown) => {
      if (!CONFIG.SIT_OUT_ENABLED || !handshakeComplete || typeof value !== 'boolean' || !checkRateLimit()) return;
      const room = seatedRoom(sessionData.currentRoomCode);
      if (!room) return;
      room.setSittingOut(sessionData.player.playerId, value);
      broadcastGameState(room);
    });

    socket.on('player:ready-next', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const data = payload as { roomCode?: string; ready: boolean };
      const code = roomCodeSchema.safeParse(data?.roomCode ?? sessionData.currentRoomCode).data;
      const room = seatedRoom(code);
      if (!room) return;

      const started = room.setPlayerNextHandReady(sessionData.player.playerId, !!data?.ready);
      broadcastRoomState(room);
      broadcastGameState(room);

      if (started) {
        io.to(`room:${room.code}`).emit('table:alert', {
          id: crypto.randomUUID(),
          type: 'INFO',
          message: '♠ All players ready! Dealing next hand...',
        });
      }
    });

    // 14. Host Start Next Hand
    socket.on('game:next-hand', (payload: unknown) => {
      if (!checkRateLimit()) return;
      const data = payload as { roomCode?: string };
      const code = roomCodeSchema.safeParse(data?.roomCode ?? sessionData.currentRoomCode).data;
      const room = seatedRoom(code);
      if (!room) return;

      if (room.hostId !== sessionData.player.playerId) {
        // Non-host player signals ready for next hand
        const started = room.setPlayerNextHandReady(sessionData.player.playerId, true);
        broadcastRoomState(room);
        if (started) {
          broadcastGameState(room);
          io.to(`room:${room.code}`).emit('table:alert', {
            id: crypto.randomUUID(),
            type: 'INFO',
            message: '♠ All players ready! Starting next hand…',
          });
        } else {
          io.to(`room:${room.code}`).emit('table:alert', {
            id: crypto.randomUUID(),
            type: 'INFO',
            message: `✓ ${sessionData.player.name} is ready for next hand`,
          });
        }
        return;
      }

      const started = room.startNextHand();
      if (started.success) {
        broadcastRoomState(room);
        broadcastGameState(room);
        io.to(`room:${room.code}`).emit('table:alert', {
          id: crypto.randomUUID(),
          type: 'INFO',
          message: '♠ Host dealt the next hand!',
        });
      } else {
        socket.emit('error:notification', {
          code: 'CANNOT_START_NEXT_HAND',
          message: started.reason || 'Cannot start next hand.',
        });
      }
    });

    // 15. Disconnect Handler
    socket.on('disconnect', () => {
      if (sessionData.currentRoomCode) {
        const room = seatedRoom(sessionData.currentRoomCode);
        if (room) {
          room.setPlayerConnection(sessionData.player.playerId, false);
          broadcastRoomState(room);
          broadcastGameState(room);

          io.to(`room:${room.code}`).emit('table:alert', {
            id: crypto.randomUUID(),
            type: 'DISCONNECT',
            message: `⚠️ ${sessionData.player.name} disconnected.`,
          });
        }
        // Also notify voice room on disconnect
        socket.to(`voice:${sessionData.currentRoomCode}`).emit('voice:peer-left', {
          playerId: sessionData.player.playerId,
          socketId: socket.id,
        });
      }
    });
  });
}
