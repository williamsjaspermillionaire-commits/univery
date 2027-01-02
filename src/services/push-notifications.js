import { firebaseApp, enablePushNotifications, getExistingPushToken, listenForForegroundPush } from '../firebase.js';
export function createPushNotificationService(supabase, {app=firebaseApp,enable=enablePushNotifications,existing=getExistingPushToken,listen=listenForForegroundPush}={}) {
  if (!supabase) throw new Error('UNIVERY backend is not configured.');
  async function user(){const {data,error}=await supabase.auth.getUser();if(error)throw error;if(!data?.user)throw new Error('Sign in before managing notifications.');return data.user;}
  async function setConsent(id,enabled){const {error}=await supabase.from('notification_preferences').upsert({user_id:id,push_enabled:enabled,updated_at:new Date().toISOString()},{onConflict:'user_id'});if(error)throw error;}
  async function register({explicit=false}={}){
    const owner=await user();
    let response;
    try { response=explicit?await enable():{token:await existing(),permission:typeof Notification==='undefined'?'unsupported':Notification.permission}; }
    catch { throw new Error(explicit?'Could not register notifications on this device. Check browser notification permission and try again.':'Could not refresh notification registration.'); }
    if(!response.token)return {permission:response.permission,enabled:false};
    const now=new Date().toISOString();const row={user_id:owner.id,token:response.token,platform:'web',updated_at:now,last_seen_at:now};
    if(explicit)row.disabled_at=null;
    const {error}=await supabase.from('push_subscriptions').upsert(row,{onConflict:'token'});if(error)throw error;
    if(explicit)await setConsent(owner.id,true);
    return {permission:response.permission,enabled:true};
  }
  async function subscribe(){return register({explicit:true});}
  async function refresh(){const result=await register();return {...result,refreshed:result.enabled===true};}
  async function getStatus(){
    const initialOwnerId=(await user()).id;
    const [token,status]=await Promise.all([existing(),supabase.rpc('get_my_push_delivery_status')]);
    if(status.error)throw new Error('Push sending status is not available yet.');
    const data=status.data;
    if(!data||typeof data!=='object'||![data.device_count,data.pending_count,data.failed_count].every(value=>(typeof value==='number'||typeof value==='string'&&/^\d+$/.test(value))&&Number.isSafeInteger(Number(value))&&Number(value)>=0))throw new Error('Push sending status could not be verified.');
    let registered=false;
    if(token){const owner=await user();if(owner.id!==initialOwnerId)throw new Error('Account changed. Please retry.');const {data:row,error}=await supabase.from('push_subscriptions').select('id').eq('user_id',owner.id).eq('token',token).is('disabled_at',null).maybeSingle();if(error)throw error;registered=!!row;}
    const enabled=registered&&data.consented===true;
    return {enabled,count:Number(data.device_count),deliveryEnabled:enabled&&data.delivery_enabled===true&&data.project_id===app.options.projectId,lastAcceptedAt:data.last_accepted_at||null,pendingCount:Number(data.pending_count||0),failedCount:Number(data.failed_count||0)};
  }
  async function unsubscribe(){
    const owner=await user();const token=await existing();
    if(token){const {error}=await supabase.from('push_subscriptions').delete().eq('user_id',owner.id).eq('token',token);if(error)throw error;}
    const {data,error}=await supabase.from('push_subscriptions').select('id').eq('user_id',owner.id).is('disabled_at',null);if(error)throw error;
    if(!data?.length)await setConsent(owner.id,false);
    return {enabled:false,count:data?.length||0};
  }
  function onForeground(callback){return listen(callback);}
  return Object.freeze({subscribe,refresh,getStatus,unsubscribe,onForeground});
}
