// Verification only. This module never initializes a charge or changes payment status directly.
function createRecovery({supabaseRest,verifyWithPaystack,validateSuccessfulCharge,callFinalize}) {
 return async function recover(transaction,actorId) {
  const check=await supabaseRest('rpc/begin_payment_reconciliation',{method:'POST',body:{p_reference:transaction.reference,p_actor_id:actorId}});
  if(!check)return {http:429,status:'pending',message:'A payment check is already in progress. Wait 30 seconds before checking again.'};
  let outcome='unavailable';let result;
  try {
   const charge=await verifyWithPaystack(transaction.reference);
   if(charge.status!=='success'){
    const failed=['failed','abandoned','reversed'].includes(charge.status);outcome=failed?'provider_failed':'provider_pending';
    result={http:200,status:failed?'unconfirmed':'pending',message:failed?'The provider has not confirmed a successful payment. If you were debited, contact support with your payment reference before paying again.':'Payment is still awaiting provider confirmation. Check again shortly; avoid paying twice.'};
   }else if(!validateSuccessfulCharge(charge,transaction)){
    outcome='mismatch';result={http:409,status:'review_required',message:'Payment details do not match this order. Contact support with your reference; do not pay again.'};
   }else{
    try{
     const orders=await supabaseRest('orders?select=id,customer_id,total_kobo,payment_status,status&id=eq.'+encodeURIComponent(transaction.order_id)+'&limit=1');
     const order=orders?.[0];
     if(!order||order.customer_id!==transaction.customer_id||String(order.total_kobo)!==String(transaction.amount_kobo))throw new Error('Order mismatch');
     if(!(transaction.status==='success'&&['paid','refunded'].includes(order.payment_status)))await callFinalize(transaction.reference);
     outcome='confirmed';result={http:200,status:'paid',orderId:transaction.order_id,message:'Payment confirmed. Check the order for fulfilment or refund updates.'};}
    catch{outcome='manual_review';result={http:409,status:'review_required',message:'The provider confirmed a payment, but the order needs reconciliation. Contact support with your reference; do not pay again.'};}
   }
  }catch{result={http:503,status:'unavailable',message:'The payment provider could not be checked. Your payment status has not been changed. Try again shortly or contact support if debited.'};}
  // An audit failure must never turn provider acceptance into an unverified local success.
  try{await supabaseRest('rpc/finish_payment_reconciliation',{method:'POST',body:{p_check_id:check,p_outcome:outcome}});}
  catch{return {http:503,status:'unavailable',message:'The payment check could not be recorded. Refresh Orders before taking further action.'};}
  return result;
 };
}
module.exports={createRecovery};
