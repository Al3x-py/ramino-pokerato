import DatabaseSync from 'libsql';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import {
  CASINO_TABLES, computeMatchSettlement, FREE_BONUS_COOLDOWN_MS, getFreeBonusStatus,
  INITIAL_WALLET_STATE, isAdminAccount, type PlayerWalletState
} from '@ramino/shared';
import { computeEloDeltas } from '@ramino/bots';
import type { GameState } from '@ramino/engine';

export const policy = '1.0';
export const production = process.env.NODE_ENV === 'production' || !!process.env.RENDER;
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const migrations = [`
  CREATE TABLE users (
    id TEXT PRIMARY KEY, username TEXT NOT NULL, canonical TEXT UNIQUE NOT NULL,
    googleSub TEXT UNIQUE, appleSub TEXT UNIQUE, provider TEXT NOT NULL,
    createdAt INTEGER NOT NULL, termsAcceptedAt INTEGER NOT NULL, privacyPolicyVersion TEXT NOT NULL,
    wallet TEXT NOT NULL, elo INTEGER DEFAULT 1300, games INTEGER DEFAULT 0, wins INTEGER DEFAULT 0
  );
  CREATE TABLE sessions (
    digest TEXT PRIMARY KEY, userId TEXT REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL
  );
  CREATE TABLE results (
    matchId TEXT, userId TEXT REFERENCES users ON DELETE CASCADE, tableId TEXT,
    settled INTEGER DEFAULT 0, PRIMARY KEY(matchId,userId)
  );
  CREATE TABLE push_subscriptions (
    id TEXT PRIMARY KEY, userId TEXT REFERENCES users ON DELETE CASCADE, platform TEXT NOT NULL,
    destination TEXT NOT NULL, preferences TEXT NOT NULL, timezone TEXT, lang TEXT, lastDaily TEXT
  );
  CREATE TABLE push_jobs (
    subscriptionId TEXT REFERENCES push_subscriptions ON DELETE CASCADE, kind TEXT, due INTEGER,
    url TEXT, retry INTEGER DEFAULT 0, delivered INTEGER DEFAULT 0, PRIMARY KEY(subscriptionId,kind)
  );
  CREATE INDEX due_jobs ON push_jobs(delivered,due);
  CREATE INDEX user_subscriptions ON push_subscriptions(userId);
  CREATE TABLE legacy_names (accountId TEXT PRIMARY KEY, canonical TEXT UNIQUE);
`,`
  ALTER TABLE results ADD COLUMN stake INTEGER;
`];

const providers = {
  google: {
    issuer: ['accounts.google.com', 'https://accounts.google.com'],
    keys: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
  },
  apple: {
    issuer: 'https://appleid.apple.com',
    keys: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'))
  }
};
export type Provider = 'apple' | 'google' | 'guest';
export function audiences(provider: 'apple' | 'google') {
  return (process.env[provider.toUpperCase() + '_CLIENT_IDS'] ?? '').split(',').map(s => s.trim()).filter(Boolean);
}
export async function identity(provider: Provider, token: unknown) {
  if (provider === 'guest') return null;
  if (typeof token !== 'string' || !token) throw new ApiError(401, 'TOKEN_REQUIRED');
  const audience = audiences(provider);
  if (!audience.length) throw new ApiError(503, 'PROVIDER_UNAVAILABLE');
  const { issuer, keys } = providers[provider];
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer, audience, algorithms: ['RS256'], requiredClaims: ['sub', 'iat', 'exp'], maxTokenAge: '1h'
    });
    if (!payload.sub || (payload.azp && !audience.includes(String(payload.azp)))) throw new Error();
    return payload.sub;
  } catch { throw new ApiError(401, 'INVALID_ID_TOKEN'); }
}

export function nameOf(value: unknown) {
  return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g,' ') : '';
}
export function canonical(name: string) { return name.toUpperCase().toLowerCase(); }
export function allowed(name: string) {
  const clean = canonical(name).normalize('NFD').replace(/[\p{M} ._-]/gu, '');
  return /^[\p{L}\p{N}][\p{L}\p{N} ._-]{2,19}$/u.test(name)
    && !/(cazzo|merda|stronz|puttan|vaffanculo|fuck|shit|bitch|nigg[ae]|nigger)/.test(clean)
    && (clean !== 'admin' || (isAdminAccount(name) && process.env.ALLOW_ADMIN_TEST_MODE === 'true'));
}
export type User = {
  id:string; username:string; provider:Provider; createdAt:number; termsAcceptedAt:number;
  privacyPolicyVersion:string; elo:number; games:number; wins:number; wallet:string;
};
export function profile(user: User) {
  const {id,username,provider,createdAt,termsAcceptedAt,privacyPolicyVersion,elo,games,wins} = user;
  return {account:{id,username,provider,createdAt,onboarded:true,termsAcceptedAt,privacyPolicyVersion},
    wallet:JSON.parse(user.wallet) as PlayerWalletState, elo, stats:{games,wins},
    isAdmin:process.env.ALLOW_ADMIN_TEST_MODE === 'true' && isAdminAccount(username)};
}

export function hash(value:string) { return createHash('sha256').update(value).digest('hex'); }
type Participant = { id:string; userId?:string; tableId?:string };

export function validTursoUrl(url: string) {
  return /^libsql:\/\/(?:[a-z0-9-]+\.)+turso\.io$/i.test(url);
}

export class Accounts {
  db: InstanceType<typeof DatabaseSync>;
  private key = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
  enabled: boolean;

  readonly storage: 'turso' | 'sqlite' | 'memory' | 'disabled';

  static configured() {
    const env = process.env;
    const url = env.TURSO_DATABASE_URL?.trim();
    const authToken = env.TURSO_AUTH_TOKEN?.trim();
    if (!url && !authToken) return new Accounts();
    if (!url || !validTursoUrl(url) || !authToken ||
        (process.env.SESSION_SECRET?.length ?? 0) < 32 || env.RAMINO_DB_PATH) {
      throw new Error('Verifica TURSO_DATABASE_URL, TURSO_AUTH_TOKEN e SESSION_SECRET. Rimuovi RAMINO_DB_PATH.');
    }
    const dir = mkdtempSync(join(tmpdir(), 'ramino-replica-'));
    const cleanup = () => rmSync(dir, {recursive:true,force:true});
    try {
      const accounts = new Accounts(join(dir,'replica.db'),{syncUrl:url,authToken});
      process.once('exit',cleanup);
      return accounts;
    } catch {
      cleanup();
      throw new Error('Turso non raggiungibile o migrazione fallita. Controlla URL, token di scrittura e disponibilità del database.');
    }
  }

  constructor(path = process.env.RAMINO_DB_PATH || ':memory:', remote?: {syncUrl:string;authToken:string}) {
    this.enabled = !production || (isAbsolute(path) && (process.env.SESSION_SECRET?.length ?? 0) >= 32);
    this.storage = !this.enabled ? 'disabled' : remote ? 'turso' : isAbsolute(path) ? 'sqlite' : 'memory';
    this.db = new DatabaseSync(this.enabled ? path : ':memory:',remote);
    if (remote) this.db.sync();
    this.db.exec('PRAGMA foreign_keys=ON');
    if (!remote) this.db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
    this.transaction(() => {
      if (remote) this.db.exec('CREATE TABLE IF NOT EXISTS ramino_schema (version INTEGER PRIMARY KEY)');
      const version = remote ? Number((this.db.prepare('SELECT coalesce(max(version),0) AS v FROM ramino_schema').get() as {v:number}|undefined)?.v)
        : Number((this.db.prepare('PRAGMA user_version').get() as {user_version:number}|undefined)?.user_version);
      if (version > migrations.length) throw new Error('Unsupported database version');
      for (const sql of migrations.slice(version)) {
        for (const statement of sql.split(';')) if (statement.trim()) this.db.exec(statement);
      }
      if (remote && version < migrations.length) this.db.prepare('INSERT INTO ramino_schema VALUES (?)').run(migrations.length);
      if (!remote) this.db.exec('PRAGMA user_version=' + migrations.length);
      // A single Render process owns all live rooms. An open stake on boot belongs to a lost room.
      const interrupted = (this.db.prepare('SELECT * FROM results WHERE settled=0').all() as {userId:string;stake:number;tableId:string}[]);
      for (const row of interrupted) {
        const owner = this.user(String(row.userId));
        if (!owner) continue;
        const {wallet} = profile(owner);
        const fee = Number(row.stake ?? CASINO_TABLES.find(t=>t.id===row.tableId)?.entryFee ?? 0);
        wallet.chips += fee;
        wallet.totalChipsSpent = Math.max(0,wallet.totalChipsSpent-fee);
        this.db.prepare('UPDATE users SET wallet=? WHERE id=?').run(JSON.stringify(wallet),owner.id);
      }
      this.db.exec('DELETE FROM results WHERE settled=0');
      this.db.exec("DELETE FROM push_jobs WHERE kind IN ('invites','turn')");
    });
  }
  transaction<T>(fn:()=>T) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  user(id:string) {
    return this.db.prepare('SELECT * FROM users WHERE id=?').get(id) as User|undefined;
  }
  private sign(value:string) { return createHmac('sha256',this.key).update(value).digest('base64url'); }
  authenticate(token:unknown) {
    if (!this.enabled) throw new ApiError(503,'ACCOUNTS_UNAVAILABLE');
    if (typeof token === 'string' && /^[\w-]{43}\.[\w-]{43}$/.test(token)
      && timingSafeEqual(Buffer.from(token.slice(44)),Buffer.from(this.sign(token.slice(0,43))))) {
      const user = this.db.prepare('SELECT users.* FROM users JOIN sessions ON users.id=sessions.userId WHERE digest=? AND expires>?')
        .get(hash(token), Date.now()) as User|undefined;
      if (user) return user;
    }
    throw new ApiError(401,'UNAUTHORIZED');
  }
  login(provider:Provider, subject:string|null, body:Record<string,unknown>, token?:string) {
    if (!this.enabled) throw new ApiError(503,'ACCOUNTS_UNAVAILABLE');
    if (body.privacyPolicyVersion !== policy || typeof body.termsAcceptedAt !== 'number'
      || !(body.termsAcceptedAt > 0) || !Number.isSafeInteger(body.termsAcceptedAt)) throw new ApiError(400,'CONSENT_REQUIRED');
    if (provider !== 'guest' && !subject) throw new ApiError(401,'INVALID_ID_TOKEN');
    return this.transaction(() => {
      const now = Date.now();
      const column = provider === 'apple' ? 'appleSub' : 'googleSub';
      const existing = subject ? (this.db.prepare('SELECT id FROM users WHERE '+column+'=?').get(subject) as {id:string}|undefined) : undefined;
      const guest = token ? this.authenticate(token) : undefined;
      const id = guest?.id ?? String(existing?.id ?? randomUUID());
      if (guest) {
        if (guest.provider !== 'guest' || !subject || existing) throw new ApiError(409,'ALREADY_LINKED');
        this.db.prepare('UPDATE users SET provider=?, '+column+'=? WHERE id=?').run(provider,subject,id);
        this.db.prepare('DELETE FROM sessions WHERE userId=?').run(id);
      } else if (!existing) {
        const name = nameOf(body.username);
        if (!allowed(name)) throw new ApiError(400,'INVALID_USERNAME');
        const result = this.db.prepare(`INSERT INTO users
          (id,username,canonical,provider,createdAt,termsAcceptedAt,privacyPolicyVersion,wallet,${column})
          VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(canonical) DO NOTHING`)
          .run(id,name,canonical(name),provider,now,Math.min(now,body.termsAcceptedAt as number),policy,JSON.stringify(INITIAL_WALLET_STATE),subject);
        if (!result.changes) throw new ApiError(409,'USERNAME_TAKEN');
      }
      this.db.prepare('UPDATE users SET termsAcceptedAt=?,privacyPolicyVersion=? WHERE id=? AND privacyPolicyVersion<>?')
        .run(now,policy,id,policy);
      const nonce = randomBytes(32).toString('base64url');
      const session = nonce+'.'+this.sign(nonce);
      this.db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
      this.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash(session),id,now+(provider==='guest'?3650:90)*86400000);
      return {...profile(this.user(id)!),token:session};
    });
  }
  claim(id:string,now=Date.now()) {
    return this.transaction(() => {
      const wallet = profile(this.user(id)!).wallet;
      const bonus = getFreeBonusStatus(wallet.lastFreeClaimAt,now);
      if (!bonus.ready) throw new ApiError(409,'BONUS_COOLDOWN');
      wallet.chips += bonus.chips;
      wallet.lastFreeClaimAt = now;
      this.db.prepare('UPDATE users SET wallet=? WHERE id=?').run(JSON.stringify(wallet),id);
      this.enqueue(id,'bonus',now+FREE_BONUS_COOLDOWN_MS,'/?bonus=1');
      return profile(this.user(id)!);
    });
  }
  enqueue(id:string,kind:string,due:number,url:string) {
    this.db.prepare(`INSERT OR REPLACE INTO push_jobs(subscriptionId,kind,due,url)
      SELECT id,?,?,? FROM push_subscriptions WHERE userId=? AND json_extract(preferences,?)=1`)
      .run(kind,due,url,id,'$.'+kind);
  }
  enter(matchId:string,seats:Participant[]) {
    this.transaction(() => {
      for (const seat of seats) {
        if (!seat.userId) continue;
        const user = this.user(seat.userId);
        if (!user) throw new ApiError(403,'ACCOUNT_REMOVED');
        const {wallet} = profile(user);
        const table = CASINO_TABLES.find(t=>t.id===(seat.tableId ?? wallet.selectedTableId));
        if (!table || table.minLevel>wallet.level || wallet.chips<table.entryFee) throw new ApiError(409,'TABLE_UNAVAILABLE');
        wallet.chips -= table.entryFee;
        wallet.totalChipsSpent += table.entryFee;
        wallet.selectedTableId = table.id;
        this.db.prepare('UPDATE users SET wallet=? WHERE id=?').run(JSON.stringify(wallet),user.id);
        this.db.prepare('INSERT INTO results(matchId,userId,tableId,stake) VALUES(?,?,?,?)').run(matchId,user.id,table.id,table.entryFee);
      }
    });
  }
  settle(game:GameState,seats:Participant[]) {
    if (game.phase!=='MATCH_END') return;
    const ranking = game.players.slice().sort((a,b)=>Number(a.eliminated)-Number(b.eliminated)||a.totalScore-b.totalScore);
    const elo = computeEloDeltas(game.players.map(({id,elo,totalScore})=>({id,elo,score:totalScore})));
    this.transaction(() => {
      for (const seat of seats) {
        if (!seat.userId) continue;
        const entry = (this.db.prepare('UPDATE results SET settled=1 WHERE matchId=? AND userId=? AND settled=0 RETURNING tableId')
          .get(game.matchId,seat.userId) as {tableId:string}|undefined);
        if (!entry) continue;
        const user = this.user(seat.userId)!;
        const won = game.winnerId===seat.id;
        const {wallet} = computeMatchSettlement({
          matchId:game.matchId,wallet:profile(user).wallet,tableId:String(entry.tableId),won,
          placement:ranking.findIndex(p=>p.id===seat.id)+1,totalHands:game.rules.totalHands,
          handsWon:game.handHistory.filter(h=>h.closerId===seat.id).length,
          closedInHand:game.lastHandSummary?.closedInHand && game.lastHandSummary.closerId===seat.id
        });
        this.db.prepare('UPDATE users SET wallet=?,games=games+1,wins=wins+?,elo=max(800,elo+?) WHERE id=?')
          .run(JSON.stringify(wallet),Number(won),elo[seat.id]??0,user.id);
      }
    });
  }
}
