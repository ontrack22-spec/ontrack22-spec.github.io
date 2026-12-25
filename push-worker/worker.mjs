import webPush from 'web-push';
const minute=60000,day=86400000, maxSubscriptions=10000;
const routePrefix='/v1';
const covers = [
 {host:'fcm.googleapis.com',path:'/fcm/send/'},
 {host:'updates.push.services.mozilla.com',path:'/wpush/'},
 {host:'web.push.apple.com',path:'/'},
];
const b64=/^[A-Za-z0-9_-]+$/;
function usableKey(value,bytes){
 return typeof value==='string'&&value.length===Math.ceil(bytes*4/3)&&b64.test(value)&&Buffer.from(value,'base64url').length===bytes;
}
export function cleanSubscription(raw){
 if(!raw||typeof raw.endpoint!=='string'||raw.endpoint.length>1800)return null;
 let u;try{u=new URL(raw.endpoint)}catch{return null}
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.search||
   !covers.some(x=>u.hostname===x.host&&u.pathname.startsWith(x.path)&&u.pathname.length>x.path.length))return null;
 if(!usableKey(raw.keys?.p256dh,65)||Buffer.from(raw.keys.p256dh,'base64url')[0]!==4||!usableKey(raw.keys?.auth,16))return null;
 return {endpoint:u.href,keys:{p256dh:raw.keys.p256dh,auth:raw.keys.auth}};
}
const enabled=env=>!!(env.DB&&env.PUSH_LIMIT&&usableKey(env.VAPID_PUBLIC_KEY,65)&&usableKey(env.VAPID_PRIVATE_KEY,32)&&/^mailto:[^\s@]+@[^\s@]+$/.test(env.VAPID_SUBJECT??''));
function headers(origin){return {'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':origin,'Vary':'Origin','Cache-Control':'no-store'}}
function reply(origin,body,status=200){return Response.json(body,{status,headers:headers(origin)})}
async function deviceId(request){
 const match=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization')??'');
 if(!match)return null;
 return Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1]))).toString('hex');
}
async function smallJson(request){
 if(!request.headers.get('content-type')?.startsWith('application/json')||!request.body)throw Error('json');
 const reader=request.body.getReader(); const parts=[];let size=0;
 for(;;){const result=await reader.read();if(result.done)break;size+=result.value.length;
  if(size>5000){await reader.cancel();throw Error('size')}parts.push(result.value);}
 return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
async function deliver(env,subscription,kind,dueAt){
 const payload=JSON.stringify({kind,...(kind==='maintenance'?{dueAt}: {})});
 const {endpoint,method,headers:pushHeaders,body}=webPush.generateRequestDetails(subscription,payload,{
  vapidDetails:{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY},
  TTL:kind==='test'?60:3600,urgency:'normal',topic:kind,
 });
 const response=await fetch(endpoint,{method,headers:pushHeaders,body,redirect:'error',signal:AbortSignal.timeout(6500)});
 return response.status;
}
async function handle(request,env,send=deliver,now=Date.now()){
 const origin=env.ONTRACK_ORIGIN;
 if(!origin||request.headers.get('Origin')!==origin)return new Response(null,{status:403});
 const path=new URL(request.url).pathname;
 if(!['/config','/subscription','/test'].some(x=>routePrefix+x===path))return reply(origin,{error:'not_found'},404);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers(origin),'Access-Control-Allow-Methods':'GET,PUT,POST,DELETE,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Max-Age':'600'}});
 if(!enabled(env))return reply(origin,{error:'unconfigured'},503);
 try{
  if(path==='/v1/config'&&request.method==='GET')return reply(origin,{publicKey:env.VAPID_PUBLIC_KEY});
  const ip=request.headers.get('CF-Connecting-IP')??'unknown';
  const limit=await env.PUSH_LIMIT.limit({key:'ontrack:'+ip});
  if(!limit.success)return reply(origin,{error:'try_later'},429);
  const id=await deviceId(request);if(!id)return reply(origin,{error:'unauthorized'},401);
  const db=env.DB;
  if(path==='/v1/subscription'&&request.method==='PUT'){
   let body;try{body=await smallJson(request)}catch{return reply(origin,{error:'invalid'},400)}
   const subscription=cleanSubscription(body?.subscription),dueAt=body?.dueAt;
   if(!subscription||!(dueAt===null||Number.isSafeInteger(dueAt)&&dueAt>=now+2*minute&&dueAt<=now+366*day))return reply(origin,{error:'invalid'},400);
   const item=await db.prepare('SELECT id FROM subscriptions WHERE endpoint=?').bind(subscription.endpoint).first();
   if(item&&item.id!==id)return reply(origin,{error:'reconnect'},409);
   if(!item){const count=await db.prepare('SELECT COUNT(*) AS n FROM subscriptions').first();if(count.n>=maxSubscriptions)return reply(origin,{error:'capacity'},503)}
   await db.prepare('INSERT INTO subscriptions(id,endpoint,p256dh,auth,due_at,next_attempt,attempts,updated) VALUES(?,?,?,?,?,?,0,?) ON CONFLICT(id) DO UPDATE SET endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth,due_at=excluded.due_at,next_attempt=excluded.next_attempt,attempts=0,updated=excluded.updated')
    .bind(id,subscription.endpoint,subscription.keys.p256dh,subscription.keys.auth,dueAt,dueAt,now).run();
   return reply(origin,{dueAt});
  }
  if(path==='/v1/subscription'&&request.method==='DELETE'){
   await db.prepare('DELETE FROM subscriptions WHERE id=?').bind(id).run();
   return reply(origin,{ok:true});
  }
  if(path==='/v1/test'&&request.method==='POST'){
   const row=await db.prepare('SELECT endpoint,p256dh,auth,last_test FROM subscriptions WHERE id=?').bind(id).first();
   if(!row)return reply(origin,{error:'not_registered'},404);
   const permitted=await db.prepare('UPDATE subscriptions SET last_test=? WHERE id=? AND (last_test IS NULL OR last_test<?) RETURNING id').bind(now,id,now-minute).first();
   if(!permitted)return reply(origin,{error:'try_later'},429);
   const code=await send(env,{endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth}},'test');
   if(code===404||code===410){await db.prepare('DELETE FROM subscriptions WHERE id=? AND endpoint=?').bind(id,row.endpoint).run();return reply(origin,{error:'not_registered'},404)}
   return code>=200&&code<300?reply(origin,{accepted:true}):reply(origin,{error:'push_failed'},502);
  }
  return reply(origin,{error:'not_found'},404);
 }catch{return reply(origin,{error:'unavailable'},503)}
}
async function runDue(env,send=deliver,now=Date.now()){
 if(!enabled(env))return;
 const db=env.DB;
 await db.prepare('DELETE FROM subscriptions WHERE (due_at IS NULL AND updated<?) OR due_at<?').bind(now-90*day,now-7*day).run();
 const {results}=await db.prepare('SELECT * FROM subscriptions WHERE next_attempt<=? ORDER BY next_attempt LIMIT 80').bind(now).all();
 for(let i=0;i<results.length;i+=8)await Promise.all(results.slice(i,i+8).map(async row=>{
  // Atomically claim this attempt, with a short lease if the worker aborts.
  const lease=now+10*minute;
  const claim=await db.prepare('UPDATE subscriptions SET next_attempt=? WHERE id=? AND next_attempt=? AND updated=? RETURNING id').bind(lease,row.id,row.next_attempt,row.updated).first();
  if(!claim)return;
  let code=0;try{code=await send(env,{endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth}},'maintenance',row.due_at)}catch{}
  const clause=' WHERE id=? AND next_attempt=? AND updated=?';
  if(code===404||code===410){await db.prepare('DELETE FROM subscriptions'+clause).bind(row.id,lease,row.updated).run();return;}
  if(code>=200&&code<300||row.attempts>=4){
   await db.prepare('UPDATE subscriptions SET next_attempt=NULL,due_at=NULL,updated=?'+clause).bind(now,row.id,lease,row.updated).run();return;
  }
  await db.prepare('UPDATE subscriptions SET next_attempt=?,attempts=attempts+1'+clause).bind(now+Math.min(120,10*2**row.attempts)*minute,row.id,lease,row.updated).run();
 }));
}
export {handle,runDue};
export default {fetch(request,env){return handle(request,env)},scheduled(_event,env,ctx){ctx.waitUntil(runDue(env))}};
