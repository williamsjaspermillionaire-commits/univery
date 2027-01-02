const crypto = require('node:crypto');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROJECT = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const OUTCOME_CODES = new Set(['UNREGISTERED','INVALID_ARGUMENT','UNAVAILABLE','RESOURCE_EXHAUSTED','AUTH_ERROR','NETWORK_ERROR']);
function authorized(header, secret) {
  const token = String(header || '').match(/^Bearer\s+(.+)$/i)?.[1] || '';
  const expected = Buffer.from(secret || ''); const actual = Buffer.from(token);
  return expected.length >= 32 && actual.length === expected.length && crypto.timingSafeEqual(actual,expected);
}
function readConfig(env) {
  if(!env||typeof env!=='object')return null;
  let credentials;
  try { credentials=JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON || '{}'); } catch { return null; }
  if(!credentials||typeof credentials!=='object'||Array.isArray(credentials)||credentials.universe_domain&&credentials.universe_domain!=='googleapis.com')return null;
  const projectId=env.FCM_PROJECT_ID;
  const origin=env.UNIVERY_APP_ORIGIN || 'https://univery.vercel.app';
  let appOrigin;
  try { appOrigin=new URL(origin);if(appOrigin.protocol!=='https:'||appOrigin.username||appOrigin.password||appOrigin.pathname!=='/'||appOrigin.search||appOrigin.hash)return null; } catch { return null; }
  if(!PROJECT.test(projectId||'')||credentials.type!=='service_account'||credentials.project_id!==projectId||typeof credentials.private_key!=='string'||!credentials.private_key.includes('BEGIN PRIVATE KEY')||typeof credentials.client_email!=='string'||!credentials.client_email.endsWith('.iam.gserviceaccount.com')||credentials.token_uri&&credentials.token_uri!=='https://oauth2.googleapis.com/token')return null;
  const base=String(env.SUPABASE_URL||env.VITE_SUPABASE_URL||'').replace(/\/$/,'');
  try {const url=new URL(base);if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return null;} catch{return null;}
  if(!env.SUPABASE_SERVICE_ROLE_KEY || String(env.CRON_SECRET||'').length<32)return null;
  return {projectId,credentials,appOrigin:appOrigin.origin,base,serviceKey:env.SUPABASE_SERVICE_ROLE_KEY};
}
function retryDelay(attempt,retryAfter,now=Date.now()) {
  let seconds=Number(retryAfter);
  if(!Number.isFinite(seconds)&&retryAfter)seconds=(Date.parse(retryAfter)-now)/1000;
  return Math.max(5,Math.min(3600,Math.ceil(Number.isFinite(seconds)&&seconds>0?seconds:30*2**Math.max(0,Math.min(attempt-1,5)))));
}
function classify(response,body,attempt) {
  const detail=body?.error?.details?.find(row=>row['@type']==='type.googleapis.com/google.firebase.fcm.v1.FcmError');
  const raw=detail?.errorCode||body?.error?.status;
  const code=OUTCOME_CODES.has(raw)?raw:response.status===401||response.status===403?'AUTH_ERROR':response.status===429?'RESOURCE_EXHAUSTED':response.status>=500?'UNAVAILABLE':'INVALID_ARGUMENT';
  const transient=['UNAVAILABLE','RESOURCE_EXHAUSTED','AUTH_ERROR'].includes(code);
  return {outcome:transient&&attempt<5?'retry':'failed',code,delay:retryDelay(attempt,response.headers.get('retry-after'))};
}
async function jsonRequest(fetchImpl,url,options) {
  const response=await fetchImpl(url,{...options,signal:AbortSignal.timeout(8000)});
  let data=null;try{data=await response.json();}catch{}
  return {response,data};
}
async function dispatchBatch({config,fetchImpl=fetch,accessToken,batchSize=5}) {
  const headers={apikey:config.serviceKey,Authorization:'Bearer '+config.serviceKey,'Content-Type':'application/json'};
  const rpc=async(name,body)=>{const {response,data}=await jsonRequest(fetchImpl,config.base+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(body)});if(!response.ok)throw new Error('DELIVERY_STORE_UNAVAILABLE');return data;};
  await rpc('record_notification_sender_health',{p_ready:true,p_project_id:config.projectId,p_error_code:null});
  const jobs=await rpc('claim_notification_delivery_jobs',{p_limit:Math.max(1,Math.min(Number.isInteger(batchSize)?batchSize:5,5))});
  if(!Array.isArray(jobs)||jobs.length>5)throw new Error('INVALID_JOB_BATCH');
  const result={claimed:jobs.length,accepted:0,retried:0,failed:0,skipped:0,settlement_errors:0};let providerFailed=false;
  await Promise.all(jobs.map(async job=>{
    if(!UUID.test(job.job_id||'')||!UUID.test(job.lease_id||'')||!UUID.test(job.notification_id||'')||!Number.isInteger(job.attempt)||job.attempt<1||job.attempt>5){result.settlement_errors++;return;}
    let outcome='retry',code='NETWORK_ERROR',delay=retryDelay(job.attempt);
    try{
      if(typeof job.device_token!=='string'||!job.device_token||job.device_token.length>4096){outcome='failed';code='INVALID_ARGUMENT';}else{
      const permission=await rpc('authorize_notification_delivery_job',{p_job_id:job.job_id,p_lease_id:job.lease_id});
      if(permission?.allowed!==true){
        const allowedCodes=new Set(['PREFERENCE_DISABLED','CATEGORY_DISABLED','ACCOUNT_UNAVAILABLE','INVALID_PREFERENCES','QUIET_HOURS']);
        code=allowedCodes.has(permission?.reason)?permission.reason:'PREFERENCE_DISABLED';
        outcome=permission?.defer_until?'retry':'skipped';
        delay=permission?.defer_until?Math.max(5,Math.ceil((Date.parse(permission.defer_until)-Date.now())/1000)):30;
        if(!Number.isFinite(delay))delay=3600;
      }else{
      const payload={message:{token:job.device_token,data:{notification_id:job.notification_id,kind:String(job.kind||'general').slice(0,100),url:config.appOrigin+'/?source=notification'},webpush:{headers:{TTL:'300',Topic:job.notification_id.replaceAll('-','')}}}};
      const {response,data}=await jsonRequest(fetchImpl,`https://fcm.googleapis.com/v1/projects/${config.projectId}/messages:send`,{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify(payload)});
      if(response.ok&&typeof data?.name==='string'&&data.name.startsWith('projects/'+config.projectId+'/messages/')&&data.name.length>('projects/'+config.projectId+'/messages/').length){outcome='sent';code=null;}else{const decision=classify(response,data,job.attempt);outcome=decision.outcome;code=decision.code;delay=decision.delay;if(['AUTH_ERROR','UNAVAILABLE','RESOURCE_EXHAUSTED'].includes(code))providerFailed=true;}
      }}
    }catch{outcome=job.attempt>=5?'failed':'retry';providerFailed=true;}
    try{
      const settled=await rpc('settle_notification_delivery_job',{p_job_id:job.job_id,p_lease_id:job.lease_id,p_outcome:outcome,p_error_code:code,p_delay_seconds:delay});
      if(settled!==true){result.settlement_errors++;return;}
      if(outcome==='sent')result.accepted++;else if(outcome==='retry')result.retried++;else if(outcome==='skipped')result.skipped++;else result.failed++;
    }catch{result.settlement_errors++;}
  }));
  if(providerFailed&&result.accepted===0)await rpc('record_notification_sender_health',{p_ready:false,p_project_id:config.projectId,p_error_code:'AUTH_ERROR'});
  return result;
}
module.exports={authorized,readConfig,retryDelay,classify,dispatchBatch};
