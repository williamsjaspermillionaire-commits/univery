const payment = require('../_lib/paystack');
const {createRecovery} = require('../_lib/payment-recovery');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
module.exports=async function verifyPaystack(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return payment.sendJson(res,405,{error:'Method not allowed.'});
 try{
  const user=await payment.authenticate(req);const body=await payment.readJsonBody(req);
  const reference=String(body.reference||'').trim(),orderId=String(body.orderId||'').trim();
  if((!!reference===!!orderId)||(reference&&!/^UNI-[A-Z0-9-]{10,80}$/i.test(reference))||(orderId&&!uuid.test(orderId)))return payment.sendJson(res,400,{error:'A valid payment reference or order is required.'});
  const filter=reference?'reference=eq.'+encodeURIComponent(reference):'order_id=eq.'+encodeURIComponent(orderId);
  const rows=await payment.supabaseRest('payment_transactions?select=id,order_id,customer_id,reference,amount_kobo,currency,status&'+filter+'&customer_id=eq.'+encodeURIComponent(user.id)+'&order=created_at.desc,id.desc&limit=1');
  const transaction=rows?.[0];
  if(!transaction)return payment.sendJson(res,404,{error:'No payment attempt was found for this order. If you were debited, contact support before paying again.'});
  // Validate against the provider even when the local attempt says failed/success.
  const result=await createRecovery(payment)(transaction,user.id);
  return payment.sendJson(res,result.http,{...result,http:undefined,reference:transaction.reference});
 }catch(error){return payment.sendJson(res,[401,403].includes(error.statusCode)?error.statusCode:503,{error:[401,403].includes(error.statusCode)?'Sign in again to check this payment.':'Payment verification is unavailable. Your payment status has not been changed.'});}
};
