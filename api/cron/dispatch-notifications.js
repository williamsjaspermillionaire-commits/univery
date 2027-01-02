const {authorized,readConfig,dispatchBatch}=require('../_lib/notification-dispatch.js');
async function tokenFor(config){
  const {GoogleAuth}=require('google-auth-library');
  const auth=new GoogleAuth({credentials:config.credentials,scopes:['https://www.googleapis.com/auth/firebase.messaging']});
  let timer;try{return await Promise.race([auth.getAccessToken(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('AUTH_TIMEOUT')),8000);})]);}finally{clearTimeout(timer);}
}
module.exports=async function dispatchNotifications(req,res){
  const reply=(status,body)=>{res.status(status).setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(body));};
  if(!['GET','POST'].includes(req.method))return reply(405,{error:'Method not allowed.'});
  if(!authorized(req.headers.authorization,process.env.CRON_SECRET))return reply(401,{error:'Unauthorized.'});
  if(process.env.NOTIFICATIONS_DELIVERY_ENABLED!=='true')return reply(503,{error:'Notification delivery is not enabled.'});
  const config=readConfig(process.env);if(!config)return reply(503,{error:'Notification delivery configuration is incomplete.'});
  try{
    const token=await tokenFor(config);if(typeof token!=='string'||!token)throw new Error('AUTH_UNAVAILABLE');
    const result=await dispatchBatch({config,accessToken:token});return reply(result.settlement_errors?503:200,result);
  }catch{return reply(503,{error:'Notification delivery is temporarily unavailable.'});}
};
