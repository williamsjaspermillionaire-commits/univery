import './support-workspace.css';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'}):'Date unavailable';
const labels={open:'Open',in_progress:'In progress',waiting:'Awaiting a reply',resolved:'Resolved',closed:'Closed'};
export function createSupportWorkspace(service){
 let root=null,owner=null,staffTicket=null,page=1,filter='all',selected=null,list=null,thread=null,error='',loading=false,sending=false,notice='',draft='',internal=false,requestId=null,generation=0,onOrders=null;
 const alive=(run)=>run===generation&&root?.isConnected;
 function reset(){generation++;page=1;filter='all';selected=null;list=null;thread=null;error='';loading=false;sending=false;draft='';internal=false;requestId=null;notice='';}
 function draw(){
  if(!root?.isConnected)return;
  const focused=root.contains(document.activeElement)?document.activeElement?.name:null;
  const body=selected?renderThread():renderList();
  root.innerHTML='<section class="support-workspace" aria-label="Your support cases"><div class="support-workspace-head"><h3>'+ (selected?'Case conversation':'Your support cases')+'</h3><button type="button" class="btn btn-secondary" data-case-action="refresh" '+(loading||sending?'disabled':'')+'>Refresh</button></div>'+(error?'<div role="alert" class="support-case-notice"><p>'+esc(error)+'</p><button type="button" class="btn btn-secondary" data-case-action="retry">Retry</button></div>':'')+(notice?'<p role="status" class="support-case-notice">'+esc(notice)+'</p>':'')+body+'</section>';
  if(focused)root.querySelector('[name="'+focused+'"]')?.focus({preventScroll:true});
 }
 function renderList(){
  if(!list)return '<p role="status">'+(loading?'Loading your support history…':'Support history is unavailable.')+'</p>';
  return '<label class="support-case-filter">Cases<select name="caseFilter" '+(loading?'disabled':'')+'>'+[['all','All cases'],['active','Active cases'],['resolved','Resolved or closed']].map(([v,t])=>'<option value="'+v+'" '+(filter===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+(list.items.length?'<div class="support-case-list">'+list.items.map(t=>'<button type="button" class="support-case-row" data-case-select="'+esc(t.id)+'"><span><strong>'+esc(t.subject)+'</strong><small>SUP-'+esc(t.id.slice(0,8).toUpperCase())+' · '+date(t.created_at)+'</small></span><span class="support-case-status">'+esc(labels[t.status])+'</span></button>').join('')+'</div>':'<p class="support-case-empty">No support cases match this view. Your submitted cases will stay here.</p>')+'<nav class="support-case-pages" aria-label="Support case pages"><button type="button" class="btn btn-secondary" data-case-action="previous" '+(page===1||loading?'disabled':'')+'>Previous</button><span>Page '+page+'</span><button type="button" class="btn btn-secondary" data-case-action="next" '+(!list.has_more||loading?'disabled':'')+'>Next</button></nav>';
 }
 function renderThread(){
  if(!thread)return (staffTicket?'':'<button type="button" class="text-link" data-case-action="back">← All cases</button>')+'<p role="status">'+(loading?'Loading the conversation…':'This conversation is unavailable.')+'</p>';
  const t=thread.ticket;
  return (staffTicket?'':'<button type="button" class="text-link" data-case-action="back">← All cases</button>')+'<header class="support-case-heading"><span class="support-case-status">'+esc(labels[t.status])+'</span><h4>'+esc(t.subject)+'</h4><small>SUP-'+esc(t.id.slice(0,8).toUpperCase())+' · Updated '+date(t.updated_at)+'</small>'+(t.order_id?'<p>Order <span class="support-case-reference">'+esc(t.order_id)+'</span></p>':'')+(t.order_id&&onOrders?'<button type="button" class="text-link" data-case-action="orders">View orders & refunds</button>':'')+'</header><div class="support-case-original"><strong>Original request</strong><p>'+esc(t.message)+'</p><small>'+date(t.created_at)+'</small></div>'+(thread.has_more?'<button type="button" class="btn btn-secondary" data-case-action="older" '+(loading?'disabled':'')+'>Load earlier replies</button>':'')+'<ol class="support-case-messages" aria-label="Case messages">'+thread.messages.map(m=>'<li class="'+(m.is_internal?'is-internal':'')+'"><div><strong>'+esc(m.is_internal?'Internal staff note':m.author==='requester'?'Requester':'UNIVERY support')+'</strong><time datetime="'+esc(m.created_at)+'">'+date(m.created_at)+'</time></div><p>'+esc(m.message)+'</p></li>').join('')+'</ol>'+(!thread.messages.length?'<p class="support-case-empty">No replies yet. Refresh to check for updates. Keep follow-ups in this case.</p>':'')+'<form class="support-case-reply" data-case-reply><label>Reply<textarea id="support-case-reply" name="caseReply" rows="4" maxlength="4000" required '+(sending?'disabled':'')+' placeholder="Add a follow-up. Never share card details, passwords or delivery PINs.">'+esc(draft)+'</textarea></label>'+(thread.can_write_internal?'<label class="support-case-internal"><input type="checkbox" name="caseInternal" '+(internal?'checked':'')+' '+(sending?'disabled':'')+'>Internal staff note · hidden from requester</label><p class="support-case-visibility">'+(internal?'Only authorized support staff can read this note.':'This reply will be visible to the requester.')+'</p>':'<p class="support-case-visibility">A follow-up reopens a resolved or closed case. Refund status is managed separately in Orders.</p>')+'<button type="submit" class="btn btn-lime" '+(sending?'disabled':'')+'>'+(sending?'Sending…':internal?'Save internal note':'Send reply')+'</button></form>';
 }
 async function load({older=false}={}){
  if(loading)return;loading=true;error='';const run=++generation;draw();
  try{
   if(selected){const result=await service.thread(selected,older?thread.messages[0]:null);if(!alive(run))return;thread=older?{...result,messages:[...result.messages,...thread.messages].filter((m,index,all)=>all.findIndex(x=>x.id===m.id)===index)}:result;}
   else{const result=await service.list({page,filter});if(!alive(run))return;list=result;}
  }catch(e){if(alive(run))error=e.message||'Support is unavailable. Retry shortly.';}
  finally{if(run===generation){loading=false;draw();}}
 }
 function bind(){
  root.addEventListener('input',event=>{if(event.target.name==='caseReply'){draft=event.target.value;requestId=null;notice='';}});
  root.addEventListener('change',event=>{if(event.target.name==='caseFilter'){filter=event.target.value;page=1;list=null;void load();}if(event.target.name==='caseInternal'){internal=event.target.checked;requestId=null;draw();}});
  root.addEventListener('click',event=>{const selectedId=event.target.closest('[data-case-select]')?.dataset.caseSelect;if(selectedId){select(selectedId);return;}const action=event.target.closest('[data-case-action]')?.dataset.caseAction;if(!action||loading||sending)return;if(action==='back'){selected=null;thread=null;draft='';notice='';requestId=null;void load();}else if(action==='previous'&&page>1){page--;void load();}else if(action==='next'&&list?.has_more){page++;void load();}else if(action==='older'){void load({older:true});}else if(action==='orders'){onOrders?.();}else{void load();}});
  root.addEventListener('submit',async event=>{
   if(!event.target.matches('[data-case-reply]'))return;event.preventDefault();if(sending||!draft.trim())return;
   sending=true;error='';notice='';requestId ||= service.newRequest();const run=++generation;const ticketId=selected;draw();
   try{await service.reply({ticketId,message:draft,requestId,internal});if(!alive(run))return;draft='';requestId=null;notice=internal?'Internal note saved.':'Reply saved to this case.';loading=false;sending=false;await load();}
   catch(e){if(alive(run))error=e.message||'Your reply was not confirmed. Retry with the same draft.';}
   finally{if(run===generation){sending=false;draw();}}
  });
 }
 function select(id){if(sending)return;selected=id;thread=null;draft='';internal=false;requestId=null;notice='';generation++;loading=false;void load();}
 function mount(node,{ownerId,ticketId=null,onViewOrders=null}={}){
  if(owner!==ownerId||staffTicket!==ticketId){reset();owner=ownerId;staffTicket=ticketId;selected=ticketId;}
  const fresh=root!==node;root=node;onOrders=onViewOrders;if(fresh)bind();draw();if(!loading&&(selected?!thread:!list)&&!error)void load();
 }
 function unmount({clear=false}={}){root=null;if(clear){reset();owner=null;staffTicket=null;}}
 return {mount,unmount,select,refresh:()=>load()};
}

export function openSupportCaseDialog({service,ownerId,ticketId=null,title='Support cases'}){
 const dialog=document.createElement('dialog');dialog.className='support-case-dialog';dialog.setAttribute('aria-label',title);
 dialog.innerHTML='<header><h2>'+esc(title)+'</h2><button type="button" class="btn btn-secondary" aria-label="Close support cases">Close</button></header><div data-support-workspace-root></div>';
 const workspace=createSupportWorkspace(service);
 dialog.querySelector('header button').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{workspace.unmount({clear:true});dialog.remove();},{once:true});
 document.body.append(dialog);dialog.showModal();workspace.mount(dialog.querySelector('[data-support-workspace-root]'),{ownerId,ticketId});
 return workspace;
}
