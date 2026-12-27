import * as webpush from 'web-push';
import { connect } from 'node:http2';
import { importPKCS8, SignJWT } from 'jose';
import { FREE_BONUS_COOLDOWN_MS } from '@ramino/shared';
import { Accounts, ApiError, hash, profile, type User } from './database.js';

const env = process.env;
const labels = {
  bonus:['🎁 Il tuo bonus da 300 fiche è pronto!', '🎁 Your 300-chip bonus is ready!'],
  invites:['Sei invitato a una stanza privata', 'Private room invitation'],
  daily:['Ti aspettano le missioni giornaliere!', 'Your daily missions await!'],
  turn:['È il tuo turno', 'Your turn']
};
type Delivery = {
  id:string; platform:string; destination:string; kind:keyof typeof labels; lang:string;
  due:number; url:string; retry:number; timezone:string;
};
function local(now:number,timezone:string) {
  const formatter = new Intl.DateTimeFormat('sv-SE',{timeZone:timezone,dateStyle:'short',timeStyle:'short'});
  const [date,time] = formatter.format(now).split(' ');
  return {date:date!,hour:Number(time?.slice(0,2))};
}
function destination(body:Record<string,unknown>) {
  if (body.platform==='web') {
    const sub = body.subscription as webpush.PushSubscription|undefined;
    try {
      const url = new URL(sub!.endpoint);
      const host = url.hostname;
      if (url.protocol==='https:' && !url.port && !url.username && !url.password &&
          (['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(host)
            || host.endsWith('.notify.windows.com') || host.endsWith('.push.apple.com'))
          && /^[\w-]{87}=?$/.test(sub!.keys.p256dh) && /^[\w-]{22}={0,2}$/.test(sub!.keys.auth)) {
        return {id:hash(url.href),payload:JSON.stringify({endpoint:url.href,keys:sub!.keys})};
      }
    } catch { /* Invalid subscription */ }
  } else if (typeof body.token==='string' && (
    (body.platform==='ios' && /^[a-f\d]{64}$/i.test(body.token)) ||
    (body.platform==='android' && /^[\w:-]{20,4096}$/.test(body.token)))) {
    return {id:hash(body.token),payload:body.token};
  }
  throw new ApiError(400,'INVALID_SUBSCRIPTION');
}

export function subscription(accounts:Accounts,user:User,body:Record<string,unknown>,remove:boolean) {
  const db = accounts.db;
  const {id,payload} = destination(body);
  if (remove) {
    db.prepare('DELETE FROM push_subscriptions WHERE id=? AND userId=?').run(id,user.id);
    return;
  }
  const prefs = body.preferences as Record<string,unknown>;
  if (!prefs || Object.keys(labels).some(key=>typeof prefs[key]!=='boolean')) throw new ApiError(400,'INVALID_PREFERENCES');
  const timezone = String(body.timezone ?? 'UTC');
  try { local(Date.now(),timezone); } catch { throw new ApiError(400,'INVALID_TIMEZONE'); }
  accounts.transaction(()=>{
    const result = db.prepare(`INSERT INTO push_subscriptions(id,userId,platform,destination,preferences,timezone,lang)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET preferences=excluded.preferences,
      timezone=excluded.timezone, lang=excluded.lang,destination=excluded.destination WHERE userId=excluded.userId`)
      .run(id,user.id,String(body.platform),payload,JSON.stringify(prefs),timezone,body.lang==='en'?'en':'it');
    if (!result.changes) throw new ApiError(409,'SUBSCRIPTION_IN_USE');
    db.prepare(`DELETE FROM push_jobs WHERE subscriptionId=? AND json_extract(?, '$.'||kind)<>1`).run(id,JSON.stringify(prefs));
    const due = profile(user).wallet.lastFreeClaimAt + FREE_BONUS_COOLDOWN_MS;
    if (prefs.bonus && due>Date.now()) db.prepare(`INSERT OR IGNORE INTO push_jobs(subscriptionId,kind,due,url)
      VALUES (?,'bonus',?,'/?bonus=1')`).run(id,due);
  });
}

let cachedAccess = {token:'',expires:0};
async function accessToken() {
  const now = Date.now();
  if (cachedAccess.expires>now) return cachedAccess.token;
  const audience = 'https://oauth2.googleapis.com/token';
  const key = await importPKCS8(env.FCM_PRIVATE_KEY!.replace(/\\n/g,'\n'),'RS256');
  const assertion = await new SignJWT({scope:'https://www.googleapis.com/auth/firebase.messaging'})
    .setProtectedHeader({alg:'RS256'}).setIssuedAt().setIssuer(env.FCM_CLIENT_EMAIL!)
    .setAudience(audience).setExpirationTime('1h').sign(key);
  const response = await fetch(audience,{method:'POST',signal:AbortSignal.timeout(8000),
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
  if (!response.ok) throw new Error('FCM unavailable');
  const data = await response.json() as {access_token:string};
  cachedAccess = {token:data.access_token,expires:now+3300000};
  return cachedAccess.token;
}

async function deliver(job:Delivery):Promise<'done'|'expired'> {
  const message = {title:'Ramino Pokerato',body:labels[job.kind][job.lang==='en'?1:0]!,url:job.url};
  if (job.platform==='web') {
    try {
      await webpush.sendNotification(JSON.parse(job.destination),JSON.stringify(message),{
        TTL:job.kind==='turn'?20:3600,timeout:8000,
        vapidDetails:{subject:env.VAPID_SUBJECT!,publicKey:env.VAPID_PUBLIC_KEY!,privateKey:env.VAPID_PRIVATE_KEY!}
      });
    } catch (e) {
      if ([404,410].includes((e as webpush.WebPushError).statusCode)) return 'expired';
      throw e;
    }
  } else if (job.platform==='android') {
    const response = await fetch('https://fcm.googleapis.com/v1/projects/'+env.FCM_PROJECT_ID+'/messages:send',{
      method:'POST',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+await accessToken(),'Content-Type':'application/json'},
      body:JSON.stringify({message:{token:job.destination,data:{url:message.url},
        notification:{title:message.title,body:message.body},android:{ttl:job.kind==='turn'?'20s':'3600s'}}})
    });
    if (!response.ok) {
      if (response.status===404 && (await response.text()).includes('UNREGISTERED')) return 'expired';
      throw new Error('FCM unavailable');
    }
  } else {
    const key = await importPKCS8(env.APNS_PRIVATE_KEY!.replace(/\\n/g,'\n'),'ES256');
    const jwt = await new SignJWT({}).setProtectedHeader({alg:'ES256',kid:env.APNS_KEY_ID!})
      .setIssuedAt().setIssuer(env.APNS_TEAM_ID!).sign(key);
    const client = connect(env.APNS_SANDBOX==='true'?'https://api.sandbox.push.apple.com':'https://api.push.apple.com');
    try {
      return await new Promise<'done'|'expired'>((resolve,reject)=>{
        client.on('error',reject);
        client.setTimeout(8000,()=>reject(new Error('APNs timeout')));
        const request = client.request({':method':'POST',':path':'/3/device/'+job.destination,
          authorization:'bearer '+jwt,'apns-topic':env.APNS_TOPIC!,'apns-push-type':'alert',
          'apns-expiration':String(job.kind==='turn'?0:Math.floor(Date.now()/1000)+3600)});
        let status:number|undefined;
        let result = '';
        request.on('response',headers=>{status=headers[':status'];});
        request.on('data',chunk=>{result+=String(chunk);});
        request.on('error',reject);
        request.on('end',()=>{
          if (status===200) resolve('done');
          else if (status===410 || result.includes('BadDeviceToken')) resolve('expired');
          else reject(new Error('APNs unavailable'));
        });
        request.end(JSON.stringify({aps:{alert:{title:message.title,body:message.body},sound:'default'},url:message.url}));
      });
    } finally { client.destroy(); }
  }
  return 'done';
}

export class PushQueue {
  private timer?:NodeJS.Timeout;
  private minute = -1;
  private running = false;
  private closed = false;
  constructor(private accounts:Accounts,private send=deliver) {}
  start() {
    this.timer = setInterval(()=>{void this.tick().catch(()=>console.warn('Push queue unavailable'));},1000);
    this.timer.unref();
  }
  stop() { this.closed=true; clearInterval(this.timer); }
  async tick(now=Date.now()) {
    if (this.running || this.closed) return;
    this.running = true;
    const db = this.accounts.db;
    try {
      if (this.minute!==Math.floor(now/60000)) {
        this.minute = Math.floor(now/60000);
        const subscriptions = (db.prepare(`SELECT id,timezone,lastDaily FROM push_subscriptions WHERE json_extract(preferences,'$.daily')=1`).all() as {id:string;timezone:string;lastDaily:string|null}[]);
        for (const sub of subscriptions) {
          const {date,hour} = local(now,String(sub.timezone));
          if (hour<9 || hour>=22 || (sub.lastDaily && String(sub.lastDaily)>=date)) continue;
          this.accounts.transaction(()=>{
            db.prepare('UPDATE push_subscriptions SET lastDaily=? WHERE id=?').run(date,String(sub.id));
            db.prepare(`INSERT OR REPLACE INTO push_jobs(subscriptionId,kind,due,url) VALUES (?,'daily',?,'/')`).run(String(sub.id),now);
          });
        }
      }
      const jobs = db.prepare(`SELECT * FROM push_jobs JOIN push_subscriptions ON subscriptionId=id
        WHERE delivered=0 AND due<=? AND retry<=? ORDER BY due LIMIT 20`).all(now,now) as Delivery[];
      await Promise.all(jobs.map(async job=>{
        const where = ' WHERE subscriptionId=? AND kind=? AND due=?';
        const args = [job.id,job.kind,job.due];
        const {hour} = local(now,job.timezone);
        if ((job.kind==='daily' && (hour<9 || hour>=22)) || (job.kind==='turn' && now-job.due>20000)
          || (job.kind==='invites' && now-job.due>3600000)) {
          db.prepare('DELETE FROM push_jobs'+where).run(...args);
          return;
        }
        db.prepare('UPDATE push_jobs SET retry=?'+where).run(now+60000,...args);
        let result;
        try { result = await this.send(job); } catch { return; }
        if (this.closed) return;
        if (result==='expired') db.prepare('DELETE FROM push_subscriptions WHERE id=?').run(job.id);
        else db.prepare('UPDATE push_jobs SET delivered=1'+where).run(...args);
      }));
    } finally { this.running=false; }
  }
}
