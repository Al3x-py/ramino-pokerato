import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createRaminoServer } from './server.js';

describe('Authoritative Multiplayer Server', () => {
  it('serves /api/health, /api/leaderboard, and creates/starts a 4-player private room over WS', async () => {
    const inst = createRaminoServer();
    await new Promise<void>((resolve) => inst.server.listen(0, '127.0.0.1', resolve));
    const addr = inst.server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const health = (await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.json())) as { ok: boolean; bots: number };
      expect(health.ok).toBe(true);
      expect(health.bots).toBe(300);

      const lb = (await fetch(`http://127.0.0.1:${port}/api/leaderboard`).then((r) => r.json())) as { leaderboard: unknown[] };
      expect(lb.leaderboard.length).toBe(50);

      const messages: any[] = [];
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      await new Promise<void>((resolve) => ws.on('open', resolve));
      ws.on('message', (data) => messages.push(JSON.parse(String(data))));

      ws.send(JSON.stringify({
        type: 'CREATE_ROOM',
        playerName: 'Alessandro',
        isPrivate: true,
        maxPlayers: 4
      }));

      await new Promise((r) => setTimeout(r, 150));
      const roomState = messages.find((m) => m.type === 'ROOM_STATE');
      expect(roomState).toBeTruthy();
      expect(roomState.roomCode).toHaveLength(6);

      ws.send(JSON.stringify({ type: 'START_ROOM', fillWithBots: true }));
      await new Promise((r) => setTimeout(r, 200));
      const gv = messages.find((m) => m.type === 'GAME_VIEW');
      expect(gv).toBeTruthy();
      expect(gv.view.players).toHaveLength(4);
      expect(gv.view.viewerHand).toHaveLength(13);

      ws.close();
    } finally {
      inst.shutdown();
    }
  });

  it('enforces unique usernames via /api/account/register and /api/account/check and frees old username on rename', async () => {
    const inst = createRaminoServer();
    await new Promise<void>((resolve) => inst.server.listen(0, '127.0.0.1', resolve));
    const addr = inst.server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const regRes = await fetch(`${base}/api/account/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: '  AlePoker  ', provider: 'guest', accountId: 'acc-1' })
      });
      expect(regRes.status).toBe(200);
      const regBody = (await regRes.json()) as { ok: boolean; username: string; accountId: string };
      expect(regBody).toEqual({ ok: true, username: 'AlePoker', provider: 'guest', accountId: 'acc-1' });

      // Taken for another account (case-insensitive)
      const chkOther = (await fetch(
        `${base}/api/account/check?username=${encodeURIComponent('alepoker')}&accountId=acc-2`
      ).then((r) => r.json())) as { available: boolean; normalized: string; reason?: string };
      expect(chkOther).toEqual({ available: false, normalized: 'alepoker', reason: 'USERNAME_TAKEN' });

      // Available for same account
      const chkSame = (await fetch(
        `${base}/api/account/check?username=${encodeURIComponent('alepoker')}&accountId=acc-1`
      ).then((r) => r.json())) as { available: boolean; normalized: string; reason?: string };
      expect(chkSame).toEqual({ available: true, normalized: 'alepoker' });

      // Duplicate registration by another account returns 409 USERNAME_TAKEN
      const dupRes = await fetch(`${base}/api/account/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'alepoker', provider: 'google', accountId: 'acc-2' })
      });
      expect(dupRes.status).toBe(409);
      const dupBody = (await dupRes.json()) as { ok: boolean; code: string };
      expect(dupBody.ok).toBe(false);
      expect(dupBody.code).toBe('USERNAME_TAKEN');

      // Same-account rename frees old username
      const renameRes = await fetch(`${base}/api/account/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'ReRamino', provider: 'guest', accountId: 'acc-1' })
      });
      expect(renameRes.status).toBe(200);

      const chkOld = (await fetch(
        `${base}/api/account/check?username=AlePoker&accountId=acc-2`
      ).then((r) => r.json())) as { available: boolean; normalized: string };
      expect(chkOld).toEqual({ available: true, normalized: 'AlePoker' });
    } finally {
      inst.shutdown();
    }
  });
});
