const payment=require('../_lib/paystack');
const {createRecovery}=require('../_lib/payment-recovery');
module.exports=async function reconcilePaystack(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return payment.sendJson(res,405,{error:'Method not allowed.'});
 try{
  const user=await payment.authenticate(req);const body=await payment.readJsonBody(req);const reference=String(body.reference||'').trim();
  if(!/^UNI-[A-Z0-9-]{10,80}$/i.test(reference))return payment.sendJson(res,400,{error:'A valid payment reference is required.'});
  // Authorize using the caller JWT, never the service-role identity.
  const transaction=await payment.supabaseRest('rpc/admin_payment_reconciliation_reference',{method:'POST',headers:{Authorization:req.headers.authorization},body:{p_reference:reference}});
  if(!transaction)return payment.sendJson(res,404,{error:'Payment attempt not found.'});
  const result=await createRecovery(payment)(transaction,user.id);
  return payment.sendJson(res,result.http,{...result,http:undefined,reference});
 }catch(error){return payment.sendJson(res,[401,403].includes(error.statusCode)?error.statusCode:503,{error:[401,403].includes(error.statusCode)?'Finance permission and an active session are required.':'Reconciliation is unavailable. No payment has been marked paid manually.'});}
};
