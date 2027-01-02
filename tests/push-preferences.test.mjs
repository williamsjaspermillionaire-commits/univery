import test from 'node:test';import assert from 'node:assert/strict';
import {createPushNotificationService} from '../src/services/push-notifications.js';
function fixture({project='qa-firebase',senderReady=true}={}){
 const owner={id:'qa-user'};const rows={push_subscriptions:[],notification_preferences:[]};const writes=[];let permissionCalls=0;
 const client={auth:{async getUser(){return {data:{user:owner},error:null}}},async rpc(name){assert.equal(name,'get_my_push_delivery_status');return {data:{consented:rows.notification_preferences.find(r=>r.user_id===owner.id)?.push_enabled===true,delivery_enabled:senderReady,project_id:project,device_count:rows.push_subscriptions.filter(r=>r.user_id===owner.id&&!r.disabled_at).length,pending_count:0,failed_count:0,last_accepted_at:null},error:null}},from(table){let action='select',payload,filters=[],single=false;const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},is(k,v){filters.push(r=>(r[k]??null)===v);return q},upsert(row){action='upsert';payload=row;return q},delete(){action='delete';return q},maybeSingle(){single=true;return q},then(resolve,reject){
  const matching=r=>filters.every(f=>f(r));
  if(action==='upsert'){writes.push({table,payload});const index=rows[table].findIndex(r=>table==='push_subscriptions'?r.token===payload.token:r.user_id===payload.user_id);if(index>=0&&rows[table][index].user_id!==owner.id)return Promise.resolve({error:{message:'Owner mismatch'}}).then(resolve,reject);if(payload.user_id!==owner.id)return Promise.resolve({error:{message:'Wrong owner'}}).then(resolve,reject);if(index>=0)Object.assign(rows[table][index],payload);else rows[table].push({id:'qa-row-'+rows[table].length,...payload});}
  if(action==='delete')rows[table]=rows[table].filter(r=>!matching(r));
  const data=rows[table].filter(matching);return Promise.resolve({data:single?data[0]||null:data,error:null}).then(resolve,reject);
 }};return q}};
 const service=createPushNotificationService(client,{app:{options:{projectId:'qa-firebase'}},enable:async()=>{permissionCalls++;return {token:'synthetic-current-device',permission:'granted'}},existing:async()=> 'synthetic-current-device',listen:()=>()=>{}});
 return {service,rows,writes,owner,get permissionCalls(){return permissionCalls}};
}
test('only explicit registration records push consent and revives the selected device',async()=>{
 const f=fixture();await f.service.subscribe();assert.equal(f.permissionCalls,1);assert.equal(f.rows.notification_preferences[0].push_enabled,true);assert.equal(f.rows.push_subscriptions[0].disabled_at,null);const status=await f.service.getStatus();assert.equal(status.enabled,true);assert.equal(status.deliveryEnabled,true);
});
test('silent token refresh never enables consent or revives a disabled device',async()=>{
 const f=fixture();f.rows.push_subscriptions.push({id:'old',user_id:'qa-user',token:'synthetic-current-device',disabled_at:'2027-01-01'});await f.service.refresh();assert.equal(f.permissionCalls,0);assert.equal(f.rows.notification_preferences.length,0);assert.equal(f.rows.push_subscriptions[0].disabled_at,'2027-01-01');assert.equal((await f.service.getStatus()).enabled,false);
});
test('sender readiness is not claimed when its Firebase project mismatches this browser',async()=>{
 const f=fixture({project:'other-firebase'});await f.service.subscribe();const status=await f.service.getStatus();assert.equal(status.enabled,true);assert.equal(status.deliveryEnabled,false);
});
test('unsubscribing one device preserves other devices and their explicit account consent',async()=>{
 const f=fixture();await f.service.subscribe();f.rows.push_subscriptions.push({id:'other',user_id:'qa-user',token:'synthetic-other-device',disabled_at:null});await f.service.unsubscribe();assert.equal(f.rows.push_subscriptions.length,1);assert.equal(f.rows.notification_preferences[0].push_enabled,true);assert.equal((await f.service.getStatus()).enabled,false);
 const g=fixture();await g.service.subscribe();await g.service.unsubscribe();assert.equal(g.rows.notification_preferences[0].push_enabled,false);
});
test('a token bound to another account cannot be reassigned by registering it',async()=>{
 const f=fixture();f.rows.push_subscriptions.push({id:'foreign',user_id:'other-user',token:'synthetic-current-device'});await assert.rejects(f.service.subscribe(),e=>e.message==='Owner mismatch');assert.equal(f.rows.notification_preferences.length,0);assert.equal(f.rows.push_subscriptions[0].user_id,'other-user');
});
