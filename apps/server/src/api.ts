import type { IncomingMessage, ServerResponse } from 'node:http';
import { Accounts, allowed, ApiError, audiences, canonical, identity, nameOf, policy, production, profile } from './database.js';
import { legal } from './legal.js';
import { subscription } from './push.js';

export function routes(accounts:Accounts,read:(req:IncomingMessage)=>Promise<Record<string,unknown>>,deleted:(id:string)=>void) {
  const db = accounts.db;
  const attempts = new Map<string,{count:number;until:number}>();
  return async (req:IncomingMessage,res:ServerResponse,url:URL)=>{
    function reply(data:unknown,status=200) {
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(data));
      return true;
    }
    const path = url.pathname;
    const method = req.method;
    const page = legal(url);
    if (method==='GET' && page) {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"});
      res.end(page);
      return true;
    }
    if (method==='GET' && path==='/api/config') return reply({
      privacyPolicyVersion:policy,vapidPublicKey:process.env.VAPID_PUBLIC_KEY ?? '',
      googleClientId:audiences('google')[0] ?? '', appleClientId:audiences('apple')[0] ?? '',accountsEnabled:accounts.enabled,storage:accounts.storage
    });
    if (!/^\/api\/(auth\/|account\b|bonus$|push$)/.test(path)) return false;
    try {
      if (!accounts.enabled) throw new ApiError(503,'ACCOUNTS_UNAVAILABLE');
      const body = method==='GET'?{}:await read(req);
      if (!body || typeof body!=='object' || Array.isArray(body)) throw new ApiError(400,'INVALID_BODY');
      const bearer = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
      const provider = path.startsWith('/api/auth/') ? path.slice(10) : '';
      if (method==='POST' && (provider==='google'||provider==='apple'||provider==='guest')) {
        const ip = req.socket.remoteAddress ?? '';
        const now = Date.now();
        if (attempts.size>5000) for (const [key,x] of attempts) if (x.until<=now) attempts.delete(key);
        let limit = attempts.get(ip);
        if (!limit || limit.until<=now) {
          limit = {count:0,until:now+60000};
          attempts.set(ip,limit);
        }
        if (++limit.count>60) throw new ApiError(429,'RATE_LIMIT');
        const sub = await identity(provider,body.idToken);
        return reply(accounts.login(provider,sub,body,bearer));
      }
      if ((path==='/api/account/check' && method==='GET') || (path==='/api/account/register' && method==='POST')) {
        const normalized = nameOf(method==='GET'?url.searchParams.get('username'):body.username);
        const accountId = String(method==='GET'?url.searchParams.get('accountId')??'':body.accountId??'');
        const key = canonical(normalized);
        const owner = (db.prepare('SELECT accountId FROM legacy_names WHERE canonical=?').get(key) as {accountId:string}|undefined);
        const taken = (db.prepare('SELECT id FROM users WHERE canonical=?').get(key) as {id:string}|undefined) || (owner && owner.accountId!==accountId);
        const reason = !allowed(normalized)?'INVALID_USERNAME':taken?'USERNAME_TAKEN':undefined;
        if (method==='GET') return reply({available:!reason,normalized,reason});
        // Compatibility for local clients only. This namespace never creates a user or a session.
        if (production) throw new ApiError(410,'USE_AUTH');
        if (reason || !accountId) throw new ApiError(taken?409:400,reason??'INVALID_ID');
        db.prepare('INSERT OR REPLACE INTO legacy_names VALUES(?,?)').run(accountId,key);
        return reply({ok:true,username:normalized,provider:body.provider,accountId});
      }
      const user = accounts.authenticate(bearer);
      if (path==='/api/account' && method==='GET') return reply(profile(user));
      if (path==='/api/account' && method==='DELETE') {
        db.prepare('DELETE FROM users WHERE id=?').run(user.id);
        deleted(user.id);
        return reply({ok:true});
      }
      if (path==='/api/bonus' && method==='POST') return reply(accounts.claim(user.id));
      if (path==='/api/push' && (method==='POST'||method==='DELETE')) {
        subscription(accounts,user,body,method==='DELETE');
        return reply({ok:true});
      }
      return reply({error:'NOT_FOUND'},404);
    } catch (e) {
      if (e instanceof ApiError) return reply({ok:false,error:e.message,code:e.message},e.status);
      return reply({error:'SERVER_ERROR'},500);
    }
  };
}
