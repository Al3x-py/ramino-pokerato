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
});
