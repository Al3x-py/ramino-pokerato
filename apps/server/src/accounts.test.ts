import { WebSocket } from 'ws';
import { once } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { createGame } from '@ramino/engine';
import { CASINO_TABLES, FREE_BONUS_COOLDOWN_MS, INITIAL_WALLET_STATE } from '@ramino/shared';
import { Accounts, validTursoUrl, identity, policy, profile } from './database.js';
import { PushQueue, subscription } from './push.js';
import { createRaminoServer } from './server.js';

const consent = {username:'TèVerde',termsAcceptedAt:Date.now(),privacyPolicyVersion:policy};
const device = {platform:'ios',token:'a'.repeat(64),preferences:{bonus:true,turn:false,invites:false,daily:false},timezone:'UTC'};

afterEach(()=>vi.unstubAllEnvs());

describe('Account HTTP API',()=>{
  it('serves bilingual pages, requires consent, enforces unique names and cooldown, then deletes the account',async()=>{
    vi.stubEnv('ALLOW_ADMIN_TEST_MODE','false');
    const instance=createRaminoServer();
    await new Promise<void>(resolve=>instance.server.listen(0,'127.0.0.1',resolve));
    const address=instance.server.address();
    if (!address || typeof address==='string') throw new Error('No server');
    const base='http://127.0.0.1:'+address.port;
    const api=(path:string,method:string,body?:object,token?:string)=>fetch(base+'/api/'+path,{
      method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)
    });
    try {
      for (const path of ['privacy','terms','delete-account']) {
        for (const lang of ['it','en']) expect(await (await fetch(base+'/'+path+'?lang='+lang)).text()).toContain('lang="'+lang+'"');
      }
      expect((await api('auth/guest','POST',{})).status).toBe(400);
      for (const username of ['a','ADMIN','TestCazzo','z'.repeat(21)]) {
        expect((await api('auth/guest','POST',{...consent,username})).status).toBe(400);
      }
      const login=await api('auth/guest','POST',{...consent,chips:999999});
      expect(login.status).toBe(200);
      const {token,wallet}=await login.json() as {token:string;wallet:{chips:number}};
      expect(wallet.chips).toBe(INITIAL_WALLET_STATE.chips);
      expect((await api('auth/guest','POST',{...consent,username:'tèVERDE'})).status).toBe(409);
      expect((await api('account','GET',undefined,'bad')).status).toBe(401);
      const claims=await Promise.all([1,2].map(()=>api('bonus','POST',{now:Number.MAX_SAFE_INTEGER},token)));
      expect(claims.map(res=>res.status).sort()).toEqual([200,409]);
      expect((await api('push','POST',device,token)).status).toBe(200);
      expect((await api('push','DELETE',device,token)).status).toBe(200);
      expect((await api('account','DELETE',undefined,token)).status).toBe(200);
      expect((await api('account','GET',undefined,token)).status).toBe(401);
    } finally { instance.shutdown(); }
  });

  it.each(['google','apple'] as const)('rejects invalid %s credentials before account creation',async provider=>{
    vi.stubEnv(provider.toUpperCase()+'_CLIENT_IDS','example');
    await expect(identity(provider,'invalid')).rejects.toThrow('INVALID_ID_TOKEN');
  });

  it('links a verified identity without overwriting progress and signs in on a second device',()=>{
    const store = new Accounts(':memory:');
    try {
      const guest = store.login('guest',null,consent);
      const claimed = store.claim(guest.account.id);
      const linked = store.login('apple','subject',{...consent,username:'Renamed'},guest.token);
      expect(linked.wallet).toEqual(claimed.wallet);
      expect(linked.account.username).toBe(guest.account.username);
      expect(()=>store.authenticate(guest.token)).toThrow('UNAUTHORIZED');
      const returning = store.login('apple','subject',consent);
      expect(returning.account.id).toBe(guest.account.id);
      expect(returning.token).not.toBe(linked.token);
    } finally { store.db.close(); }
  });

  it('settles an authenticated match once, rolling back all stakes on failure',()=>{
    const store = new Accounts(':memory:');
    try {
      const {account,wallet}=store.login('guest',null,consent);
      const seats=[{id:'one',userId:account.id},{id:'two'}];
      expect(()=>store.enter('invalid',[...seats,{id:'three',userId:'missing'}])).toThrow('ACCOUNT_REMOVED');
      expect(profile(store.user(account.id)!).wallet).toEqual(wallet);
      const game = createGame({players:seats.map(({id})=>({id,name:id,elo:1300,isBot:false}))});
      store.enter(game.matchId,seats);
      expect(profile(store.user(account.id)!).wallet.chips).toBe(wallet.chips-CASINO_TABLES[0]!.entryFee);
      game.phase='MATCH_END';
      game.winnerId='one';
      store.settle(game,seats);
      const paid = profile(store.user(account.id)!);
      expect(paid.stats).toEqual({games:1,wins:1});
      expect(paid.wallet.xp).toBeGreaterThan(0);
      store.settle(game,seats);
      expect(profile(store.user(account.id)!)).toEqual(paid);
    } finally { store.db.close(); }
  });
});

describe('Persistent notifications',()=>{
  it('recovers the exact due date after restart, sends once and drops expired subscriptions',async()=>{
    const dir=mkdtempSync(join(tmpdir(),'ramino-test-'));
    const path=join(dir,'test.sqlite');
    vi.stubEnv('SESSION_SECRET',randomBytes(32).toString('hex'));
    let store=new Accounts(path);
    try {
      const {account,token}=store.login('guest',null,consent);
      const now=Date.now();
      store.claim(account.id,now);
      subscription(store,store.authenticate(token),device,false);
      store.db.close();
      store=new Accounts(path);
      expect(store.authenticate(token).id).toBe(account.id);
      const send=vi.fn(async()=> 'done' as const);
      const queue=new PushQueue(store,send);
      const due=now+FREE_BONUS_COOLDOWN_MS;
      await queue.tick(due-1);
      expect(send).not.toHaveBeenCalled();
      await queue.tick(due);
      await queue.tick(due+1000);
      expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({kind:'bonus',due,url:'/?bonus=1'}));
      store.claim(account.id,due);
      await new PushQueue(store,async()=>'expired').tick(due+FREE_BONUS_COOLDOWN_MS);
      expect(store.db.prepare('SELECT * FROM push_jobs').all()).toHaveLength(0);
      expect(store.db.prepare('SELECT * FROM push_subscriptions').all()).toHaveLength(0);
    } finally { store.db.close(); rmSync(dir,{recursive:true,force:true}); }
  });
  it('respects local quiet hours and limits daily reminders',async()=>{
    const store=new Accounts(':memory:');
    try {
      const guest=store.login('guest',null,consent);
      subscription(store,store.authenticate(guest.token),{...device,timezone:'Europe/Rome',
        preferences:{...device.preferences,daily:true}},false);
      const send=vi.fn(async()=> 'done' as const);
      const queue=new PushQueue(store,send);
      await queue.tick(Date.UTC(2026,0,1,21));
      await queue.tick(Date.UTC(2026,0,2,7));
      expect(send).not.toHaveBeenCalled();
      await queue.tick(Date.UTC(2026,0,2,8));
      await queue.tick(Date.UTC(2026,0,2,12));
      expect(send).toHaveBeenCalledOnce();
    } finally { store.db.close(); }
  });
});

it('reclaims a disconnected seat and refunds an interrupted match exactly once on startup',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'ramino-rooms-'));
  const path=join(dir,'rooms.sqlite');
  vi.stubEnv('RAMINO_DB_PATH',path);
  vi.stubEnv('SESSION_SECRET',randomBytes(32).toString('hex'));
  const instance=createRaminoServer();
  const sockets:WebSocket[]=[];
  let token='';
  try {
    await new Promise<void>(resolve=>instance.server.listen(0,'127.0.0.1',resolve));
    const address=instance.server.address();
    if (!address || typeof address==='string') throw new Error('No server');
    const origin='127.0.0.1:'+address.port;
    const login=await fetch('http://'+origin+'/api/auth/guest',{method:'POST',body:JSON.stringify(consent)});
    token=(await login.json() as {token:string}).token;
    const connect=async()=>{
      const ws=new WebSocket('ws://'+origin+'/ws');
      sockets.push(ws);
      await once(ws,'open');
      return ws;
    };
    const gameView=(ws:WebSocket)=>new Promise<{viewerId:string;matchId:string}>(resolve=>{
      ws.on('message',raw=>{
        const msg=JSON.parse(String(raw));
        if (msg.type==='GAME_VIEW') resolve(msg.view);
      });
    });
    const first=await connect();
    first.send(JSON.stringify({type:'CREATE_ROOM',token,playerName:'Fake',isPrivate:true}));
    const room=JSON.parse(String((await once(first,'message'))[0]));
    expect(room.players[0].name).toBe(consent.username);
    const started=gameView(first);
    first.send(JSON.stringify({type:'START_ROOM',fillWithBots:true}));
    const initial=await started;
    first.close();
    await once(first,'close');
    const second=await connect();
    const rejoined=gameView(second);
    second.send(JSON.stringify({type:'JOIN_ROOM',token,roomCode:room.roomCode}));
    expect(await rejoined).toMatchObject({viewerId:initial.viewerId,matchId:initial.matchId});
    const result=await fetch('http://'+origin+'/api/account',{headers:{authorization:'Bearer '+token}});
    expect(await result.json()).toMatchObject({wallet:{chips:INITIAL_WALLET_STATE.chips-CASINO_TABLES[0]!.entryFee}});
  } finally {
    for (const ws of sockets) ws.terminate();
    const stopped=once(instance.server,'close');
    instance.shutdown();
    await stopped;
    try {
      for (let i=0;i<2;i++) {
        const db=new Accounts(path);
        try { expect(profile(db.authenticate(token)).wallet.chips).toBe(INITIAL_WALLET_STATE.chips); }
        finally { db.db.close(); }
      }
    } finally { rmSync(dir,{recursive:true,force:true}); }
  }
});

describe('Turso configuration', () => {
  it('accepts regional Turso subdomains only under turso.io', () => {
    expect(validTursoUrl('libsql://game-example.region-1.turso.io')).toBe(true);
    expect(validTursoUrl('libsql://game.turso.io.example')).toBe(false);
  });
  it('refuses incomplete cloud settings instead of saving on ephemeral storage', () => {
    vi.stubEnv('RAMINO_DB_PATH', '');
    vi.stubEnv('TURSO_DATABASE_URL', 'libsql://example.turso.io');
    vi.stubEnv('TURSO_AUTH_TOKEN', '');
    expect(() => Accounts.configured()).toThrow(/TURSO_AUTH_TOKEN/);
    vi.stubEnv('TURSO_AUTH_TOKEN', 'test-placeholder');
    vi.stubEnv('SESSION_SECRET', 'short');
    expect(() => Accounts.configured()).toThrow(/SESSION_SECRET/);
    vi.stubEnv('SESSION_SECRET', randomBytes(32).toString('hex'));
    vi.stubEnv('RAMINO_DB_PATH', '/tmp/not-used');
    expect(() => Accounts.configured()).toThrow(/RAMINO_DB_PATH/);
    vi.stubEnv('RAMINO_DB_PATH', '');
    vi.stubEnv('TURSO_DATABASE_URL','libsql://unrelated.example');
    expect(() => Accounts.configured()).toThrow(/TURSO_DATABASE_URL/);
  });
});
