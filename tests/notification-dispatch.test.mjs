import test from 'node:test';import assert from 'node:assert/strict';import{createRequire}from'node:module';const require=createRequire(import.meta.url);
const {authorized,readConfig,retryDelay,classify,dispatchBatch}=require('../api/_lib/notification-dispatch.js');
const config={projectId:'univery-qa-sender',base:'https://univery-qa.invalid',appOrigin:'https://univery-qa.invalid',serviceKey:'synthetic-fixture-not-a-credential'};
const job={job_id:'40000000-0000-4000-8000-000000000001',lease_id:'50000000-0000-4000-8000-000000000001',notification_id:'60000000-0000-4000-8000-000000000001',device_token:'synthetic-fixture-device-token',kind:'order_status',attempt:1};
function fixture({status=200,body,permission={allowed:true},throwNetwork=false,settled=true,jobs=[job],retryAfter=null}={}){
 const calls=[];const fetchImpl=async(url,options)=>{const payload=JSON.parse(options.body);calls.push({url,payload});
 if(url.endsWith('/record_notification_sender_health'))return new Response('null',{status:200});
 if(url.endsWith('/claim_notification_delivery_jobs'))return Response.json(jobs);
 if(url.endsWith('/authorize_notification_delivery_job'))return Response.json(permission);
 if(url.endsWith('/settle_notification_delivery_job'))return Response.json(settled);
 if(throwNetwork)throw new Error('Synthetic unreachable provider');
 return Response.json(body??{name:'projects/univery-qa-sender/messages/synthetic-message'}, {status,headers:retryAfter?{'retry-after':retryAfter}:{}});
 };return {calls,fetchImpl};
}
test('cron authentication rejects missing, short, unequal and multibyte-length mismatches',()=>{
 const key='synthetic-qa-cron-authorization-string';assert.equal(authorized('Bearer '+key,key),true);for(const [header,secret]of[['',key],['Bearer x',key],['Bearer '+key,'short'],['Bearer '+'é'.repeat(18),key]])assert.equal(authorized(header,secret),false);
});
test('sender config fails closed for absent credentials, malformed JSON and non-Google token endpoints',()=>{
 for(const env of [undefined,{}, {FCM_SERVICE_ACCOUNT_JSON:'null'},{FCM_SERVICE_ACCOUNT_JSON:'[]'},{FCM_SERVICE_ACCOUNT_JSON:'not json'}])assert.equal(readConfig(env),null);
 const credentials={type:'service_account',project_id:config.projectId,client_email:'synthetic@univery-qa-sender.iam.gserviceaccount.com',private_key:'SYNTHETIC PLACEHOLDER BEGIN PRIVATE KEY NOT VALID KEY MATERIAL'};
 const env={FCM_PROJECT_ID:config.projectId,FCM_SERVICE_ACCOUNT_JSON:JSON.stringify(credentials),SUPABASE_URL:config.base,SUPABASE_SERVICE_ROLE_KEY:config.serviceKey,CRON_SECRET:'synthetic-qa-cron-authorization-string'};
 assert.equal(readConfig(env).projectId,config.projectId);assert.equal(readConfig({...env,FCM_PROJECT_ID:'different-project'}),null);assert.equal(readConfig({...env,UNIVERY_APP_ORIGIN:'http://univery-qa.invalid'}),null);assert.equal(readConfig({...env,FCM_SERVICE_ACCOUNT_JSON:JSON.stringify({...credentials,token_uri:'https://untrusted.invalid/token'})}),null);
});
test('provider acceptance sends a private data-only message and settles the exact leased job',async()=>{
 const f=fixture();const result=await dispatchBatch({config,accessToken:'synthetic-access-token',fetchImpl:f.fetchImpl});assert.equal(result.accepted,1);const send=f.calls.find(c=>c.url.includes('fcm.googleapis.com'));assert.equal(send.payload.message.notification,undefined);assert.equal(send.payload.message.data.notification_id,job.notification_id);assert.equal(send.payload.message.webpush.headers.Topic.length,32);assert.equal(send.payload.message.webpush.headers.TTL,'300');assert.ok(!JSON.stringify(result).includes(job.device_token));const settled=f.calls.find(c=>c.url.endsWith('/settle_notification_delivery_job')).payload;assert.equal(settled.p_lease_id,job.lease_id);assert.equal(settled.p_outcome,'sent');
});
test('revoked consent is rechecked just before sending and never contacts FCM',async()=>{
 const f=fixture({permission:{allowed:false,reason:'PREFERENCE_DISABLED'}});const result=await dispatchBatch({config,accessToken:'synthetic',fetchImpl:f.fetchImpl});assert.equal(result.skipped,1);assert.ok(f.calls.every(c=>!c.url.includes('fcm.googleapis.com')));
});
test('rate limits honor Retry-After, transient failures are bounded and device expiry is terminal',async()=>{
 const cases=[{status:429,body:{error:{status:'RESOURCE_EXHAUSTED'}},retryAfter:'120',outcome:'retry',code:'RESOURCE_EXHAUSTED'}, {status:404,body:{error:{details:[{'@type':'type.googleapis.com/google.firebase.fcm.v1.FcmError',errorCode:'UNREGISTERED'}]}},outcome:'failed',code:'UNREGISTERED'}, {status:503,body:{error:{status:'UNAVAILABLE'}},outcome:'retry',code:'UNAVAILABLE'}];
 for(const c of cases){const f=fixture(c);await dispatchBatch({config,accessToken:'synthetic',fetchImpl:f.fetchImpl});const settled=f.calls.find(x=>x.url.endsWith('/settle_notification_delivery_job')).payload;assert.equal(settled.p_outcome,c.outcome);assert.equal(settled.p_error_code,c.code);if(c.retryAfter)assert.equal(settled.p_delay_seconds,120);}
 const f=fixture({throwNetwork:true,jobs:[{...job,attempt:5}]});const result=await dispatchBatch({config,accessToken:'synthetic',fetchImpl:f.fetchImpl});assert.equal(result.failed,1);assert.ok(f.calls.some(c=>c.url.endsWith('/record_notification_sender_health')&&c.payload.p_ready===false));assert.equal(retryDelay(99,'999999'),3600);
});
test('failed database acknowledgement is reported separately and never counted as accepted',async()=>{
 const f=fixture({settled:false});const result=await dispatchBatch({config,accessToken:'synthetic',fetchImpl:f.fetchImpl});assert.equal(result.accepted,0);assert.equal(result.settlement_errors,1);
});
test('HTTP endpoint remains disabled without explicit authorized configuration',async()=>{
 const handler=require('../api/cron/dispatch-notifications.js');const original=process.env.CRON_SECRET;const enabled=process.env.NOTIFICATIONS_DELIVERY_ENABLED;process.env.CRON_SECRET='synthetic-qa-cron-authorization-string';delete process.env.NOTIFICATIONS_DELIVERY_ENABLED;
 try{const res={code:0,body:null,status(c){this.code=c;return this},setHeader(){return this},end(v){this.body=JSON.parse(v)}};await handler({method:'POST',headers:{authorization:'Bearer '+process.env.CRON_SECRET}},res);assert.equal(res.code,503);assert.match(res.body.error,/not enabled/);await handler({method:'POST',headers:{}},res);assert.equal(res.code,401);}finally{if(original===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=original;if(enabled===undefined)delete process.env.NOTIFICATIONS_DELIVERY_ENABLED;else process.env.NOTIFICATIONS_DELIVERY_ENABLED=enabled;}
});
