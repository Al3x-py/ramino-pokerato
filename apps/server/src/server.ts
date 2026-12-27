import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  BotProfile,
  ChatMessage,
  ClientToServerMessage,
  RoomPlayerSummary,
  RulesConfig,
  SerializedGameAction,
  ServerToClientMessage
} from '@ramino/shared';
import { Accounts, ApiError, canonical, nameOf, production } from './database.js';
import { routes } from './api.js';
import { PushQueue } from './push.js';
import {
  applyAction,
  fallbackDiscard,
  createGame,
  createRngState,
  DEFAULT_RULES,
  CANONICAL_8_CONTRACTS,
  getPlayerView,
  normalizeRules,
  suggestBestMove,
  type GameState,
  type PlayerGameView
} from '@ramino/engine';
import {
  BOT_ROSTER,
  chooseBotAction,
  getBotBanterLine,
  selectOpponents,
  type BotContext
} from '@ramino/bots';

interface Seat {
  userId?: string;
  tableId?: string;
  hidden?: boolean;
  lastInvite?: number;
  id: string;
  name: string;
  secret: string;
  isBot: boolean;
  isHost: boolean;
  elo: number;
  connected: boolean;
  ready: boolean;
  botProfile?: BotProfile;
  botCtx?: BotContext;
  ws?: WebSocket;
}

interface Room {
  notifiedSeat?: string;
  code: string;
  isPrivate: boolean;
  ranked: boolean;
  maxPlayers: number;
  rules: RulesConfig;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  seats: Seat[];
  game: GameState | null;
  chat: ChatMessage[];
  buyTimer: ReturnType<typeof setTimeout> | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  turnTimer: ReturnType<typeof setTimeout> | null;
  turnDeadline: number | null;
  botTurnKey?: string;
  buyDeadline: number | null;
  createdAt: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    const bytes = randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[bytes[i]! % CODE_CHARS.length];
    }
    if (!existing.has(code)) return code;
  }
  return `R${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

function onlineRules(raw?:Partial<RulesConfig>) {
  const contracts = raw?.handContracts;
  if (contracts && (!Array.isArray(contracts) || ![1,4,8].includes(contracts.length)
    || !contracts.every(c=>CANONICAL_8_CONTRACTS.includes(c)))) throw new ApiError(400,'INVALID_RULES');
  const timeout = Number(raw?.turnTimeoutSec);
  return normalizeRules({
    ...DEFAULT_RULES,handContracts:contracts ?? DEFAULT_RULES.handContracts,
    isSingleMatch:contracts?.length===1,turnTimeoutSec:Number.isFinite(timeout)?Math.min(120,Math.max(15,timeout)):45,
    buyWindowMs:Number(raw?.buyWindowMs)||DEFAULT_RULES.buyWindowMs,
    buyPenaltyCards:raw?.buyPenaltyCards===2?2:1, maxBuysPerHand:Number.isInteger(raw?.maxBuysPerHand)
      ?raw!.maxBuysPerHand:DEFAULT_RULES.maxBuysPerHand,
    buyEnabled:raw?.buyEnabled!==false
  });
}

function send(ws: WebSocket | undefined, msg: ServerToClientMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function safeJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += String(chunk);
      if (raw.length > 64_000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function setCors(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

async function handleOptionalGeminiTutor(
  view: PlayerGameView,
  fallback: ReturnType<typeof suggestBestMove>
): Promise<{ titleIt: string; reasonIt: string; source: 'gemini' | 'engine' }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || process.env.ENABLE_GEMINI_AI !== 'true') {
    return { titleIt: fallback.titleIt, reasonIt: fallback.reasonIt, source: 'engine' };
  }
  try {
    const prompt = `Sei un coach italiano di Ramino Pokerato. Mano ${view.handNumber}/${view.totalHands}, apertura richiesta ${view.contract}. Carta nel pozzo: ${view.discardTop ? JSON.stringify(view.discardTop) : 'nessuna'}. Suggerimento base: ${fallback.titleIt} (${fallback.reasonIt}). Rispondi in JSON con {"titleIt":"...","reasonIt":"..."} massimo 25 parole.`;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 120 }
        }),
        signal: AbortSignal.timeout(4000)
      }
    );
    if (!res.ok) return { titleIt: fallback.titleIt, reasonIt: fallback.reasonIt, source: 'engine' };
    const data = (await res.json()) as any;
    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof txt === 'string') {
      const parsed = JSON.parse(txt) as { titleIt?: string; reasonIt?: string };
      if (parsed.titleIt && parsed.reasonIt) {
        return { titleIt: parsed.titleIt, reasonIt: parsed.reasonIt, source: 'gemini' };
      }
    }
  } catch {
    // Graceful deterministic fallback
  }
  return { titleIt: fallback.titleIt, reasonIt: fallback.reasonIt, source: 'engine' };
}

export interface RaminoServerInstance {
  server: Server;
  wss: WebSocketServer;
  getRoomCount: () => number;
  shutdown: () => void;
}

export function createRaminoServer(serveWeb?: (req: IncomingMessage, res: ServerResponse) => void, accounts = new Accounts()): RaminoServerInstance {
  const rooms = new Map<string, Room>();
  const socketToRoom = new WeakMap<WebSocket, { room: Room; seatId: string }>();

  const pushes = new PushQueue(accounts);
  if (accounts.enabled) pushes.start();
  else console.warn('Account API disabled. Configure Turso and SESSION_SECRET.');
  const api = routes(accounts,safeJsonBody,id => {
    for (const room of rooms.values()) for (const seat of room.seats) {
      if (seat.userId!==id) continue;
      seat.ws?.close(1000);
      seat.name = 'Ospite';
      seat.userId = undefined;
      seat.secret = randomUUID();
      const p = room.game?.players.find(p=>p.id===seat.id);
      if (p) p.name = seat.name;
      room.chat = room.chat.filter(m=>m.senderId!==seat.id);
    }
  });

  const clearRoomTimers = (room: Room) => {
    if (room.buyTimer) { clearTimeout(room.buyTimer); room.buyTimer = null; }
    if (room.botTimer) { clearTimeout(room.botTimer); room.botTimer = null; }
    if (room.turnTimer) { clearTimeout(room.turnTimer); room.turnTimer = null; }
  };

  // Lazy cleanup without background setInterval (Netlify Server scale-to-zero compliant)
  const pruneStaleRooms = () => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [code, room] of rooms) {
      const hasHumanConnected = room.seats.some((s) => !s.isBot && s.connected);
      if (!hasHumanConnected && room.status!=='PLAYING' && room.createdAt < cutoff) {
        clearRoomTimers(room);
        rooms.delete(code);
      }
    }
  };

  const broadcastRoomState = (room: Room) => {
    const players: RoomPlayerSummary[] = room.seats.map((s) => ({
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      isHost: s.isHost,
      connected: s.connected,
      ready: s.ready,
      elo: s.elo,
      botProfileId: s.botProfile?.id
    }));
    for (const s of room.seats) {
      if (s.ws) {
        send(s.ws, {
          type: 'ROOM_STATE',
          roomCode: room.code,
          isPrivate: room.isPrivate,
          status: room.status,
          players,
          rules: room.rules,
          ranked: room.ranked,
          yourId: s.id,
          secret: s.secret,
          maxPlayers: room.maxPlayers
        });
      }
    }
  };

  const broadcastGameView = (room: Room) => {
    if (!room.game) return;
    const now = Date.now();
    for (const s of room.seats) {
      if (s.ws) {
        send(s.ws, {
          type: 'GAME_VIEW',
          view: { ...getPlayerView(room.game, s.id), seed: '' },
          serverTime: now,
          turnDeadline: room.turnDeadline,
          buyDeadline: room.buyDeadline
        });
      }
    }
  };

  const broadcastChat = (room: Room, message: ChatMessage) => {
    room.chat.push(message);
    if (room.chat.length > 40) room.chat = room.chat.slice(-40);
    for (const s of room.seats) {
      if (s.ws) send(s.ws, { type: 'CHAT_EVENT', message });
    }
  };

  const scheduleNext = (room: Room) => {
    clearRoomTimers(room);
    if (!room.game || room.status !== 'PLAYING') return;
    const game = room.game;
    const active = game.players[game.currentTurnIndex];
    const recipient = room.seats.find(s=>s.id===active?.id);
    const turn = game.phase==='DRAW' || game.phase==='PLAY' ? recipient?.id : undefined;
    if (room.notifiedSeat !== turn) {
      const previous = room.seats.find(s=>s.id===room.notifiedSeat);
      if (previous?.userId) accounts.db.prepare("DELETE FROM push_jobs WHERE kind='turn' AND url=? AND subscriptionId IN (SELECT id FROM push_subscriptions WHERE userId=?)").run('/?room='+room.code,previous.userId);
      room.notifiedSeat = turn;
      if (turn && recipient?.userId && (recipient.hidden || !recipient.connected)) {
        accounts.enqueue(recipient.userId,'turn',Date.now(),'/?room='+room.code);
      }
    }
    if (game.phase !== 'DRAW' && game.phase !== 'PLAY') room.botTurnKey = undefined;

    if (game.phase === 'MATCH_END') {
      accounts.settle(game,room.seats);
      room.status = 'FINISHED';
      room.turnDeadline = null;
      room.buyDeadline = null;
      broadcastRoomState(room);
      broadcastGameView(room);
      return;
    }

    if (game.phase === 'HAND_END') {
      room.turnDeadline = null;
      room.buyDeadline = null;
      room.botTimer = setTimeout(() => {
        if (!room.game || room.game.phase !== 'HAND_END') return;
        const r = applyAction(room.game, { type: 'START_NEXT_HAND' });
        if (r.ok) {
          room.game = r.state;
          scheduleNext(room);
          broadcastGameView(room);
        }
      }, 4500);
      return;
    }

    if (game.phase === 'BUY_WINDOW' && game.buyWindow) {
      const bw = game.buyWindow;
      room.buyDeadline = Date.now() + game.rules.buyWindowMs;
      room.turnDeadline = null;

      // Schedule bots to respond within 400-850ms
      const pendingBotBuyer = bw.eligibleBuyers.find((id) => {
        const s = room.seats.find((x) => x.id === id);
        return s?.isBot && !bw.buyRequests.includes(id) && !bw.passedBuyers.includes(id);
      });
      const turnSeat = room.seats.find((x) => x.id === bw.nextTurnPlayerId);

      if (pendingBotBuyer) {
        room.botTimer = setTimeout(() => {
          if (!room.game || room.game.phase !== 'BUY_WINDOW') return;
          const seat = room.seats.find((x) => x.id === pendingBotBuyer);
          if (!seat?.botCtx) return;
          const dec = chooseBotAction(getPlayerView(room.game, seat.id), seat.botCtx);
          seat.botCtx.rng = dec.rng;
          const res = applyAction(room.game, dec.action);
          if (res.ok) {
            room.game = res.state;
            if (dec.action.type === 'REQUEST_BUY' && seat.botProfile) {
              broadcastChat(room, {
                id: randomUUID(),
                senderId: seat.id,
                senderName: seat.name,
                text: getBotBanterLine(seat.botProfile, 'BUY', Date.now()),
                isEmote: false,
                timestamp: Date.now()
              });
            }
          }
          scheduleNext(room);
          broadcastGameView(room);
        }, 1500);
      } else if (turnSeat?.isBot && !bw.turnPlayerPassedPriority) {
        // Wait briefly if a human buyer hasn't answered yet
        const humanPending = bw.eligibleBuyers.some((id) => {
          const s = room.seats.find((x) => x.id === id);
          return s && !s.isBot && s.connected && !bw.buyRequests.includes(id) && !bw.passedBuyers.includes(id);
        });
        if (!humanPending) {
          room.botTimer = setTimeout(() => {
            if (!room.game || room.game.phase !== 'BUY_WINDOW' || !turnSeat.botCtx) return;
            const dec = chooseBotAction(getPlayerView(room.game, turnSeat.id), turnSeat.botCtx, { deepThink: true });
            turnSeat.botCtx.rng = dec.rng;
            const res = applyAction(room.game, dec.action);
            if (res.ok) room.game = res.state;
            scheduleNext(room);
            broadcastGameView(room);
          }, 1400);
        }
      }

      room.buyTimer = setTimeout(() => {
        if (!room.game || room.game.phase !== 'BUY_WINDOW') return;
        const res = applyAction(room.game, { type: 'RESOLVE_BUY_WINDOW' });
        if (res.ok) room.game = res.state;
        room.buyDeadline = null;
        scheduleNext(room);
        broadcastGameView(room);
      }, game.rules.buyWindowMs + 150);
      return;
    }

    // DRAW or PLAY phase
    room.buyDeadline = null;
    const current = game.players[game.currentTurnIndex]!;
    const seat = room.seats.find((x) => x.id === current.id);
    if (!seat) return;

    if (seat.isBot || !seat.connected) {
      const turnKey = `${game.handNumber}:${seat.id}`;
      if (room.botTurnKey !== turnKey || !room.turnDeadline) {
        room.botTurnKey = turnKey;
        room.turnDeadline = Date.now() + 6000;
      }
      const ctx: BotContext = seat.botCtx ?? {
        profile: seat.botProfile ?? BOT_ROSTER[0]!,
        rng: createRngState(`fallback-${Date.now()}`),
        tilt: 0
      };
      const dec = chooseBotAction(getPlayerView(game, seat.id), ctx, { deepThink: true });
      const remaining = Math.max(0, room.turnDeadline - Date.now());
      const delay = dec.action.type === 'DISCARD' ? remaining :
        Math.round(remaining * (game.phase === 'DRAW' ? 0.35 : 0.45));
      room.botTimer = setTimeout(() => {
        if (!room.game || room.game.phase === 'HAND_END' || room.game.phase === 'MATCH_END') return;
        const activeId = room.game.players[room.game.currentTurnIndex]!.id;
        if (activeId !== seat.id) return;
        ctx.rng = dec.rng;
        const res = applyAction(room.game, dec.action);
        if (res.ok) {
          room.game = res.state;
        } else if (room.game.phase === 'DRAW') {
          room.game = applyAction(room.game, { type: 'DRAW_STOCK', playerId: seat.id }).state;
        } else if (room.game.phase === 'PLAY') {
          const fallback = fallbackDiscard(room.game);
          if (fallback) room.game = applyAction(room.game, fallback).state;
        }
        scheduleNext(room);
        broadcastGameView(room);
      }, delay);
    } else {
      room.botTurnKey = undefined;
      const timeoutMs = game.rules.turnTimeoutSec * 1000;
      room.turnDeadline = Date.now() + timeoutMs;
      room.turnTimer = setTimeout(() => {
        if (!room.game) return;
        const active = room.game.players[room.game.currentTurnIndex]!;
        if (active.id !== seat.id) return;
        // Timeout fallback: draw stock and choose a legal discard
        if (room.game.phase === 'DRAW') {
          room.game = applyAction(room.game, { type: 'DRAW_STOCK', playerId: seat.id }).state;
        }
        if (room.game.phase === 'PLAY') {
          const fallback = fallbackDiscard(room.game);
          if (fallback) room.game = applyAction(room.game, fallback).state;
        }
        scheduleNext(room);
        broadcastGameView(room);
      }, timeoutMs);
    }
  };

  const startRoomGame = (room: Room, fillWithBots: boolean) => {
    if (room.status !== 'WAITING') return;
    room.seats = room.seats.filter(s=>s.connected);
    if (fillWithBots && room.seats.length < room.maxPlayers) {
      const hostElo = room.seats[0]?.elo ?? 1300;
      const needed = room.maxPlayers - room.seats.length;
      const bots = selectOpponents({
        playerElo: hostElo,
        count: needed,
        mode: 'ADAPTIVE'
      });
      for (const { bot } of bots) {
        room.seats.push({
          id: bot.id,
          name: bot.name,
          secret: randomUUID(),
          isBot: true,
          isHost: false,
          elo: bot.elo,
          connected: true,
          ready: true,
          botProfile: bot,
          botCtx: { profile: bot, rng: createRngState(`srv-${room.code}-${bot.id}`), tilt: 0 }
        });
      }
    }
    if (room.seats.length < 2) return;
    const seed = 'online-'+randomUUID();
    try { accounts.enter(seed,room.seats); }
    catch {
      for (const member of room.seats) send(member.ws,{type:'ERROR',code:'TABLE_UNAVAILABLE',message:'Fiche o livello insufficienti'});
      room.seats = room.seats.filter(s=>!s.isBot);
      return;
    }
    room.game = createGame({
      matchId: seed,
      seed: randomUUID(),
      players: room.seats.map((s) => ({
        id: s.id,
        name: s.name,
        isBot: s.isBot,
        botProfileId: s.botProfile?.id,
        elo: s.elo
      })),
      rules: room.rules
    });
    room.status = 'PLAYING';
    broadcastRoomState(room);
    scheduleNext(room);
    broadcastGameView(room);
  };

  const server = createServer(async (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    let url:URL;
    try { url = new URL(req.url ?? '/', 'http://localhost'); }
    catch { res.writeHead(400); res.end(); return; }
    if (await api(req,res,url)) return;

    if (url.pathname === '/api/health' && req.method === 'GET') {
      pruneStaleRooms();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, rooms: rooms.size, bots: BOT_ROSTER.length, version: '1.4.0' }));
      return;
    }

    if (url.pathname === '/api/leaderboard' && req.method === 'GET') {
      const top = BOT_ROSTER.slice()
        .sort((a, b) => b.elo - a.elo)
        .slice(0, 50)
        .map((b) => ({
          id: b.id,
          name: b.name,
          city: b.city,
          archetype: b.archetype,
          elo: b.elo,
          gamesPlayed: b.gamesPlayed,
          wins: b.wins
        }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ leaderboard: top }));
      return;
    }

    if (url.pathname === '/api/tutor' && req.method === 'POST') {
      const body = await safeJsonBody(req);
      const view = body.view as PlayerGameView | undefined;
      if (!view || !Array.isArray(view.viewerHand)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid player view payload' }));
        return;
      }
      const fallback = suggestBestMove(view);
      const enhanced = await handleOptionalGeminiTutor(view, fallback);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ...fallback, ...enhanced }));
      return;
    }

    if (serveWeb && !url.pathname.startsWith('/api/') && (req.method === 'GET' || req.method === 'HEAD')) {
      serveWeb(req, res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 65536 });

  wss.on('connection', (ws) => {
    ws.on('error',()=>ws.terminate());
    const handle = (data:unknown) => {
      let msg: (ClientToServerMessage | {type:'VISIBILITY';hidden:boolean} | {type:'INVITE';username:string}) & {token?:string;tableId?:string};
      try {
        msg = JSON.parse(String(data)) as typeof msg;
      } catch {
        send(ws, { type: 'ERROR', code: 'BAD_JSON', message: 'Messaggio non valido' });
        return;
      }

      if (msg.type === 'PING') {
        send(ws, { type: 'PONG', serverTime: Date.now() });
        return;
      }

      const joining = msg.type==='CREATE_ROOM' || msg.type==='JOIN_ROOM' || msg.type==='QUICK_MATCH';
      const user = joining && (msg.token || (production && accounts.enabled)) ? accounts.authenticate(msg.token) : undefined;
      const previous = socketToRoom.get(ws);
      if (joining && previous && (msg.type!=='JOIN_ROOM' || msg.roomCode.toUpperCase()!==previous.room.code)) {
        const oldSeat = previous.room.seats.find(s=>s.ws===ws);
        if (previous.room.status==='PLAYING') throw new ApiError(409,'ALREADY_PLAYING');
        if (oldSeat) {
          oldSeat.connected=false;
          oldSeat.ws=undefined;
          broadcastRoomState(previous.room);
        }
        socketToRoom.delete(ws);
      }
      if (msg.type === 'CREATE_ROOM') {
        pruneStaleRooms();
        const code = makeRoomCode(new Set(rooms.keys()));
        const seatId = 'p-'+randomUUID();
        const secret = randomUUID();
        const seat: Seat = {
          id: seatId,
          userId:user?.id, tableId:msg.tableId,
          name: user?.username ?? (msg.playerName || 'Giocatore').slice(0, 24),
          secret,
          isBot: false,
          isHost: true,
          elo: user?.elo ?? 1300,
          connected: true,
          ready: true,
          ws
        };
        const room: Room = {
          code,
          isPrivate: Boolean(msg.isPrivate),
          ranked: Boolean(user && msg.ranked),
          maxPlayers: Math.max(2, Math.min(4, msg.maxPlayers || 4)),
          rules: onlineRules(msg.rules),
          status: 'WAITING',
          seats: [seat],
          game: null,
          chat: [],
          buyTimer: null,
          botTimer: null,
          turnTimer: null,
          turnDeadline: null,
          buyDeadline: null,
          createdAt: Date.now()
        };
        rooms.set(code, room);
        socketToRoom.set(ws, { room, seatId });
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        const room = rooms.get(msg.roomCode.trim().toUpperCase());
        if (!room) {
          send(ws, { type: 'ERROR', code: 'ROOM_NOT_FOUND', message: 'Stanza non trovata' });
          return;
        }
        // Reconnect check by secret
        const existing = room.seats.find((s) => s.userId ? s.userId===user?.id : !user && msg.secret && s.secret===msg.secret);
        if (existing) {
          if (existing.ws && existing.ws!==ws) existing.ws.close(1000);
          existing.hidden=false;
          existing.ws = ws;
          existing.connected = true;
          socketToRoom.set(ws, { room, seatId: existing.id });
          broadcastRoomState(room);
          if (room.game) broadcastGameView(room);
          return;
        }
        if (room.status !== 'WAITING' || room.seats.length >= room.maxPlayers) {
          send(ws, { type: 'ERROR', code: 'ROOM_FULL', message: 'Stanza piena o partita già iniziata' });
          return;
        }
        const seatId = 'p-'+randomUUID();
        const secret = randomUUID();
        room.seats.push({
          id: seatId,
          userId:user?.id, tableId:msg.tableId,
          name: user?.username ?? (msg.playerName || 'Ospite').slice(0, 24),
          secret,
          isBot: false,
          isHost: false,
          elo: user?.elo ?? 1300,
          connected: true,
          ready: true,
          ws
        });
        socketToRoom.set(ws, { room, seatId });
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'QUICK_MATCH') {
        pruneStaleRooms();
        const openRoom = Array.from(rooms.values()).find(
          (r) => !r.isPrivate && (!user || !r.seats.some(s=>s.userId===user.id)) && r.status === 'WAITING' && r.seats.length < r.maxPlayers
        );
        if (openRoom) {
          const seatId = 'p-'+randomUUID();
          const secret = randomUUID();
          openRoom.seats.push({
            id: seatId,
            userId:user?.id, tableId:msg.tableId,
            name: user?.username ?? (msg.playerName || 'Giocatore').slice(0, 24),
            secret,
            isBot: false,
            isHost: false,
            elo: user?.elo ?? 1300,
            connected: true,
            ready: true,
            ws
          });
          socketToRoom.set(ws, { room: openRoom, seatId });
          broadcastRoomState(openRoom);
        } else {
          const code = makeRoomCode(new Set(rooms.keys()));
          const seatId = 'p-'+randomUUID();
          const secret = randomUUID();
          const room: Room = {
            code,
            isPrivate: false,
            ranked: !!user,
            maxPlayers: 4,
            rules: normalizeRules(DEFAULT_RULES),
            status: 'WAITING',
            seats: [{
              id: seatId,
              userId:user?.id, tableId:msg.tableId,
              name: user?.username ?? (msg.playerName || 'Giocatore').slice(0, 24),
              secret,
              isBot: false,
              isHost: true,
              elo: user?.elo ?? 1300,
              connected: true,
              ready: true,
              ws
            }],
            game: null,
            chat: [],
            buyTimer: null,
            botTimer: null,
            turnTimer: null,
            turnDeadline: null,
            buyDeadline: null,
            createdAt: Date.now()
          };
          rooms.set(code, room);
          socketToRoom.set(ws, { room, seatId });
          broadcastRoomState(room);
        }
        return;
      }

      const binding = socketToRoom.get(ws);
      if (!binding) {
        send(ws, { type: 'ERROR', code: 'NO_ROOM', message: 'Non sei in una stanza' });
        return;
      }
      const { room, seatId } = binding;
      const seat = room.seats.find((s) => s.id === seatId);
      if (!seat || seat.ws!==ws) return;

      if (msg.type==='VISIBILITY') {
        seat.hidden = msg.hidden===true;
        return;
      }
      if (msg.type==='INVITE') {
        if (!room.isPrivate || !seat.userId || room.status!=='WAITING' || Date.now()-(seat.lastInvite??0)<30000) return;
        seat.lastInvite = Date.now();
        const target = (accounts.db.prepare('SELECT id FROM users WHERE canonical=?').get(canonical(nameOf(msg.username))) as {id:string}|undefined);
        if (target && target.id!==seat.userId) accounts.enqueue(String(target.id),'invites',Date.now(),'/?room='+room.code);
        return;
      }
      if (msg.type === 'START_ROOM') {
        if (!seat.isHost) {
          send(ws, { type: 'ERROR', code: 'NOT_HOST', message: 'Solo l’host può avviare' });
          return;
        }
        startRoomGame(room, msg.fillWithBots);
        return;
      }

      if (msg.type === 'GAME_ACTION' && room.game) {
        // Authoritative validation: prevent impersonating another playerId
        const action = msg.action as SerializedGameAction;
        if (!('playerId' in action) || action.playerId !== seatId || room.status!=='PLAYING') {
          send(ws, { type: 'ERROR', code: 'FORBIDDEN', message: 'Azione non autorizzata' });
          return;
        }
        const res = applyAction(room.game, action);
        if (!res.ok) {
          send(ws, { type: 'ERROR', code: 'INVALID_MOVE', message: res.error ?? 'Mossa non valida' });
          return;
        }
        room.game = res.state;
        scheduleNext(room);
        broadcastGameView(room);
        return;
      }

      if (msg.type === 'SEND_EMOTE') {
        broadcastChat(room, {
          id: randomUUID(),
          senderId: seat.id,
          senderName: seat.name,
          text: msg.emote,
          isEmote: true,
          timestamp: Date.now()
        });
        return;
      }

      if (msg.type === 'SEND_CHAT') {
        if (!room.isPrivate) {
          send(ws, { type: 'ERROR', code: 'CHAT_DISABLED', message: 'La chat libera è attiva solo nelle stanze private tra amici' });
          return;
        }
        const clean = msg.text.trim().slice(0, 140);
        if (!clean) return;
        broadcastChat(room, {
          id: randomUUID(),
          senderId: seat.id,
          senderName: seat.name,
          text: clean,
          isEmote: false,
          timestamp: Date.now()
        });
        return;
      }

      if (msg.type === 'LEAVE_ROOM') {
        seat.connected = false;
        seat.ws = undefined;
        socketToRoom.delete(ws);
        broadcastRoomState(room);
        if (room.status === 'PLAYING') scheduleNext(room);
      }
    };
    ws.on('message', data=>{
      try { handle(data); }
      catch (e) {
        send(ws,{type:'ERROR',code:e instanceof ApiError?e.message:'INVALID_REQUEST',message:'Richiesta non valida'});
      }
    });

    ws.on('close', () => {
      const binding = socketToRoom.get(ws);
      if (!binding) return;
      const { room, seatId } = binding;
      const seat = room.seats.find((s) => s.id === seatId);
      if (rooms.has(room.code) && seat && seat.ws === ws) {
        seat.connected = false;
        seat.ws = undefined;
        broadcastRoomState(room);
        if (room.status === 'PLAYING') scheduleNext(room);
      }
    });
  });

  return {
    server,
    wss,
    getRoomCount: () => rooms.size,
    shutdown: () => {
      for (const room of rooms.values()) clearRoomTimers(room);
      for (const client of wss.clients) client.close(1012, 'Server restarting');
      rooms.clear();
      pushes.stop();
      wss.close();
      server.close(()=>accounts.db.close());
    }
  };
}
