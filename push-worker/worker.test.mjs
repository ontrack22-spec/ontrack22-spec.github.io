import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import webPush from 'web-push';
import {handle,runDue,cleanSubscription} from './worker.mjs';
const origin='https://ontrack22-spec.github.io';
const token='b'.repeat(64),now=Date.now();
const keys=webPush.generateVAPIDKeys();
const endpoint='https://fcm.googleapis.com/fcm/send/test-fixture';
const sub={endpoint,keys:{p256dh:keys.publicKey,auth:Buffer.alloc(16,7).toString('base64url')}};
function fixture(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){return {async first(){return sqlite.prepare(sql).get()},bind(...args){return {async first(){return sqlite.prepare(sql).get(...args)},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){return sqlite.prepare(sql).run(...args)}}}}}};
 const env={ONTRACK_ORIGIN:origin,DB,PUSH_LIMIT:{async limit(){return {success:true}}},VAPID_PUBLIC_KEY:keys.publicKey,VAPID_PRIVATE_KEY:keys.privateKey,VAPID_SUBJECT:'mailto:ops@example.com'};
 return {env,sqlite};
}
function request(path,method='GET',body,auth=token,from=origin){
 return new Request('https://ontrack-push.test/v1/'+path,{method,headers:{Origin:from,...(auth?{Authorization:'Bearer '+auth}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
}
test('only known HTTPS push services are allowed',()=>{
 assert(cleanSubscription(sub));for(const bad of ['http://fcm.googleapis.com/fcm/send/x','https://127.0.0.1/a','https://fcm.googleapis.com.example.com/fcm/send/x','https://fcm.googleapis.com/other/x','https://fcm.googleapis.com/fcm/send/x?target=test'])assert.equal(cleanSubscription({...sub,endpoint:bad}),null);
});
test('auth, exact origin, due dates, cancellation, one test a minute and required config',async()=>{
 const {env}=fixture();
 assert.equal((await handle(request('config','GET',undefined,null,'https://example.com'),env)).status,403);
 assert.equal((await handle(request('config'),{...env,VAPID_PRIVATE_KEY:''})).status,503);
 assert.deepEqual(await (await handle(request('config'),env)).json(),{publicKey:keys.publicKey});
 assert.equal((await handle(request('subscription','PUT',{subscription:sub,dueAt:now},null),env)).status,401);
 assert.equal((await handle(request('subscription','PUT',{subscription:sub,dueAt:now}),env)).status,400);
 const dueAt=now+600000;
 assert.deepEqual(await (await handle(request('subscription','PUT',{subscription:sub,dueAt}),env,undefined,now)).json(),{dueAt});
 assert.equal((await handle(request('subscription','PUT',{subscription:sub,dueAt},'d'.repeat(64)),env,undefined,now)).status,409);
 assert.equal((await handle(request('test','POST'),env,async(_e,d,k)=>{assert.deepEqual(d,sub);assert.equal(k,'test');return 201},now)).status,200);
 assert.equal((await handle(request('test','POST'),env,async()=>201,now+1000)).status,429);
 assert.equal((await handle(request('subscription','DELETE'),env)).status,200);
 assert.equal((await handle(request('test','POST'),env,async()=>201,now+60000)).status,404);
});
test('scheduled delivery, retry, dedupe, invalid endpoint cleanup',async()=>{
 const {env,sqlite}=fixture(),dueAt=now+600000;
 await handle(request('subscription','PUT',{subscription:sub,dueAt}),env,undefined,now);
 let sent=0;const delivering=async(_e,actual,kind,time)=>{sent++;assert.deepEqual(actual,sub);assert.equal(kind,'maintenance');assert.equal(time,dueAt);return sent===1?503:201};
 await runDue(env,delivering,dueAt-1);assert.equal(sent,0);
 await Promise.all([runDue(env,delivering,dueAt),runDue(env,delivering,dueAt)]);assert.equal(sent,1);
 await runDue(env,delivering,dueAt+600000);assert.equal(sent,2);
 await runDue(env,delivering,dueAt+600001);assert.equal(sent,2);
 assert.equal(sqlite.prepare('SELECT due_at FROM subscriptions').get().due_at,null);
 await handle(request('subscription','PUT',{subscription:sub,dueAt}),env,undefined,now);
 await runDue(env,async()=>410,dueAt);assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM subscriptions').get().n,0);
});
