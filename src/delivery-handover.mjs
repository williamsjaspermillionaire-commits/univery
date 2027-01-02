import {openSupportCaseDialog} from './support-workspace.mjs';
export function openDeliveryHandoverReport({service,orderId,ownerId}){
 const dialog=document.createElement('dialog');dialog.className='support-case-dialog';dialog.setAttribute('aria-labelledby','handover-report-title');
 dialog.innerHTML='<header><h2 id="handover-report-title">Handover problem</h2><button class="btn btn-secondary" type="button" data-handover-close>Close</button></header><p>Keep this delivery unconfirmed until the actual handover is verified. Never share or request a delivery PIN remotely.</p><form class="support-case-reply"><label>What is blocking handover?<select name="reason" required><option value="contact_unreachable">Customer or rider cannot be reached</option><option value="address_issue">Cannot find or access the delivery location</option><option value="pin_problem">Delivery PIN cannot be verified</option><option value="recipient_dispute">Order or recipient does not match</option><option value="safety_issue">Safety concern</option><option value="other">Another handover problem</option></select></label><label>Details<textarea name="details" required maxlength="2000" rows="5" placeholder="Explain what happened and what help is needed. Do not include passwords, payment details or PINs."></textarea></label><p class="support-case-visibility">This creates an order-linked support case. It does not mark the order delivered, cancel it or promise a refund. If there is immediate danger, move to safety and contact local emergency services.</p><p data-handover-status role="status" aria-live="polite"></p><button class="btn btn-lime" type="submit">Report handover problem</button></form>';
 let pending=false,requestId=null;
 const form=dialog.querySelector('form'),status=dialog.querySelector('[data-handover-status]');
 form.addEventListener('input',()=>{if(!pending)requestId=null;});
 dialog.querySelector('[data-handover-close]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 form.onsubmit=async event=>{
  event.preventDefault();if(pending)return;const data=new FormData(form);pending=true;requestId ||= service.newRequest();form.querySelectorAll('input,select,textarea,button').forEach(c=>c.disabled=true);status.textContent='Saving the issue with this order…';
  try{const ticketId=await service.reportHandover({orderId,reason:String(data.get('reason')),message:String(data.get('details')||''),requestId});if(!dialog.isConnected)return;dialog.close();openSupportCaseDialog({service,ownerId,ticketId,title:'Handover support case'});}
  catch{if(dialog.isConnected)status.textContent='The issue could not be confirmed as saved. Your draft is preserved. Retry before creating another case.';}
  finally{pending=false;form.querySelectorAll('input,select,textarea,button').forEach(c=>c.disabled=false);}
 };
 document.body.append(dialog);dialog.showModal();
}
