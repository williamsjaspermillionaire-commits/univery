const labels={order_mismatch:'Order details mismatch',mismatch:'Provider details mismatch',manual_review:'Finalization needs review',paid_order_unconfirmed:'Paid attempt · order unconfirmed',refund_review:'Cancelled · refund review',failed:'Unsuccessful attempt',stale_pending:'Pending over 15 minutes',check_interrupted:'Check interrupted',verification_unavailable:'Provider unavailable',none:'No exception detected'};
const activeControllers=new WeakMap();
export async function renderAdminPayments({root,supabase,esc,date,money,section,tbl,tr,isCurrent:pageIsCurrent}){
 const controller={};activeControllers.set(root,controller);const isCurrent=()=>pageIsCurrent()&&activeControllers.get(root)===controller;
 let page=1,filter='attention',search='',generation=0,busy=false;
 async function load(){
  const run=++generation;
  root.innerHTML=section('Payment reconciliation','Loading payment attempts…','<p role="status">Checking the finance queue.</p>');
  const {data,error}=await supabase.rpc('admin_payment_reconciliation',{p_page:page,p_filter:filter,p_search:search});
  if(run!==generation||!isCurrent())return;
  if(error||!data||!Array.isArray(data.items)){
   root.innerHTML=section('Payment reconciliation unavailable','No payment status has been changed.','<button class="btn" data-payment-retry>Retry</button>');root.querySelector('[data-payment-retry]').onclick=load;return;
  }
  const items=data.items;
  root.innerHTML=section('Payment reconciliation','Provider verification only. Checking a reference never initiates a charge or marks it paid manually.',
   '<form data-payment-filter class="toolbar"><label>Queue<select name="filter" class="control">'+[['attention','Needs attention'],['pending','Pending'],['failed','Unsuccessful'],['success','Successful'],['all','All attempts']].map(([value,label])=>'<option value="'+value+'" '+(value===filter?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label>Reference or order<input class="control" name="search" maxlength="100" value="'+esc(search)+'" placeholder="Search payment reference"></label><button class="btn primary">Apply filters</button></form><p class="note">Check provider status before retrying a charge. Confirmed charges on cancelled orders require the refund queue. Never request a customer’s card details or PIN.</p><p data-payment-feedback role="status" aria-live="polite"></p>'+tbl(['Reference / order','Amount','Provider / local status','Order / payment','Review reason','Last check','Action'],items.map(x=>tr([
   '<strong>'+esc(x.reference)+'</strong><br><small>'+esc(x.order_id)+'</small>',money(x.amount_kobo)+' '+esc(x.currency),esc(x.provider)+' · '+esc(x.status),esc(x.order_status)+' · '+esc(x.payment_status),esc(labels[x.attention]||'Needs review'),esc(x.last_check_outcome||'Not checked')+'<br>'+date(x.last_checked_at),'<button class="btn" data-payment-check="'+esc(x.reference)+'">Verify with provider</button>'
   ])))+(!items.length?'<p class="empty">No attempts match these filters.</p>':'')+'<nav class="toolbar" aria-label="Payment pages"><button class="btn" data-payment-prev '+(page===1?'disabled':'')+'>Previous</button><span>Page '+page+' · up to 25 attempts</span><button class="btn" data-payment-next '+(!data.has_more?'disabled':'')+'>Next</button></nav><a href="/admin/refunds">Open refund review</a>');
  root.querySelector('[data-payment-filter]').onsubmit=e=>{e.preventDefault();if(busy)return;const form=new FormData(e.currentTarget);filter=String(form.get('filter'));search=String(form.get('search')).trim();page=1;void load();};
  root.querySelector('[data-payment-prev]').onclick=()=>{if(!busy&&page>1){page--;void load();}};
  root.querySelector('[data-payment-next]').onclick=()=>{if(!busy&&data.has_more){page++;void load();}};
  root.querySelectorAll('[data-payment-check]').forEach(button=>button.onclick=async()=>{
   if(busy)return;busy=true;root.querySelectorAll('button').forEach(b=>b.disabled=true);const feedback=root.querySelector('[data-payment-feedback]');feedback.textContent='Checking the payment provider…';
   try{
    const {data:session,error}=await supabase.auth.getSession();if(error||!session?.session?.access_token)throw Error('Session expired. Sign in again.');
    const response=await fetch('/api/paystack/reconcile',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.session.access_token},body:JSON.stringify({reference:button.dataset.paymentCheck}),signal:AbortSignal.timeout(25000)});
    const result=await response.json().catch(()=>({}));if(run!==generation||!isCurrent())return;
    await load();if(isCurrent())root.querySelector('[data-payment-feedback]')?.replaceChildren(document.createTextNode(result.message||result.error||'Payment check unavailable. Retry later.'));
   }catch{if(run===generation&&isCurrent()){await load();root.querySelector('[data-payment-feedback]')?.replaceChildren(document.createTextNode('Payment check unavailable. Refresh the queue before retrying.'));}}
   finally{busy=false;}
  });
 }
 await load();
}
