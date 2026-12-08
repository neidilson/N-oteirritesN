import 'dotenv/config';
import crypto from 'node:crypto';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import * as webpushNs from 'web-push';
const webpush = (webpushNs as unknown as { default?: typeof webpushNs }).default ?? webpushNs;
import type {
  Room,
  PlayerSlot,
  PlayerColor,
  Piece,
  PieceExpression,
  Currency,
  PlayerCategory,
  ChatMessage,
  BoardThemeId,
  PlatformConfig,
  PaymentMethod,
  AppNotification,
  NotificationType,
  PalancaJetBet,
  PalancaJetChatMessage,
  PalancaJetHistoryRound,
  PalancaJetPhase,
  PalancaJetPublicState,
  BotDifficulty,
  OnlineUserPresence,
  AdminSmsMessage,
  RoomPauseState
} from './src/types/index.ts';
import {
  LUDO_MIN_BET_KZ,
  LUDO_MIN_BET_USDT,
  SAFE_CELLS,
  COLOR_START_CELL,
  canPieceMove,
  getNextPosition,
  getStepsTravelled,
  hasPlayerWon,
  getRandomPositiveExpression,
  getRandomNegativeExpression
} from './src/utils/ludoRules.ts';
import {
  computeCrashPointFromGameHashHex,
  computeElapsedMsForMultiplier,
  computeMultiplierAtElapsedMs
} from './src/utils/palancaJetEngine.ts';
import {
  db,
  DEFAULT_PLATFORM_CONFIG,
  verifySessionToken,
  createSessionToken,
  verifyAdminPin,
  type SessionClaims
} from './src/db/repository.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const TURN_SECONDS = 20;
const MAX_BOT_PAUSES_PER_PLAYER = 3;
const MAX_BOT_PAUSE_MS = 5 * 60 * 1000;
const ADMIN_FREE_THEMES = new Set<BoardThemeId>(['kingdoms', 'football', 'future', 'gang', 'egyptian']);

const VAPID_PUBLIC_KEY = (process.env.VAPID_PUBLIC_KEY || '').trim();
const VAPID_PRIVATE_KEY = (process.env.VAPID_PRIVATE_KEY || '').trim();
const VAPID_SUBJECT = (process.env.VAPID_SUBJECT || 'mailto:suporte@naoteirrites.ao').trim();

let pushEnabled = false;
if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    pushEnabled = true;
    console.log('[N – PUSH] Web Push (VAPID) configurado e ativo.');
  } catch (err) {
    console.warn('[N – PUSH] Chaves VAPID inválidas; Web Push desativado:', err);
    pushEnabled = false;
  }
} else {
  console.log('[N – PUSH] Web Push desativado (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY não configuradas).');
}

interface ClientMeta {
  ws: WebSocket;
  userId: string;
  userName: string;
  userPhone: string;
  userAvatar: string;
  userCategory: PlayerCategory;
  isAdmin: boolean;
  roomId: string | null;
  connectedAt: string;
}

const roomsMap = new Map<string, Room>();
const clientsMap = new Map<WebSocket, ClientMeta>();
const rollingTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
const botTurnTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
const roomMatchEpoch = new Map<string, number>();
const adminReplacedBotMap = new Map<
  string,
  { botUserId: string; name: string; avatar: string; botDifficulty: BotDifficulty }
>();

let platformConfig: PlatformConfig = DEFAULT_PLATFORM_CONFIG;

function getRoomEpoch(roomId: string): number {
  return roomMatchEpoch.get(roomId) || 1;
}

function bumpRoomEpoch(roomId: string): number {
  const next = getRoomEpoch(roomId) + 1;
  roomMatchEpoch.set(roomId, next);
  return next;
}

function isRoomBotMatch(room: Room): boolean {
  return room.players.some((p) => p.isBot || p.botAutoPlay);
}

const BOT_PROFILES = [
  { name: 'Bot Kilamba (IA)', avatar: 'futuristic:male-red' },
  { name: 'Bot Nzinga (IA)', avatar: 'futuristic:female-gold' },
  { name: 'Bot Huambo (IA)', avatar: 'futuristic:male-gold' }
];

function createBotSlot(
  color: PlayerColor,
  botIndex: number,
  difficulty: BotDifficulty = 'medium'
): PlayerSlot {
  const profile = BOT_PROFILES[botIndex % BOT_PROFILES.length];
  return {
    userId: `bot_${color}_${Date.now()}_${botIndex}`,
    name: profile.name,
    avatar: profile.avatar,
    color,
    isReady: true,
    isBot: true,
    botDifficulty: difficulty,
    isConnected: true,
    pieces: createInitialPieces(color),
    category: 'Ouro'
  };
}

function clearRoomTimers(roomId: string) {
  const rTimer = rollingTimeouts.get(roomId);
  if (rTimer) {
    clearTimeout(rTimer);
    rollingTimeouts.delete(roomId);
  }
  const bTimer = botTurnTimeouts.get(roomId);
  if (bTimer) {
    clearTimeout(bTimer);
    botTurnTimeouts.delete(roomId);
  }
}

function createInitialPieces(color: PlayerColor): Piece[] {
  return [0, 1, 2, 3].map((id) => ({
    id,
    color,
    position: -1,
    expression: 'smiling'
  }));
}

function generateRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const code = `AO-${num}`;
  for (const room of roomsMap.values()) {
    if (room.code === code) return generateRoomCode();
  }
  return code;
}

const ALL_COLORS: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

function isValidColor(c: unknown): c is PlayerColor {
  return c === 'red' || c === 'green' || c === 'yellow' || c === 'blue';
}

function getOppositeColor(c: PlayerColor): PlayerColor {
  if (c === 'red') return 'yellow';
  if (c === 'yellow') return 'red';
  if (c === 'green') return 'blue';
  return 'green';
}

function getAvailableColors(maxPlayers: 2 | 3 | 4): PlayerColor[] {
  if (maxPlayers === 2) return ['red', 'yellow', 'green', 'blue'];
  if (maxPlayers === 3) return ['red', 'green', 'yellow', 'blue'];
  return ['red', 'green', 'yellow', 'blue'];
}

function createEmptyRoom(params: {
  id: string;
  code: string;
  name: string;
  hostId: string;
  maxPlayers: 2 | 3 | 4;
  currency: Currency;
  betAmount: number;
  isPrivate: boolean;
  isDemo?: boolean;
  boardTheme?: BoardThemeId;
  botDifficulty?: BotDifficulty;
}): Room {
  const totalPot = params.betAmount * params.maxPlayers;
  const winnerPercent = platformConfig.winnerPercent;
  const commissionPercent = platformConfig.commissionPercent;
  const prizePool = Math.round(totalPot * (winnerPercent / 100));
  const platformCommission = Math.max(0, totalPot - prizePool);

  return {
    id: params.id,
    code: params.code,
    name: params.name,
    hostId: params.hostId,
    maxPlayers: params.maxPlayers,
    currency: params.currency,
    betAmount: params.betAmount,
    prizePool,
    platformCommission,
    winnerPercent,
    commissionPercent,
    isPrivate: params.isPrivate,
    isDemo: params.isDemo,
    stakesDebited: false,
    boardTheme: params.boardTheme || 'classic',
    botDifficulty: params.botDifficulty || 'medium',
    status: 'WAITING',
    players: [],
    boardState: {
      currentTurnColor: 'red',
      diceValue: 1,
      isRolling: false,
      hasRolled: false,
      eligiblePieces: [],
      winner: null,
      turnTimer: TURN_SECONDS,
      consecutiveSixes: 0,
      lastAction: 'Aguardando jogadores reais entrarem na sala...',
      captureEvent: null,
      surrenderOffer: null,
      askedTwoGoalColors: []
    },
    chat: [
      {
        id: `sys_${Date.now()}`,
        userId: 'system',
        userName: 'N – Sistema',
        text: `Sala ${params.code} aberta! Partilhe o código com os seus amigos para jogar online sem bots.`,
        timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        isSystem: true
      }
    ],
    createdAt: new Date().toISOString()
  };
}

// Seed open public rooms with ZERO bots (waiting for real human players online)
function seedPublicRooms() {
  const publicSeeds: Array<{
    id: string;
    code: string;
    name: string;
    maxPlayers: 2 | 3 | 4;
    currency: Currency;
    betAmount: number;
  }> = [
    { id: 'pub_luanda_2p', code: 'AO-1010', name: 'Duelo Luanda 1 vs 1 (300 Kz)', maxPlayers: 2, currency: 'KZ', betAmount: LUDO_MIN_BET_KZ },
    { id: 'pub_luanda_4p', code: 'AO-2020', name: 'Mesa Clássica Angola (4 Jogadores)', maxPlayers: 4, currency: 'KZ', betAmount: 1000 },
    { id: 'pub_benguela_2p', code: 'AO-3030', name: 'Benguela Amigos 1 vs 1', maxPlayers: 2, currency: 'KZ', betAmount: 5000 },
    { id: 'pub_usdt_2p', code: 'INT-4040', name: 'Arena Internacional USDT (1 vs 1)', maxPlayers: 2, currency: 'USDT', betAmount: 10 }
  ];

  for (const seed of publicSeeds) {
    roomsMap.set(
      seed.id,
      createEmptyRoom({
        id: seed.id,
        code: seed.code,
        name: seed.name,
        hostId: 'system',
        maxPlayers: seed.maxPlayers,
        currency: seed.currency,
        betAmount: seed.betAmount,
        isPrivate: false,
        isDemo: false
      })
    );
  }
}

seedPublicRooms();

function sendToClient(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getVisibleRoomsForUser(userId: string, isAdmin = false): Room[] {
  if (isAdmin) return Array.from(roomsMap.values());
  return Array.from(roomsMap.values()).filter(
    (r) => !r.isPrivate || r.hostId === userId || r.players.some((p) => p.userId === userId)
  );
}

function getOnlineCount(): number {
  const uniqueUsers = new Set<string>();
  for (const meta of clientsMap.values()) {
    if (meta.userId) uniqueUsers.add(meta.userId);
  }
  return Math.max(1, uniqueUsers.size);
}

function getOnlineUsersSnapshot(): {
  onlineUsers: OnlineUserPresence[];
  guestConnections: number;
} {
  const byUser = new Map<string, OnlineUserPresence>();
  let guestConnections = 0;

  for (const [clientWs, meta] of clientsMap.entries()) {
    if (clientWs.readyState !== WebSocket.OPEN) continue;
    if (!meta.userId) {
      guestConnections += 1;
      continue;
    }

    const room = meta.roomId ? roomsMap.get(meta.roomId) : undefined;
    const existing = byUser.get(meta.userId);
    if (!existing) {
      byUser.set(meta.userId, {
        userId: meta.userId,
        name: meta.userName || 'Jogador',
        phone: meta.userPhone || undefined,
        avatar: meta.userAvatar,
        category: meta.userCategory || 'Bronze',
        isAdmin: meta.isAdmin,
        connectionsCount: 1,
        status: room ? 'IN_ROOM' : 'LOBBY',
        roomId: room ? room.id : null,
        roomName: room ? room.name : null,
        roomCode: room ? room.code : null,
        connectedAt: meta.connectedAt
      });
    } else {
      existing.connectionsCount += 1;
      existing.isAdmin = existing.isAdmin || meta.isAdmin;
      if (!existing.phone && meta.userPhone) existing.phone = meta.userPhone;
      if (room && !existing.roomId) {
        existing.status = 'IN_ROOM';
        existing.roomId = room.id;
        existing.roomName = room.name;
        existing.roomCode = room.code;
      }
      if (meta.connectedAt < existing.connectedAt) {
        existing.connectedAt = meta.connectedAt;
      }
    }
  }

  const onlineUsers = Array.from(byUser.values()).sort((a, b) => {
    if (a.status !== b.status) return a.status === 'IN_ROOM' ? -1 : 1;
    return a.name.localeCompare(b.name, 'pt-AO');
  });

  return { onlineUsers, guestConnections };
}

function broadcastAdminOnlineUsers() {
  const snapshot = getOnlineUsersSnapshot();
  const payload = JSON.stringify({
    type: 'admin:online_users',
    onlineUsers: snapshot.onlineUsers,
    guestConnections: snapshot.guestConnections
  });
  for (const [ws, meta] of clientsMap.entries()) {
    if (ws.readyState === WebSocket.OPEN && meta.isAdmin) {
      ws.send(payload);
    }
  }
}

function broadcastRoomsList() {
  const onlineCount = getOnlineCount();
  for (const [ws, meta] of clientsMap.entries()) {
    sendToClient(ws, {
      type: 'rooms:list',
      rooms: getVisibleRoomsForUser(meta.userId, meta.isAdmin),
      onlineCount
    });
  }
  broadcastAdminOnlineUsers();
}

function broadcastRoomState(roomId: string) {
  const room = roomsMap.get(roomId);
  if (!room) return;
  const serialized = JSON.stringify({ type: 'room:state', room });
  for (const [ws, meta] of clientsMap.entries()) {
    if (
      ws.readyState === WebSocket.OPEN &&
      (meta.isAdmin || meta.roomId === roomId || room.players.some((p) => p.userId === meta.userId))
    ) {
      ws.send(serialized);
    }
  }
}

function broadcastRoomTick(roomId: string, turnTimer: number) {
  const room = roomsMap.get(roomId);
  if (!room) return;
  const serialized = JSON.stringify({ type: 'room:tick', roomId, turnTimer });
  for (const [ws, meta] of clientsMap.entries()) {
    if (ws.readyState === WebSocket.OPEN && meta.roomId === roomId) {
      ws.send(serialized);
    }
  }
}

function broadcastMatchConfirmed(room: Room) {
  const formattedAmt =
    room.currency === 'USDT'
      ? `${room.betAmount} USDT`
      : `${room.betAmount.toLocaleString('pt-AO')} Kz`;
  const modeTxt = room.isDemo ? 'Modo DEMO' : 'Saldo Real';
  const message = `Aposta confirmada (${formattedAmt} debitados do ${modeTxt}). A partida na mesa ${room.code} começou automaticamente!`;
  const payload = JSON.stringify({
    type: 'match:confirmed',
    roomId: room.id,
    roomCode: room.code,
    betAmount: room.betAmount,
    currency: room.currency,
    isDemo: Boolean(room.isDemo),
    message
  });
  for (const [ws, meta] of clientsMap.entries()) {
    if (
      ws.readyState === WebSocket.OPEN &&
      room.players.some((p) => !p.isBot && !p.adminControlled && p.userId === meta.userId)
    ) {
      ws.send(payload);
    }
  }
}

async function debitHumanPlayersOnMatchStart(
  room: Room
): Promise<{ ok: true; room: Room } | { ok: false; error: string }> {
  const minRequired = room.currency === 'USDT' ? LUDO_MIN_BET_USDT : LUDO_MIN_BET_KZ;
  if (room.betAmount < minRequired) {
    return {
      ok: false,
      error:
        room.currency === 'USDT'
          ? `Valor mínimo de aposta: ${LUDO_MIN_BET_USDT} USDT`
          : `Valor mínimo de aposta: ${LUDO_MIN_BET_KZ} Kz`
    };
  }

  if (room.stakesDebited) {
    return { ok: true, room };
  }

  const humanSlots = room.players.filter((p) => !p.isBot && !p.adminControlled);
  const debitedIds: string[] = [];

  for (const slot of humanSlots) {
    const res = await db.debitMatchStake({
      userId: slot.userId,
      currency: room.currency,
      amount: room.betAmount,
      isDemo: Boolean(room.isDemo),
      roomId: room.id,
      roomCode: room.code
    });
    if (!res.ok) {
      for (const prevId of debitedIds) {
        await db.refundMatchStake({
          userId: prevId,
          currency: room.currency,
          amount: room.betAmount,
          isDemo: Boolean(room.isDemo),
          roomId: room.id,
          roomCode: room.code
        });
        await pushUserSync(prevId);
      }
      return {
        ok: false,
        error: res.error === 'Saldo insuficiente' && humanSlots.length > 1
          ? `Saldo insuficiente de ${slot.name} para iniciar esta aposta.`
          : res.error
      };
    }
    debitedIds.push(slot.userId);
  }

  for (const uid of debitedIds) {
    await pushUserSync(uid);
  }

  return {
    ok: true,
    room: {
      ...room,
      stakesDebited: true
    }
  };
}

const inFlightUserSyncs = new Map<string, Promise<void>>();

async function pushUserSync(userId: string) {
  if (!userId || userId.startsWith('bot_')) return;
  let hasOpenSocket = false;
  for (const [ws, meta] of clientsMap.entries()) {
    if (ws.readyState === WebSocket.OPEN && meta.userId === userId) {
      hasOpenSocket = true;
      break;
    }
  }
  if (!hasOpenSocket) return;

  const existing = inFlightUserSyncs.get(userId);
  if (existing) {
    return existing;
  }

  const job = (async () => {
    try {
      const bundle = await db.getUserSyncBundle(userId, false);
      if (!bundle.user) return;
      const payload = JSON.stringify({
        type: 'user:sync',
        user: bundle.user,
        transactions: bundle.transactions,
        matchHistory: bundle.matchHistory,
        notifications: bundle.notifications,
        smsMessages: bundle.smsMessages
      });
      for (const [ws, meta] of clientsMap.entries()) {
        if (ws.readyState === WebSocket.OPEN && meta.userId === userId) {
          meta.userName = bundle.user.name;
          meta.userAvatar = bundle.user.avatar;
          meta.userCategory = bundle.user.category;
          ws.send(payload);
        }
      }
    } catch (err) {
      console.error('[N – WS] Erro em pushUserSync:', err);
    } finally {
      inFlightUserSyncs.delete(userId);
    }
  })();

  inFlightUserSyncs.set(userId, job);
  return job;
}

function sendSocketSms(message: AdminSmsMessage) {
  const payload = JSON.stringify({ type: 'sms:new', message });
  for (const [ws, meta] of clientsMap.entries()) {
    if (ws.readyState === WebSocket.OPEN && (meta.userId === message.playerId || meta.isAdmin)) {
      ws.send(payload);
    }
  }
}

function sendSocketNotification(userId: string, notification: AppNotification) {
  const payload = JSON.stringify({ type: 'notification:new', notification });
  for (const [ws, meta] of clientsMap.entries()) {
    if (ws.readyState === WebSocket.OPEN && meta.userId === userId) {
      ws.send(payload);
    }
  }
}

async function sendWebPushToUser(
  userId: string,
  payload: { title: string; body: string; url?: string; tag?: string }
) {
  if (!pushEnabled || !userId || userId.startsWith('bot_')) return;
  try {
    const subs = await db.getUserPushSubscriptions(userId);
    if (subs.length === 0) return;

    const jsonPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || '/?tab=wallet',
      tag: payload.tag || 'nti-notification'
    });

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: sub.keys
            },
            jsonPayload
          );
        } catch (err: unknown) {
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            await db.deletePushSubscriptionByEndpoint(sub.endpoint);
          } else {
            console.warn('[N – PUSH] Falha ao enviar push:', statusCode || err);
          }
        }
      })
    );
  } catch (err) {
    console.warn('[N – PUSH] Erro ao processar subscrições push:', err);
  }
}

async function notifyAndPushUser(params: {
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  pushBody?: string;
  url?: string;
  existingNotification?: AppNotification | null;
}) {
  if (!params.userId || params.userId.startsWith('bot_')) return;
  try {
    const notif =
      params.existingNotification ||
      (await db.createNotification({
        userId: params.userId,
        title: params.title,
        body: params.body,
        type: params.type
      }));
    if (notif) {
      sendSocketNotification(params.userId, notif);
    }
    void sendWebPushToUser(params.userId, {
      title: params.title,
      body: params.pushBody || params.body,
      url: params.url || '/?tab=wallet',
      tag: `nti-${params.type}`
    });
  } catch (err) {
    console.error('[N – NOTIFY] Erro ao notificar utilizador:', err);
  }
}

function broadcastAdminRefresh() {
  const payload = JSON.stringify({ type: 'admin:refresh' });
  for (const [ws, meta] of clientsMap.entries()) {
    if (ws.readyState === WebSocket.OPEN && meta.isAdmin) {
      ws.send(payload);
    }
  }
}

async function settleFinishedRoomIfNeeded(
  room: Room,
  matchOutcome: 'normal' | 'forfeit_restart' | 'forfeit_leave' = 'normal'
) {
  if (room.status !== 'FINISHED' || !room.boardState.winner) return;
  try {
    const matchKey = `${room.id}:${getRoomEpoch(room.id)}`;
    const { affectedUsers, matchEntry } = await db.settleMatchVictory({
      room,
      matchKey,
      winnerColor: room.boardState.winner,
      matchOutcome
    });
    for (const u of affectedUsers) {
      await pushUserSync(u.id);
    }
    if (matchEntry) {
      broadcastAdminRefresh();
    }
  } catch (err) {
    console.error('[N – DB] Erro ao liquidar partida:', err);
  }
}

function passTurnToNextPlayer(room: Room, reason: string): Room {
  const eligiblePlayers = room.players.filter((p) => !p.resigned);
  const pool = eligiblePlayers.length > 0 ? eligiblePlayers : room.players;
  if (pool.length === 0) return room;

  const activeColors = pool.map((p) => p.color);
  const currentIndex = activeColors.indexOf(room.boardState.currentTurnColor);
  const nextColor = activeColors[(currentIndex + 1) % activeColors.length];
  const nextPlayer = pool.find((p) => p.color === nextColor);

  return {
    ...room,
    boardState: {
      ...room.boardState,
      currentTurnColor: nextColor,
      hasRolled: false,
      isRolling: false,
      eligiblePieces: [],
      turnTimer: TURN_SECONDS,
      consecutiveSixes: 0,
      lastAction: `${reason} Agora é a vez de ${nextPlayer?.name || nextColor}.`,
      captureEvent: null
    }
  };
}

function executeMoveOnRoom(room: Room, playerColor: PlayerColor, pieceIndex: number): Room {
  const diceVal = room.boardState.diceValue;
  const player = room.players.find((p) => p.color === playerColor);
  if (!player) return room;

  const piece = player.pieces[pieceIndex];
  if (!piece || !canPieceMove(piece, diceVal)) return room;

  const newPos = getNextPosition(piece, diceVal);
  let capturedOpponent: { color: PlayerColor; pieceIndex: number; playerName: string } | null = null;

  if (newPos >= 0 && newPos <= 51 && !SAFE_CELLS.has(newPos)) {
    for (const otherPlayer of room.players) {
      if (otherPlayer.color === playerColor) continue;
      const hitPieceIdx = otherPlayer.pieces.findIndex((p) => p.position === newPos);
      if (hitPieceIdx !== -1) {
        capturedOpponent = {
          color: otherPlayer.color,
          pieceIndex: hitPieceIdx,
          playerName: otherPlayer.name
        };
        break;
      }
    }
  }

  const updatedPlayers = room.players.map((p) => {
    if (p.color === playerColor) {
      const nextPieces = p.pieces.map((pc) => {
        if (pc.id === pieceIndex) {
          const isGoal = newPos === 200;
          return {
            ...pc,
            position: newPos,
            expression: (isGoal || capturedOpponent ? getRandomPositiveExpression() : pc.expression) as PieceExpression,
            bubbleText: isGoal ? 'CHEGUEI À META!' : capturedOpponent ? 'FOSTE APANHADO! 🔥' : undefined
          };
        }
        return { ...pc, bubbleText: undefined };
      });
      return { ...p, pieces: nextPieces };
    }

    if (capturedOpponent && p.color === capturedOpponent.color) {
      const nextPieces = p.pieces.map((pc) => {
        if (pc.id === capturedOpponent.pieceIndex) {
          return {
            ...pc,
            position: -1,
            expression: getRandomNegativeExpression(),
            bubbleText: 'NÃO ACREDITO! 😭'
          };
        }
        return pc;
      });
      return { ...p, pieces: nextPieces };
    }

    return p;
  });

  const activePlayerAfterMove = updatedPlayers.find((p) => p.color === playerColor)!;
  const finishedCount = activePlayerAfterMove.pieces.filter((p) => p.position === 200).length;
  const isWin = hasPlayerWon(activePlayerAfterMove.pieces, 3);

  if (isWin) {
    return {
      ...room,
      status: 'FINISHED',
      players: updatedPlayers,
      boardState: {
        ...room.boardState,
        winner: playerColor,
        hasRolled: false,
        isRolling: false,
        eligiblePieces: [],
        surrenderOffer: null,
        lastAction: `🏆 ${activePlayerAfterMove.name} colocou 3 peças na meta e venceu a partida!`
      }
    };
  }

  const getsBonusRoll = diceVal === 6 || capturedOpponent !== null;
  let nextRoomState: Room = getsBonusRoll
    ? {
        ...room,
        players: updatedPlayers,
        boardState: {
          ...room.boardState,
          hasRolled: false,
          isRolling: false,
          eligiblePieces: [],
          turnTimer: TURN_SECONDS,
          lastAction: capturedOpponent
            ? `🔥 ${player.name} capturou a peça de ${capturedOpponent.playerName}! Joga novamente!`
            : `🎲 ${player.name} tirou um 6! Tem direito a mais uma jogada!`,
          captureEvent: capturedOpponent
            ? {
                captorColor: playerColor,
                capturedColor: capturedOpponent.color,
                position: newPos,
                text: `${player.name} capturou ${capturedOpponent.playerName}! Foste apanhado!`
              }
            : null
        }
      }
    : passTurnToNextPlayer(
        {
          ...room,
          players: updatedPlayers
        },
        `${player.name} moveu a peça.`
      );

  // When a player hits 2 pieces in the goal for the first time, ask losing opponent(s) to continue or accept defeat
  const alreadyAsked = nextRoomState.boardState.askedTwoGoalColors || [];
  if (finishedCount === 2 && !alreadyAsked.includes(playerColor)) {
    const losingOpponents = updatedPlayers.filter(
      (p) =>
        p.color !== playerColor &&
        !p.resigned &&
        p.pieces.filter((pc) => pc.position === 200).length < 2
    );
    const humanLosers = losingOpponents.filter((p) => !p.isBot);
    const updatedAsked = [...alreadyAsked, playerColor];

    if (humanLosers.length > 0) {
      nextRoomState = {
        ...nextRoomState,
        boardState: {
          ...nextRoomState.boardState,
          askedTwoGoalColors: updatedAsked,
          surrenderOffer: {
            leaderColor: playerColor,
            leaderName: activePlayerAfterMove.name,
            targetColors: humanLosers.map((p) => p.color),
            respondedColors: []
          },
          lastAction: `⚠️ ${activePlayerAfterMove.name} colocou 2 peças na meta! Aguardando o adversário decidir se continua o jogo ou aceita a derrota.`
        }
      };
    } else if (losingOpponents.length > 0) {
      nextRoomState = {
        ...nextRoomState,
        boardState: {
          ...nextRoomState.boardState,
          askedTwoGoalColors: updatedAsked,
          lastAction: `⚠️ ${activePlayerAfterMove.name} já tem 2 peças na meta (falta 1)! O adversário decidiu continuar até ao fim!`
        }
      };
    }
  }

  return nextRoomState;
}

async function joinClientToRoom(
  meta: ClientMeta,
  room: Room,
  preferredColor?: PlayerColor
): Promise<{ ok: boolean; error?: string; room?: Room }> {
  // Check if already in room (idempotent reconnection)
  const existingIndex = room.players.findIndex((p) => p.userId === meta.userId);
  if (existingIndex !== -1) {
    if (room.players[existingIndex].resigned && room.status === 'PLAYING') {
      return { ok: false, error: 'Você já desistiu desta partida em andamento.' };
    }
    room.players[existingIndex] = {
      ...room.players[existingIndex],
      name: meta.userName,
      avatar: meta.userAvatar,
      category: meta.userCategory,
      isConnected: true,
      isBot: false
    };
    meta.roomId = room.id;
    roomsMap.set(room.id, room);
    return { ok: true, room };
  }

  if (room.players.length >= room.maxPlayers) {
    return { ok: false, error: 'Esta sala já está cheia.' };
  }

  if (room.status === 'FINISHED') {
    return { ok: false, error: 'Esta partida já terminou.' };
  }

  // Server-authoritative Ludo minimum bet + balance check BEFORE seating player
  const minBet = room.currency === 'USDT' ? LUDO_MIN_BET_USDT : LUDO_MIN_BET_KZ;
  if (room.betAmount < minBet) {
    return {
      ok: false,
      error:
        room.currency === 'USDT'
          ? `Valor mínimo de aposta: ${LUDO_MIN_BET_USDT} USDT`
          : `Valor mínimo de aposta: ${LUDO_MIN_BET_KZ} Kz`
    };
  }

  const eligibility = await db.checkMatchStakeEligibility({
    userId: meta.userId,
    currency: room.currency,
    amount: room.betAmount,
    isDemo: Boolean(room.isDemo)
  });
  if (!eligibility.ok) {
    return { ok: false, error: eligibility.error };
  }

  const usedColors = new Set(room.players.map((p) => p.color));
  let assignedColor: PlayerColor | undefined;

  if (preferredColor && isValidColor(preferredColor) && !usedColors.has(preferredColor)) {
    assignedColor = preferredColor;
  } else if (room.maxPlayers === 2 && room.players.length === 1) {
    const opposite = getOppositeColor(room.players[0].color);
    if (!usedColors.has(opposite)) assignedColor = opposite;
  }

  if (!assignedColor) {
    const allowedColors = getAvailableColors(room.maxPlayers);
    assignedColor = allowedColors.find((c) => !usedColors.has(c));
  }

  if (!assignedColor) {
    return { ok: false, error: 'Não há lugares disponíveis nesta mesa.' };
  }

  const dbUser = await db.getUserById(meta.userId);
  const newSlot: PlayerSlot = {
    userId: meta.userId,
    name: meta.userName,
    avatar: meta.userAvatar,
    color: assignedColor,
    isReady: true,
    isBot: false,
    isConnected: true,
    pieces: createInitialPieces(assignedColor),
    category: meta.userCategory
  };

  // If public seeded room had hostId === 'system', promote first human player to host
  const updatedHostId = room.hostId === 'system' || room.players.length === 0 ? meta.userId : room.hostId;
  const effectiveRoomDifficulty: BotDifficulty =
    room.players.length === 0 && dbUser?.botDifficulty === 'hard' ? 'hard' : room.botDifficulty || 'medium';

  const updatedPlayers = [...room.players, newSlot];
  const shouldAutoStart = updatedPlayers.length >= room.maxPlayers;

  const totalPot = room.betAmount * (shouldAutoStart ? updatedPlayers.length : room.maxPlayers);
  const wPct = room.winnerPercent ?? platformConfig.winnerPercent;
  const prizePool = Math.round(totalPot * (wPct / 100));
  const platformCommission = Math.max(0, totalPot - prizePool);

  const systemMsg: ChatMessage = {
    id: `sys_join_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: 'system',
    userName: 'N – Sistema',
    text: shouldAutoStart
      ? `${meta.userName} entrou na sala! Aposta de ${room.betAmount.toLocaleString('pt-AO')} ${room.currency} debitada — partida iniciada automaticamente!`
      : `${meta.userName} entrou na sala (${updatedPlayers.length}/${room.maxPlayers}). O valor da aposta será debitado no início da partida.`,
    timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
    isSystem: true
  };

  let updatedRoom: Room = {
    ...room,
    hostId: updatedHostId,
    botDifficulty: effectiveRoomDifficulty,
    players: updatedPlayers,
    prizePool,
    platformCommission,
    status: shouldAutoStart ? 'PLAYING' : room.status,
    boardState: {
      ...room.boardState,
      currentTurnColor: shouldAutoStart ? updatedPlayers[0].color : room.boardState.currentTurnColor,
      turnTimer: TURN_SECONDS,
      lastAction: shouldAutoStart
        ? `Partida iniciada automaticamente! É a vez de ${updatedPlayers[0].name}. Role o dado!`
        : `${meta.userName} sentou-se na mesa. Aguardando mais jogadores (${updatedPlayers.length}/${room.maxPlayers})...`
    },
    chat: [...room.chat, systemMsg]
  };

  if (shouldAutoStart && !updatedRoom.stakesDebited) {
    const debited = await debitHumanPlayersOnMatchStart(updatedRoom);
    if (!debited.ok) {
      return { ok: false, error: debited.error };
    }
    updatedRoom = debited.room;
  }

  meta.roomId = updatedRoom.id;
  roomsMap.set(updatedRoom.id, updatedRoom);
  if (shouldAutoStart && updatedRoom.stakesDebited) {
    broadcastMatchConfirmed(updatedRoom);
  }
  return { ok: true, room: updatedRoom };
}

function clearReplacedBotsForRoom(roomId: string) {
  const prefix = `${roomId}:`;
  for (const key of Array.from(adminReplacedBotMap.keys())) {
    if (key.startsWith(prefix)) {
      adminReplacedBotMap.delete(key);
    }
  }
}

function releaseAdminBotControl(roomId: string, adminUserId: string): Room | null {
  const room = roomsMap.get(roomId);
  if (!room) return null;

  const targetSlot =
    room.players.find((p) => p.adminControlled && p.userId === adminUserId) ||
    room.players.find((p) => p.adminControlled);
  if (!targetSlot) return null;

  const mapKey = `${roomId}:${targetSlot.color}`;
  const saved = adminReplacedBotMap.get(mapKey);
  adminReplacedBotMap.delete(mapKey);

  const fallbackProfile = BOT_PROFILES[0];
  const restoredBotUserId = saved?.botUserId || `bot_${targetSlot.color}_${Date.now()}`;
  const restoredBotName = saved?.name || fallbackProfile.name;
  const restoredBotAvatar = saved?.avatar || fallbackProfile.avatar;
  const restoredDifficulty: BotDifficulty =
    saved?.botDifficulty || targetSlot.botDifficulty || room.botDifficulty || 'medium';

  const updatedPlayers = room.players.map((p) => {
    if (p.color !== targetSlot.color) return p;
    return {
      ...p,
      userId: restoredBotUserId,
      name: restoredBotName,
      avatar: restoredBotAvatar,
      isBot: true,
      botAutoPlay: false,
      botDifficulty: restoredDifficulty,
      isConnected: true,
      adminControlled: false,
      category: 'Ouro' as PlayerCategory
    };
  });

  const sysMsg: ChatMessage = {
    id: `sys_admin_release_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    userId: 'system',
    userName: 'N – Admin',
    text: `Administrador devolveu o lugar ao ${restoredBotName}.`,
    timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
    isSystem: true
  };

  const updatedRoom: Room = {
    ...room,
    players: updatedPlayers,
    boardState: {
      ...room.boardState,
      lastAction: `🤖 Administrador devolveu o lugar ao ${restoredBotName}.`
    },
    chat: [...room.chat.slice(-80), sysMsg]
  };

  roomsMap.set(roomId, updatedRoom);
  return updatedRoom;
}

async function removeClientFromCurrentRoom(meta: ClientMeta) {
  if (!meta.roomId) return;
  const room = roomsMap.get(meta.roomId);
  const prevRoomId = meta.roomId;
  meta.roomId = null;

  if (!room) {
    broadcastAdminOnlineUsers();
    return;
  }

  const leavingPlayer = room.players.find((p) => p.userId === meta.userId);
  if (!leavingPlayer) {
    broadcastAdminOnlineUsers();
    return;
  }

  // If Admin temporarily took over a Bot seat, cleanly hand the seat back to the Bot without disrupting the match
  if (leavingPlayer.adminControlled) {
    releaseAdminBotControl(prevRoomId, meta.userId);
    broadcastRoomState(prevRoomId);
    broadcastRoomsList();
    scheduleBotTurnIfNeeded(prevRoomId);
    return;
  }

  // Refund stake ONLY if stakes were already debited BEFORE leaving a WAITING room
  if (room.status === 'WAITING' && room.stakesDebited && room.betAmount > 0 && !leavingPlayer.isBot) {
    await db.refundMatchStake({
      userId: leavingPlayer.userId,
      currency: room.currency,
      amount: room.betAmount,
      isDemo: Boolean(room.isDemo),
      roomId: room.id,
      roomCode: room.code
    });
    await pushUserSync(leavingPlayer.userId);
  }

  const isActivePlayingForfeit =
    room.status === 'PLAYING' &&
    !room.boardState.winner &&
    !leavingPlayer.isBot &&
    !leavingPlayer.adminControlled &&
    !leavingPlayer.resigned;

  const remainingPlayers = room.players.filter((p) => p.userId !== meta.userId);
  const remainingHumans = remainingPlayers.filter((p) => !p.isBot);

  // If no human players remain in the room, record active forfeit first, then clear timers and remove/reset the room
  if (remainingHumans.length === 0) {
    if (isActivePlayingForfeit) {
      const forfeitRes = await db.recordLudoForfeit({
        room,
        forfeiterUserId: leavingPlayer.userId,
        reason: 'forfeit_leave',
        matchKey: `${room.id}:${getRoomEpoch(room.id)}:forfeit_leave:${leavingPlayer.userId}`
      });
      for (const u of forfeitRes.affectedUsers) {
        await pushUserSync(u.id);
      }
      if (forfeitRes.matchEntry) {
        broadcastAdminRefresh();
      }
    }

    clearRoomTimers(room.id);
    clearReplacedBotsForRoom(room.id);
    if (room.id.startsWith('pub_')) {
      const resetSeed = createEmptyRoom({
        id: room.id,
        code: room.code,
        name: room.name,
        hostId: 'system',
        maxPlayers: room.maxPlayers,
        currency: room.currency,
        betAmount: room.betAmount,
        isPrivate: false,
        isDemo: room.isDemo
      });
      roomsMap.set(room.id, resetSeed);
    } else {
      roomsMap.delete(room.id);
    }
    broadcastRoomsList();
    return;
  }

  // Reassign host to a human player if needed
  const nextHostId = room.hostId === meta.userId ? remainingHumans[0].userId : room.hostId;
  const clearedPauseState: RoomPauseState | null =
    room.pauseState && room.pauseState.pausedByUserId === leavingPlayer.userId
      ? { ...room.pauseState, isPaused: false, pausedByUserId: undefined, pausedByName: undefined, pausedAtMs: undefined, expiresAtMs: undefined }
      : room.pauseState || null;

  let updatedRoom: Room = {
    ...room,
    hostId: nextHostId,
    pauseState: clearedPauseState,
    players: isActivePlayingForfeit
      ? room.players.map((p) =>
          p.userId === meta.userId ? { ...p, resigned: true, isConnected: false } : p
        )
      : remainingPlayers,
    chat: [
      ...room.chat,
      {
        id: `sys_leave_${Date.now()}`,
        userId: 'system',
        userName: 'N – Sistema',
        text: isActivePlayingForfeit
          ? `🏳️ ${leavingPlayer.name} saiu durante a partida e perdeu a aposta por desistência.`
          : `${leavingPlayer.name} saiu da mesa.`,
        timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        isSystem: true
      }
    ]
  };

  if (room.status === 'PLAYING' && !room.boardState.winner) {
    const activeNonResigned = updatedRoom.players.filter((p) => !p.resigned);
    if (activeNonResigned.length < 2 && activeNonResigned[0]) {
      clearRoomTimers(prevRoomId);
      const winnerSlot = activeNonResigned[0];
      updatedRoom = {
        ...updatedRoom,
        status: 'FINISHED',
        pauseState: null,
        boardState: {
          ...updatedRoom.boardState,
          winner: winnerSlot.color,
          hasRolled: false,
          isRolling: false,
          eligiblePieces: [],
          surrenderOffer: null,
          lastAction: `🏳️ ${leavingPlayer.name} saiu e perdeu a aposta! 🏆 ${winnerSlot.name} venceu!`
        }
      };
      roomsMap.set(prevRoomId, updatedRoom);
      await settleFinishedRoomIfNeeded(updatedRoom, 'forfeit_leave');
      broadcastRoomState(prevRoomId);
      broadcastRoomsList();
      return;
    }

    if (room.boardState.currentTurnColor === leavingPlayer.color && activeNonResigned[0]) {
      updatedRoom = passTurnToNextPlayer(updatedRoom, `${leavingPlayer.name} desistiu da partida.`);
    }
  }

  roomsMap.set(prevRoomId, updatedRoom);
  broadcastRoomState(prevRoomId);
  broadcastRoomsList();
  scheduleBotTurnIfNeeded(prevRoomId);
}

function isPlayerBotControlled(player: PlayerSlot | undefined): boolean {
  return Boolean(player && !player.resigned && (player.isBot || player.botAutoPlay));
}

function getEffectiveBotDifficulty(room: Room, player: PlayerSlot): BotDifficulty {
  if (player.botDifficulty === 'hard' || player.botDifficulty === 'medium') {
    return player.botDifficulty;
  }
  return room.botDifficulty === 'hard' ? 'hard' : 'medium';
}

function countThreatsAt(room: Room, botColor: PlayerColor, cellPos: number): number {
  if (cellPos < 0 || cellPos > 51 || SAFE_CELLS.has(cellPos)) return 0;
  let threats = 0;
  for (const other of room.players) {
    if (other.color === botColor || other.resigned) continue;
    for (const op of other.pieces) {
      if (op.position < 0 || op.position > 51) continue;
      const dist = (cellPos - op.position + 52) % 52;
      if (dist >= 1 && dist <= 6) {
        const oppSteps = getStepsTravelled(other.color, op.position);
        if (oppSteps + dist <= 50) {
          threats += 1;
        }
      }
    }
  }
  return threats;
}

function countTargetsAhead(room: Room, botColor: PlayerColor, cellPos: number): number {
  if (cellPos < 0 || cellPos > 51) return 0;
  const mySteps = getStepsTravelled(botColor, cellPos);
  let targets = 0;
  for (const other of room.players) {
    if (other.color === botColor || other.resigned) continue;
    for (const op of other.pieces) {
      if (op.position < 0 || op.position > 51 || SAFE_CELLS.has(op.position)) continue;
      const dist = (op.position - cellPos + 52) % 52;
      if (dist >= 1 && dist <= 6 && mySteps + dist <= 50) {
        targets += 1;
      }
    }
  }
  return targets;
}

function evaluateBotMoveScore(
  room: Room,
  botColor: PlayerColor,
  piece: Piece,
  diceVal: number,
  difficulty: BotDifficulty
): number {
  const nextPos = getNextPosition(piece, diceVal);
  let score = 0;

  let captures = false;
  let capturedSteps = 0;
  if (nextPos >= 0 && nextPos <= 51 && !SAFE_CELLS.has(nextPos)) {
    for (const other of room.players) {
      if (other.color === botColor || other.resigned) continue;
      for (const op of other.pieces) {
        if (op.position === nextPos) {
          captures = true;
          capturedSteps = Math.max(capturedSteps, getStepsTravelled(other.color, op.position));
        }
      }
    }
  }

  if (difficulty === 'medium') {
    if (nextPos === 200) score += 200;
    if (captures) score += 150;
    if (piece.position === -1 && nextPos >= 0) score += 90;
    if (SAFE_CELLS.has(nextPos)) score += 45;
    if (nextPos >= 100 && nextPos <= 104) score += 65;
    if (piece.position >= 0) score += getStepsTravelled(botColor, piece.position) * 0.5;
    return score;
  }

  // HARD mode: deep tactical evaluation (captures prioritized by enemy progress, threat avoidance, safe squares, stalking, efficient base exits)
  const botPlayer = room.players.find((p) => p.color === botColor);
  const goalCount = botPlayer ? botPlayer.pieces.filter((p) => p.position === 200).length : 0;
  const activeCount = botPlayer
    ? botPlayer.pieces.filter((p) => p.position >= 0 && p.position < 200).length
    : 1;

  if (nextPos === 200) {
    score += goalCount >= 2 ? 950 : 450;
  }

  if (captures) {
    let maxOppGoalBonus = 0;
    for (const other of room.players) {
      if (other.color === botColor || other.resigned) continue;
      if (other.pieces.some((op) => op.position === nextPos)) {
        const oppGoals = other.pieces.filter((op) => op.position === 200).length;
        maxOppGoalBonus = Math.max(maxOppGoalBonus, oppGoals * 65);
      }
    }
    score += 340 + capturedSteps * 3 + maxOppGoalBonus;
  }

  const curThreats = countThreatsAt(room, botColor, piece.position);
  const nextThreats = countThreatsAt(room, botColor, nextPos);

  if (curThreats > 0 && nextThreats === 0) {
    score += 165 * curThreats;
  }
  if (nextThreats > 0 && !captures) {
    score -= 130 * nextThreats;
    if (piece.position >= 0 && SAFE_CELLS.has(piece.position)) {
      score -= 90;
    }
  }

  if (nextPos >= 100 && nextPos <= 104) {
    score += 165 + (nextPos - 99) * 18;
  }
  if (SAFE_CELLS.has(nextPos)) {
    score += 95;
  }
  if (piece.position === -1 && nextPos >= 0) {
    const startThreats = countThreatsAt(room, botColor, nextPos);
    score += activeCount < 2 ? 210 : 140;
    if (startThreats === 0) score += 45;
  }
  if (nextPos >= 0 && nextPos <= 51 && nextThreats === 0) {
    const targets = countTargetsAhead(room, botColor, nextPos);
    if (targets > 0) score += 55 * Math.min(2, targets);
  }
  if (nextPos === COLOR_START_CELL[botColor] && captures) {
    score += 40;
  }
  if (piece.position >= 0 && nextPos < 100) {
    score += getStepsTravelled(botColor, piece.position) * 1.4;
  }

  return score;
}

function chooseBestBotPiece(
  room: Room,
  botColor: PlayerColor,
  diceVal: number,
  eligible: number[],
  difficulty: BotDifficulty = 'medium'
): number {
  const botPlayer = room.players.find((p) => p.color === botColor);
  if (!botPlayer || eligible.length === 0) return eligible[0];

  let bestPieceId = eligible[0];
  let bestScore = -99999;

  for (const pieceId of eligible) {
    const piece = botPlayer.pieces.find((p) => p.id === pieceId);
    if (!piece) continue;
    const score = evaluateBotMoveScore(room, botColor, piece, diceVal, difficulty);
    if (score > bestScore) {
      bestScore = score;
      bestPieceId = pieceId;
    }
  }

  return bestPieceId;
}

function rollBotDice(_room: Room, _activeBot: PlayerSlot, _difficulty: BotDifficulty): number {
  // Dice must ALWAYS be 100% random and fair across all difficulties (strategy comes from move selection)
  return Math.floor(Math.random() * 6) + 1;
}

function getHardBotThinkDelayMs(): number {
  return 1200 + Math.floor(Math.random() * 1300); // 1.2s – 2.5s natural variable pause
}

function scheduleBotTurnIfNeeded(roomId: string) {
  const existingBotTimer = botTurnTimeouts.get(roomId);
  if (existingBotTimer) {
    clearTimeout(existingBotTimer);
    botTurnTimeouts.delete(roomId);
  }

  const room = roomsMap.get(roomId);
  if (!room || room.status !== 'PLAYING' || room.boardState.winner || room.boardState.surrenderOffer || room.pauseState?.isPaused || room.players.length < 2) return;

  const activePlayer = room.players.find((p) => p.color === room.boardState.currentTurnColor);
  if (!isPlayerBotControlled(activePlayer)) return;

  const initialDiff = activePlayer ? getEffectiveBotDifficulty(room, activePlayer) : 'medium';

  // If the player already rolled manually before Admin activated auto-bot, execute move after appropriate pause
  if (room.boardState.hasRolled && room.boardState.eligiblePieces.length > 0 && activePlayer) {
    const resumeDelayMs = initialDiff === 'hard' ? getHardBotThinkDelayMs() : 150;
    const moveTimer = setTimeout(() => {
      const preMoveRoom = roomsMap.get(roomId);
      if (!preMoveRoom || preMoveRoom.status !== 'PLAYING' || preMoveRoom.boardState.winner || preMoveRoom.boardState.surrenderOffer || preMoveRoom.pauseState?.isPaused) return;
      const movingBot = preMoveRoom.players.find((p) => p.color === preMoveRoom.boardState.currentTurnColor);
      if (!isPlayerBotControlled(movingBot) || !movingBot || !preMoveRoom.boardState.hasRolled) return;

      const difficulty = getEffectiveBotDifficulty(preMoveRoom, movingBot);
      const chosenPieceId = chooseBestBotPiece(
        preMoveRoom,
        movingBot.color,
        preMoveRoom.boardState.diceValue,
        preMoveRoom.boardState.eligiblePieces,
        difficulty
      );
      const afterMoveRoom = executeMoveOnRoom(preMoveRoom, movingBot.color, chosenPieceId);
      roomsMap.set(roomId, afterMoveRoom);
      broadcastRoomState(roomId);
      if (afterMoveRoom.status === 'FINISHED') {
        void settleFinishedRoomIfNeeded(afterMoveRoom);
        broadcastRoomsList();
      } else {
        scheduleBotTurnIfNeeded(roomId);
      }
    }, resumeDelayMs);
    botTurnTimeouts.set(roomId, moveTimer);
    return;
  }

  // Step 1: Pre-roll timing (Medium stays fast; Hard uses natural pacing)
  const preRollDelayMs = initialDiff === 'hard' ? 650 + Math.floor(Math.random() * 400) : 110;
  const rollDelay = setTimeout(() => {
    const curRoom = roomsMap.get(roomId);
    if (!curRoom || curRoom.status !== 'PLAYING' || curRoom.boardState.winner || curRoom.boardState.surrenderOffer || curRoom.pauseState?.isPaused) return;
    const bot = curRoom.players.find((p) => p.color === curRoom.boardState.currentTurnColor);
    if (!isPlayerBotControlled(bot) || !bot || curRoom.boardState.hasRolled || curRoom.boardState.isRolling) return;

    const difficulty = getEffectiveBotDifficulty(curRoom, bot);
    const diffLabel = difficulty === 'hard' ? 'Difícil' : 'Médio';
    const rollingRoom: Room = {
      ...curRoom,
      boardState: {
        ...curRoom.boardState,
        isRolling: true,
        lastAction: `🤖 ${bot.name} (${diffLabel}) lançou o dado...`
      }
    };
    roomsMap.set(roomId, rollingRoom);
    broadcastRoomState(roomId);

    // Step 2: Reveal fair dice roll
    const spinDurationMs = difficulty === 'hard' ? 620 : 150;
    const resolveTimer = setTimeout(() => {
      const latestRoom = roomsMap.get(roomId);
      if (!latestRoom || latestRoom.status !== 'PLAYING' || latestRoom.boardState.winner || latestRoom.boardState.surrenderOffer || latestRoom.pauseState?.isPaused) return;
      const activeBot = latestRoom.players.find((p) => p.color === latestRoom.boardState.currentTurnColor);
      if (!isPlayerBotControlled(activeBot) || !activeBot) return;

      const activeDiff = getEffectiveBotDifficulty(latestRoom, activeBot);
      const diceVal = rollBotDice(latestRoom, activeBot, activeDiff);
      const eligible = activeBot.pieces.filter((p) => canPieceMove(p, diceVal)).map((p) => p.id);

      if (eligible.length === 0) {
        const passedRoom = passTurnToNextPlayer(
          {
            ...latestRoom,
            boardState: { ...latestRoom.boardState, diceValue: diceVal }
          },
          `🤖 ${activeBot.name} tirou ${diceVal}, sem jogadas possíveis.`
        );
        roomsMap.set(roomId, passedRoom);
        broadcastRoomState(roomId);
        scheduleBotTurnIfNeeded(roomId);
        return;
      }

      const rolledRoom: Room = {
        ...latestRoom,
        boardState: {
          ...latestRoom.boardState,
          diceValue: diceVal,
          isRolling: false,
          hasRolled: true,
          eligiblePieces: eligible,
          lastAction:
            activeDiff === 'hard'
              ? `🤖 ${activeBot.name} (Difícil) tirou ${diceVal} e está a analisar a melhor jogada...`
              : `🤖 ${activeBot.name} tirou um ${diceVal}!`
        }
      };
      roomsMap.set(roomId, rolledRoom);
      broadcastRoomState(roomId);

      // Step 3: Execute move (Hard bot pauses 1.2s–2.5s naturally; Medium keeps brisk 130ms)
      const moveDelayMs = activeDiff === 'hard' ? getHardBotThinkDelayMs() : 130;
      const moveTimer = setTimeout(() => {
        const preMoveRoom = roomsMap.get(roomId);
        if (!preMoveRoom || preMoveRoom.status !== 'PLAYING' || preMoveRoom.boardState.winner || preMoveRoom.boardState.surrenderOffer || preMoveRoom.pauseState?.isPaused) return;
        const movingBot = preMoveRoom.players.find((p) => p.color === preMoveRoom.boardState.currentTurnColor);
        if (!isPlayerBotControlled(movingBot) || !movingBot || !preMoveRoom.boardState.hasRolled) return;

        const moveDiff = getEffectiveBotDifficulty(preMoveRoom, movingBot);
        const chosenPieceId = chooseBestBotPiece(
          preMoveRoom,
          movingBot.color,
          preMoveRoom.boardState.diceValue,
          preMoveRoom.boardState.eligiblePieces,
          moveDiff
        );
        const afterMoveRoom = executeMoveOnRoom(preMoveRoom, movingBot.color, chosenPieceId);
        roomsMap.set(roomId, afterMoveRoom);
        broadcastRoomState(roomId);
        if (afterMoveRoom.status === 'FINISHED') {
          void settleFinishedRoomIfNeeded(afterMoveRoom);
          broadcastRoomsList();
        } else {
          scheduleBotTurnIfNeeded(roomId);
        }
      }, moveDelayMs);

      botTurnTimeouts.set(roomId, moveTimer);
    }, spinDurationMs);

    botTurnTimeouts.set(roomId, resolveTimer);
  }, preRollDelayMs);

  botTurnTimeouts.set(roomId, rollDelay);
}

interface AuthedRequest extends Request {
  session?: SessionClaims;
}

function getBearerClaims(req: Request): SessionClaims | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return verifySessionToken(header.slice(7).trim());
}

function requireUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const claims = getBearerClaims(req);
  if (!claims) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
    return;
  }
  req.session = claims;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const claims = getBearerClaims(req);
  if (!claims || !claims.isAdmin) {
    res.status(403).json({ error: 'Acesso restrito ao Administrador N.' });
    return;
  }
  req.session = claims;
  next();
}

// =========================================================
// Palanca Jet — Server-Authoritative Multiplayer Crash Loop
// =========================================================

class PalancaJetManager {
  private phase: PalancaJetPhase = 'BETTING';
  private roundId = '';
  private roundNumber = 0;
  private seedHash = '';
  private serverSeed = '';
  private crashPoint = 1.0;
  private houseEdgePercent = 5;
  private bettingEndsAtMs = 0;
  private flightStartedAtMs = 0;
  private crashAtMs = 0;
  private bets: PalancaJetBet[] = [];
  private history: PalancaJetHistoryRound[] = [];
  private chat: PalancaJetChatMessage[] = [
    {
      id: 'jet_sys_welcome',
      userId: 'system',
      userName: 'Torre Luanda',
      text: 'Bem-vindo ao Palanca Jet! Aposte antes da descolagem e levante antes do crash. Provably Fair SHA-256 ativo.',
      timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })
    }
  ];
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private nextRoundTimer: ReturnType<typeof setTimeout> | null = null;
  private isHandlingCrash = false;
  private processingAutoCashouts = new Set<string>();
  private lastBroadcastBettingSec = -1;

  async start(): Promise<void> {
    const [latestNum, history] = await Promise.all([
      db.getLatestJetRoundNumber(),
      db.getJetHistory(25)
    ]);
    this.roundNumber = latestNum;
    this.history = history;
    await this.startNewRound();
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = setInterval(() => {
      void this.tick();
    }, 75);
  }

  private async startNewRound(): Promise<void> {
    if (this.nextRoundTimer) {
      clearTimeout(this.nextRoundTimer);
      this.nextRoundTimer = null;
    }
    this.isHandlingCrash = false;
    this.processingAutoCashouts.clear();

    const now = Date.now();
    this.roundNumber += 1;
    this.roundId = `jet_${this.roundNumber}_${crypto.randomBytes(4).toString('hex')}`;
    this.serverSeed = crypto.randomBytes(32).toString('hex');
    this.seedHash = crypto.createHash('sha256').update(this.serverSeed).digest('hex');
    this.houseEdgePercent = platformConfig.jetConfig?.houseEdgePercent ?? 5;

    const gameHashHex = crypto
      .createHash('sha256')
      .update(`${this.serverSeed}:${this.roundId}:${this.houseEdgePercent}`)
      .digest('hex');

    this.crashPoint = computeCrashPointFromGameHashHex(gameHashHex, this.houseEdgePercent);
    const bettingSec = Math.max(4, Math.min(30, platformConfig.jetConfig?.bettingDurationSec ?? 8));
    this.phase = 'BETTING';
    this.bettingEndsAtMs = now + bettingSec * 1000;
    this.flightStartedAtMs = 0;
    this.crashAtMs = 0;
    this.bets = [];
    this.lastBroadcastBettingSec = bettingSec;

    await db.createJetRound({
      id: this.roundId,
      roundNumber: this.roundNumber,
      seedHash: this.seedHash,
      serverSeed: this.serverSeed,
      crashPoint: this.crashPoint,
      houseEdgePercent: this.houseEdgePercent,
      bettingEndsAtMs: this.bettingEndsAtMs
    });

    this.broadcastState();
  }

  private async tick(): Promise<void> {
    const now = Date.now();

    if (this.phase === 'BETTING') {
      const remMs = Math.max(0, this.bettingEndsAtMs - now);
      if (remMs <= 0) {
        this.phase = 'FLYING';
        this.flightStartedAtMs = now;
        const durationMs =
          this.crashPoint <= 1.0
            ? 120
            : Math.max(150, computeElapsedMsForMultiplier(this.crashPoint));
        this.crashAtMs = this.flightStartedAtMs + durationMs;
        await db.markJetRoundFlying(this.roundId, this.flightStartedAtMs);
        this.broadcastState();
        return;
      }

      const remSec = Math.ceil(remMs / 1000);
      if (remSec !== this.lastBroadcastBettingSec) {
        this.lastBroadcastBettingSec = remSec;
        this.broadcastTick({
          roundId: this.roundId,
          phase: 'BETTING',
          multiplier: 1.0,
          bettingRemainingMs: remMs,
          elapsedMs: 0,
          serverNowMs: now
        });
      }
      return;
    }

    if (this.phase === 'FLYING' && !this.isHandlingCrash) {
      const elapsedMs = Math.max(0, now - this.flightStartedAtMs);
      const rawMult = computeMultiplierAtElapsedMs(elapsedMs);
      const currentMult = Math.min(this.crashPoint, rawMult);

      // Server-side Auto-Cashouts (strictly below crashPoint and strictly before crashAtMs)
      if (now < this.crashAtMs && this.crashPoint > 1.0) {
        for (const bet of this.bets) {
          if (
            bet.status === 'PLACED' &&
            bet.autoCashoutMultiplier !== null &&
            bet.autoCashoutMultiplier < this.crashPoint &&
            currentMult >= bet.autoCashoutMultiplier &&
            !this.processingAutoCashouts.has(bet.id)
          ) {
            this.processingAutoCashouts.add(bet.id);
            void this.executeAutoCashout(bet, bet.autoCashoutMultiplier);
          }
        }
      }

      if (now >= this.crashAtMs || rawMult >= this.crashPoint) {
        await this.handleCrash();
        return;
      }

      this.broadcastTick({
        roundId: this.roundId,
        phase: 'FLYING',
        multiplier: currentMult,
        bettingRemainingMs: 0,
        elapsedMs,
        serverNowMs: now
      });
    }
  }

  private async executeAutoCashout(bet: PalancaJetBet, targetMult: number): Promise<void> {
    try {
      const maxWinKz = platformConfig.jetConfig?.maxWinKz ?? 500000;
      const result = await db.cashoutJetBet({
        roundId: bet.roundId,
        betId: bet.id,
        userId: bet.userId,
        multiplier: targetMult,
        maxWinKz
      });
      if (!result.ok) return;

      const idx = this.bets.findIndex((b) => b.id === bet.id);
      if (idx !== -1) {
        this.bets[idx] = result.bet;
      }
      this.broadcastBets();
      await pushUserSync(bet.userId);
      if (!bet.isDemo) {
        broadcastAdminRefresh();
        if (result.payout >= 2000 || targetMult >= 5) {
          await notifyAndPushUser({
            userId: bet.userId,
            title: 'Vitória no Palanca Jet!',
            body: `Levantamento automático em ${targetMult.toFixed(2)}x: ganhaste ${result.payout.toLocaleString('pt-AO')} Kz!`,
            pushBody: `Ganhaste ${result.payout.toLocaleString('pt-AO')} Kz no Palanca Jet!`,
            type: 'system',
            url: '/?tab=wallet'
          });
        }
      }
    } catch (err) {
      console.error('[N – JET] Auto-cashout error:', err);
    }
  }

  private async handleCrash(): Promise<void> {
    if (this.isHandlingCrash || this.phase !== 'FLYING') return;
    this.isHandlingCrash = true;
    this.phase = 'CRASHED';

    const crashedRoundId = this.roundId;
    const crashedRoundNumber = this.roundNumber;
    const crashedSeedHash = this.seedHash;
    const crashedServerSeed = this.serverSeed;
    const crashedPoint = this.crashPoint;
    const crashedEdge = this.houseEdgePercent;

    try {
      const { affectedUsers, settledBets } = await db.settleJetRoundCrash({
        roundId: crashedRoundId,
        crashPoint: crashedPoint
      });

      this.bets = settledBets;
      const histItem: PalancaJetHistoryRound = {
        id: crashedRoundId,
        roundNumber: crashedRoundNumber,
        seedHash: crashedSeedHash,
        serverSeed: crashedServerSeed,
        crashPoint: crashedPoint,
        houseEdgePercent: crashedEdge,
        crashedAt: new Date().toLocaleString('pt-AO')
      };
      this.history = [histItem, ...this.history].slice(0, 25);

      this.broadcastState();
      for (const u of affectedUsers) {
        await pushUserSync(u.id);
      }
      if (affectedUsers.length > 0 || settledBets.some((b) => !b.isDemo)) {
        broadcastAdminRefresh();
      }
    } catch (err) {
      console.error('[N – JET] settleCrash error:', err);
      this.broadcastState();
    }

    this.nextRoundTimer = setTimeout(() => {
      void this.startNewRound();
    }, 4000);
  }

  async placeBet(params: {
    userId: string;
    roundId: string;
    slot: 0 | 1;
    amount: number;
    isDemo: boolean;
    autoCashoutMultiplier: number | null;
  }) {
    if (this.phase !== 'BETTING' || params.roundId !== this.roundId) {
      return { ok: false as const, error: 'As apostas para esta ronda já fecharam. Aguarde a próxima ronda.' };
    }
    const result = await db.placeJetBet({
      roundId: this.roundId,
      roundNumber: this.roundNumber,
      userId: params.userId,
      slot: params.slot,
      amount: params.amount,
      isDemo: params.isDemo,
      autoCashoutMultiplier: params.autoCashoutMultiplier
    });
    if (!result.ok) return result;

    this.bets.push(result.bet);
    this.broadcastBets();
    await pushUserSync(params.userId);
    if (!params.isDemo) broadcastAdminRefresh();
    return { ok: true as const, bet: result.bet, user: result.user };
  }

  async cancelBet(params: { userId: string; roundId: string; slot: 0 | 1 }) {
    if (this.phase !== 'BETTING' || params.roundId !== this.roundId) {
      return { ok: false as const, error: 'Só é possível cancelar durante a fase de apostas.' };
    }
    const result = await db.cancelJetBet({
      roundId: this.roundId,
      userId: params.userId,
      slot: params.slot
    });
    if (!result.ok) return result;

    this.bets = this.bets.filter((b) => b.id !== result.betId);
    this.broadcastBets();
    await pushUserSync(params.userId);
    broadcastAdminRefresh();
    return { ok: true as const, user: result.user };
  }

  async cashoutBet(params: { userId: string; roundId: string; betId: string }) {
    const now = Date.now();
    if (this.phase !== 'FLYING' || params.roundId !== this.roundId || this.isHandlingCrash) {
      return { ok: false as const, error: 'O voo já terminou ou ainda não descolou.' };
    }
    if (now >= this.crashAtMs || this.crashPoint <= 1.0) {
      return { ok: false as const, error: 'Demasiado tarde! O jato já caiu.' };
    }

    const elapsedMs = Math.max(0, now - this.flightStartedAtMs);
    const currentMult = computeMultiplierAtElapsedMs(elapsedMs);
    if (currentMult < 1.01 || currentMult >= this.crashPoint) {
      return { ok: false as const, error: 'Multiplicador indisponível para levantamento neste instante.' };
    }

    const maxWinKz = platformConfig.jetConfig?.maxWinKz ?? 500000;
    const result = await db.cashoutJetBet({
      roundId: this.roundId,
      betId: params.betId,
      userId: params.userId,
      multiplier: currentMult,
      maxWinKz
    });
    if (!result.ok) return result;

    const idx = this.bets.findIndex((b) => b.id === result.bet.id);
    if (idx !== -1) {
      this.bets[idx] = result.bet;
    }
    this.broadcastBets();
    await pushUserSync(params.userId);

    if (!result.bet.isDemo) {
      broadcastAdminRefresh();
      if (result.payout >= 2000 || currentMult >= 5) {
        await notifyAndPushUser({
          userId: params.userId,
          title: 'Vitória no Palanca Jet!',
          body: `Levantaste em ${currentMult.toFixed(2)}x e ganhaste ${result.payout.toLocaleString('pt-AO')} Kz!`,
          pushBody: `Ganhaste ${result.payout.toLocaleString('pt-AO')} Kz no Palanca Jet!`,
          type: 'system',
          url: '/?tab=wallet'
        });
      }
    }

    return {
      ok: true as const,
      bet: result.bet,
      user: result.user,
      payout: result.payout
    };
  }

  addChatMessage(params: { userId: string; userName: string; text: string }): PalancaJetChatMessage | null {
    const cleanText = String(params.text || '').trim().slice(0, 200);
    if (!cleanText) return null;
    const msg: PalancaJetChatMessage = {
      id: `jchat_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      userId: params.userId,
      userName: params.userName,
      text: cleanText,
      timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })
    };
    this.chat = [...this.chat.slice(-49), msg];
    const payload = JSON.stringify({ type: 'jet:chat', message: msg });
    for (const clientWs of clientsMap.keys()) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(payload);
      }
    }
    return msg;
  }

  getPublicState(): PalancaJetPublicState {
    const now = Date.now();
    const elapsedMs =
      this.phase === 'FLYING'
        ? Math.max(0, now - this.flightStartedAtMs)
        : this.phase === 'CRASHED' && this.flightStartedAtMs > 0
        ? Math.max(0, this.crashAtMs - this.flightStartedAtMs)
        : 0;

    const multiplier =
      this.phase === 'BETTING'
        ? 1.0
        : this.phase === 'FLYING'
        ? Math.min(this.crashPoint, computeMultiplierAtElapsedMs(elapsedMs))
        : this.crashPoint;

    return {
      phase: this.phase,
      roundId: this.roundId,
      roundNumber: this.roundNumber,
      seedHash: this.seedHash,
      // CRITICAL FAIRNESS INVARIANT: never reveal serverSeed or crashPoint before CRASHED
      serverSeed: this.phase === 'CRASHED' ? this.serverSeed : null,
      crashPoint: this.phase === 'CRASHED' ? this.crashPoint : null,
      houseEdgePercent: this.houseEdgePercent,
      multiplier,
      bettingRemainingMs: this.phase === 'BETTING' ? Math.max(0, this.bettingEndsAtMs - now) : 0,
      elapsedMs,
      serverNowMs: now,
      bets: this.bets,
      history: this.history,
      chat: this.chat
    };
  }

  private broadcastState(): void {
    const payload = JSON.stringify({ type: 'jet:state', state: this.getPublicState() });
    for (const clientWs of clientsMap.keys()) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(payload);
      }
    }
  }

  private broadcastBets(): void {
    const payload = JSON.stringify({
      type: 'jet:bets',
      roundId: this.roundId,
      bets: this.bets
    });
    for (const clientWs of clientsMap.keys()) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(payload);
      }
    }
  }

  private broadcastTick(data: {
    roundId: string;
    phase: PalancaJetPhase;
    multiplier: number;
    bettingRemainingMs: number;
    elapsedMs: number;
    serverNowMs: number;
  }): void {
    const payload = JSON.stringify({ type: 'jet:tick', ...data });
    for (const clientWs of clientsMap.keys()) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(payload);
      }
    }
  }
}

const jetManager = new PalancaJetManager();

async function startServer() {
  await db.init();
  const refundedCount = await db.recoverInterruptedJetRounds();
  if (refundedCount > 0) {
    console.log(`[N – JET] Recuperação no arranque: ${refundedCount} aposta(s) pendente(s) reembolsada(s).`);
  }
  platformConfig = await db.getPlatformConfig();
  await jetManager.start();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/health', (_req, res) => {
    res.status(200).type('text/plain').send('ok');
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storageMode: db.storageMode,
      onlineUsers: getOnlineCount(),
      roomsCount: roomsMap.size
    });
  });

  // ---------- Auth Endpoints ----------
  app.post('/api/auth/register', async (req, res) => {
    try {
      const { name, phone, email, password } = req.body || {};
      const result = await db.registerUser({
        name: String(name || ''),
        phone: String(phone || ''),
        email: typeof email === 'string' ? email : '',
        password: String(password || '')
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      const [transactions, matchHistory, supportTickets, notifications, smsMessages, paymentSettings, cfg] =
        await Promise.all([
          db.getUserTransactions(result.user.id),
          db.getUserMatchHistory(result.user.id),
          db.getUserSupportTickets(result.user.id),
          db.getUserNotifications(result.user.id),
          db.getPlayerSmsMessages(result.user.id),
          db.getPaymentSettings(),
          db.getPlatformConfig()
        ]);
      broadcastAdminRefresh();
      res.status(201).json({
        user: result.user,
        token: result.token,
        transactions,
        matchHistory,
        supportTickets,
        notifications,
        smsMessages,
        paymentSettings,
        platformConfig: cfg
      });
    } catch (err) {
      console.error('[N – API] register error:', err);
      res.status(500).json({ error: 'Erro ao criar conta na base de dados.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { phone, password } = req.body || {};
      const result = await db.loginUser({
        phone: String(phone || ''),
        password: String(password || '')
      });
      if (!result.ok) {
        res.status(401).json({ error: result.error });
        return;
      }
      const [transactions, matchHistory, supportTickets, notifications, smsMessages, paymentSettings, cfg] =
        await Promise.all([
          db.getUserTransactions(result.user.id),
          db.getUserMatchHistory(result.user.id),
          db.getUserSupportTickets(result.user.id),
          db.getUserNotifications(result.user.id),
          db.getPlayerSmsMessages(result.user.id),
          db.getPaymentSettings(),
          db.getPlatformConfig()
        ]);
      res.json({
        user: result.user,
        token: result.token,
        transactions,
        matchHistory,
        supportTickets,
        notifications,
        smsMessages,
        paymentSettings,
        platformConfig: cfg
      });
    } catch (err) {
      console.error('[N – API] login error:', err);
      res.status(500).json({ error: 'Erro ao iniciar sessão.' });
    }
  });

  app.post('/api/auth/admin', async (req, res) => {
    try {
      const pin = String(req.body?.pin || '');
      if (!verifyAdminPin(pin)) {
        res.status(401).json({ error: 'PIN incorreto. Acesso restrito à administração.' });
        return;
      }
      const currentClaims = getBearerClaims(req);
      const user = currentClaims ? await db.getUserById(currentClaims.userId) : null;
      const targetUserId = user?.id || 'admin_n';
      const adminToken = createSessionToken(targetUserId, true);
      res.json({
        token: adminToken,
        user,
        userId: targetUserId
      });
    } catch (err) {
      console.error('[N – API] admin auth error:', err);
      res.status(500).json({ error: 'Erro ao validar PIN administrativo.' });
    }
  });

  app.get('/api/me', requireUser, async (req: AuthedRequest, res) => {
    try {
      const bundle = await db.getUserSyncBundle(req.session!.userId, true);
      if (!bundle.user) {
        res.status(404).json({ error: 'Utilizador não encontrado.' });
        return;
      }
      res.json({
        user: bundle.user,
        transactions: bundle.transactions,
        matchHistory: bundle.matchHistory,
        supportTickets: bundle.supportTickets || [],
        notifications: bundle.notifications,
        smsMessages: bundle.smsMessages,
        paymentSettings: bundle.paymentSettings,
        platformConfig: bundle.platformConfig
      });
    } catch (err) {
      console.error('[N – API] /api/me error:', err);
      res.status(500).json({ error: 'Erro ao carregar dados do jogador.' });
    }
  });

  app.patch('/api/me', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { name, phone, password, avatar, selectedTheme } = req.body || {};
      const result = await db.updateUserProfile(req.session!.userId, {
        name: typeof name === 'string' ? name : undefined,
        phone: typeof phone === 'string' ? phone : undefined,
        password: typeof password === 'string' ? password : undefined,
        avatar: typeof avatar === 'string' ? avatar : undefined,
        selectedTheme: typeof selectedTheme === 'string' ? (selectedTheme as BoardThemeId) : undefined
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      for (const meta of clientsMap.values()) {
        if (meta.userId === result.user.id) {
          meta.userName = result.user.name;
          meta.userPhone = result.user.phone;
          meta.userAvatar = result.user.avatar;
          meta.userCategory = result.user.category;
        }
      }
      broadcastAdminOnlineUsers();
      await pushUserSync(result.user.id);
      res.json({ user: result.user });
    } catch (err) {
      console.error('[N – API] PATCH /api/me error:', err);
      res.status(500).json({ error: 'Erro ao atualizar perfil.' });
    }
  });

  app.patch('/api/me/responsible-gaming', requireUser, async (req: AuthedRequest, res) => {
    try {
      const body = req.body || {};
      const parseLimit = (val: unknown): number | null | undefined => {
        if (val === undefined) return undefined;
        if (val === null || val === '') return null;
        return Number(val);
      };
      const result = await db.updateResponsibleGaming({
        userId: req.session!.userId,
        dailyEntryLimitKz: parseLimit(body.dailyEntryLimitKz),
        dailyLossLimitKz: parseLimit(body.dailyLossLimitKz),
        selfExclusionHours:
          body.selfExclusionHours !== undefined && body.selfExclusionHours !== null
            ? Number(body.selfExclusionHours)
            : undefined
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      await pushUserSync(result.user.id);
      res.json({ user: result.user });
    } catch (err) {
      console.error('[N – API] PATCH /api/me/responsible-gaming error:', err);
      res.status(500).json({ error: 'Erro ao atualizar limites de jogo responsável.' });
    }
  });

  // ---------- RPG Collectible Items & Avatar Endpoints ----------
  app.get('/api/items/catalog', (_req, res) => {
    res.json({ items: db.getCollectibleCatalog() });
  });

  app.post('/api/users/avatar', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { equippedItems, clothingColor, savedLooks } = req.body || {};
      const result = await db.updateUserAvatarEquipment(
        req.session!.userId,
        equippedItems,
        clothingColor,
        savedLooks
      );
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      await pushUserSync(result.user.id);
      res.json({ user: result.user });
    } catch (err) {
      console.error('[N – API] POST /api/users/avatar error:', err);
      res.status(500).json({ error: 'Erro ao atualizar avatar e equipamento.' });
    }
  });

  app.post('/api/items/unlock', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { itemId } = req.body || {};
      const result = await db.unlockCollectibleItem(req.session!.userId, String(itemId || ''));
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      await pushUserSync(result.user.id);
      res.json({ user: result.user, status: result.status });
    } catch (err) {
      console.error('[N – API] POST /api/items/unlock error:', err);
      res.status(500).json({ error: 'Erro ao desbloquear item.' });
    }
  });

  app.post('/api/admin/items/approve', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const { userId, itemId, approve } = req.body || {};
      const result = await db.adminApproveItemRequest(
        req.session!.userId,
        String(userId || ''),
        String(itemId || ''),
        Boolean(approve)
      );
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      await pushUserSync(userId);
      broadcastAdminRefresh();
      res.json({ user: result.user });
    } catch (err) {
      console.error('[N – API] POST /api/admin/items/approve error:', err);
      res.status(500).json({ error: 'Erro ao aprovar pedido de item.' });
    }
  });

  app.post('/api/admin/items/grant', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const { userId, itemId } = req.body || {};
      const result = await db.adminGrantCollectibleItem(
        req.session!.userId,
        String(userId || ''),
        String(itemId || '')
      );
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      await pushUserSync(userId);
      broadcastAdminRefresh();
      res.json({ user: result.user });
    } catch (err) {
      console.error('[N – API] POST /api/admin/items/grant error:', err);
      res.status(500).json({ error: 'Erro ao atribuir item.' });
    }
  });

  // ---------- Palanca Jet (Server-Authoritative Crash Endpoints) ----------
  app.get('/api/jet/state', (_req, res) => {
    res.json({ state: jetManager.getPublicState(), jetConfig: platformConfig.jetConfig });
  });

  app.get('/api/jet/verify/:roundKey', async (req, res) => {
    try {
      const round = await db.getJetRoundByIdOrNumber(String(req.params.roundKey || ''));
      if (!round) {
        res.status(404).json({ error: 'Ronda não encontrada.' });
        return;
      }
      res.json({ round });
    } catch (err) {
      console.error('[N – JET] GET /api/jet/verify error:', err);
      res.status(500).json({ error: 'Erro ao consultar verificação da ronda.' });
    }
  });

  app.post('/api/jet/bet', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { roundId, slot, amount, isDemo, autoCashoutMultiplier } = req.body || {};
      const result = await jetManager.placeBet({
        userId: req.session!.userId,
        roundId: String(roundId || ''),
        slot: Number(slot) === 1 ? 1 : 0,
        amount: Number(amount),
        isDemo: Boolean(isDemo),
        autoCashoutMultiplier:
          autoCashoutMultiplier === null ||
          autoCashoutMultiplier === undefined ||
          autoCashoutMultiplier === ''
            ? null
            : Number(autoCashoutMultiplier)
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.status(201).json({ bet: result.bet, user: result.user });
    } catch (err) {
      console.error('[N – JET] POST /api/jet/bet error:', err);
      res.status(500).json({ error: 'Erro ao registar aposta no Palanca Jet.' });
    }
  });

  app.post('/api/jet/cancel', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { roundId, slot } = req.body || {};
      const result = await jetManager.cancelBet({
        userId: req.session!.userId,
        roundId: String(roundId || ''),
        slot: Number(slot) === 1 ? 1 : 0
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ user: result.user });
    } catch (err) {
      console.error('[N – JET] POST /api/jet/cancel error:', err);
      res.status(500).json({ error: 'Erro ao cancelar aposta no Palanca Jet.' });
    }
  });

  app.post('/api/jet/cashout', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { roundId, betId } = req.body || {};
      const result = await jetManager.cashoutBet({
        userId: req.session!.userId,
        roundId: String(roundId || ''),
        betId: String(betId || '')
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ bet: result.bet, user: result.user, payout: result.payout });
    } catch (err) {
      console.error('[N – JET] POST /api/jet/cashout error:', err);
      res.status(500).json({ error: 'Erro ao efetuar levantamento no Palanca Jet.' });
    }
  });

  // ---------- Wallet Endpoints (Server-Authoritative) ----------
  app.post('/api/wallet/deposit', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { type, currency, amount, method, network, reference, proofUrl, themeId, themeName } =
        req.body || {};
      const result = await db.createDepositRequest({
        userId: req.session!.userId,
        type: type === 'THEME_UNLOCK' ? 'THEME_UNLOCK' : 'DEPOSIT',
        currency: currency === 'USDT' ? 'USDT' : 'KZ',
        amount: Number(amount),
        method: String(method || 'MULTICAIXA_EXPRESS') as PaymentMethod,
        network: typeof network === 'string' ? network : undefined,
        reference: typeof reference === 'string' ? reference : undefined,
        proofUrl: typeof proofUrl === 'string' ? proofUrl : undefined,
        themeId: typeof themeId === 'string' ? (themeId as BoardThemeId) : undefined,
        themeName: typeof themeName === 'string' ? themeName : undefined
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      await pushUserSync(req.session!.userId);
      broadcastAdminRefresh();
      res.status(201).json({ transaction: result.transaction });
    } catch (err) {
      console.error('[N – API] /api/wallet/deposit error:', err);
      res.status(500).json({ error: 'Erro ao registrar depósito.' });
    }
  });

  app.post('/api/wallet/withdraw', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { currency, amount, method, destination, network } = req.body || {};
      const result = await db.createWithdrawalRequest({
        userId: req.session!.userId,
        currency: currency === 'USDT' ? 'USDT' : 'KZ',
        amount: Number(amount),
        method: String(method || 'MULTICAIXA_EXPRESS') as PaymentMethod,
        destination: String(destination || ''),
        network: typeof network === 'string' ? network : undefined
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      await pushUserSync(req.session!.userId);
      broadcastAdminRefresh();
      res.status(201).json({ user: result.user, transaction: result.transaction });
    } catch (err) {
      console.error('[N – API] /api/wallet/withdraw error:', err);
      res.status(500).json({ error: 'Erro ao solicitar levantamento.' });
    }
  });

  // ---------- Match History, Ranking, Support & Public Config ----------
  app.get('/api/match-history', requireUser, async (req: AuthedRequest, res) => {
    try {
      const matchHistory = await db.getUserMatchHistory(req.session!.userId);
      res.json({ matchHistory });
    } catch (err) {
      console.error('[N – API] /api/match-history error:', err);
      res.status(500).json({ error: 'Erro ao carregar histórico de partidas.' });
    }
  });

  app.get('/api/ranking', async (_req, res) => {
    try {
      const ranking = await db.getRankingList();
      res.json({ ranking });
    } catch (err) {
      console.error('[N – API] /api/ranking error:', err);
      res.status(500).json({ error: 'Erro ao carregar ranking.' });
    }
  });

  app.get('/api/payment-settings', async (_req, res) => {
    try {
      const settings = await db.getPaymentSettings();
      res.json({ paymentSettings: settings });
    } catch (err) {
      res.status(500).json({ error: 'Erro ao carregar formas de pagamento.' });
    }
  });

  app.get('/api/platform-config', (_req, res) => {
    res.json({ config: platformConfig });
  });

  app.post('/api/support/message', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { text, subject } = req.body || {};
      const ticket = await db.addUserSupportMessage({
        userId: req.session!.userId,
        text: String(text || ''),
        subject: typeof subject === 'string' ? subject : undefined
      });
      if (!ticket) {
        res.status(400).json({ error: 'Mensagem inválida.' });
        return;
      }
      const supportTickets = await db.getUserSupportTickets(req.session!.userId);
      broadcastAdminRefresh();
      res.json({ ticket, supportTickets });
    } catch (err) {
      console.error('[N – API] /api/support/message error:', err);
      res.status(500).json({ error: 'Erro ao enviar mensagem de suporte.' });
    }
  });

  // ---------- Notifications & Web Push Endpoints ----------
  app.get('/api/notifications', requireUser, async (req: AuthedRequest, res) => {
    try {
      const notifications = await db.getUserNotifications(req.session!.userId);
      res.json({ notifications });
    } catch (err) {
      console.error('[N – API] /api/notifications error:', err);
      res.status(500).json({ error: 'Erro ao carregar notificações.' });
    }
  });

  app.post('/api/notifications/read', requireUser, async (req: AuthedRequest, res) => {
    try {
      const ids = Array.isArray(req.body?.ids)
        ? (req.body.ids as unknown[]).map((x) => String(x)).filter(Boolean)
        : undefined;
      const notifications = await db.markNotificationsRead(req.session!.userId, ids);
      res.json({ notifications });
    } catch (err) {
      console.error('[N – API] /api/notifications/read error:', err);
      res.status(500).json({ error: 'Erro ao atualizar notificações.' });
    }
  });

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({
      enabled: pushEnabled,
      publicKey: pushEnabled ? VAPID_PUBLIC_KEY : null
    });
  });

  app.post('/api/push/subscribe', requireUser, async (req: AuthedRequest, res) => {
    try {
      const endpoint = String(req.body?.endpoint || '').trim();
      const p256dh = String(req.body?.keys?.p256dh || '').trim();
      const auth = String(req.body?.keys?.auth || '').trim();
      if (!endpoint || !p256dh || !auth) {
        res.status(400).json({ error: 'Subscrição Web Push inválida.' });
        return;
      }
      const subscription = await db.savePushSubscription({
        userId: req.session!.userId,
        endpoint,
        keys: { p256dh, auth }
      });
      res.status(201).json({ ok: true, id: subscription.id });
    } catch (err) {
      console.error('[N – API] /api/push/subscribe error:', err);
      res.status(500).json({ error: 'Erro ao guardar subscrição push.' });
    }
  });

  app.post('/api/push/unsubscribe', requireUser, async (req: AuthedRequest, res) => {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : undefined;
      await db.deletePushSubscription(req.session!.userId, endpoint);
      res.json({ ok: true });
    } catch (err) {
      console.error('[N – API] /api/push/unsubscribe error:', err);
      res.status(500).json({ error: 'Erro ao remover subscrição push.' });
    }
  });

  app.post('/api/rooms/:roomId/invite', requireUser, async (req: AuthedRequest, res) => {
    try {
      const roomId = String(req.params.roomId || '');
      const room = roomsMap.get(roomId);
      if (!room) {
        res.status(404).json({ error: 'Sala não encontrada ou já encerrada.' });
        return;
      }
      const query = String(req.body?.query || req.body?.targetUserId || '').trim();
      if (!query) {
        res.status(400).json({ error: 'Indique o nome ou telemóvel do jogador a convidar.' });
        return;
      }
      const targetUser = await db.findUserByPhoneOrName(query);
      if (!targetUser) {
        res.status(404).json({ error: 'Jogador não encontrado na plataforma.' });
        return;
      }
      if (targetUser.id === req.session!.userId) {
        res.status(400).json({ error: 'Não pode enviar convite a si próprio.' });
        return;
      }
      const sender = await db.getUserById(req.session!.userId);
      const senderName = sender?.name || 'Um jogador';
      await notifyAndPushUser({
        userId: targetUser.id,
        title: 'Convite para Partida!',
        body: `${senderName} convidou-te para a sala "${room.name}" (${room.code}).`,
        pushBody: `${senderName} convidou-te para jogar uma partida.`,
        type: 'invite',
        url: `/?sala=${room.code}`
      });
      res.json({ ok: true, invitedUserName: targetUser.name });
    } catch (err) {
      console.error('[N – API] /api/rooms/:roomId/invite error:', err);
      res.status(500).json({ error: 'Erro ao enviar convite.' });
    }
  });

  // ---------- Floating Admin SMS Endpoints ----------
  app.get('/api/sms', requireUser, async (req: AuthedRequest, res) => {
    try {
      const smsMessages = await db.getPlayerSmsMessages(req.session!.userId);
      res.json({ smsMessages });
    } catch (err) {
      console.error('[N – API] GET /api/sms error:', err);
      res.status(500).json({ error: 'Erro ao carregar mensagens SMS.' });
    }
  });

  app.post('/api/sms/send', requireUser, async (req: AuthedRequest, res) => {
    try {
      const user = await db.getUserById(req.session!.userId);
      if (!user) {
        res.status(404).json({ error: 'Utilizador não encontrado.' });
        return;
      }
      const result = await db.createSmsMessage({
        playerId: user.id,
        senderRole: 'player',
        senderName: user.name,
        text: String(req.body?.text || ''),
        kind: 'sms'
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      sendSocketSms(result.message);
      broadcastAdminRefresh();
      const smsMessages = await db.getPlayerSmsMessages(user.id);
      res.status(201).json({ message: result.message, smsMessages });
    } catch (err) {
      console.error('[N – API] POST /api/sms/send error:', err);
      res.status(500).json({ error: 'Erro ao enviar SMS.' });
    }
  });

  app.post('/api/sms/read', requireUser, async (req: AuthedRequest, res) => {
    try {
      const smsMessages = await db.markSmsReadByPlayer(req.session!.userId);
      res.json({ smsMessages });
    } catch (err) {
      console.error('[N – API] POST /api/sms/read error:', err);
      res.status(500).json({ error: 'Erro ao marcar SMS como lidas.' });
    }
  });

  // ---------- Admin Endpoints ----------
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      const overview = await db.getAdminOverview();
      res.json({ overview });
    } catch (err) {
      console.error('[N – API] /api/admin/overview error:', err);
      res.status(500).json({ error: 'Erro ao carregar dados administrativos.' });
    }
  });

  app.get('/api/admin/sms', requireAdmin, async (_req, res) => {
    try {
      const smsMessages = await db.getAllSmsMessagesForAdmin();
      res.json({ smsMessages });
    } catch (err) {
      console.error('[N – API] GET /api/admin/sms error:', err);
      res.status(500).json({ error: 'Erro ao carregar SMS administrativas.' });
    }
  });

  app.post('/api/admin/sms/read/:playerId', requireAdmin, async (req, res) => {
    try {
      await db.markSmsReadByAdmin(String(req.params.playerId || ''));
      res.json({ ok: true });
    } catch (err) {
      console.error('[N – API] POST /api/admin/sms/read error:', err);
      res.status(500).json({ error: 'Erro ao atualizar leitura de SMS.' });
    }
  });

  app.post('/api/admin/sms/send', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const target = String(req.body?.playerId || '').trim();
      const text = String(req.body?.text || '').trim();
      if (!target || !text) {
        res.status(400).json({ error: 'Selecione o destinatário e escreva a SMS.' });
        return;
      }

      const adminUser = req.session?.userId ? await db.getUserById(req.session.userId) : null;
      const senderName = adminUser ? `${adminUser.name} (Admin)` : 'Administrador N';

      let targetIds: string[] = [];
      let kind: 'sms' | 'broadcast' = 'sms';
      if (target === '__ONLINE__') {
        kind = 'broadcast';
        const snapshot = getOnlineUsersSnapshot();
        targetIds = snapshot.onlineUsers
          .map((u) => u.userId)
          .filter((id) => Boolean(id) && !id.startsWith('bot_') && id !== 'admin_n');
      } else if (target === '__ALL__') {
        kind = 'broadcast';
        targetIds = await db.getAllActivePlayerIds();
      } else {
        targetIds = [target];
      }

      targetIds = Array.from(new Set(targetIds));
      if (targetIds.length === 0) {
        res.status(400).json({ error: 'Nenhum jogador encontrado para enviar a SMS.' });
        return;
      }

      const created: AdminSmsMessage[] = [];
      for (const pid of targetIds) {
        const result = await db.createSmsMessage({
          playerId: pid,
          senderRole: 'admin',
          senderName,
          text,
          kind
        });
        if (result.ok) {
          created.push(result.message);
          sendSocketSms(result.message);
          void sendWebPushToUser(pid, {
            title: kind === 'broadcast' ? 'Comunicado SMS · Admin N' : 'Nova SMS · Admin N',
            body: text.slice(0, 140),
            url: '/',
            tag: 'nti-admin-sms'
          });
        }
      }

      if (created.length === 0) {
        res.status(400).json({ error: 'Não foi possível enviar a SMS.' });
        return;
      }

      const smsMessages = await db.getAllSmsMessagesForAdmin();
      broadcastAdminRefresh();
      res.status(201).json({ messages: created, smsMessages });
    } catch (err) {
      console.error('[N – API] POST /api/admin/sms/send error:', err);
      res.status(500).json({ error: 'Erro ao enviar SMS administrativa.' });
    }
  });

  app.post('/api/admin/sms/award', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const playerId = String(req.body?.playerId || '').trim();
      const rawCurrency = String(req.body?.currency || 'KZ');
      const currency: Currency = rawCurrency === 'USDT' ? 'USDT' : 'KZ';
      const amount = Number(req.body?.amount);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

      if (!playerId) {
        res.status(400).json({ error: 'Selecione um jogador para premiar.' });
        return;
      }

      const adminUser = req.session?.userId ? await db.getUserById(req.session.userId) : null;
      const grantedBy = adminUser ? `${adminUser.name} (Admin)` : 'Administrador N';

      const bonusRes = await db.adminGrantBonus({
        userId: playerId,
        currency,
        amount,
        reason: reason || 'Prémio direto via SMS do Administrador',
        grantedBy
      });

      if (!bonusRes.ok) {
        res.status(400).json({ error: bonusRes.error });
        return;
      }

      const formattedVal = `${bonusRes.transaction.amount.toLocaleString('pt-AO')} ${
        currency === 'KZ' ? 'Kz' : 'USDT'
      }`;
      const smsText = reason
        ? `🎁 Prémio atribuído: +${formattedVal} — ${reason}`
        : `🎁 Parabéns! Recebeste um prémio de +${formattedVal} diretamente na tua carteira!`;

      const smsRes = await db.createSmsMessage({
        playerId: bonusRes.user.id,
        senderRole: 'admin',
        senderName: grantedBy,
        text: smsText,
        kind: 'prize',
        prizeAmount: bonusRes.transaction.amount,
        prizeCurrency: currency
      });

      if (smsRes.ok) {
        sendSocketSms(smsRes.message);
      }

      await pushUserSync(bonusRes.user.id);
      await notifyAndPushUser({
        userId: bonusRes.user.id,
        title: bonusRes.notification.title,
        body: bonusRes.notification.body,
        pushBody: `Recebeste um prémio de ${formattedVal} do Administrador N!`,
        type: 'bonus',
        url: '/?tab=wallet',
        existingNotification: bonusRes.notification
      });

      const [overview, smsMessages] = await Promise.all([
        db.getAdminOverview(),
        db.getAllSmsMessagesForAdmin()
      ]);
      broadcastAdminRefresh();

      res.status(201).json({
        user: bonusRes.user,
        transaction: bonusRes.transaction,
        message: smsRes.ok ? smsRes.message : null,
        smsMessages,
        overview
      });
    } catch (err) {
      console.error('[N – API] POST /api/admin/sms/award error:', err);
      res.status(500).json({ error: 'Erro ao premiar jogador via SMS.' });
    }
  });

  app.post('/api/admin/users/:userId/bonus', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetUserId = String(req.params.userId || '');
      const { amount, currency, reason } = req.body || {};
      const adminUser = req.session?.userId ? await db.getUserById(req.session.userId) : null;
      const grantedBy = adminUser ? `${adminUser.name} (Admin)` : 'Administrador N';

      const result = await db.adminGrantBonus({
        userId: targetUserId,
        currency: currency === 'USDT' ? 'USDT' : currency === 'KZ' ? 'KZ' : (String(currency || '') as Currency),
        amount: Number(amount),
        reason: typeof reason === 'string' ? reason : undefined,
        grantedBy
      });

      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      await pushUserSync(result.user.id);
      await notifyAndPushUser({
        userId: result.user.id,
        title: result.notification.title,
        body: result.notification.body,
        pushBody: 'Recebeste um bónus na tua carteira N!',
        type: 'bonus',
        url: '/?tab=wallet',
        existingNotification: result.notification
      });

      const overview = await db.getAdminOverview();
      res.status(201).json({
        user: result.user,
        transaction: result.transaction,
        notification: result.notification,
        overview
      });
    } catch (err) {
      console.error('[N – API] /api/admin/users/:userId/bonus error:', err);
      res.status(500).json({ error: 'Erro ao conceder bónus.' });
    }
  });

  app.post('/api/admin/deposits/:txId/approve', requireAdmin, async (req, res) => {
    try {
      const result = await db.adminApproveDeposit(String(req.params.txId));
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      if (result.user) {
        await pushUserSync(result.user.id);
        const isTheme = result.transaction.type === 'THEME_UNLOCK';
        await notifyAndPushUser({
          userId: result.user.id,
          title: isTheme ? 'Tabuleiro Desbloqueado!' : 'Depósito Aprovado',
          body: isTheme
            ? `O teu tabuleiro ${result.transaction.themeName || ''} foi desbloqueado com sucesso!`
            : `O teu depósito de ${result.transaction.amount.toLocaleString('pt-AO')} ${result.transaction.currency} foi aprovado.`,
          pushBody: isTheme
            ? 'O teu pedido de desbloqueio de tabuleiro foi aprovado.'
            : 'O teu depósito foi aprovado e creditado na carteira.',
          type: 'deposit',
          url: '/?tab=wallet'
        });
      }
      const overview = await db.getAdminOverview();
      res.json({ transaction: result.transaction, overview });
    } catch (err) {
      console.error('[N – API] approve deposit error:', err);
      res.status(500).json({ error: 'Erro ao aprovar depósito.' });
    }
  });

  app.post('/api/admin/deposits/:txId/reject', requireAdmin, async (req, res) => {
    try {
      const result = await db.adminRejectDeposit(String(req.params.txId));
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      await pushUserSync(result.transaction.userId);
      await notifyAndPushUser({
        userId: result.transaction.userId,
        title: 'Depósito Rejeitado',
        body: 'O comprovativo do teu pedido não foi validado. Verifica os detalhes na Carteira.',
        pushBody: 'O teu pedido de depósito foi rejeitado. Verifica a tua carteira.',
        type: 'deposit',
        url: '/?tab=wallet'
      });
      const overview = await db.getAdminOverview();
      res.json({ transaction: result.transaction, overview });
    } catch (err) {
      console.error('[N – API] reject deposit error:', err);
      res.status(500).json({ error: 'Erro ao rejeitar depósito.' });
    }
  });

  app.post('/api/admin/withdrawals/:txId/approve', requireAdmin, async (req, res) => {
    try {
      const result = await db.adminApproveWithdrawal(String(req.params.txId));
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      if (result.user) {
        await pushUserSync(result.user.id);
        await notifyAndPushUser({
          userId: result.user.id,
          title: 'Levantamento Pago',
          body: `O teu levantamento de ${result.transaction.amount.toLocaleString('pt-AO')} ${result.transaction.currency} foi processado.`,
          pushBody: 'O teu levantamento foi aprovado e pago.',
          type: 'withdraw',
          url: '/?tab=wallet'
        });
      }
      const overview = await db.getAdminOverview();
      broadcastAdminRefresh();
      res.json({ transaction: result.transaction, overview });
    } catch (err) {
      console.error('[N – API] approve withdrawal error:', err);
      res.status(500).json({ error: 'Erro ao aprovar levantamento.' });
    }
  });

  app.post('/api/admin/withdrawals/:txId/reject', requireAdmin, async (req, res) => {
    try {
      const result = await db.adminRejectWithdrawal(String(req.params.txId));
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      if (result.user) {
        await pushUserSync(result.user.id);
        await notifyAndPushUser({
          userId: result.user.id,
          title: 'Levantamento Rejeitado',
          body: 'O teu levantamento foi rejeitado e o valor foi devolvido à carteira.',
          pushBody: 'O teu levantamento foi rejeitado e estornado.',
          type: 'withdraw',
          url: '/?tab=wallet'
        });
      }
      const overview = await db.getAdminOverview();
      broadcastAdminRefresh();
      res.json({ transaction: result.transaction, overview });
    } catch (err) {
      console.error('[N – API] reject withdrawal error:', err);
      res.status(500).json({ error: 'Erro ao rejeitar levantamento.' });
    }
  });

  app.post('/api/admin/users/:userId/suspend', requireAdmin, async (req, res) => {
    try {
      const user = await db.adminToggleUserSuspension(String(req.params.userId));
      if (!user) {
        res.status(404).json({ error: 'Jogador não encontrado.' });
        return;
      }
      await pushUserSync(user.id);
      const overview = await db.getAdminOverview();
      res.json({ user, overview });
    } catch (err) {
      console.error('[N – API] suspend user error:', err);
      res.status(500).json({ error: 'Erro ao atualizar suspensão.' });
    }
  });

  app.post('/api/admin/users/:userId/withdraw-access', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetUserId = String(req.params.userId || '').trim();
      const enabled = Boolean(req.body?.enabled);
      const rawAmount = Number(req.body?.amount || 0);
      const currency: Currency = req.body?.currency === 'USDT' ? 'USDT' : 'KZ';
      const creditBalance = Boolean(req.body?.creditBalance);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

      const adminUser = req.session?.userId ? await db.getUserById(req.session.userId) : null;
      const grantedBy = adminUser ? `${adminUser.name} (Admin)` : 'Administrador N';

      const result = await db.adminSetUserWithdrawAccess({
        userId: targetUserId,
        enabled,
        amount: rawAmount > 0 ? rawAmount : undefined,
        currency,
        creditBalance,
        reason: reason || undefined,
        grantedBy
      });

      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      if (enabled) {
        const fixedAmt = Number(result.user.withdrawAllowedAmount || rawAmount || 0);
        const fixedCurr = result.user.withdrawAllowedCurrency || currency;
        const formattedVal =
          fixedAmt > 0
            ? `${(fixedCurr === 'KZ' ? Math.round(fixedAmt) : Number(fixedAmt.toFixed(4))).toLocaleString('pt-AO')} ${
                fixedCurr === 'KZ' ? 'Kz' : 'USDT'
              }`
            : '';
        const smsText = creditBalance && fixedAmt > 0
          ? `💸 Saque enviado pelo Administrador: ${formattedVal} (válido por 24h no botão "Sacar Valor"). Clique para informar os seus dados bancários.`
          : `💸 O Administrador liberou o botão de Saque no valor fixo de ${formattedVal || 'disponível'} (válido por 24h). Clique em "Sacar Valor" para confirmar.`;
        const smsRes = await db.createSmsMessage({
          playerId: result.user.id,
          senderRole: 'admin',
          senderName: grantedBy,
          text: reason ? `${smsText} (${reason})` : smsText,
          kind: creditBalance && fixedAmt > 0 ? 'prize' : 'sms',
          prizeAmount: creditBalance && fixedAmt > 0 ? (fixedCurr === 'KZ' ? Math.round(fixedAmt) : Number(fixedAmt.toFixed(4))) : undefined,
          prizeCurrency: creditBalance && fixedAmt > 0 ? fixedCurr : undefined
        });
        if (smsRes.ok) {
          sendSocketSms(smsRes.message);
        }
      }

      await pushUserSync(result.user.id);
      if (enabled && result.notification) {
        await notifyAndPushUser({
          userId: result.user.id,
          title: result.notification.title,
          body: result.notification.body,
          pushBody: result.notification.body,
          type: 'bonus',
          url: '/?tab=wallet',
          existingNotification: result.notification
        });
      }

      const [overview, smsMessages] = await Promise.all([
        db.getAdminOverview(),
        db.getAllSmsMessagesForAdmin()
      ]);
      broadcastAdminRefresh();
      res.json({ user: result.user, smsMessages, overview });
    } catch (err) {
      console.error('[N – API] withdraw-access error:', err);
      res.status(500).json({ error: 'Erro ao atualizar acesso ao saque do jogador.' });
    }
  });

  app.patch('/api/admin/users/:userId/bot-difficulty', requireAdmin, async (req, res) => {
    try {
      const rawDiff = String(req.body?.difficulty || '');
      if (rawDiff !== 'medium' && rawDiff !== 'hard') {
        res.status(400).json({ error: 'Dificuldade inválida. Escolha Médio ou Difícil.' });
        return;
      }
      const difficulty: BotDifficulty = rawDiff;
      const user = await db.adminSetUserBotDifficulty(String(req.params.userId), difficulty);
      if (!user) {
        res.status(404).json({ error: 'Jogador não encontrado.' });
        return;
      }

      // Immediately propagate to any active room hosted by or containing this user
      let touchedRooms = false;
      for (const [rId, rm] of roomsMap.entries()) {
        const containsUser = rm.hostId === user.id || rm.players.some((p) => p.userId === user.id);
        if (!containsUser) continue;
        const updatedPlayers = rm.players.map((p) => {
          if (p.isBot) {
            return { ...p, botDifficulty: difficulty };
          }
          if (p.userId === user.id && p.botAutoPlay) {
            return { ...p, botDifficulty: difficulty };
          }
          return p;
        });
        roomsMap.set(rId, {
          ...rm,
          botDifficulty: difficulty,
          players: updatedPlayers
        });
        broadcastRoomState(rId);
        scheduleBotTurnIfNeeded(rId);
        touchedRooms = true;
      }
      if (touchedRooms) {
        broadcastRoomsList();
      }

      await pushUserSync(user.id);
      const overview = await db.getAdminOverview();
      res.json({ user, overview });
    } catch (err) {
      console.error('[N – API] bot-difficulty user error:', err);
      res.status(500).json({ error: 'Erro ao atualizar dificuldade do bot para o jogador.' });
    }
  });

  app.patch('/api/admin/users/:userId/category', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetUserId = String(req.params.userId || '').trim();
      const rawCat = String(req.body?.category || '').trim() as PlayerCategory;
      const adminUser = req.session?.userId ? await db.getUserById(req.session.userId) : null;
      const changedBy = adminUser ? `${adminUser.name} (Admin)` : 'Administrador N';

      const result = await db.adminSetUserCategory({
        userId: targetUserId,
        category: rawCat,
        changedBy
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      for (const meta of clientsMap.values()) {
        if (meta.userId === result.user.id) {
          meta.userCategory = result.user.category;
        }
      }

      let touchedRooms = false;
      for (const [rId, rm] of roomsMap.entries()) {
        if (!rm.players.some((p) => p.userId === result.user.id)) continue;
        roomsMap.set(rId, {
          ...rm,
          players: rm.players.map((p) =>
            p.userId === result.user.id ? { ...p, category: result.user.category } : p
          )
        });
        broadcastRoomState(rId);
        touchedRooms = true;
      }
      if (touchedRooms) {
        broadcastRoomsList();
      } else {
        broadcastAdminOnlineUsers();
      }

      await pushUserSync(result.user.id);
      const overview = await db.getAdminOverview();
      broadcastAdminRefresh();
      res.json({ user: result.user, log: result.log, overview });
    } catch (err) {
      console.error('[N – API] category user error:', err);
      res.status(500).json({ error: 'Erro ao atualizar categoria do jogador.' });
    }
  });

  app.post('/api/admin/users/:userId/adjust-earnings', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetUserId = String(req.params.userId || '').trim();
      const newEarnedKz = Number(req.body?.newEarnedKz);
      const rawNewWins = req.body?.newWins;
      const newWins =
        rawNewWins !== undefined && rawNewWins !== null && rawNewWins !== ''
          ? Number(rawNewWins)
          : undefined;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      const invalidateMatchIds = Array.isArray(req.body?.invalidateMatchIds)
        ? req.body.invalidateMatchIds.map((id: unknown) => String(id).trim()).filter(Boolean)
        : undefined;

      const rawNewBalanceKz = req.body?.newKzBalance;
      const newKzBalance =
        rawNewBalanceKz !== undefined && rawNewBalanceKz !== null && rawNewBalanceKz !== ''
          ? Number(rawNewBalanceKz)
          : undefined;
      if (newKzBalance !== undefined && (!Number.isFinite(newKzBalance) || newKzBalance < 0)) {
        res.status(400).json({ error: 'Informe um saldo real válido em Kz.' });
        return;
      }

      if (!targetUserId || !Number.isFinite(newEarnedKz) || newEarnedKz < 0) {
        res.status(400).json({ error: 'Informe um valor válido de ganhos em Kz.' });
        return;
      }

      const adminUser = req.session?.userId ? await db.getUserById(req.session.userId) : null;
      const adjustedBy = adminUser ? `${adminUser.name} (Admin)` : 'Administrador N';

      const result = await db.adminAdjustPlayerEarnings({
        userId: targetUserId,
        newEarnedKz,
        newKzBalance,
        newWins,
        reason,
        adjustedBy,
        invalidateMatchIds
      });

      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      await pushUserSync(result.user.id);
      const overview = await db.getAdminOverview();
      broadcastAdminRefresh();
      res.json({ user: result.user, log: result.log, overview });
    } catch (err) {
      console.error('[N – API] adjust-earnings error:', err);
      res.status(500).json({ error: 'Erro ao ajustar ganhos do jogador.' });
    }
  });

  app.post('/api/admin/matches/:matchId/invalidate', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const matchId = String(req.params.matchId || '').trim();
      const isInvalid = Boolean(req.body?.isInvalid);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

      if (!matchId) {
        res.status(400).json({ error: 'ID da partida inválido.' });
        return;
      }

      const adminUser = req.session?.userId ? await db.getUserById(req.session.userId) : null;
      const adminName = adminUser ? `${adminUser.name} (Admin)` : 'Administrador N';

      const result = await db.adminSetMatchInvalidity({
        matchId,
        isInvalid,
        reason,
        adminName
      });

      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      for (const u of result.affectedUsers) {
        await pushUserSync(u.id);
      }
      const overview = await db.getAdminOverview();
      broadcastAdminRefresh();
      res.json({ match: result.match, overview });
    } catch (err) {
      console.error('[N – API] match invalidate error:', err);
      res.status(500).json({ error: 'Erro ao atualizar validade da partida.' });
    }
  });

  app.post('/api/admin/users/:userId/themes', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetUserId = String(req.params.userId || '').trim();
      const themeId = String(req.body?.themeId || '').trim() as BoardThemeId;
      const unlocked = Boolean(req.body?.unlocked);

      if (!targetUserId || !ADMIN_FREE_THEMES.has(themeId)) {
        res.status(400).json({ error: 'Jogador ou tabuleiro premium inválido.' });
        return;
      }

      const adminUser = req.session?.userId ? await db.getUserById(req.session.userId) : null;
      const grantedBy = adminUser ? `${adminUser.name} (Admin)` : 'Administrador N';

      const result = await db.adminTogglePlayerTheme({
        userId: targetUserId,
        themeId,
        unlocked,
        grantedBy
      });

      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      await pushUserSync(result.user.id);
      const overview = await db.getAdminOverview();
      broadcastAdminRefresh();
      res.json({ user: result.user, log: result.log, overview });
    } catch (err) {
      console.error('[N – API] user themes toggle error:', err);
      res.status(500).json({ error: 'Erro ao atualizar desbloqueio gratuito do tabuleiro.' });
    }
  });

  app.get('/api/admin/online-users', requireAdmin, (_req, res) => {
    const snapshot = getOnlineUsersSnapshot();
    res.json(snapshot);
  });

  app.put('/api/admin/payment-settings', requireAdmin, async (req, res) => {
    try {
      const updated = await db.savePaymentSettings(req.body || {});
      const payload = JSON.stringify({ type: 'payment:settings', paymentSettings: updated });
      for (const clientWs of clientsMap.keys()) {
        if (clientWs.readyState === WebSocket.OPEN) clientWs.send(payload);
      }
      res.json({ paymentSettings: updated });
    } catch (err) {
      console.error('[N – API] payment-settings error:', err);
      res.status(500).json({ error: 'Erro ao guardar formas de pagamento.' });
    }
  });

  app.put('/api/admin/platform-config', requireAdmin, async (req, res) => {
    try {
      platformConfig = await db.savePlatformConfig(req.body || {});
      for (const [rId, rm] of roomsMap.entries()) {
        if (rm.status === 'WAITING') {
          const pot = rm.betAmount * rm.maxPlayers;
          const nextPrize = Math.round(pot * (platformConfig.winnerPercent / 100));
          const nextComm = Math.max(0, pot - nextPrize);
          const updatedRm: Room = {
            ...rm,
            prizePool: nextPrize,
            platformCommission: nextComm,
            winnerPercent: platformConfig.winnerPercent,
            commissionPercent: platformConfig.commissionPercent
          };
          roomsMap.set(rId, updatedRm);
          broadcastRoomState(rId);
        }
      }
      broadcastRoomsList();
      const payload = JSON.stringify({ type: 'platform:config', config: platformConfig });
      for (const clientWs of clientsMap.keys()) {
        if (clientWs.readyState === WebSocket.OPEN) clientWs.send(payload);
      }
      res.json({ config: platformConfig });
    } catch (err) {
      console.error('[N – API] platform-config error:', err);
      res.status(500).json({ error: 'Erro ao guardar taxas da plataforma.' });
    }
  });

  app.post('/api/admin/support/:ticketId/reply', requireAdmin, async (req, res) => {
    try {
      const ticket = await db.adminReplySupportTicket(
        String(req.params.ticketId),
        String(req.body?.text || '')
      );
      if (!ticket) {
        res.status(404).json({ error: 'Ticket não encontrado.' });
        return;
      }
      const userTickets = await db.getUserSupportTickets(ticket.userId);
      const syncPayload = JSON.stringify({ type: 'support:sync', supportTickets: userTickets });
      for (const [clientWs, meta] of clientsMap.entries()) {
        if (clientWs.readyState === WebSocket.OPEN && meta.userId === ticket.userId) {
          clientWs.send(syncPayload);
        }
      }
      const overview = await db.getAdminOverview();
      res.json({ ticket, overview });
    } catch (err) {
      console.error('[N – API] support reply error:', err);
      res.status(500).json({ error: 'Erro ao responder ticket.' });
    }
  });

  app.get('/api/rooms', (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase() : '';
    if (code) {
      const match = Array.from(roomsMap.values()).find((r) => r.code.toUpperCase() === code);
      res.json({ room: match || null });
      return;
    }
    res.json({
      rooms: Array.from(roomsMap.values()).filter((r) => !r.isPrivate),
      onlineCount: getOnlineCount()
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: ClientMeta = {
      ws,
      userId: '',
      userName: 'Jogador',
      userPhone: '',
      userAvatar: 'futuristic:auto',
      userCategory: 'Bronze',
      isAdmin: false,
      roomId: null,
      connectedAt: new Date().toISOString()
    };
    clientsMap.set(ws, meta);
    broadcastAdminOnlineUsers();

    ws.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'admin:online_sync') {
        if (!meta.isAdmin) return;
        const snapshot = getOnlineUsersSnapshot();
        sendToClient(ws, {
          type: 'admin:online_users',
          onlineUsers: snapshot.onlineUsers,
          guestConnections: snapshot.guestConnections
        });
        return;
      }

      if (type === 'auth:hello') {
        const tokenClaims = verifySessionToken(
          typeof msg.token === 'string' ? msg.token : undefined
        );
        const adminClaims = verifySessionToken(
          typeof msg.adminToken === 'string' ? msg.adminToken : undefined
        );
        if (tokenClaims) {
          const dbUser = await db.getUserById(tokenClaims.userId);
          if (dbUser) {
            meta.userId = dbUser.id;
            meta.userName = dbUser.name;
            meta.userPhone = dbUser.phone;
            meta.userAvatar = dbUser.avatar;
            meta.userCategory = dbUser.category;
          } else if (tokenClaims.isAdmin) {
            meta.userId = tokenClaims.userId || 'admin_n';
            meta.userName = 'Administrador N';
          }
        }
        meta.isAdmin = Boolean(tokenClaims?.isAdmin || adminClaims?.isAdmin);
        if (meta.isAdmin && !meta.userId && adminClaims) {
          meta.userId = adminClaims.userId || 'admin_n';
          meta.userName = 'Administrador N';
        }

        if (meta.userId) {
          // Reconnect to room if already seated in one
          for (const room of roomsMap.values()) {
            const pIdx = room.players.findIndex((p) => p.userId === meta.userId);
            if (pIdx !== -1) {
              room.players[pIdx] = {
                ...room.players[pIdx],
                name: meta.userName,
                avatar: meta.userAvatar,
                isConnected: true
              };
              meta.roomId = room.id;
              roomsMap.set(room.id, room);
              sendToClient(ws, { type: 'room:state', room });
              broadcastRoomState(room.id);
            }
          }
          await pushUserSync(meta.userId);
        }

        const paySettings = await db.getPaymentSettings();
        sendToClient(ws, {
          type: 'platform:config',
          config: platformConfig
        });
        sendToClient(ws, {
          type: 'payment:settings',
          paymentSettings: paySettings
        });
        sendToClient(ws, {
          type: 'rooms:list',
          rooms: getVisibleRoomsForUser(meta.userId, meta.isAdmin),
          onlineCount: getOnlineCount()
        });
        sendToClient(ws, {
          type: 'jet:state',
          state: jetManager.getPublicState()
        });
        if (meta.isAdmin) {
          const allSms = await db.getAllSmsMessagesForAdmin();
          sendToClient(ws, {
            type: 'admin:sms_all',
            smsMessages: allSms
          });
        }
        broadcastRoomsList();
        return;
      }

      if (type === 'jet:cashout') {
        if (!meta.userId) {
          sendToClient(ws, { type: 'error', message: 'Inicie sessão para levantar ganhos.' });
          return;
        }
        const res = await jetManager.cashoutBet({
          userId: meta.userId,
          roundId: String(msg.roundId || ''),
          betId: String(msg.betId || '')
        });
        if (!res.ok) {
          sendToClient(ws, { type: 'error', message: res.error });
        }
        return;
      }

      if (type === 'jet:chat') {
        if (!meta.userId) {
          sendToClient(ws, { type: 'error', message: 'Inicie sessão para escrever no chat.' });
          return;
        }
        jetManager.addChatMessage({
          userId: meta.userId,
          userName: meta.userName,
          text: String(msg.text || '')
        });
        return;
      }

      if (type === 'admin:update_platform_config') {
        if (!meta.isAdmin) {
          sendToClient(ws, { type: 'error', message: 'Apenas o Administrador pode alterar as taxas.' });
          return;
        }
        const incoming = (msg.config || {}) as Partial<PlatformConfig>;
        platformConfig = await db.savePlatformConfig(incoming);

        // Update WAITING rooms' prizePool & commission to reflect new admin percentages
        for (const [rId, rm] of roomsMap.entries()) {
          if (rm.status === 'WAITING') {
            const pot = rm.betAmount * rm.maxPlayers;
            const nextPrize = Math.round(pot * (platformConfig.winnerPercent / 100));
            const nextComm = Math.max(0, pot - nextPrize);
            const updatedRm: Room = {
              ...rm,
              prizePool: nextPrize,
              platformCommission: nextComm,
              winnerPercent: platformConfig.winnerPercent,
              commissionPercent: platformConfig.commissionPercent
            };
            roomsMap.set(rId, updatedRm);
            broadcastRoomState(rId);
          }
        }
        broadcastRoomsList();

        for (const clientWs of clientsMap.keys()) {
          sendToClient(clientWs, { type: 'platform:config', config: platformConfig });
        }
        return;
      }

      if (type === 'rooms:sync') {
        sendToClient(ws, {
          type: 'rooms:list',
          rooms: getVisibleRoomsForUser(meta.userId, meta.isAdmin),
          onlineCount: getOnlineCount()
        });
        return;
      }

      if (type === 'room:create') {
        if (!meta.userId) {
          sendToClient(ws, { type: 'error', message: 'Inicie sessão para criar uma mesa.' });
          return;
        }
        // Leave previous room first if seated elsewhere
        if (meta.roomId) {
          await removeClientFromCurrentRoom(meta);
        }

        const maxPlayers = ([2, 3, 4].includes(Number(msg.maxPlayers)) ? Number(msg.maxPlayers) : 2) as 2 | 3 | 4;
        const currency = (msg.currency === 'USDT' ? 'USDT' : 'KZ') as Currency;
        const betAmount = Math.max(0, Number(msg.betAmount) || 0);
        const minAllowed = currency === 'USDT' ? LUDO_MIN_BET_USDT : LUDO_MIN_BET_KZ;
        if (!Number.isFinite(betAmount) || betAmount < minAllowed) {
          sendToClient(ws, {
            type: 'error',
            message:
              currency === 'USDT'
                ? `Valor mínimo de aposta: ${LUDO_MIN_BET_USDT} USDT`
                : `Valor mínimo de aposta: ${LUDO_MIN_BET_KZ} Kz`
          });
          return;
        }

        const withBots = Boolean(msg.withBots);
        const isPrivate = withBots ? true : Boolean(msg.isPrivate);
        const isDemo = Boolean(msg.isDemo);
        const preferredColor = isValidColor(msg.preferredColor) ? msg.preferredColor : undefined;

        // Verify unlocked board theme against server DB
        const dbUser = await db.getUserById(meta.userId);
        const unlocked = dbUser?.unlockedThemes || ['classic'];
        const requestedTheme = (typeof msg.boardTheme === 'string' ? msg.boardTheme : 'classic') as BoardThemeId;
        const boardTheme: BoardThemeId = unlocked.includes(requestedTheme) ? requestedTheme : 'classic';
        const roomName = String(msg.name || '').trim() || (withBots ? 'Duelo contra Bot (IA)' : 'Mesa Privada com Amigos');

        const userBotDiff: BotDifficulty = dbUser?.botDifficulty === 'hard' ? 'hard' : 'medium';

        const roomId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const code = generateRoomCode();

        const room = createEmptyRoom({
          id: roomId,
          code,
          name: roomName,
          hostId: meta.userId,
          maxPlayers,
          currency,
          betAmount,
          isPrivate,
          isDemo,
          boardTheme,
          botDifficulty: userBotDiff
        });

        roomsMap.set(room.id, room);
        const joined = await joinClientToRoom(meta, room, preferredColor);
        if (!joined.ok || !joined.room) {
          roomsMap.delete(room.id);
          sendToClient(ws, { type: 'error', message: joined.error || 'Não foi possível criar a mesa.' });
          return;
        }

        let finalRoom = joined.room;
        if (withBots) {
          const hostColor = finalRoom.players[0]?.color || 'red';
          const usedColors = new Set(finalRoom.players.map((p) => p.color));
          let openColors: PlayerColor[];
          if (finalRoom.maxPlayers === 2) {
            const opp = getOppositeColor(hostColor);
            openColors = !usedColors.has(opp) ? [opp] : ALL_COLORS.filter((c) => !usedColors.has(c)).slice(0, 1);
          } else {
            openColors = ALL_COLORS.filter((c) => !usedColors.has(c)).slice(0, finalRoom.maxPlayers - finalRoom.players.length);
          }
          const botSlots = openColors.map((c, idx) => createBotSlot(c, idx, userBotDiff));
          const allPlayers = [...finalRoom.players, ...botSlots];
          const pot = finalRoom.betAmount * allPlayers.length;
          const wPct = finalRoom.winnerPercent ?? platformConfig.winnerPercent;
          const prizePool = Math.round(pot * (wPct / 100));
          const platformCommission = Math.max(0, pot - prizePool);

          finalRoom = {
            ...finalRoom,
            players: allPlayers,
            prizePool,
            platformCommission,
            status: 'PLAYING',
            boardState: {
              ...finalRoom.boardState,
              currentTurnColor: allPlayers[0].color,
              turnTimer: TURN_SECONDS,
              lastAction: `Partida iniciada automaticamente! Aposta de ${finalRoom.betAmount.toLocaleString('pt-AO')} ${finalRoom.currency} confirmada. É a sua vez, ${allPlayers[0].name}!`
            },
            chat: [
              ...finalRoom.chat,
              {
                id: `sys_bot_${Date.now()}`,
                userId: 'system',
                userName: 'N – Sistema',
                text: `Aposta de ${finalRoom.betAmount.toLocaleString('pt-AO')} ${finalRoom.currency} debitada e partida contra Bot (${userBotDiff === 'hard' ? 'Difícil' : 'Médio'}) iniciada automaticamente!`,
                timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
                isSystem: true
              }
            ]
          };

          const debited = await debitHumanPlayersOnMatchStart(finalRoom);
          if (!debited.ok) {
            meta.roomId = null;
            roomsMap.delete(finalRoom.id);
            sendToClient(ws, { type: 'error', message: debited.error });
            return;
          }
          finalRoom = debited.room;
          roomsMap.set(finalRoom.id, finalRoom);
        }

        sendToClient(ws, { type: 'room:joined', room: finalRoom });
        if (finalRoom.status === 'PLAYING' && finalRoom.stakesDebited) {
          broadcastMatchConfirmed(finalRoom);
        }
        broadcastRoomState(finalRoom.id);
        broadcastRoomsList();
        scheduleBotTurnIfNeeded(finalRoom.id);
        return;
      }

      if (type === 'room:select_color') {
        if (!meta.userId) return;
        const roomId = String(msg.roomId || meta.roomId || '');
        const desiredColor = msg.color;
        if (!isValidColor(desiredColor)) return;
        const room = roomsMap.get(roomId);
        if (!room || room.status !== 'WAITING') return;

        const playerIdx = room.players.findIndex((p) => p.userId === meta.userId);
        if (playerIdx === -1) return;

        const takenByOther = room.players.some((p, idx) => idx !== playerIdx && p.color === desiredColor);
        if (takenByOther) {
          sendToClient(ws, { type: 'error', message: 'Essa cor de base já está ocupada por outro jogador.' });
          return;
        }

        const updatedPlayers = room.players.map((p, idx) =>
          idx === playerIdx
            ? { ...p, color: desiredColor, pieces: createInitialPieces(desiredColor) }
            : p
        );

        const updatedRoom: Room = {
          ...room,
          players: updatedPlayers,
          boardState: {
            ...room.boardState,
            currentTurnColor: updatedPlayers[0]?.color || desiredColor
          }
        };
        roomsMap.set(roomId, updatedRoom);
        broadcastRoomState(roomId);
        return;
      }

      if (type === 'room:set_theme') {
        if (!meta.userId) return;
        const roomId = String(msg.roomId || meta.roomId || '');
        const themeId = String(msg.boardTheme || 'classic') as BoardThemeId;
        const room = roomsMap.get(roomId);
        if (!room) return;
        const updatedRoom: Room = { ...room, boardTheme: themeId };
        roomsMap.set(roomId, updatedRoom);
        broadcastRoomState(roomId);
        return;
      }

      if (type === 'room:add_bot') {
        if (!meta.userId) return;
        const roomId = String(msg.roomId || meta.roomId || '');
        const room = roomsMap.get(roomId);
        if (!room) return;
        if (room.hostId !== meta.userId && !meta.isAdmin) {
          sendToClient(ws, { type: 'error', message: 'Apenas o anfitrião ou Administrador pode adicionar um Bot na sala.' });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          sendToClient(ws, { type: 'error', message: 'A sala já está completa.' });
          return;
        }

        const requestedDiff: BotDifficulty =
          meta.isAdmin && msg.difficulty === 'hard'
            ? 'hard'
            : meta.isAdmin && msg.difficulty === 'medium'
            ? 'medium'
            : room.botDifficulty === 'hard'
            ? 'hard'
            : 'medium';

        const allowedColors = getAvailableColors(room.maxPlayers);
        const usedColors = new Set(room.players.map((p) => p.color));
        const nextColor = allowedColors.find((c) => !usedColors.has(c));
        if (!nextColor) return;

        const botIndex = room.players.filter((p) => p.isBot).length;
        const botSlot = createBotSlot(nextColor, botIndex, requestedDiff);
        const updatedPlayers = [...room.players, botSlot];
        const shouldStart = updatedPlayers.length >= room.maxPlayers || (room.maxPlayers === 2 && updatedPlayers.length >= 2);

        let updatedRoom: Room = {
          ...room,
          players: updatedPlayers,
          status: shouldStart ? 'PLAYING' : room.status,
          boardState: {
            ...room.boardState,
            currentTurnColor: shouldStart ? updatedPlayers[0].color : room.boardState.currentTurnColor,
            turnTimer: TURN_SECONDS,
            lastAction: shouldStart
              ? `${botSlot.name} entrou! Partida iniciada — vez de ${updatedPlayers[0].name}.`
              : `${botSlot.name} entrou na mesa (${updatedPlayers.length}/${room.maxPlayers}).`
          },
          chat: [
            ...room.chat,
            {
              id: `sys_addbot_${Date.now()}`,
              userId: 'system',
              userName: 'N – Sistema',
              text: `${botSlot.name} foi adicionado à mesa.`,
              timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
              isSystem: true
            }
          ]
        };

        if (shouldStart && !updatedRoom.stakesDebited) {
          const debited = await debitHumanPlayersOnMatchStart(updatedRoom);
          if (!debited.ok) {
            sendToClient(ws, { type: 'error', message: debited.error });
            return;
          }
          updatedRoom = debited.room;
        }

        roomsMap.set(room.id, updatedRoom);
        if (shouldStart && updatedRoom.stakesDebited && !room.stakesDebited) {
          broadcastMatchConfirmed(updatedRoom);
        }
        broadcastRoomState(room.id);
        broadcastRoomsList();
        scheduleBotTurnIfNeeded(room.id);
        return;
      }

      if (type === 'room:set_player_bot_mode') {
        if (!meta.userId || !meta.isAdmin) {
          sendToClient(ws, { type: 'error', message: 'Apenas o Administrador pode alterar o modo de bot por jogador.' });
          return;
        }
        const roomId = String(msg.roomId || meta.roomId || '');
        const targetUserId = String(msg.targetUserId || '');
        const rawMode = String(msg.mode || '');
        if (!targetUserId || !['off', 'medium', 'hard'].includes(rawMode)) return;

        const room = roomsMap.get(roomId);
        if (!room) return;

        const targetPlayer = room.players.find((p) => p.userId === targetUserId);
        if (!targetPlayer) return;

        const mode = rawMode as 'off' | 'medium' | 'hard';
        const effectiveDifficulty: BotDifficulty = mode === 'hard' ? 'hard' : 'medium';

        const updatedPlayers = room.players.map((p) => {
          if (p.userId !== targetUserId) return p;
          if (p.isBot) {
            return {
              ...p,
              botDifficulty: effectiveDifficulty
            };
          }
          if (mode === 'off') {
            return {
              ...p,
              botAutoPlay: false
            };
          }
          return {
            ...p,
            botAutoPlay: true,
            botDifficulty: effectiveDifficulty
          };
        });

        const modeText =
          targetPlayer.isBot
            ? `Bot ${targetPlayer.name} definido para modo ${effectiveDifficulty === 'hard' ? 'Difícil' : 'Médio'}.`
            : mode === 'off'
            ? `Bot automático desativado para ${targetPlayer.name} (modo manual).`
            : `Administrador ativou Bot (${effectiveDifficulty === 'hard' ? 'Difícil' : 'Médio'}) para ${targetPlayer.name}.`;

        const updatedRoom: Room = {
          ...room,
          players: updatedPlayers,
          boardState: {
            ...room.boardState,
            lastAction: modeText
          },
          chat: [
            ...room.chat.slice(-80),
            {
              id: `sys_botmode_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              userId: 'system',
              userName: 'N – Admin',
              text: modeText,
              timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
              isSystem: true
            }
          ]
        };

        if (mode === 'off' && room.boardState.currentTurnColor === targetPlayer.color) {
          clearRoomTimers(roomId);
        }

        roomsMap.set(roomId, updatedRoom);
        broadcastRoomState(roomId);
        broadcastRoomsList();
        scheduleBotTurnIfNeeded(roomId);
        return;
      }

      if (type === 'room:set_room_bot_mode') {
        if (!meta.userId || !meta.isAdmin) {
          sendToClient(ws, { type: 'error', message: 'Apenas o Administrador pode alterar a dificuldade dos bots da sala.' });
          return;
        }
        const roomId = String(msg.roomId || meta.roomId || '');
        const mode: BotDifficulty = msg.mode === 'hard' ? 'hard' : 'medium';
        const applyToAllPlayers = Boolean(msg.applyToAllPlayers);
        const room = roomsMap.get(roomId);
        if (!room) return;

        const updatedPlayers = room.players.map((p) => {
          if (p.isBot) {
            return { ...p, botDifficulty: mode };
          }
          if (applyToAllPlayers) {
            return { ...p, botAutoPlay: true, botDifficulty: mode };
          }
          if (p.botAutoPlay) {
            return { ...p, botDifficulty: mode };
          }
          return p;
        });

        const diffLabel = mode === 'hard' ? 'Difícil' : 'Médio';
        const msgText = applyToAllPlayers
          ? `Administrador ativou Bot Modo ${diffLabel} para todos os jogadores da mesa.`
          : `Administrador definiu o nível dos Bots da sala para Modo ${diffLabel}.`;

        const updatedRoom: Room = {
          ...room,
          botDifficulty: mode,
          players: updatedPlayers,
          boardState: {
            ...room.boardState,
            lastAction: msgText
          },
          chat: [
            ...room.chat.slice(-80),
            {
              id: `sys_roombot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              userId: 'system',
              userName: 'N – Admin',
              text: msgText,
              timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
              isSystem: true
            }
          ]
        };

        roomsMap.set(roomId, updatedRoom);
        broadcastRoomState(roomId);
        broadcastRoomsList();
        scheduleBotTurnIfNeeded(roomId);
        return;
      }

      if (type === 'room:admin_spectate') {
        if (!meta.isAdmin && typeof msg.adminToken === 'string') {
          const fallbackAdmin = verifySessionToken(msg.adminToken);
          if (fallbackAdmin?.isAdmin) {
            meta.isAdmin = true;
            if (!meta.userId) {
              meta.userId = fallbackAdmin.userId || 'admin_n';
              meta.userName = 'Administrador N';
            }
          }
        }
        if (!meta.userId || !meta.isAdmin) {
          sendToClient(ws, { type: 'error', message: 'Acesso restrito ao Administrador.' });
          return;
        }
        const roomId = String(msg.roomId || '');
        const room = roomsMap.get(roomId);
        if (!room) {
          sendToClient(ws, { type: 'error', message: 'Esta mesa já não existe ou foi encerrada.' });
          return;
        }
        if (meta.roomId && meta.roomId !== room.id) {
          await removeClientFromCurrentRoom(meta);
        }
        meta.roomId = room.id;
        sendToClient(ws, { type: 'room:joined', room });
        broadcastAdminOnlineUsers();
        return;
      }

      if (type === 'room:admin_takeover_bot') {
        if (!meta.isAdmin && typeof msg.adminToken === 'string') {
          const fallbackAdmin = verifySessionToken(msg.adminToken);
          if (fallbackAdmin?.isAdmin) {
            meta.isAdmin = true;
            if (!meta.userId) {
              meta.userId = fallbackAdmin.userId || 'admin_n';
              meta.userName = 'Administrador N';
            }
          }
        }
        if (!meta.userId || !meta.isAdmin) {
          sendToClient(ws, { type: 'error', message: 'Apenas o Administrador pode assumir o lugar de um Bot.' });
          return;
        }
        const roomId = String(msg.roomId || meta.roomId || '');
        let room = roomsMap.get(roomId);
        if (!room) {
          sendToClient(ws, { type: 'error', message: 'Esta mesa já não existe ou foi encerrada.' });
          return;
        }

        const alreadyNormalHuman = room.players.some(
          (p) => p.userId === meta.userId && !p.isBot && !p.adminControlled
        );
        if (alreadyNormalHuman) {
          sendToClient(ws, { type: 'error', message: 'Já está a jogar nesta mesa como jogador titular.' });
          return;
        }

        if (meta.roomId && meta.roomId !== room.id) {
          await removeClientFromCurrentRoom(meta);
          room = roomsMap.get(roomId);
          if (!room) {
            sendToClient(ws, { type: 'error', message: 'Esta mesa já não existe.' });
            return;
          }
        }

        const alreadyHoldingOtherBot = room.players.find(
          (p) => p.adminControlled && p.userId === meta.userId
        );
        if (alreadyHoldingOtherBot) {
          const released = releaseAdminBotControl(room.id, meta.userId);
          if (released) room = released;
        }

        const requestedBotUserId = typeof msg.botUserId === 'string' ? msg.botUserId : '';
        let botSlot = requestedBotUserId
          ? room.players.find((p) => p.userId === requestedBotUserId && p.isBot)
          : room.players.find((p) => p.isBot && !p.resigned) || room.players.find((p) => p.isBot);

        // If the room has no bot yet but still has an open seat (e.g. player waiting or playing with open seat),
        // create a bot slot in the next available color so the Admin can immediately take that seat and play.
        let basePlayers = room.players;
        if (!botSlot && !requestedBotUserId && room.players.length < room.maxPlayers) {
          const allowedColors = getAvailableColors(room.maxPlayers);
          const usedColors = new Set(room.players.map((p) => p.color));
          const nextColor = allowedColors.find((c) => !usedColors.has(c));
          if (nextColor) {
            const botIndex = room.players.filter((p) => p.isBot).length;
            const spawnedBot = createBotSlot(nextColor, botIndex, room.botDifficulty === 'hard' ? 'hard' : 'medium');
            botSlot = spawnedBot;
            basePlayers = [...room.players, spawnedBot];
          }
        }

        if (!botSlot) {
          sendToClient(ws, { type: 'error', message: 'Não existe nenhum Bot ou vaga disponível nesta mesa para trocar de lugar.' });
          return;
        }

        adminReplacedBotMap.set(`${room.id}:${botSlot.color}`, {
          botUserId: botSlot.userId,
          name: botSlot.name,
          avatar: botSlot.avatar,
          botDifficulty: botSlot.botDifficulty || room.botDifficulty || 'medium'
        });

        const adminDisplayName = meta.userName || 'Administrador N';
        const adminAvatar = meta.userAvatar || 'futuristic:auto';

        const isBotsTurn = room.boardState.currentTurnColor === botSlot.color;
        if (isBotsTurn) {
          const existingBotTimer = botTurnTimeouts.get(room.id);
          if (existingBotTimer) {
            clearTimeout(existingBotTimer);
            botTurnTimeouts.delete(room.id);
          }
        }

        const updatedPlayers = basePlayers.map((p) => {
          if (p.color !== botSlot!.color) return p;
          return {
            ...p,
            userId: meta.userId,
            name: adminDisplayName,
            avatar: adminAvatar,
            isBot: false,
            botAutoPlay: false,
            isConnected: true,
            adminControlled: true,
            category: meta.userCategory || p.category
          };
        });

        const shouldAutoStart =
          room.status === 'WAITING' &&
          (updatedPlayers.length >= room.maxPlayers || (room.maxPlayers === 2 && updatedPlayers.length >= 2));

        let updatedRoom: Room = {
          ...room,
          players: updatedPlayers,
          status: shouldAutoStart ? 'PLAYING' : room.status,
          boardState: {
            ...room.boardState,
            currentTurnColor: shouldAutoStart ? updatedPlayers[0].color : room.boardState.currentTurnColor,
            isRolling: isBotsTurn && !room.boardState.hasRolled ? false : room.boardState.isRolling,
            turnTimer: isBotsTurn || shouldAutoStart ? TURN_SECONDS : room.boardState.turnTimer,
            lastAction: `🛡️ Administrador (${adminDisplayName}) assumiu o lugar do ${botSlot.name}!`
          },
          chat: [
            ...room.chat.slice(-80),
            {
              id: `sys_takeover_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              userId: 'system',
              userName: 'N – Admin',
              text: `Administrador assumiu o lugar de ${botSlot.name} (${botSlot.color.toUpperCase()}).`,
              timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
              isSystem: true
            }
          ]
        };

        if (shouldAutoStart && !updatedRoom.stakesDebited) {
          const debited = await debitHumanPlayersOnMatchStart(updatedRoom);
          if (!debited.ok) {
            adminReplacedBotMap.delete(`${room.id}:${botSlot.color}`);
            sendToClient(ws, { type: 'error', message: debited.error });
            return;
          }
          updatedRoom = debited.room;
        }

        meta.roomId = updatedRoom.id;
        roomsMap.set(updatedRoom.id, updatedRoom);
        sendToClient(ws, { type: 'room:joined', room: updatedRoom });
        if (shouldAutoStart && updatedRoom.stakesDebited && !room.stakesDebited) {
          broadcastMatchConfirmed(updatedRoom);
        }
        broadcastRoomState(updatedRoom.id);
        broadcastRoomsList();
        broadcastAdminOnlineUsers();
        return;
      }

      if (type === 'room:admin_release_to_bot') {
        if (!meta.isAdmin && typeof msg.adminToken === 'string') {
          const fallbackAdmin = verifySessionToken(msg.adminToken);
          if (fallbackAdmin?.isAdmin) {
            meta.isAdmin = true;
            if (!meta.userId) {
              meta.userId = fallbackAdmin.userId || 'admin_n';
              meta.userName = 'Administrador N';
            }
          }
        }
        if (!meta.userId || !meta.isAdmin) {
          sendToClient(ws, { type: 'error', message: 'Acesso restrito ao Administrador.' });
          return;
        }
        const roomId = String(msg.roomId || meta.roomId || '');
        if (!roomId) return;
        const released = releaseAdminBotControl(roomId, meta.userId);
        if (!released) return;
        meta.roomId = roomId;
        broadcastRoomState(roomId);
        broadcastRoomsList();
        scheduleBotTurnIfNeeded(roomId);
        return;
      }

      if (type === 'room:join') {
        if (!meta.userId) {
          sendToClient(ws, { type: 'error', message: 'Inicie sessão para entrar numa mesa.' });
          return;
        }
        const roomId = String(msg.roomId || '');
        const room = roomsMap.get(roomId);
        if (!room) {
          sendToClient(ws, { type: 'error', message: 'Esta mesa já não existe ou foi encerrada.' });
          return;
        }
        if (meta.roomId && meta.roomId !== roomId) {
          await removeClientFromCurrentRoom(meta);
        }
        const preferredColor = isValidColor(msg.preferredColor) ? msg.preferredColor : undefined;
        const res = await joinClientToRoom(meta, room, preferredColor);
        if (!res.ok || !res.room) {
          sendToClient(ws, { type: 'error', message: res.error || 'Não foi possível entrar na mesa.' });
          return;
        }
        sendToClient(ws, { type: 'room:joined', room: res.room });
        broadcastRoomState(res.room.id);
        broadcastRoomsList();
        return;
      }

      if (type === 'room:join_by_code') {
        if (!meta.userId) {
          sendToClient(ws, { type: 'error', message: 'Inicie sessão para entrar na sala.' });
          return;
        }
        const rawCode = String(msg.code || '').trim().toUpperCase();
        const found = Array.from(roomsMap.values()).find((r) => r.code.toUpperCase() === rawCode);
        if (!found) {
          sendToClient(ws, {
            type: 'error',
            message: `Nenhuma sala encontrada com o código "${rawCode}". Verifique o código enviado pelo seu amigo.`
          });
          return;
        }
        if (meta.roomId && meta.roomId !== found.id) {
          await removeClientFromCurrentRoom(meta);
        }
        const preferredColor = isValidColor(msg.preferredColor) ? msg.preferredColor : undefined;
        const res = await joinClientToRoom(meta, found, preferredColor);
        if (!res.ok || !res.room) {
          sendToClient(ws, { type: 'error', message: res.error || 'Não foi possível entrar na sala.' });
          return;
        }
        sendToClient(ws, { type: 'room:joined', room: res.room });
        broadcastRoomState(res.room.id);
        broadcastRoomsList();
        return;
      }

      if (type === 'room:leave') {
        await removeClientFromCurrentRoom(meta);
        return;
      }

      if (type === 'room:start') {
        const roomId = String(msg.roomId || meta.roomId || '');
        const room = roomsMap.get(roomId);
        if (!room) return;
        if (room.hostId !== meta.userId) {
          sendToClient(ws, { type: 'error', message: 'Apenas o criador da sala pode iniciar a partida.' });
          return;
        }
        if (room.players.length < 2) {
          sendToClient(ws, { type: 'error', message: 'Precisa de pelo menos 2 jogadores reais na sala para iniciar.' });
          return;
        }
        const pot = room.betAmount * room.players.length;
        const wPct = room.winnerPercent ?? platformConfig.winnerPercent;
        const prizePool = Math.round(pot * (wPct / 100));
        const platformCommission = Math.max(0, pot - prizePool);
        let updated: Room = {
          ...room,
          prizePool,
          platformCommission,
          status: 'PLAYING',
          boardState: {
            ...room.boardState,
            currentTurnColor: room.players[0].color,
            hasRolled: false,
            isRolling: false,
            eligiblePieces: [],
            winner: null,
            turnTimer: TURN_SECONDS,
            lastAction: `Partida iniciada pelo anfitrião! É a vez de ${room.players[0].name}. Role o dado!`
          }
        };
        if (!updated.stakesDebited) {
          const debited = await debitHumanPlayersOnMatchStart(updated);
          if (!debited.ok) {
            sendToClient(ws, { type: 'error', message: debited.error });
            return;
          }
          updated = debited.room;
        }
        roomsMap.set(room.id, updated);
        if (updated.stakesDebited && !room.stakesDebited) {
          broadcastMatchConfirmed(updated);
        }
        broadcastRoomState(room.id);
        broadcastRoomsList();
        scheduleBotTurnIfNeeded(room.id);
        return;
      }

      if (type === 'room:pause') {
        const roomId = String(msg.roomId || meta.roomId || '');
        const room = roomsMap.get(roomId);
        if (!room || room.status !== 'PLAYING' || room.boardState.winner) return;

        const requester = room.players.find((p) => p.userId === meta.userId && !p.isBot && !p.resigned);
        if (!requester && !meta.isAdmin) return;

        if (room.pauseState?.isPaused) {
          sendToClient(ws, { type: 'error', message: 'A partida já está em pausa.' });
          return;
        }

        const isBotGame = isRoomBotMatch(room);
        const existingCounts = { ...(room.pauseState?.pauseCounts || {}) };
        const userCount = existingCounts[meta.userId] || 0;

        if (isBotGame && !meta.isAdmin && userCount >= MAX_BOT_PAUSES_PER_PLAYER) {
          sendToClient(ws, {
            type: 'error',
            message: `Limite de ${MAX_BOT_PAUSES_PER_PLAYER} pausas por partida atingido contra o bot.`
          });
          return;
        }

        const nowMs = Date.now();
        existingCounts[meta.userId] = userCount + 1;
        clearRoomTimers(roomId);

        const nextPauseState: RoomPauseState = {
          isPaused: true,
          pausedByUserId: meta.userId,
          pausedByName: meta.userName,
          pausedAtMs: nowMs,
          expiresAtMs: isBotGame ? nowMs + MAX_BOT_PAUSE_MS : undefined,
          pauseCounts: existingCounts
        };

        const pauseMsg: ChatMessage = {
          id: `sys_pause_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
          userId: 'system',
          userName: 'N – Sistema',
          text: isBotGame
            ? `⏸️ ${meta.userName} pausou a partida (${existingCounts[meta.userId]}/${MAX_BOT_PAUSES_PER_PLAYER}). Retoma automaticamente em até 5 minutos.`
            : `⏸️ ${meta.userName} pausou a partida para todos os jogadores.`,
          timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
          isSystem: true
        };

        const pausedRoom: Room = {
          ...room,
          pauseState: nextPauseState,
          boardState: {
            ...room.boardState,
            isRolling: false,
            lastAction: `⏸️ Jogo em pausa por ${meta.userName}.`
          },
          chat: [...room.chat.slice(-80), pauseMsg]
        };

        roomsMap.set(roomId, pausedRoom);
        broadcastRoomState(roomId);
        return;
      }

      if (type === 'room:resume') {
        const roomId = String(msg.roomId || meta.roomId || '');
        const room = roomsMap.get(roomId);
        if (!room || room.status !== 'PLAYING' || room.boardState.winner) return;
        if (!room.players.some((p) => p.userId === meta.userId && !p.isBot) && !meta.isAdmin) return;
        if (!room.pauseState?.isPaused) return;

        const nowMs = Date.now();
        const resumeMsg: ChatMessage = {
          id: `sys_resume_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
          userId: 'system',
          userName: 'N – Sistema',
          text: `▶️ ${meta.userName} retomou a partida!`,
          timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
          isSystem: true
        };

        const resumedRoom: Room = {
          ...room,
          pauseState: {
            ...room.pauseState,
            isPaused: false,
            pausedByUserId: undefined,
            pausedByName: undefined,
            pausedAtMs: undefined,
            expiresAtMs: undefined
          },
          boardState: {
            ...room.boardState,
            lastAction: `▶️ Partida retomada por ${meta.userName}!`
          },
          chat: [...room.chat.slice(-80), resumeMsg]
        };

        roomsMap.set(roomId, resumedRoom);
        broadcastRoomState(roomId);
        scheduleBotTurnIfNeeded(roomId);
        return;
      }

      if (type === 'game:roll') {
        const roomId = String(msg.roomId || meta.roomId || '');
        const instant = Boolean(msg.instant);
        const room = roomsMap.get(roomId);
        if (!room || room.status !== 'PLAYING' || room.boardState.winner || room.boardState.surrenderOffer) return;
        if (room.pauseState?.isPaused) {
          sendToClient(ws, { type: 'error', message: 'Jogo em pausa. Clique em Continuar para rolar o dado.' });
          return;
        }

        const currentPlayer = room.players.find((p) => p.color === room.boardState.currentTurnColor);
        if (!currentPlayer || currentPlayer.userId !== meta.userId || currentPlayer.resigned || currentPlayer.botAutoPlay) return;
        if (room.boardState.hasRolled || room.boardState.isRolling) return;

        const existingTimer = rollingTimeouts.get(roomId);
        if (existingTimer) clearTimeout(existingTimer);

        const resolveDiceRoll = () => {
          rollingTimeouts.delete(roomId);
          const latestRoom = roomsMap.get(roomId);
          if (!latestRoom || latestRoom.status !== 'PLAYING' || latestRoom.pauseState?.isPaused) return;
          const activePlayer = latestRoom.players.find((p) => p.color === latestRoom.boardState.currentTurnColor);
          if (!activePlayer) return;

          const diceVal = Math.floor(Math.random() * 6) + 1;
          const eligible = activePlayer.pieces.filter((p) => canPieceMove(p, diceVal)).map((p) => p.id);

          let nextRoom: Room;
          if (eligible.length === 0) {
            nextRoom = passTurnToNextPlayer(
              {
                ...latestRoom,
                boardState: { ...latestRoom.boardState, diceValue: diceVal }
              },
              `${activePlayer.name} tirou ${diceVal}, mas nenhuma peça pode se mover.`
            );
          } else {
            nextRoom = {
              ...latestRoom,
              boardState: {
                ...latestRoom.boardState,
                diceValue: diceVal,
                isRolling: false,
                hasRolled: true,
                eligiblePieces: eligible,
                lastAction: `${activePlayer.name} tirou um ${diceVal}! Selecione uma peça destacada.`
              }
            };
          }

          roomsMap.set(roomId, nextRoom);
          broadcastRoomState(roomId);
          scheduleBotTurnIfNeeded(roomId);
        };

        if (instant) {
          resolveDiceRoll();
          return;
        }

        const rollingRoom: Room = {
          ...room,
          boardState: {
            ...room.boardState,
            isRolling: true
          }
        };
        roomsMap.set(roomId, rollingRoom);
        broadcastRoomState(roomId);

        const t = setTimeout(resolveDiceRoll, 25);
        rollingTimeouts.set(roomId, t);
        return;
      }

      if (type === 'game:move') {
        const roomId = String(msg.roomId || meta.roomId || '');
        const pieceIndex = Number(msg.pieceIndex);
        const room = roomsMap.get(roomId);
        if (!room || room.status !== 'PLAYING' || room.boardState.winner || room.boardState.surrenderOffer) return;
        if (room.pauseState?.isPaused) {
          sendToClient(ws, { type: 'error', message: 'Jogo em pausa. Clique em Continuar para jogar.' });
          return;
        }

        const currentPlayer = room.players.find((p) => p.color === room.boardState.currentTurnColor);
        if (!currentPlayer || currentPlayer.userId !== meta.userId || currentPlayer.resigned || currentPlayer.botAutoPlay) return;
        if (!room.boardState.hasRolled) return;
        if (!room.boardState.eligiblePieces.includes(pieceIndex)) return;

        const nextRoom = executeMoveOnRoom(room, currentPlayer.color, pieceIndex);
        roomsMap.set(roomId, nextRoom);
        broadcastRoomState(roomId);
        if (nextRoom.status === 'FINISHED') {
          await settleFinishedRoomIfNeeded(nextRoom);
          broadcastRoomsList();
        } else {
          scheduleBotTurnIfNeeded(roomId);
        }
        return;
      }

      if (type === 'game:surrender_decision') {
        const roomId = String(msg.roomId || meta.roomId || '');
        const decision = msg.decision === 'accept_defeat' ? 'accept_defeat' : 'continue';
        const room = roomsMap.get(roomId);
        if (!room || room.status !== 'PLAYING' || room.boardState.winner) return;

        const offer = room.boardState.surrenderOffer;
        if (!offer) return;

        const responder = room.players.find((p) => p.userId === meta.userId);
        if (!responder || !offer.targetColors.includes(responder.color)) return;

        const remainingTargets = offer.targetColors.filter((c) => c !== responder.color);

        if (decision === 'accept_defeat') {
          const updatedPlayers = room.players.map((p) =>
            p.color === responder.color ? { ...p, resigned: true } : p
          );
          const remainingActive = updatedPlayers.filter((p) => !p.resigned);

          // If only 1 player remains (all 2-player duels, or last opponent resigned), leader wins immediately
          if (remainingActive.length <= 1) {
            clearRoomTimers(roomId);
            const finishedRoom: Room = {
              ...room,
              status: 'FINISHED',
              players: updatedPlayers,
              boardState: {
                ...room.boardState,
                winner: offer.leaderColor,
                hasRolled: false,
                isRolling: false,
                eligiblePieces: [],
                surrenderOffer: null,
                lastAction: `🏳️ ${responder.name} aceitou a derrota! 🏆 ${offer.leaderName} venceu a partida!`
              }
            };
            roomsMap.set(roomId, finishedRoom);
            await settleFinishedRoomIfNeeded(finishedRoom);
            broadcastRoomState(roomId);
            broadcastRoomsList();
            return;
          }

          // Multi-player (3P/4P) where another opponent still wants to play
          let multiRoom: Room = {
            ...room,
            players: updatedPlayers,
            boardState: {
              ...room.boardState,
              surrenderOffer:
                remainingTargets.length > 0
                  ? { ...offer, targetColors: remainingTargets }
                  : null,
              turnTimer: TURN_SECONDS,
              lastAction: `🏳️ ${responder.name} aceitou a derrota! A partida continua para os restantes jogadores.`
            }
          };
          if (multiRoom.boardState.currentTurnColor === responder.color) {
            multiRoom = passTurnToNextPlayer(multiRoom, `${responder.name} aceitou a derrota.`);
          }
          roomsMap.set(roomId, multiRoom);
          broadcastRoomState(roomId);
          scheduleBotTurnIfNeeded(roomId);
          return;
        }

        // Player chose to CONTINUE the game until 3 pieces reach the goal
        const nextOffer =
          remainingTargets.length > 0
            ? {
                ...offer,
                targetColors: remainingTargets,
                respondedColors: [...offer.respondedColors, responder.color]
              }
            : null;

        const continuedRoom: Room = {
          ...room,
          boardState: {
            ...room.boardState,
            surrenderOffer: nextOffer,
            turnTimer: TURN_SECONDS,
            lastAction: nextOffer
              ? `💪 ${responder.name} escolheu continuar! Aguardando resposta de outro adversário...`
              : `💪 ${responder.name} decidiu continuar o jogo! A disputa segue até às 3 peças na meta!`
          }
        };
        roomsMap.set(roomId, continuedRoom);
        broadcastRoomState(roomId);
        if (!nextOffer) {
          scheduleBotTurnIfNeeded(roomId);
        }
        return;
      }

      if (type === 'game:restart') {
        const roomId = String(msg.roomId || meta.roomId || '');
        const room = roomsMap.get(roomId);
        if (!room) return;
        if (!room.players.some((p) => p.userId === meta.userId) && !meta.isAdmin) return;

        const minBet = room.currency === 'USDT' ? LUDO_MIN_BET_USDT : LUDO_MIN_BET_KZ;
        if (room.betAmount < minBet) {
          sendToClient(ws, {
            type: 'error',
            message:
              room.currency === 'USDT'
                ? `Valor mínimo de aposta: ${LUDO_MIN_BET_USDT} USDT`
                : `Valor mínimo de aposta: ${LUDO_MIN_BET_KZ} Kz`
          });
          return;
        }

        const isActiveMatch = room.status === 'PLAYING' && !room.boardState.winner;
        if (isActiveMatch && !msg.confirmForfeit) {
          const stakeText =
            room.currency === 'USDT'
              ? `${room.betAmount} USDT`
              : `${room.betAmount.toLocaleString('pt-AO')} Kz`;
          sendToClient(ws, {
            type: 'error',
            message: `Se recomeçar, perde a aposta de ${stakeText}. Confirme para continuar.`
          });
          return;
        }

        clearRoomTimers(roomId);

        if (isActiveMatch) {
          const forfeiterId =
            room.players.find((p) => p.userId === meta.userId && !p.isBot)?.userId ||
            room.players.find((p) => !p.isBot && !p.adminControlled)?.userId ||
            meta.userId;
          const forfeitRes = await db.recordLudoForfeit({
            room,
            forfeiterUserId: forfeiterId,
            reason: 'forfeit_restart',
            matchKey: `${room.id}:${getRoomEpoch(room.id)}:forfeit_restart`
          });
          for (const u of forfeitRes.affectedUsers) {
            await pushUserSync(u.id);
          }
          if (forfeitRes.matchEntry) {
            broadcastAdminRefresh();
          }
        }

        bumpRoomEpoch(roomId);

        const resetPlayers = room.players.map((p) => ({
          ...p,
          pieces: createInitialPieces(p.color),
          rank: undefined,
          resigned: false
        }));

        const canPlay = resetPlayers.length >= 2;
        let restartedRoom: Room = {
          ...room,
          pauseState: null,
          stakesDebited: false,
          status: canPlay ? 'PLAYING' : 'WAITING',
          players: resetPlayers,
          boardState: {
            currentTurnColor: resetPlayers[0]?.color || 'red',
            diceValue: 1,
            isRolling: false,
            hasRolled: false,
            eligiblePieces: [],
            winner: null,
            turnTimer: TURN_SECONDS,
            consecutiveSixes: 0,
            lastAction: canPlay
              ? `Nova partida iniciada! É a vez de ${resetPlayers[0].name}. Role o dado!`
              : 'Aguardando outro jogador para começar a partida...',
            captureEvent: null,
            surrenderOffer: null,
            askedTwoGoalColors: []
          }
        };

        // Always debit fresh stakes server-side before starting a new match (FINISHED or forfeited PLAYING)
        if (canPlay && (room.status === 'FINISHED' || isActiveMatch || !room.stakesDebited)) {
          const debited = await debitHumanPlayersOnMatchStart(restartedRoom);
          if (!debited.ok) {
            restartedRoom = {
              ...restartedRoom,
              status: 'WAITING',
              stakesDebited: false,
              boardState: {
                ...restartedRoom.boardState,
                lastAction: `Partida anterior encerrada. ${debited.error}`
              }
            };
            roomsMap.set(roomId, restartedRoom);
            broadcastRoomState(roomId);
            broadcastRoomsList();
            sendToClient(ws, {
              type: 'error',
              message: debited.error
            });
            return;
          }
          restartedRoom = debited.room;
        }

        roomsMap.set(roomId, restartedRoom);
        if (canPlay && restartedRoom.stakesDebited) {
          broadcastMatchConfirmed(restartedRoom);
        }
        broadcastRoomState(roomId);
        broadcastRoomsList();
        scheduleBotTurnIfNeeded(roomId);
        return;
      }

      if (type === 'game:chat') {
        const roomId = String(msg.roomId || meta.roomId || '');
        const text = String(msg.text || '').trim();
        const room = roomsMap.get(roomId);
        if (!room || !text) return;

        const senderPlayer = room.players.find((p) => p.userId === meta.userId);
        const chatMsg: ChatMessage = {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: meta.userId,
          userName: meta.userName,
          userColor: senderPlayer?.color,
          text: text.slice(0, 300),
          timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })
        };

        const updated: Room = {
          ...room,
          chat: [...room.chat.slice(-80), chatMsg]
        };
        roomsMap.set(roomId, updated);
        broadcastRoomState(roomId);
      }
    });

    ws.on('close', () => {
      const closingMeta = clientsMap.get(ws);
      clientsMap.delete(ws);

      if (closingMeta && closingMeta.roomId) {
        const room = roomsMap.get(closingMeta.roomId);
        if (room) {
          // Check if user still has another open socket
          const hasOtherSocket = Array.from(clientsMap.values()).some((m) => m.userId === closingMeta.userId);
          if (!hasOtherSocket) {
            const pIdx = room.players.findIndex((p) => p.userId === closingMeta.userId);
            if (pIdx !== -1) {
              if (room.players[pIdx].adminControlled) {
                releaseAdminBotControl(room.id, closingMeta.userId);
                broadcastRoomState(room.id);
                scheduleBotTurnIfNeeded(room.id);
              } else {
                room.players[pIdx] = { ...room.players[pIdx], isConnected: false };
                roomsMap.set(room.id, room);
                broadcastRoomState(room.id);
              }
            }
          }
        }
      }
      broadcastRoomsList();
    });
  });

  // Authoritative 1-second Turn Timer + 5-min Bot Pause auto-resume across all active PLAYING rooms
  setInterval(() => {
    const nowMs = Date.now();
    for (const [roomId, room] of roomsMap.entries()) {
      if (room.status !== 'PLAYING' || room.boardState.winner || room.boardState.surrenderOffer || room.players.length < 2) continue;

      if (room.pauseState?.isPaused) {
        if (room.pauseState.expiresAtMs && nowMs >= room.pauseState.expiresAtMs) {
          const autoMsg: ChatMessage = {
            id: `sys_autoresume_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
            userId: 'system',
            userName: 'N – Sistema',
            text: '⏱️ Tempo limite da pausa (5 min) expirado. A partida foi retomada automaticamente!',
            timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
            isSystem: true
          };
          const resumedRoom: Room = {
            ...room,
            pauseState: {
              ...room.pauseState,
              isPaused: false,
              pausedByUserId: undefined,
              pausedByName: undefined,
              pausedAtMs: undefined,
              expiresAtMs: undefined
            },
            boardState: {
              ...room.boardState,
              lastAction: '▶️ Pausa expirada (5 min). Partida retomada automaticamente!'
            },
            chat: [...room.chat.slice(-80), autoMsg]
          };
          roomsMap.set(roomId, resumedRoom);
          broadcastRoomState(roomId);
          scheduleBotTurnIfNeeded(roomId);
        }
        continue;
      }

      const currentTimer = room.boardState.turnTimer;
      if (currentTimer <= 1) {
        const nextRoom = passTurnToNextPlayer(room, 'Tempo esgotado! A vez passou.');
        roomsMap.set(roomId, nextRoom);
        broadcastRoomState(roomId);
        scheduleBotTurnIfNeeded(roomId);
      } else {
        const nextTimer = currentTimer - 1;
        room.boardState.turnTimer = nextTimer;
        broadcastRoomTick(roomId, nextTimer);
      }
    }
  }, 1000);

  const distPath = path.join(__dirname, 'dist');
  const publicPath = path.join(__dirname, 'public');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distPath));

  const pwaAssetBase = isProduction && fs.existsSync(distPath) ? distPath : publicPath;

  app.get('/manifest.webmanifest', (_req, res, next) => {
    const manifestFile = path.join(pwaAssetBase, 'manifest.webmanifest');
    if (!fs.existsSync(manifestFile)) return next();
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(manifestFile);
  });

  app.get('/sw.js', (_req, res, next) => {
    const swFile = path.join(pwaAssetBase, 'sw.js');
    if (!fs.existsSync(swFile)) return next();
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(swFile);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        }
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[N – NÃO TE IRRITES] Multiplayer Server active on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
