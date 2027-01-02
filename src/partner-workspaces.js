import { fetchPartnerOperationalSummary } from "./services/partner-summaries.mjs";
import { MERCHANT_OPERATING_DAYS, buildMerchantOperatingHours } from "./services/merchant-onboarding.mjs";
import { normalizeNigerianPhone } from "./services/identity.js";
import { submitRiderApplication } from "./services/roles/rider-application.mjs";

const supabase=()=>window.UNIVERY_SUPABASE, ctx=()=>window.UNIVERY_CONTEXT||{}, esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])), money=n=>"₦"+(Number(n||0)/100).toLocaleString("en-NG",{maximumFractionDigits:2}), date=s=>s?new Date(s).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"}):"—";
const newWorkspaceState=(mode=null,userId=null)=>({mode,userId,loading:false,error:"",loadedForUserId:null,business:null,orders:[],products:[],inventory:[],payoutHistory:[],payoutError:"",summary:null,summaryError:"",reviews:[],reviewError:"",inventoryHistory:[],inventoryHistoryError:"",deliveryZones:[],zoneError:"",riderProfile:null,applications:[],merchantApplications:[],dispatchOffers:[],page:"overview",online:false,channel:null});
let state=newWorkspaceState();
let orderRealtimeChannel=null,orderRealtimeUser=null,orderRefreshTimer=null,dispatchPollTimer=null,productPreviewObjectUrl=null;
const statusLabel=s=>({placed:"New order",merchant_accepted:"Accepted",preparing:"Preparing",ready_for_pickup:"Ready for pickup",rider_assigned:"Rider assigned",picked_up:"Picked up",in_transit:"On the way",arriving:"Arriving",delivered:"Delivered",delivery_pending_confirmation:"Awaiting customer confirmation",completed:"Completed",cancelled:"Cancelled",rejected:"Rejected"})[s]||s;
const riderApplicationSteps=["About you","Your ID","Your vehicle","Photos","Check & send"];
const merchantApplicationSteps=["Category","Business","Contact","Location","Hours & price","Identity","Images","Plan"];
function riderApplicationWizard(applicationId=crypto.randomUUID(),isPending=false){
  const profile=ctx().profile||{};
  const nav=riderApplicationSteps.map((label,index)=>'<li><button type="button" data-rider-step-nav="'+(index+1)+'" '+(index===0?'aria-current="step"':'disabled')+' onclick="Partner.setRiderApplicationStep(event,'+(index+1)+')"><span>'+(index+1)+'</span><small>'+label+'</small></button></li>').join("");
  const panels=[
    '<section class="merchant-step-panel" data-rider-step-panel="1" aria-labelledby="rider-step-heading-1"><span class="merchant-step-kicker">STEP 1 OF 5</span><h3 id="rider-step-heading-1" tabindex="-1">About you</h3><p>Use your name as it appears on your ID. Your phone, WhatsApp and emergency contact are visible to admins only; students contact riders through in-app chat.</p><div class="merchant-step-fields"><label>Full name<input name="full_name" required minlength="2" maxlength="120" autocomplete="name" value="'+esc(profile.full_name||"")+'"></label><label>Phone number<input name="phone" type="tel" required maxlength="32" autocomplete="tel" placeholder="0801 234 5678" value="'+esc(profile.phone||"")+'"></label><label class="rider-whatsapp-same"><input type="checkbox" name="whatsapp_same" value="yes" checked onchange="Partner.toggleRiderWhatsapp(event)"><span>Use this number for WhatsApp</span></label><label class="rider-whatsapp-field" data-rider-whatsapp-field hidden>WhatsApp number<input name="whatsapp_phone" type="tel" maxlength="32" autocomplete="tel" placeholder="0801 234 5678" disabled><small>Visible to authorized UNIVERY admins only.</small></label><label>Emergency contact name<input name="emergency_contact_name" required minlength="2" maxlength="120" autocomplete="off"></label><label>Emergency contact phone<input name="emergency_contact_phone" type="tel" required maxlength="32" autocomplete="off" placeholder="0801 234 5678"><small>Visible to authorized UNIVERY admins only.</small></label></div></section>',
    '<section class="merchant-step-panel" data-rider-step-panel="2" aria-labelledby="rider-step-heading-2" hidden><span class="merchant-step-kicker">STEP 2 OF 5</span><h3 id="rider-step-heading-2" tabindex="-1">Your ID</h3><p>We need one clear document to verify your identity. Do not enter your NIN or ID number. Cover the digits, but keep your name and face readable.</p><div class="merchant-step-fields"><label>ID type<select name="identity_document_type" required><option value="">Choose your ID</option><option value="student_id">Student ID</option><option value="nin_slip_or_card">NIN slip or card</option><option value="other_government_id">Other government ID</option></select></label><label>Photo of your ID<input name="rider_identity_document_file" type="file" accept="image/jpeg,image/png,image/webp" required onchange="Partner.previewRiderFile(event)"><small>JPG, PNG or WebP · maximum 10 MB. Only authorized application reviewers can see it.</small><span class="rider-file-status" data-rider-file-status="identity" role="status" aria-live="polite">Choose a clear, legible photo.</span></label></div></section>',
    '<section class="merchant-step-panel" data-rider-step-panel="3" aria-labelledby="rider-step-heading-3" hidden><span class="merchant-step-kicker">STEP 3 OF 5</span><h3 id="rider-step-heading-3" tabindex="-1">Your vehicle</h3><p>Students see your vehicle type, brand and colour. Your plate number is only visible to admins.</p><div class="merchant-step-fields"><label>How do you move?<select name="vehicle_type" required><option value="">Choose your vehicle</option><option value="bicycle">Bicycle</option><option value="motorcycle">Dispatch Motorcycle</option><option value="campus_shuttle">Campus Shuttle</option></select></label><label>Brand and model<input name="vehicle_brand_model" required minlength="2" maxlength="120" placeholder="For example Bajaj Boxer or Toyota Hiace"></label><label>Colour<input name="vehicle_color" required minlength="2" maxlength="60" placeholder="For example black"></label><label>Plate number (optional)<input name="vehicle_plate" maxlength="20" autocomplete="off"><small>Only admins can see this information.</small></label></div></section>',
    '<section class="merchant-step-panel" data-rider-step-panel="4" aria-labelledby="rider-step-heading-4" hidden><span class="merchant-step-kicker">STEP 4 OF 5</span><h3 id="rider-step-heading-4" tabindex="-1">Your photos</h3><p>Upload a clear photo of your face and a separate photo of your vehicle. These files are private to authorized application reviewers.</p><div class="merchant-step-fields"><label>Photo of you<input name="rider_face_photo_file" type="file" accept="image/jpeg,image/png,image/webp" capture="user" required onchange="Partner.previewRiderFile(event)"><small>JPG, PNG or WebP · maximum 10 MB.</small><span class="rider-file-status" data-rider-file-status="face" role="status" aria-live="polite">Choose a clear photo of your face.</span></label><label>Photo of your vehicle<input name="rider_vehicle_photo_file" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" required onchange="Partner.previewRiderFile(event)"><small>JPG, PNG or WebP · maximum 10 MB.</small><span class="rider-file-status" data-rider-file-status="vehicle" role="status" aria-live="polite">Choose a clear photo of your vehicle.</span></label></div></section>',
    '<section class="merchant-step-panel" data-rider-step-panel="5" aria-labelledby="rider-step-heading-5" hidden><span class="merchant-step-kicker">STEP 5 OF 5</span><h3 id="rider-step-heading-5" tabindex="-1">Check and send</h3><p>Make sure everything is right before you send it.</p><div class="rider-application-review" data-rider-review></div><label class="rider-application-consent"><input type="checkbox" name="rider_application_consent" value="yes" required><span>I confirm these details are accurate and authorize UNIVERY operations to review my ID, face and vehicle photos. My ID is deleted 30 days after a decision. My face and vehicle photos are retained while my rider access is approved and deleted within 30 days after rejection or access ending. Contact numbers and my plate are visible to admins only.</span></label></section>'
  ].join("");
  return '<div class="merchant-application-shell"><aside class="merchant-verification-card"><span class="merchant-verification-mark" aria-hidden="true">✓</span><div><strong>Rider / Delivery Partner</strong><p>'+(isPending?"Complete the private verification details for your existing pending application.":"Complete all five steps.")+' Your ID and photos are stored privately for authorized review; students only see your first name and public-safe vehicle details.</p></div></aside><form class="partner-form merchant-application-wizard rider-application-wizard" data-rider-wizard data-current-step="1" data-max-step="1" data-draft-id="'+esc(applicationId)+'" novalidate><nav class="merchant-step-navigation" aria-label="Rider application steps"><ol>'+nav+'</ol></nav><div class="merchant-step-progress" data-rider-progress role="progressbar" aria-label="Application progress" aria-valuemin="1" aria-valuemax="'+riderApplicationSteps.length+'" aria-valuenow="1"><span></span></div>'+panels+'<p class="rider-submit-status" data-rider-submit-status role="status" aria-live="polite"></p><div class="merchant-step-controls"><button type="button" class="partner-btn merchant-step-back" data-rider-back onclick="Partner.setRiderApplicationStep(event,Number(this.form.dataset.currentStep)-1)" hidden>Back</button><button type="button" class="partner-btn primary merchant-step-next" data-rider-next onclick="Partner.setRiderApplicationStep(event,Number(this.form.dataset.currentStep)+1)">Continue</button><button type="submit" class="partner-btn primary merchant-step-submit" data-rider-submit hidden>Send application</button></div></form></div>';
}
function merchantHoursEditor(hours=null){
  return '<fieldset class="merchant-hours-editor"><legend>Opening hours</legend><p>Choose the days and local campus times your store accepts orders.</p><div class="merchant-hours-list">'+MERCHANT_OPERATING_DAYS.map(({key,label})=>{const entry=hours?.[key],closed=entry?entry.closed:true,open=entry?.open||"",close=entry?.close||"";return '<div class="merchant-hours-row"><strong>'+label+'</strong><label class="merchant-hours-time">Opens<input type="time" name="hours_'+key+'_open" value="'+esc(open)+'" '+(closed?"disabled":"required")+' onchange="Partner.markOperatingHoursChanged(event)"></label><label class="merchant-hours-time">Closes<input type="time" name="hours_'+key+'_close" value="'+esc(close)+'" '+(closed?"disabled":"required")+' onchange="Partner.markOperatingHoursChanged(event)"></label><label class="merchant-hours-closed"><input type="checkbox" name="hours_'+key+'_closed" value="yes" '+(closed?"checked":"")+' onchange="Partner.toggleOperatingDay(event,\''+key+'\')"><span>Closed</span></label></div>'}).join("")+'</div></fieldset><input type="hidden" name="operating_hours_changed" value="false">';
}
function merchantImageField(assetType,currentUrl=""){
  const safeUrl=typeof currentUrl==="string"&&/^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/[^\s"'<>]+$/i.test(currentUrl);
  return '<div class="merchant-image-upload"><label>'+ (assetType==="logo"?"Store logo":"Store cover photo") +' (optional · JPG, PNG or WebP · max 5MB)<input type="file" name="'+assetType+'_file" accept="image/jpeg,image/png,image/webp" onchange="Partner.resetStoreAsset(event,\''+assetType+'\')"></label><input type="hidden" name="'+assetType+'_path" value="'+(safeUrl?esc(currentUrl):"")+'"><input type="hidden" name="'+assetType+'_uploaded_file_name" value=""><button type="button" class="partner-btn" onclick="Partner.uploadStoreAsset(event,\''+assetType+'\')">Upload '+(assetType==="logo"?"logo":"cover")+'</button><button type="button" class="partner-btn merchant-image-remove" data-store-image-remove="'+assetType+'" '+(safeUrl?"":"hidden")+' onclick="Partner.clearStoreAsset(event,\''+assetType+'\')">Remove image</button><div class="merchant-image-preview" data-store-image-preview="'+assetType+'">'+(safeUrl?'<img src="'+esc(currentUrl)+'" alt="Current store '+assetType+'" loading="lazy">':"")+'</div><p class="merchant-image-status" data-store-image-status="'+assetType+'" role="status" aria-live="polite">'+(safeUrl?"Current image saved.":"No image uploaded yet.")+'</p></div>';
}
function merchantIdentityDocumentField(){
  return '<div class="merchant-identity-upload"><label>Government ID type<select name="identity_document_type" required onchange="Partner.changeIdentityDocumentType(event)"><option value="">Choose one</option><option value="national_id_card">National ID card</option><option value="international_passport">International passport</option><option value="voter_card">Voter card</option></select></label><label>Upload one document<input type="file" name="identity_document_file" accept="image/jpeg,image/png,application/pdf" required onchange="Partner.resetIdentityDocument(event)"><small>JPG, PNG or PDF · maximum 10 MB. For a card with two sides, combine both in one PDF.</small></label><input type="hidden" name="identity_document_path"><label class="merchant-identity-consent"><input type="checkbox" name="identity_document_consent" value="yes" required><span>I consent to UNIVERY using this document only to verify my merchant application. Access is limited to authorized application reviewers; the daily cleanup job deletes it after 30 days (within 24 hours of that mark).</span></label><button type="button" class="partner-btn primary" onclick="Partner.uploadIdentityDocument(event)">Upload ID securely</button><button type="button" class="partner-btn merchant-identity-remove" onclick="Partner.removeIdentityDocument(event)" hidden>Remove uploaded ID</button><p class="merchant-identity-status" role="status" aria-live="polite">A government-issued ID is required before you can submit.</p></div>';
}
function merchantApplicationWizard(bindInlineSubmit=true){
  const categories=[["food","Food"],["grocery","Grocery"],["drinks","Drinks"],["services","Services"],["other","Other"]];
  const nav=merchantApplicationSteps.map((label,index)=>'<li><button type="button" data-merchant-step-nav="'+(index+1)+'" '+(index===0?'aria-current="step"':'disabled')+' onclick="Partner.setApplicationStep(event,'+(index+1)+')"><span>'+(index+1)+'</span><small>'+label+'</small></button></li>').join("");
  const panels=[
    '<section class="merchant-step-panel" data-merchant-step-panel="1" aria-labelledby="merchant-step-heading-1"><span class="merchant-step-kicker">STEP 1 OF 8</span><h3 id="merchant-step-heading-1" tabindex="-1">What kind of store are you creating?</h3><p>Choose the closest match. You can refine your catalog after approval.</p><div class="merchant-category-options">'+categories.map(([value,label])=>'<label class="merchant-category-option"><input type="radio" name="business_type" value="'+value+'" required><span>'+label+'</span></label>').join("")+'</div></section>',
    '<section class="merchant-step-panel" data-merchant-step-panel="2" aria-labelledby="merchant-step-heading-2" hidden><span class="merchant-step-kicker">STEP 2 OF 8</span><h3 id="merchant-step-heading-2" tabindex="-1">Tell us about the business</h3><div class="merchant-step-fields"><label>Business name<input name="business_name" required minlength="2" maxlength="160" placeholder="e.g. Choba Kitchen"></label><label>Short description<textarea name="description" maxlength="2000" placeholder="What do you sell or offer?"></textarea></label></div></section>',
    '<section class="merchant-step-panel" data-merchant-step-panel="3" aria-labelledby="merchant-step-heading-3" hidden><span class="merchant-step-kicker">STEP 3 OF 8</span><h3 id="merchant-step-heading-3" tabindex="-1">How can customers reach you?</h3><p>This contact number is shared with operations for application follow-up.</p><div class="merchant-step-fields"><label>Business contact phone<input name="phone" type="tel" required maxlength="32" autocomplete="tel" placeholder="+234…"></label></div></section>',
    '<section class="merchant-step-panel" data-merchant-step-panel="4" aria-labelledby="merchant-step-heading-4" hidden><span class="merchant-step-kicker">STEP 4 OF 8</span><h3 id="merchant-step-heading-4" tabindex="-1">Where will customers pick up?</h3><div class="merchant-step-fields"><label>Campus store location<input name="address" required minlength="3" maxlength="500" placeholder="Hostel, block or landmark"></label><div class="partner-location-capture"><button type="button" class="partner-btn" onclick="Partner.captureStoreLocation()">📍 Capture store location</button><p id="merchant-location-status" role="status" aria-live="polite">A one-time GPS pin is required for operations review. No personal-location tracking.</p><input type="hidden" name="latitude"><input type="hidden" name="longitude"><input type="hidden" name="location_accuracy"><input type="hidden" name="location_captured_at"><div id="merchant-location-confirm" hidden><label><input type="checkbox" name="location_confirmed" value="yes" required> I confirm this pin marks my store or pickup point.</label></div></div></div></section>',
    '<section class="merchant-step-panel" data-merchant-step-panel="5" aria-labelledby="merchant-step-heading-5" hidden><span class="merchant-step-kicker">STEP 5 OF 8</span><h3 id="merchant-step-heading-5" tabindex="-1">Set your opening hours and delivery fee</h3><div class="merchant-step-fields">'+merchantHoursEditor()+'<label>Delivery fee (₦)<input name="delivery_fee_naira" type="number" min="0" max="10000000000" step="1" value="0" required><small>Enter a whole-naira delivery fee. You can update it later in Store settings.</small></label></div></section>',
    '<section class="merchant-step-panel" data-merchant-step-panel="6" aria-labelledby="merchant-step-heading-6" hidden><span class="merchant-step-kicker">STEP 6 OF 8</span><h3 id="merchant-step-heading-6" tabindex="-1">Verify your identity</h3><p>Your application cannot be submitted without one clear government-issued identity document.</p>'+merchantIdentityDocumentField()+'</section>',
    '<section class="merchant-step-panel" data-merchant-step-panel="7" aria-labelledby="merchant-step-heading-7" hidden><span class="merchant-step-kicker">STEP 7 OF 8</span><h3 id="merchant-step-heading-7" tabindex="-1">Add store images</h3><p>Images are optional. Uploaded images are saved with your application and appear on the public store after approval.</p><div class="merchant-step-fields">'+merchantImageField("logo")+merchantImageField("cover")+'</div></section>',
    '<section class="merchant-step-panel" data-merchant-step-panel="8" aria-labelledby="merchant-step-heading-8" hidden><span class="merchant-step-kicker">STEP 8 OF 8</span><h3 id="merchant-step-heading-8" tabindex="-1">Review and submit</h3><div class="merchant-plan-note"><strong>No subscription is required.</strong><p>There is no paid plan or charge. UNIVERY operations verifies your ID, reviews your business details, location, hours and optional images before listing your store.</p></div></section>'
  ].join("");
  return '<div class="merchant-application-shell"><aside class="merchant-verification-card"><span class="merchant-verification-mark" aria-hidden="true">✓</span><div><strong>Store review</strong><p>Operations verifies one government-issued ID and reviews your business details, campus pickup point, opening hours and optional images. ID files remain private; the daily cleanup job deletes them after 30 days (within 24 hours of that mark).</p></div></aside><form class="partner-form merchant-application-wizard" data-merchant-wizard data-current-step="1" data-max-step="1" data-draft-id="'+crypto.randomUUID()+'" '+(bindInlineSubmit?'onsubmit="Partner.submitApplication(event,\'merchant\')"':"")+' novalidate><nav class="merchant-step-navigation" aria-label="Merchant application steps"><ol>'+nav+'</ol></nav><div class="merchant-step-progress" role="progressbar" aria-label="Application progress" aria-valuemin="1" aria-valuemax="'+merchantApplicationSteps.length+'" aria-valuenow="1"><span></span></div>'+panels+'<div class="merchant-step-controls"><button type="button" class="partner-btn merchant-step-back" data-merchant-back onclick="Partner.setApplicationStep(event,Number(this.form.dataset.currentStep)-1)" hidden>Back</button><button type="button" class="partner-btn primary merchant-step-next" data-merchant-next onclick="Partner.setApplicationStep(event,Number(this.form.dataset.currentStep)+1)">Continue</button><button type="submit" class="partner-btn primary merchant-step-submit" data-merchant-submit hidden>Submit application</button></div></form></div>';
}
function shell(mode,heading,sub,body){const isM=mode==="merchant",links=isM?[["overview","Overview"],["orders","Orders"],["products","Products"],["reviews","Reviews"],["zones","Delivery zones"],["earnings","Earnings"],["store","Store"],["messages","Messages"],["help","Help"]]:[["overview","Home"],["deliveries","Deliveries"],["earnings","Earnings"],["messages","Messages"],["profile","My profile"],["help","Help"]];return '<main class="partner-workspace '+mode+'"><header class="partner-hero"><div class="partner-hero-copy"><span class="partner-eyebrow">'+(isM?"MERCHANT STUDIO":"RIDER HUB")+' · UNIVERY</span><h1>'+esc(heading)+'</h1><p>'+sub+'</p></div><div class="partner-hero-actions">'+(isM?'<button class="partner-status" onclick="Partner.toggleStore()"><span class="pulse"></span>'+(state.business?.is_open?"Store open":"Store closed")+'</button>':'<button class="partner-status '+(state.online?"online":"")+'" type="button" aria-label="'+(state.online?"Go offline":"Go online")+'" onclick="Partner.toggleOnline()"><span class="pulse"></span>'+(state.online?(window.App?.isRiderLocationSharing?.()?"Available for dispatch":"Online · GPS off"):"Go online")+'</button><button class="partner-btn" type="button" onclick="Partner.action(\'location\')">'+(window.App?.isRiderLocationSharing?.()?"Stop live GPS sharing":"Start live GPS sharing")+'</button>')+'</div></header><nav class="partner-tabs" aria-label="'+(isM?"Merchant workspace":"Rider workspace")+'">'+links.map(([p,l])=>'<button type="button" class="'+(state.page===p?"active":"")+'"'+(state.page===p?' aria-current="page"':'')+' onclick="Partner.go(\''+p+'\')">'+l+'</button>').join("")+'</nav>'+body+'</main>'}
function stopRealtime(){
  if(orderRefreshTimer!==null)window.clearTimeout(orderRefreshTimer);
  if(dispatchPollTimer!==null)window.clearInterval(dispatchPollTimer);
  orderRefreshTimer=null;
  dispatchPollTimer=null;
  if(orderRealtimeChannel&&supabase())void supabase().removeChannel(orderRealtimeChannel);
  orderRealtimeChannel=null;
  orderRealtimeUser=null;
}
function syncRealtime(){
  const userId=ctx().user?.id,roles=ctx().roles||[],client=supabase(),mode=state.mode;
  if(!client||!userId||state.userId!==userId||!roles.includes(mode)){stopRealtime();return}
  if(orderRealtimeChannel&&orderRealtimeUser===userId)return;
  stopRealtime();
  orderRealtimeUser=userId;
  orderRealtimeChannel=client.channel("univery-partner-orders-"+userId)
    .on("postgres_changes",{event:"*",schema:"public",table:"orders"},()=>{
      if(orderRefreshTimer!==null)window.clearTimeout(orderRefreshTimer);
      orderRefreshTimer=window.setTimeout(()=>{
        orderRefreshTimer=null;
        if(ctx().user?.id===userId)void load();
      },400);
    }).on("postgres_changes",{event:"*",schema:"public",table:"rider_dispatch_offers",filter:"rider_id=eq."+userId},()=>{
      if(orderRefreshTimer!==null)window.clearTimeout(orderRefreshTimer);
      orderRefreshTimer=window.setTimeout(()=>{
        orderRefreshTimer=null;
        if(ctx().user?.id===userId)void load();
      },400);
    }).subscribe();
  if(mode==="rider"){
    dispatchPollTimer=window.setInterval(()=>{
      if(ctx().user?.id===userId&&ctx().roles?.includes("rider"))void pollDispatchOffers();
    },5000);
  }
}
function metric(label,value,caption,icon){return '<article class="partner-metric"><span class="partner-metric-icon">'+icon+'</span><small>'+label+'</small><strong>'+value+'</strong><p>'+caption+'</p></article>'}
function actionBtn(label,action,cls=""){if(["accept","preparing","ready","reject"].includes(action.split(":")[0])&&state.business?.status!=="approved")return '<span class="partner-payment-lock">Storefront approval required</span>';return '<button class="partner-btn univery-ui-button '+cls+'" onclick="Partner.action(\''+action+'\')">'+label+'</button>'}
function orderCard(o,merchant=false){const rows=(o.order_items||[]).map(i=>'<li>'+esc(i.product_name)+' × '+i.quantity+'</li>').join("");let buttons="";if(o.payment_status!=="paid"){buttons='<span class="partner-payment-lock">Payment pending · fulfilment locked</span>';}else if(merchant){if(o.status==="placed")buttons=actionBtn("Accept order","accept:"+o.id,"primary");else if(o.status==="merchant_accepted")buttons=actionBtn("Start preparing","preparing:"+o.id,"primary");else if(o.status==="preparing")buttons=actionBtn("Mark ready","ready:"+o.id,"primary");else if(o.status==="ready_for_pickup")buttons=actionBtn("Show pickup PIN","pickup_code:"+o.id);}else{if(o.dispatch_offer)buttons=actionBtn("Accept offer","offer_accept:"+o.id,"primary")+actionBtn("Decline","offer_decline:"+o.id);else if(o.status==="ready_for_pickup"&&!o.assigned_rider_id)buttons='<span class="partner-payment-lock">Waiting for dispatch offer</span>';if(o.assigned_rider_id===ctx().user?.id&&o.status==="rider_assigned")buttons=actionBtn("Verify pickup PIN","pickup_pin:"+o.id,"primary");if(o.assigned_rider_id===ctx().user?.id&&["picked_up","in_transit","arriving"].includes(o.status))buttons=actionBtn("Verify delivery PIN","delivery_pin:"+o.id,"primary");if(o.assigned_rider_id===ctx().user?.id&&o.status==="delivery_pending_confirmation")buttons="<span class=\"partner-payment-lock\">Awaiting customer confirmation</span>";}const address=o.delivery_address_snapshot||{},destination=[address.label,address.address_line1,address.address_line2].filter(Boolean).join(" · "),instructions=address.delivery_instructions,pickupAddress=String(o.merchant_businesses?.public_address||"").trim(),identity=o.rider_public_identity,identityPhoto=identity?.avatar_path?supabase().storage.from("avatars").getPublicUrl(identity.avatar_path).data.publicUrl:"",riderIdentity=merchant&&identity?'<div class="partner-rider-identity" style="display:flex;align-items:center;gap:12px;padding:12px;margin:10px 0;border:1px solid var(--border-subtle,#e7e7df);border-radius:14px"><div style="width:48px;height:48px;flex:0 0 48px;border-radius:50%;overflow:hidden;background:#f0f0e8;display:grid;place-items:center">'+(identityPhoto?'<img src="'+esc(identityPhoto)+'" alt="'+esc(identity.first_name||"Assigned rider")+' profile photo" style="width:100%;height:100%;object-fit:cover">':'<strong>'+esc((identity.first_name||"U").charAt(0).toUpperCase())+'</strong>')+'</div><div style="display:grid;gap:3px"><small>ASSIGNED RIDER</small><strong>'+esc(identity.first_name||"UNIVERY rider")+'</strong><span>'+esc([identity.vehicle_color,identity.vehicle_make_model,identity.vehicle_type].filter(Boolean).join(" · ")||"Verified rider")+'</span></div></div>':"",travelMode=state.riderProfile?.vehicle_type==="foot"?"walking":state.riderProfile?.vehicle_type==="bicycle"?"bicycling":"driving",directionsUrl=pickupAddress&&destination?"https://www.google.com/maps/dir/?api=1&origin="+encodeURIComponent(pickupAddress+", Port Harcourt, Nigeria")+"&destination="+encodeURIComponent(destination+", Port Harcourt, Nigeria")+"&travelmode="+travelMode:null;const reportButton=!merchant&&o.assigned_rider_id===ctx().user?.id&&!["delivered","completed","cancelled"].includes(o.status)?'<button class="partner-btn" type="button" onclick="Partner.openSupport(&quot;'+esc(o.id)+'&quot;)">Report issue</button>':"";const handoverButton=!merchant&&o.payment_status==="paid"&&o.assigned_rider_id===ctx().user?.id&&["rider_assigned","picked_up","in_transit","arriving","delivery_pending_confirmation"].includes(o.status)?'<button class="partner-btn" type="button" onclick="window.UNIVERY_REPORT_HANDOVER?.(&quot;'+esc(o.id)+'&quot;)">Handover problem</button>':"";const riderRoute=!merchant?'<div class="partner-order-route"><div><small>PICKUP</small><strong>'+esc(o.merchant_businesses?.name||"Campus store")+'</strong><span>'+esc(pickupAddress||"Pickup location not provided")+'</span></div><div><small>DROP-OFF</small><strong>'+esc(destination||"Delivery address unavailable")+'</strong>'+(instructions?'<span>Note: '+esc(instructions)+'</span>':'')+'</div>'+(directionsUrl?'<a class="partner-btn partner-route-link" target="_blank" rel="noopener" href="'+directionsUrl+'">Open route in Maps ↗</a>':'<small class="partner-route-missing">Add both pickup and delivery addresses to get directions.</small>')+'</div>':"";return '<article class="partner-order-card"><div class="partner-order-head"><div><small>ORDER · '+esc(o.id.slice(0,8).toUpperCase())+'</small><h3>'+esc(merchant?o.delivery_address_snapshot?.label||"Campus order":o.merchant_businesses?.name||"Campus store")+'</h3><span>'+date(o.created_at)+'</span></div><span class="partner-status-chip">'+esc(statusLabel(o.status))+'</span></div>'+riderIdentity+riderRoute+'<ul class="partner-order-items">'+rows+'</ul><div class="partner-order-foot"><strong>'+money(o.total_kobo)+'</strong><div>'+buttons+reportButton+handoverButton+'</div></div></article>'}
function isCurrentWorkspace(workspace){return state===workspace&&ctx().user?.id===workspace.userId&&ctx().roles?.includes(workspace.mode)}
async function load(){
  const workspace=state;
  if(workspace.loading||!isCurrentWorkspace(workspace))return;
  workspace.loading=true;
  workspace.error="";
  workspace.payoutError="";
  workspace.payoutHistory=[];
  render();
  try{
    const client=supabase(),user=workspace.userId;
    if(!client||!user)throw Error("Please sign in to continue.");
    workspace.loadedForUserId=user;
    if(workspace.mode==="merchant"){
      const {data,error}=await client.from("merchant_businesses").select("*").eq("owner_id",user).order("created_at",{ascending:false}).limit(1);
      if(!isCurrentWorkspace(workspace))return;
      if(error)throw error;
      workspace.business=data?.[0]||null;
      const {data:merchantApps,error:applicationError}=await client.from("role_applications").select("*").eq("user_id",user).eq("role","merchant").order("created_at",{ascending:false});
      if(!isCurrentWorkspace(workspace))return;
      if(applicationError)throw applicationError;
      workspace.merchantApplications=merchantApps||[];
      if(workspace.business){
        const [orders,products]=await Promise.all([
          client.from("orders").select("*,order_items(*)").eq("business_id",workspace.business.id).order("created_at",{ascending:false}).limit(60),
          client.from("products").select("*").eq("business_id",workspace.business.id).order("created_at",{ascending:false})
        ]);
        if(!isCurrentWorkspace(workspace))return;
        if(orders.error)throw orders.error;
        if(products.error)throw products.error;
        workspace.orders=orders.data||[];
        const riderIdentityResult=await client.rpc("get_my_order_rider_identities");
        if(!isCurrentWorkspace(workspace))return;
        if(!riderIdentityResult.error){
          const identitiesByOrder=new Map((riderIdentityResult.data||[]).map(identity=>[identity.order_id,identity]));
          workspace.orders=workspace.orders.map(order=>({...order,rider_public_identity:identitiesByOrder.get(order.id)||null}));
        }
        workspace.products=products.data||[];
        const inventory=workspace.products.length
          ?await client.from("product_inventory").select("product_id,on_hand,reserved").eq("business_id",workspace.business.id).in("product_id",workspace.products.map(product=>product.id))
          :{data:[],error:null};
        if(!isCurrentWorkspace(workspace))return;
        if(inventory.error)throw inventory.error;
        workspace.inventory=inventory.data||[];
        const inventoryHistory=await client.rpc("merchant_list_inventory_history",{p_business_id:workspace.business.id});
        if(!isCurrentWorkspace(workspace))return;
        if(inventoryHistory.error)workspace.inventoryHistoryError=inventoryHistory.error.message||"Stock history is temporarily unavailable.";
        else {workspace.inventoryHistory=inventoryHistory.data||[];workspace.inventoryHistoryError="";}
        const payout=await client.rpc("get_my_payout_history");
        if(!isCurrentWorkspace(workspace))return;
        if(payout.error)workspace.payoutError=payout.error.message||"Payout history is temporarily unavailable.";
        else workspace.payoutHistory=payout.data||[];
        const reviews=await client.rpc("merchant_list_product_reviews",{p_business_id:workspace.business.id});
        if(!isCurrentWorkspace(workspace))return;
        if(reviews.error)workspace.reviewError=reviews.error.message||"Reviews are temporarily unavailable.";
        else {workspace.reviews=reviews.data||[];workspace.reviewError="";}
        const zones=await client.rpc("merchant_list_delivery_zones",{p_business_id:workspace.business.id});
        if(!isCurrentWorkspace(workspace))return;
        if(zones.error)workspace.zoneError=zones.error.message||"Delivery zones are temporarily unavailable.";
        else {workspace.deliveryZones=zones.data||[];workspace.zoneError="";}
      }
    }
    if(workspace.mode==="rider"){
      const [profile,applications]=await Promise.all([
        client.from("rider_profiles").select("*").eq("user_id",user).maybeSingle(),
        client.from("role_applications").select("*").eq("user_id",user).eq("role","rider").order("created_at",{ascending:false})
      ]);
      if(!isCurrentWorkspace(workspace))return;
      if(profile.error)throw profile.error;
      if(applications.error)throw applications.error;
      workspace.riderProfile=profile.data;
      workspace.online=profile.data?.is_available===true;
      workspace.applications=applications.data||[];
      if(profile.data?.status==="approved"){
        const [assigned,offers]=await Promise.all([
          client.from("orders").select("*,order_items(*),merchant_businesses(name,public_address)").eq("assigned_rider_id",user).order("created_at",{ascending:false}).limit(60),
          client.rpc("rider_get_dispatch_offers")
        ]);
        if(!isCurrentWorkspace(workspace))return;
        if(assigned.error)throw assigned.error;
        if(offers.error)throw offers.error;
        workspace.dispatchOffers=offers.data||[];
        workspace.orders=[...(assigned.data||[]),...workspace.dispatchOffers.map(order=>({...order,dispatch_offer:true}))];
        const payout=await client.rpc("get_my_payout_history");
        if(!isCurrentWorkspace(workspace))return;
        if(payout.error)workspace.payoutError=payout.error.message||"Payout history is temporarily unavailable.";
        else workspace.payoutHistory=payout.data||[];
      }
    }
    if((workspace.mode==="merchant"&&workspace.business?.status==="approved")||(workspace.mode==="rider"&&workspace.riderProfile?.status==="approved"))await loadOperationalSummary(workspace);
  }catch(error){
    workspace.error=error.message||"Could not load your workspace.";
  }finally{
    workspace.loading=false;
    if(isCurrentWorkspace(workspace)){
      render();
      window.App?.refreshPartnerWorkspace?.();
    }
  }
}
async function loadOperationalSummary(workspace){
  try{
    const summary=await fetchPartnerOperationalSummary(supabase(),workspace.mode,workspace.business?.id);
    if(!isCurrentWorkspace(workspace))return;
    workspace.summary=summary;workspace.summaryError="";
  }catch{
    if(!isCurrentWorkspace(workspace))return;
    workspace.summary=null;workspace.summaryError="Current totals could not be verified. Retry to load the latest figures.";
  }
}
function summaryNotice(){
  if(state.summaryError)return '<aside class="partner-error partner-summary-error" role="alert"><strong>Totals unavailable</strong><p>'+esc(state.summaryError)+'</p><button class="partner-btn" onclick="Partner.refresh()">Retry totals</button></aside>';
  if(!state.summary)return '';
  const updated=new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}).format(new Date(state.summary.generated_at));
  return '<p class="partner-summary-period">All accessible order history · '+esc(state.summary.reporting_timezone)+' calendar day for today’s count · updated '+esc(updated)+'. Catalogue stock is current.</p>';
}
function summaryMetric(label,key,note,glyph,asMoney=false){
  const value=state.summary?state.summary[key]:null;
  return metric(label,value===null?'—':asMoney?money(value):value,note,glyph);
}
async function pollDispatchOffers(){
  const workspace=state;
  if(state.loading||workspace.mode!=="rider"||!isCurrentWorkspace(workspace))return;
  const client=supabase(),user=ctx().user?.id;
  if(!client||!user||!ctx().roles?.includes("rider")||state.riderProfile?.status!=="approved")return;
  const {data,error}=await client.rpc("rider_get_dispatch_offers");
  if(error||!isCurrentWorkspace(workspace)||state.loading)return;
  const offers=data||[];
  const previous=state.dispatchOffers.map(order=>order.id).sort().join("|");
  const next=offers.map(order=>order.id).sort().join("|");
  state.dispatchOffers=offers;
  if(previous===next)return;
  state.orders=[
    ...state.orders.filter(order=>!order.dispatch_offer),
    ...offers.map(order=>({...order,dispatch_offer:true}))
  ];
  render();
  window.App?.refreshPartnerWorkspace?.();
}

function merchantPage(){
if(!state.business){
const latest=state.merchantApplications[0];
if(latest?.status==="approved")return '<section class="partner-error" role="alert"><h2>Store setup needs attention</h2><p>Your merchant application is approved, but no business record is available to this account. No store was created here. Refresh to retry, or contact campus operations so they can check the approval workflow.</p><button class="partner-btn primary" onclick="Partner.refresh()">Retry</button></section>';
return onboarding("merchant");
}
const reviewNotice=state.business.status==="approved"?"":'<aside class="partner-review-notice" role="status"><strong>Storefront review: '+esc(state.business.status.replaceAll("_"," "))+'</strong><span>Your merchant access is active. You can view your dashboard while campus operations reviews the storefront. Publishing products, fulfilling orders and changing store availability remain restricted until storefront approval.</span></aside>';
const active=state.orders.filter(o=>!["delivered","completed","cancelled","rejected"].includes(o.status));
const done=state.orders.filter(o=>["delivered","completed"].includes(o.status));
if(state.page==="orders")return reviewNotice+'<section class="partner-section"><div class="partner-section-head"><h2>Order queue</h2><span>'+active.length+' active</span></div>'+state.orders.map(o=>orderCard(o,true)).join("")+(state.orders.length?"":'<div class="partner-empty"><h3>No orders yet</h3><p>New orders will appear here when customers order from your store.</p></div>')+'</section>';
if(state.page==="products")return reviewNotice+productsPage()+merchantInventoryHistoryMarkup();
if(state.page==="reviews")return state.business.status==="approved"?merchantReviewsPage():reviewNotice+'<section class="partner-section"><h2>Customer reviews</h2><p>Review replies unlock after your storefront is approved.</p></section>';
if(state.page==="zones")return state.business.status==="approved"?merchantZonesPage():reviewNotice+'<section class="partner-section"><h2>Delivery coverage</h2><p>Delivery-area controls unlock after your storefront is approved.</p></section>';
if(state.page==="earnings")return reviewNotice+merchantEarnings();
if(state.page==="store")return reviewNotice+storePage();
if(state.page==="messages"){window.App?.setPage("messages");return "";}if(state.page==="help")return partnerHelpPage("merchant");
return reviewNotice+merchantDashboardMarkup(active,done,state.orders);
}
function merchantDashboardMarkup(active,done,orders){
let html=summaryNotice()+'<div class="partner-metric-grid">';
html+=summaryMetric("Paid orders today","paid_orders_today","Africa/Lagos calendar day","↗");
html+=summaryMetric("In progress","in_progress_orders","Paid orders requiring fulfilment","◷");
html+=summaryMetric("Completed orders","paid_completed_orders","Paid and fulfilled","✓");
html+=summaryMetric("Gross item sales","gross_sales_kobo","Paid fulfilled orders · all accessible history","₦",true);
const summary=state.summary;
const catalogSummary=state.business.status!=="approved"?"Menu setup in review · stock details available after storefront approval":summary?summary.total_products+' products · '+summary.published_products+' published · '+summary.available_units+' units available':'Catalogue totals unavailable';
html+='</div><section class="partner-section partner-overview-summary"><div><span class="partner-eyebrow">YOUR STOREFRONT</span><h2>'+esc(state.business.name)+'</h2><p>'+esc(state.business.business_type||"Business")+' · '+esc(state.business.public_address||"Pickup address not set")+'</p></div><div class="partner-overview-status"><span>Storefront review</span><strong>'+esc(state.business.status.replaceAll("_"," "))+'</strong><span>Availability</span><strong>'+(state.business.is_open?"Open":"Closed")+'</strong><span>Catalog</span><strong>'+catalogSummary+'</strong></div></section>';
if(state.business.status==="approved"&&summary?.awaiting_acceptance)html+='<aside class="partner-operation-notice" role="status"><strong>New orders need attention</strong><span>'+summary.awaiting_acceptance+' paid order(s) are waiting for your response.</span><button class="partner-btn" onclick="Partner.go(&quot;orders&quot;)">Review orders</button></aside>';
html+='<section class="partner-section"><div class="partner-section-head"><h2>Recent orders</h2><button class="partner-btn" onclick="Partner.go(&quot;orders&quot;)">View all orders</button></div>';
html+=orders.slice(0,5).map(o=>orderCard(o,true)).join("");
if(!orders.length)html+='<div class="partner-empty"><h3>No orders yet</h3><p>Your store has no recorded orders. New eligible orders will appear here when customers order.</p></div>';
html+='</section><section class="partner-section partner-quick-grid"><button class="partner-btn" onclick="Partner.go(&quot;products&quot;)"><strong>Add products</strong><small>Keep your menu up to date</small></button><button class="partner-btn" onclick="Partner.go(&quot;store&quot;)"><strong>Store settings</strong><small>Profile and opening status</small></button><button class="partner-btn" onclick="Partner.go(&quot;orders&quot;)"><strong>Manage orders</strong><small>Review and update customer orders</small></button></section>';
const lowStock=summary?.low_stock||[];
 const bestSellers=summary?.top_products||[];
 html+='<section class="partner-section partner-insights"><div class="partner-section-head"><h2>Store insights</h2><span>All-history sales · current stock</span></div><div class="partner-insight-columns"><div><h3>Low-stock watch</h3><p class="partner-insight-empty">Showing up to 10 lowest-stock products.</p>'+(lowStock.length?lowStock.map(item=>'<div class="partner-insight-row"><span><strong>'+esc(item.product_name)+'</strong><small>'+(item.missing?"Stock record missing · add stock":"Reserved "+item.reserved+" · On hand "+item.on_hand)+'</small></span><b>'+item.available_units+' left</b></div>').join(""):'<p class="partner-insight-empty">'+(summary?'No products are at or below five available units.':'Stock totals are unavailable.')+'</p>')+'</div><div><h3>Top sellers</h3>'+(bestSellers.length?bestSellers.map(item=>'<div class="partner-insight-row"><span><strong>'+esc(item.product_name)+'</strong><small>'+item.quantity+' units sold</small></span><b>'+money(item.revenue_kobo)+'</b></div>').join(""):'<p class="partner-insight-empty">'+(summary?'Paid completed sales will appear here.':'Sales totals are unavailable.')+'</p>')+'</div></div></section>';
 return html;
}
function riderPage(){if(!state.riderProfile)return onboarding("rider");const rp=state.riderProfile;if(rp.status!=="approved")return '<section class="partner-pending"><span class="partner-pending-icon">⌛</span><h2>Application in review</h2><p>Your rider details are saved. Operations will verify your account before you can accept deliveries.</p><span class="partner-status-chip">'+esc(rp.status.replaceAll("_"," "))+'</span></section>';const active=state.orders.filter(o=>o.assigned_rider_id===ctx().user?.id&&!["delivered","completed","cancelled"].includes(o.status));const available=state.orders.filter(o=>o.dispatch_offer);if(state.page==="deliveries")return '<section class="partner-section"><div class="partner-section-head"><h2>Delivery board</h2><span>'+available.length+' open · '+active.length+' assigned</span></div><h3>My active runs</h3>'+active.map(o=>orderCard(o,false)).join("")+(active.length?"":'<div class="partner-empty"><p>No active deliveries assigned to you.</p></div>')+'<h3>Available jobs</h3>'+available.map(o=>orderCard(o,false)).join("")+(available.length?"":'<div class="partner-empty"><p>No pickup-ready jobs are available right now.</p></div>')+'</section>';if(state.page==="earnings")return riderEarnings();if(state.page==="help")return partnerHelpPage("rider");if(state.page==="profile")return '<section class="partner-section partner-profile"><h2>Rider profile</h2><p>Vehicle: '+esc(rp.vehicle_type)+'</p><p>Emergency contact: '+esc(rp.emergency_contact_name||"Not added")+' · '+esc(rp.emergency_contact_phone||"")+'</p><p>Go online only when you are ready to accept campus deliveries and can share a fresh GPS location. Location sharing and dispatch availability are separate.</p><p>Live GPS sharing: '+(window.App?.isRiderLocationSharing?.()?"Requested / active":"Off")+'</p><button class="partner-btn" type="button" onclick="Partner.action(\'location\')">'+(window.App?.isRiderLocationSharing?.()?"Stop live GPS sharing":"Start live GPS sharing")+'</button>'+actionBtn(state.online?"Go offline":"Go online","availability")+'<button class="partner-btn" type="button" onclick="Partner.openSupport()">Report a problem or safety concern</button></section>';return summaryNotice()+'<div class="partner-metric-grid">'+summaryMetric("Active deliveries","in_progress_orders","Paid currently assigned orders","🛵")+metric("Current offers",available.length,"Offers available to this account","＋")+summaryMetric("Completed orders","paid_completed_orders","Paid and fulfilled · all accessible history","✓")+summaryMetric("Gross delivery fees","gross_delivery_fees_kobo","Not verified rider earnings or payouts","₦",true)+'</div><section class="partner-section"><div class="partner-section-head"><h2>Next up</h2><button onclick="Partner.go(\'deliveries\')">View delivery board →</button></div>'+active.map(o=>orderCard(o,false)).join("")+(active.length?"":'<div class="partner-empty"><span>🛵</span><h3>Ready for your next delivery?</h3><p>Go online to receive delivery offers for your campus. You can turn availability off anytime.</p><button class="partner-btn primary" onclick="Partner.toggleOnline()">'+(state.online?"Go offline":"Go online")+'</button></div>')+'</section><section class="partner-section partner-safety-panel"><div><h2>Need help on a delivery?</h2><p>Report a safety concern, customer issue, route problem or dispatch difficulty to UNIVERY support.</p></div><button class="partner-btn primary" type="button" onclick="Partner.openSupport()">Report an issue</button></section>'}
function onboarding(role){
  const apps=role==="merchant"?state.merchantApplications:state.applications,latest=apps[0];
  if(latest?.status==="pending"){
    if(role==="merchant"&&!latest.identity_document_path)return '<section class="partner-pending"><span class="partner-pending-icon">✦</span><h2>Identity verification required</h2><p>Your merchant application is pending, but operations cannot approve it until you attach one government ID.</p><form class="partner-form merchant-pending-id-form" data-draft-id="'+crypto.randomUUID()+'" onsubmit="Partner.attachIdentityDocument(event,\''+latest.id+'\')">'+merchantIdentityDocumentField()+'<button type="submit" class="partner-btn primary">Submit ID for review</button></form></section>';
    return '<section class="partner-pending"><span class="partner-pending-icon">✦</span><h2>Partner application submitted</h2><p>Your '+role+' application is under review. You’ll unlock the live workspace when approved.</p><span class="partner-status-chip">PENDING REVIEW</span></section>';
  }
  const intro='<div class="partner-onboard-intro"><span class="partner-eyebrow">JOIN UNIVERY · PARTNER</span><h2>Build your campus business with us.</h2><p>One onboarding. Your partner workspace, orders and earnings in one place.</p></div>';
  if(role==="merchant")return '<section class="partner-onboard">'+intro+merchantApplicationWizard()+'</section>';
  const riderApplication=ctx().riderApplicationAvailable===false
    ?'<p class="partner-error" role="alert">Secure rider verification is not available yet. Contact campus operations before sending an application.</p>'
    :'<button class="partner-btn primary" type="button" onclick="Partner.applicationForm(&quot;rider&quot;)">Start secure rider application</button>';
  return '<section class="partner-onboard">'+intro+riderApplication+'</section>';
}
function productsPage(){if(state.business?.status!=="approved")return '<section class="partner-section"><div class="partner-section-head"><h2>Products & menu</h2></div><p class="partner-review-notice">Product management becomes available after storefront approval.</p><div class="partner-product-list">'+state.products.map(p=>'<article class="partner-product"><div><strong>'+esc(p.name)+'</strong><small>'+money(p.price_kobo)+' · '+(p.is_available?"Published":"Hidden")+'</small></div></article>').join("")+(state.products.length?"":'<div class="partner-empty"><h3>No products yet</h3><p>Your catalog is empty. Product management will be available after storefront approval.</p></div>')+'</div></section>';return '<section class="partner-section"><div class="partner-section-head"><h2>Products & menu</h2><button class="partner-btn primary" onclick="Partner.showProductForm()">＋ Add product</button></div><div class="partner-product-list">'+state.products.map(p=>{const inv=state.inventory.find(x=>x.product_id===p.id),stock=Math.max(0,Number(inv?.on_hand||0)-Number(inv?.reserved||0));return '<article class="partner-product"><div class="partner-product-thumb">'+(p.image_path?'<img src="'+esc(p.image_path)+'" alt="'+esc(p.name)+'" loading="lazy" decoding="async">':'<span>✦</span>')+'</div><div><strong>'+esc(p.name)+'</strong><small>'+esc(p.description||"")+'</small><strong>'+money(p.price_kobo)+'</strong><small>'+stock+' available · '+(p.is_available?"Published":"Hidden")+'</small></div><div class="partner-product-actions"><button class="partner-btn" onclick="Partner.editProduct(&quot;'+p.id+'&quot;)">Edit</button><button class="partner-btn" onclick="Partner.setStock(&quot;'+p.id+'&quot;)">Stock</button>'+ (stock>0?'<button class="partner-btn" onclick="Partner.setSoldOut(&quot;'+p.id+'&quot;)">Mark sold out</button>':'')+'<button class="partner-btn" onclick="Partner.toggleProduct(&quot;'+p.id+'&quot;, '+(!p.is_available)+')">'+(p.is_available?"Hide":"Publish")+'</button></div></article>'}).join("")+(state.products.length?"":'<div class="partner-empty"><h3>No products yet</h3><p>Add your first menu item or product. It stays hidden until you publish it.</p></div>')+'<div id="partner-product-form"></div></section>'}
function storePage(){
  const b=state.business,coords=b.latitude!=null&&b.longitude!=null?Number(b.latitude).toFixed(6)+", "+Number(b.longitude).toFixed(6):"No GPS pin saved";
  return '<section class="partner-section"><h2>Store settings</h2><form class="partner-form merchant-store-settings" data-business-id="'+esc(b.id)+'" onsubmit="Partner.updateStore(event)"><label>Business name<input name="name" required value="'+esc(b.name)+'"></label><label>Category<select name="business_type" required><option value="food" '+(b.business_type==="food"?"selected":"")+' >Food</option><option value="grocery" '+(b.business_type==="grocery"?"selected":"")+' >Grocery</option><option value="drinks" '+(b.business_type==="drinks"?"selected":"")+' >Drinks</option><option value="services" '+(b.business_type==="services"?"selected":"")+' >Services</option><option value="other" '+(b.business_type==="other"?"selected":"")+' >Other</option></select></label><label>Store address<input name="public_address" value="'+esc(b.public_address||"")+'"></label><label>Short description<textarea name="description">'+esc(b.description||"")+'</textarea></label><label>Delivery fee (₦)<input name="delivery_fee" type="number" min="0" max="10000000000" step="1" value="'+Math.round(Number(b.delivery_fee_kobo||0)/100)+'"></label><div class="merchant-store-hours">'+merchantHoursEditor(b.operating_hours||null)+'</div><div class="merchant-store-images">'+merchantImageField("logo",b.logo_path||"")+merchantImageField("cover",b.cover_path||"")+'</div><button class="partner-btn primary">Save changes</button></form><div class="partner-location-panel"><h3>Store map pin</h3><p>'+esc(coords)+' · '+(b.location_accuracy_m!=null?Math.round(Number(b.location_accuracy_m))+"m GPS accuracy":"")+'</p><p>Update only when you are physically at your pickup point. This is a one-time capture, not live tracking.</p><button class="partner-btn" onclick="Partner.captureStorePin()">📍 Update store pin from GPS</button><p id="store-pin-update-status" aria-live="polite"></p></div></section>';
}
function payoutHistoryMarkup(){const rows=state.payoutHistory||[];return '<section class="partner-section"><div class="partner-section-head"><h2>Payout history</h2><span>Admin-recorded payout ledger</span></div>'+(state.payoutError?'<div class="partner-error" role="alert"><p>'+esc(state.payoutError)+'</p><button class="partner-btn" onclick="Partner.refresh()">Retry</button></div>':rows.map(p=>'<article class="partner-order-card"><div class="partner-order-head"><div><small>PAYOUT · '+esc(p.id.slice(0,8).toUpperCase())+'</small><h3>'+date(p.created_at)+'</h3></div><span class="partner-status-chip">'+esc(p.status.toUpperCase())+'</span></div><div class="partner-order-foot"><strong>'+money(p.amount_kobo)+'</strong><span>'+(p.payment_reference?'Reference: '+esc(p.payment_reference):'No transfer reference yet')+'</span></div></article>').join("")+(rows.length?"":'<div class="partner-empty"><p>No payout records have been issued to this account yet.</p></div>'))+'</section>'}
function merchantInventoryHistoryMarkup(){
 const rows=state.inventoryHistory||[];
 return '<section class="partner-section partner-inventory-history"><div class="partner-section-head"><div><h2>Stock adjustment history</h2><p>Recent stock changes recorded in the audit ledger.</p></div><span>Latest 100</span></div>'+(state.inventoryHistoryError?'<div class="partner-error" role="alert">'+esc(state.inventoryHistoryError)+'</div>':rows.length?rows.map(row=>'<article class="partner-insight-row"><span><strong>'+esc(row.product_name)+'</strong><small>'+date(row.created_at)+'</small></span><span><small>On hand '+Number(row.before_state?.on_hand??0)+' → '+Number(row.after_state?.on_hand??0)+'</small><small>Reserved '+Number(row.before_state?.reserved??0)+' → '+Number(row.after_state?.reserved??0)+'</small></span></article>').join(""):'<div class="partner-empty"><p>Stock adjustments will appear here after you update inventory.</p></div>')+'</section>';
}
function merchantZonesPage(){
 const b=state.business,zones=state.deliveryZones||[];
 const rows=zones.map(z=>'<article class="partner-order-card"><div class="partner-order-head"><div><small>DELIVERY AREA</small><h3>'+esc(z.name)+'</h3></div><span class="partner-status-chip">'+(z.is_active?"ACTIVE":"PAUSED")+'</span></div><p>'+Number(z.radius_meters||0).toLocaleString("en-NG")+' metre radius · '+Number(z.center_latitude).toFixed(5)+', '+Number(z.center_longitude).toFixed(5)+'</p><div class="partner-product-actions"><button class="partner-btn" onclick="Partner.editDeliveryZone(&quot;'+z.id+'&quot;)">Edit</button><button class="partner-btn" onclick="Partner.toggleDeliveryZone(&quot;'+z.id+'&quot;)">'+(z.is_active?"Pause":"Activate")+'</button></div></article>').join("");
 return '<section class="partner-section"><div class="partner-section-head"><div><h2>Delivery coverage</h2><p>Customers can check out only when their saved address falls inside an active delivery area.</p></div></div>'+(state.zoneError?'<div class="partner-error" role="alert">'+esc(state.zoneError)+'</div>':"")+'<div class="partner-zone-note">'+(zones.some(z=>z.is_active)?"Active zones are enforced during delivery quote and order creation.":"No active zones yet. Until you activate a zone, the standard campus distance rules remain in effect.")+'</div><form class="partner-form partner-zone-form" id="partner-zone-form" onsubmit="Partner.saveDeliveryZone(event)"><input type="hidden" name="zone_id"><h3>Add or edit a delivery area</h3><label>Area name<input name="name" maxlength="100" required placeholder="e.g. Choba within 2km"></label><div class="partner-zone-coordinates"><label>Centre latitude<input name="latitude" type="number" step="any" min="-90" max="90" required value="'+(b.latitude??"")+'"></label><label>Centre longitude<input name="longitude" type="number" step="any" min="-180" max="180" required value="'+(b.longitude??"")+'"></label></div><label>Delivery radius <strong><output id="partner-zone-radius-output">2,000 m</output></strong><input name="radius" type="range" min="100" max="10000" step="100" value="2000" oninput="document.getElementById(&quot;partner-zone-radius-output&quot;).textContent=Number(this.value).toLocaleString()+&quot; m&quot;"></label><label class="partner-zone-active"><input name="active" type="checkbox" checked> <span>Zone is active</span></label><button class="partner-btn primary" type="submit">Save delivery area</button><p class="muted">The centre defaults to your saved store pin. You can adjust it. Radius is measured in a straight line; route distance and the standard delivery fee are calculated separately.</p></form>'+ (rows||'<div class="partner-empty"><h3>No delivery areas configured</h3><p>Add a radius around your pickup location to control where customers can place orders.</p></div>')+'</section>';
}
async function saveDeliveryZone(event){
 event.preventDefault();
 const form=event.currentTarget,d=new FormData(form),lat=Number(d.get("latitude")),lon=Number(d.get("longitude")),radius=Number(d.get("radius"));
 if(!Number.isFinite(lat)||lat < -90||lat>90||!Number.isFinite(lon)||lon < -180||lon>180)return alert("Enter valid centre coordinates.");
 if(!Number.isInteger(radius)||radius<100||radius>10000)return alert("Radius must be between 100m and 10km.");
 const {error}=await supabase().rpc("merchant_save_delivery_zone",{p_zone_id:String(d.get("zone_id")||"")||null,p_business_id:state.business.id,p_name:String(d.get("name")||"").trim(),p_latitude:lat,p_longitude:lon,p_radius_meters:radius,p_is_active:d.get("active")==="on"});
 if(error)return alert(error.message);
 await refresh();
}
function editDeliveryZone(id){
 const zone=(state.deliveryZones||[]).find(x=>x.id===id),form=document.getElementById("partner-zone-form");
 if(!zone||!form)return;
 form.elements.zone_id.value=zone.id;form.elements.name.value=zone.name;form.elements.latitude.value=zone.center_latitude;form.elements.longitude.value=zone.center_longitude;form.elements.radius.value=zone.radius_meters;
 form.elements.active.checked=zone.is_active;
 const output=document.getElementById("partner-zone-radius-output");if(output)output.textContent=Number(zone.radius_meters).toLocaleString()+" m";
 form.scrollIntoView({behavior:"smooth",block:"start"});
}
async function toggleDeliveryZone(id){
 const zone=(state.deliveryZones||[]).find(x=>x.id===id);if(!zone)return;
 const {error}=await supabase().rpc("merchant_save_delivery_zone",{p_zone_id:zone.id,p_business_id:state.business.id,p_name:zone.name,p_latitude:zone.center_latitude,p_longitude:zone.center_longitude,p_radius_meters:zone.radius_meters,p_is_active:!zone.is_active});
 if(error)return alert(error.message);
 await refresh();
}
function merchantReviewsPage(){
 const reviews=state.reviews||[];
 const average=reviews.length?reviews.reduce((sum,row)=>sum+Number(row.rating||0),0)/reviews.length:0;
 const cards=reviews.map(row=>'<article class="partner-order-card partner-review-card"><div class="partner-order-head"><div><small>'+esc(row.product_name)+'</small><h3>'+Number(row.rating)+'/5 · '+esc(row.title||"Customer review")+'</h3></div><span class="partner-status-chip">PUBLISHED</span></div><p>'+esc(row.body||"")+'</p>'+(row.merchant_reply?'<div class="partner-review-reply"><strong>Your reply</strong><p>'+esc(row.merchant_reply)+'</p></div>':'<form class="partner-review-reply-form" onsubmit="Partner.replyReview(event,&quot;'+row.id+'&quot;)"><label>Reply to this customer<textarea name="reply" maxlength="1000" required placeholder="Thank the customer or address their feedback."></textarea></label><button class="partner-btn primary" type="submit">Post reply</button></form>')+'</article>').join("");
 return '<section class="partner-section"><div class="partner-section-head"><div><h2>Customer reviews</h2><p>Only moderated, published reviews for your approved store are shown.</p></div><span>'+reviews.length+' published</span></div><div class="partner-metric-grid">'+metric("Published reviews",reviews.length,"Visible to customers","★")+metric("Average rating",reviews.length?average.toFixed(1)+"/5":"—","Published reviews only","☆")+metric("Replies",reviews.filter(x=>x.merchant_reply).length,"Responses from your store","↗")+'</div>'+(state.reviewError?'<div class="partner-error" role="alert">'+esc(state.reviewError)+'</div>':"")+(cards||'<div class="partner-empty"><h3>No published reviews yet</h3><p>Verified customer reviews appear here after operations approval.</p></div>')+'</section>';
}
function partnerHelpPage(role){
 const isRider=role==="rider";
 return '<section class="partner-section partner-help-page"><div class="partner-section-head"><div><span class="partner-eyebrow">UNIVERY SUPPORT</span><h2>'+(isRider?"Rider safety & support":"Merchant support")+'</h2><p>'+(isRider?"Report a delivery problem, safety concern, route issue or dispatch difficulty.":"Get help with orders, payouts, your storefront or customer issues.")+'</p></div></div><div class="partner-help-grid"><article><strong>Need help with an active order?</strong><p>Include the order ID and current stage so operations can investigate quickly.</p></article><article><strong>Urgent safety concern?</strong><p>Choose urgent priority and include only the details needed for the operations team to respond.</p></article></div><button class="partner-btn primary" type="button" onclick="Partner.openSupport()">Create support ticket</button><button class="partner-btn" type="button" onclick="window.UNIVERY_OPEN_SUPPORT_HISTORY?.()">View support cases</button><p class="muted">Your ticket is linked to your signed-in account. Operations verifies your role and store or rider access before accepting the ticket.</p></section>';
}
function openPartnerSupport(orderId=null){
 const roles=ctx().roles||[],role=roles.includes("rider")?"rider":roles.includes("merchant")?"merchant":null;
 if(!role||!ctx().user?.id)return alert("Sign in with an approved merchant or rider account to contact support.");
 if(orderId&&!/^[0-9a-f-]{36}$/i.test(String(orderId)))return alert("Invalid order reference.");
 document.getElementById("partner-support-modal")?.remove();
 const modal=document.createElement("div");modal.id="partner-support-modal";modal.className="partner-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-labelledby","partner-support-title");
 modal.innerHTML='<div class="partner-modal-card partner-support-card"><button type="button" class="partner-modal-close" aria-label="Close support form">×</button><span class="partner-eyebrow">UNIVERY SUPPORT</span><h2 id="partner-support-title">'+(role==="rider"?"Rider issue report":"Merchant support request")+'</h2><p>'+(orderId?"This report will be linked to order "+esc(String(orderId).slice(0,8).toUpperCase())+".":"Tell operations what you need help with.")+'</p><form class="partner-form" id="partner-support-form"><input type="hidden" name="order_id" value="'+esc(orderId||"")+'"><label>Category<select name="category" required><option value="general">General support</option><option value="delivery">Delivery / order issue</option><option value="payment">Payment / payout</option><option value="merchant">Merchant / store issue</option><option value="rider">Rider / safety issue</option></select></label><label>Priority<select name="priority" required><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent · safety or serious disruption</option></select></label><label>Subject<input name="subject" required minlength="1" maxlength="160" placeholder="Briefly describe the issue"></label><label>Details<textarea name="message" required minlength="1" maxlength="4000" rows="5" placeholder="Include the order stage, what happened and what help you need."></textarea></label><p class="partner-support-status" role="status" aria-live="polite"></p><button class="partner-btn primary" type="submit">Send to UNIVERY operations</button></form></div>';
 const close=()=>modal.remove();modal.querySelector(".partner-modal-close").addEventListener("click",close);modal.addEventListener("click",e=>{if(e.target===modal)close()});
 modal.querySelector("#partner-support-form").addEventListener("submit",async event=>{
  event.preventDefault();const form=event.currentTarget,fd=new FormData(form),submit=form.querySelector('button[type="submit"]'),status=form.querySelector(".partner-support-status");
  submit.disabled=true;submit.textContent="Sending…";if(status)status.textContent="";
  try{
   const {data,error}=await supabase().rpc("submit_support_ticket",{p_order_id:String(fd.get("order_id")||"")||null,p_category:String(fd.get("category")),p_priority:String(fd.get("priority")),p_subject:String(fd.get("subject")||"").trim(),p_message:String(fd.get("message")||"").trim()});
   if(error)throw error;
   close();window.UNIVERY_OPEN_SUPPORT_HISTORY?.(data);window.App?.showToast?.("Support ticket "+String(data).slice(0,8)+" submitted.");
  }catch(error){if(status)status.textContent=error.message||"Could not submit your support request.";submit.disabled=false;submit.textContent="Send to UNIVERY operations"}
 });
 document.body.append(modal);modal.querySelector(".partner-modal-close").focus();
}
async function replyReview(event,id){
 event.preventDefault();
 const form=event.currentTarget,reply=String(new FormData(form).get("reply")||"").trim();
 if(reply.length<2||reply.length>1000)return alert("Reply must be 2–1,000 characters.");
 const {error}=await supabase().rpc("merchant_reply_product_review",{p_review_id:id,p_reply:reply});
 if(error)return alert(error.message);
 await refresh();
}
function merchantEarnings(){
 const recent=state.orders.filter(o=>["delivered","completed"].includes(o.status)&&o.payment_status==="paid");
 return summaryNotice()+'<section class="partner-section"><div class="partner-metric-grid">'+summaryMetric("Completed orders","paid_completed_orders","Paid and fulfilled","✓")+summaryMetric("Gross item sales","gross_sales_kobo","All accessible paid fulfilled orders","₦",true)+summaryMetric("UNIVERY commission","commission_kobo","Sum of stored order commission","%",true)+summaryMetric("Net item sales","net_sales_kobo","Goods less commission · not a payout balance","₦",true)+metric("Payout records shown",state.payoutHistory.length,"Recent admin-created ledger entries","↗")+'</div><h2>Recent sales records</h2><p>Up to 60 recently loaded orders. Summary totals above cover all accessible order history. Refund adjustments and verified bank transfers remain separate.</p>'+recent.map(o=>'<article class="partner-order-card"><div class="partner-order-head"><div><small>ORDER · '+esc(o.id.slice(0,8))+'</small><h3>'+date(o.updated_at)+'</h3></div><span class="partner-status-chip">FULFILLED</span></div><div class="partner-order-foot"><strong>'+money(o.merchant_net_kobo)+'</strong><span>Net item sales · gross '+money(o.subtotal_kobo)+' less recorded commission '+money(o.merchant_commission_kobo)+'</span></div></article>').join("")+'</section>'+payoutHistoryMarkup();
}
function riderEarnings(){
 const recent=state.orders.filter(o=>o.assigned_rider_id===ctx().user?.id&&["delivered","completed"].includes(o.status)&&o.payment_status==="paid");
 return summaryNotice()+'<section class="partner-section"><div class="partner-metric-grid">'+summaryMetric("Completed orders","paid_completed_orders","Paid and fulfilled","✓")+summaryMetric("Gross delivery fees","gross_delivery_fees_kobo","Not verified rider earnings or payouts","₦",true)+summaryMetric("Open runs","in_progress_orders","Paid currently assigned orders","🛵")+metric("Payout records shown",state.payoutHistory.length,"Recent admin-created ledger entries","↗")+'</div><h2>Recent delivery records</h2><p>Up to 60 recently loaded orders. Summary totals above cover all accessible assigned-order history.</p>'+recent.map(o=>'<article class="partner-order-card"><div class="partner-order-head"><div><small>DELIVERY · '+esc(o.id.slice(0,8))+'</small><h3>'+date(o.updated_at)+'</h3></div><span class="partner-status-chip">DELIVERED</span></div><div class="partner-order-foot"><strong>'+money(o.delivery_fee_kobo)+'</strong><span>Delivery fee · gross amount, not a verified payout</span></div></article>').join("")+'</section>'+payoutHistoryMarkup();
}

function render(mode,page){
  mode=mode||state.mode;
  const userId=ctx().user?.id;
  if(!userId||!ctx().roles?.includes(mode)){stopRealtime();state=newWorkspaceState();return ""}
  if(state.mode!==mode||state.userId!==userId){stopRealtime();clearProductImagePreviewUrl();state=newWorkspaceState(mode,userId)}
  if(page)state.page=page;
  if((mode==="merchant"||mode==="rider")&&ctx().roles?.includes(mode)&&userId&&supabase()&&!state.loading&&state.loadedForUserId!==userId){
    void load();
  }
  syncRealtime();
  if(!ctx().roles?.includes(mode))return "";
  if(state.loading)return '<main class="partner-workspace" aria-busy="true"><div class="partner-skeleton" role="status"><p class="partner-loading-label">Loading your workspace…</p><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span></div></main>';
  if(state.error)return '<main class="partner-workspace"><section class="partner-error" role="alert"><h2>Workspace could not load</h2><p>'+esc(state.error)+'</p><button class="partner-btn primary" onclick="Partner.refresh()">Try again</button></section></main>';
  return mode==="merchant"
    ?shell("merchant",state.business?.name||"Merchant workspace","Your business, customers and orders.",merchantPage())
    :mode==="rider"
      ?shell("rider","Welcome, "+(ctx().profile?.full_name?.split(" ")[0]||"rider"),"Your campus deliveries, on your schedule.",riderPage())
      :"";
}
async function action(action){let [verb,id]=action.split(":");if(verb==="location"){if(state.mode!=="rider"||state.riderProfile?.status!=="approved")return;window.App?.toggleRiderLocationSharing();window.App?.refreshPartnerWorkspace?.();return}if(verb==="availability"){await toggleOnline();return}if(verb==="pickup_code"){const {data,error}=await supabase().rpc("merchant_get_order_pickup_code",{p_order_id:id});if(error){alert(error.message);return}alert("Merchant pickup PIN: "+data+"\nShow this only to the assigned rider for this order.");return}if(verb==="pickup_pin"||verb==="delivery_pin"){const code=prompt(verb==="pickup_pin"?"Enter the merchant pickup PIN":"Enter the customer delivery PIN");if(!code)return;const {data,error}=await supabase().rpc(verb==="pickup_pin"?"rider_verify_pickup":"rider_submit_delivery",{p_order_id:id,p_code:code.trim()});if(error){alert(error.message);return}if(!data){alert("Incorrect PIN. Check with the customer or merchant and try again.");return}await refresh();return}if(verb==="offer_accept"||verb==="offer_decline"){const {error}=await supabase().rpc("rider_respond_dispatch_offer",{p_order_id:id,p_accept:verb==="offer_accept"});if(error){alert(error.message);return}await refresh();return}const rpc="partner_order_action";const args={p_order_id:id,p_action:verb};const {error}=await supabase().rpc(rpc,args);if(error){alert(error.message);return}await refresh()}
async function captureStoreLocation(){
  const status=document.getElementById("merchant-location-status"),form=status?.closest("form");
  if(!form)return;
  if(!navigator.geolocation){status.textContent="Your browser does not support GPS location.";return}
  status.textContent="Requesting location permission…";
  navigator.geolocation.getCurrentPosition(pos=>{
    if(form.isConnected===false)return;
    const fields={latitude:String(pos.coords.latitude),longitude:String(pos.coords.longitude),location_accuracy:String(pos.coords.accuracy||0),location_captured_at:new Date().toISOString()};
    for(const [name,value] of Object.entries(fields)){
      const input=form.elements.namedItem(name);
      if(input)input.value=value;
    }
    const confirmation=form.elements.namedItem("location_confirmed");
    if(confirmation)confirmation.checked=false;
    const confirm=document.getElementById("merchant-location-confirm");
    if(confirm)confirm.hidden=false;
    status.textContent="Pin captured ("+Math.round(pos.coords.accuracy)+" m accuracy). Confirm the pin below before submitting.";
  },err=>{status.textContent=err.code===1?"Location permission denied. Enable it in browser settings and try again.":"Unable to capture location. Move outdoors and retry.";},{enableHighAccuracy:true,timeout:20000,maximumAge:0});
}
function validateRiderFile(input, kind){
 const file=input?.files?.[0],status=input?.form?.querySelector('[data-rider-file-status="'+kind+'"]');
 let message="";
 if(file&&(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>10*1024*1024)){
   message="Choose a JPG, PNG or WebP image up to 10 MB.";
 }
 input?.setCustomValidity(message);
 if(status)status.textContent=message||(file?"Photo selected. It will upload privately when you send the application.":"Choose a clear photo.");
 return !message;
}
function previewRiderFile(event){
 const input=event.currentTarget,kind=input.name==="rider_identity_document_file"?"identity":input.name==="rider_face_photo_file"?"face":"vehicle";
 validateRiderFile(input,kind);
}
function toggleRiderWhatsapp(event){
 const form=event.currentTarget.form,same=event.currentTarget.checked;
 const field=form?.querySelector("[data-rider-whatsapp-field]"),input=form?.elements.namedItem("whatsapp_phone");
 if(field)field.hidden=same;
 if(input){input.disabled=same;input.required=!same}
}
function validateRiderStep(form,step){
 const panel=form.querySelector('[data-rider-step-panel="'+step+'"]');
 if(!panel)return false;
 if(step===1){
   const phone=form.elements.namedItem("phone"),whatsapp=form.elements.namedItem("whatsapp_phone"),emergencyPhone=form.elements.namedItem("emergency_contact_phone");
   const normalizedPhone=normalizeNigerianPhone(phone.value);
   phone.setCustomValidity(normalizedPhone?"":"Enter a valid Nigerian mobile number, such as 0801 234 5678.");
   if(!form.elements.namedItem("whatsapp_same").checked){
     const normalizedWhatsapp=normalizeNigerianPhone(whatsapp.value);
     whatsapp.setCustomValidity(normalizedWhatsapp?"":"Enter a valid Nigerian WhatsApp number.");
   }else whatsapp.setCustomValidity("");
   emergencyPhone.setCustomValidity(normalizeNigerianPhone(emergencyPhone.value)?"":"Enter a valid Nigerian emergency contact number.");
 }
 if(step===2)validateRiderFile(form.elements.namedItem("rider_identity_document_file"),"identity");
 if(step===4){
   validateRiderFile(form.elements.namedItem("rider_face_photo_file"),"face");
   validateRiderFile(form.elements.namedItem("rider_vehicle_photo_file"),"vehicle");
 }
 const invalid=Array.from(panel.querySelectorAll("input,select,textarea")).find(input=>!input.checkValidity());
 if(invalid){invalid.reportValidity();invalid.focus({preventScroll:true});return false}
 return true;
}
function refreshRiderReview(form){
 const review=form.querySelector("[data-rider-review]");
 if(!review)return;
 const value=name=>String(form.elements.namedItem(name)?.value||"").trim();
 const same=form.elements.namedItem("whatsapp_same").checked;
 const rows=[
   ["Full name",value("full_name")],
   ["Phone",normalizeNigerianPhone(value("phone"))],
   ["WhatsApp",same?normalizeNigerianPhone(value("phone")):normalizeNigerianPhone(value("whatsapp_phone"))],
   ["Emergency contact",value("emergency_contact_name")],
   ["Emergency phone",normalizeNigerianPhone(value("emergency_contact_phone"))],
   ["ID type",form.elements.namedItem("identity_document_type").selectedOptions[0]?.textContent||""],
   ["ID photo","Selected · private to authorized reviewers"],
   ["Vehicle",form.elements.namedItem("vehicle_type").selectedOptions[0]?.textContent||""],
   ["Brand and model",value("vehicle_brand_model")],
   ["Colour",value("vehicle_color")],
   ["Plate",value("vehicle_plate")||"Not provided · admins only"],
   ["Face photo","Selected · private to authorized reviewers"],
   ["Vehicle photo","Selected · private to authorized reviewers"]
 ];
 review.innerHTML=rows.map(([label,content])=>'<div class="rider-review-row"><span>'+esc(label)+'</span><strong>'+esc(content)+'</strong></div>').join("");
}
function showRiderStep(form,step,focusHeading=false){
 const max=riderApplicationSteps.length,target=Math.max(1,Math.min(max,Number(step)||1));
 form.dataset.currentStep=String(target);
 form.querySelectorAll("[data-rider-step-panel]").forEach(panel=>{panel.hidden=Number(panel.dataset.riderStepPanel)!==target});
 form.querySelectorAll("[data-rider-step-nav]").forEach(button=>{
   const number=Number(button.dataset.riderStepNav);
   if(number<=Number(form.dataset.maxStep||1))button.disabled=false;
   button.toggleAttribute("aria-current",number===target);
   if(number===target)button.setAttribute("aria-current","step");
   else button.removeAttribute("aria-current");
 });
 const progress=form.querySelector("[data-rider-progress]");
 if(progress){progress.setAttribute("aria-valuenow",String(target));progress.querySelector("span").style.width=(target/max*100)+"%"}
 const back=form.querySelector("[data-rider-back]"),next=form.querySelector("[data-rider-next]"),submit=form.querySelector("[data-rider-submit]");
 if(back)back.hidden=target===1;
 if(next)next.hidden=target===max;
 if(submit)submit.hidden=target!==max;
 if(target===max)refreshRiderReview(form);
 if(focusHeading)form.querySelector('[data-rider-step-panel="'+target+'"] h3')?.focus({preventScroll:true});
}
function setRiderApplicationStep(event,target){
 const form=event.currentTarget.closest("form[data-rider-wizard]");
 if(!form)return;
 const current=Number(form.dataset.currentStep||1),max=Number(form.dataset.maxStep||1),step=Number(target);
 if(!Number.isInteger(step)||step<1||step>riderApplicationSteps.length||(step>max&&step!==current+1))return;
 if(step>current&&!validateRiderStep(form,current))return;
 if(step>max)form.dataset.maxStep=String(step);
 showRiderStep(form,step,true);
}
function validateMerchantStep(form,step){
  const panel=form.querySelector('[data-merchant-step-panel="'+step+'"]');
  if(!panel)return false;
  const invalid=[...panel.querySelectorAll("input,select,textarea")].find(control=>control.willValidate&&!control.checkValidity());
  if(invalid){invalid.reportValidity();return false}
  if(step===6&&!form.elements.namedItem("identity_document_path").value){
    const status=form.querySelector(".merchant-identity-status");
    if(status)status.textContent="Upload your selected government ID before continuing.";
    return false;
  }
  if(step===5){
    try{buildMerchantOperatingHours(new FormData(form))}
    catch(error){window.App?.showToast(error.message);return false}
  }
  return true;
}
function showMerchantStep(form,step,focusHeading=false){
  const max=merchantApplicationSteps.length;
  const target=Math.max(1,Math.min(max,Number(step)||1));
  form.dataset.currentStep=String(target);
  form.querySelectorAll("[data-merchant-step-panel]").forEach(panel=>{panel.hidden=Number(panel.dataset.merchantStepPanel)!==target});
  form.querySelectorAll("[data-merchant-step-nav]").forEach(button=>{
    const number=Number(button.dataset.merchantStepNav);
    if(number===target)button.setAttribute("aria-current","step");else button.removeAttribute("aria-current");
    button.disabled=number>Number(form.dataset.maxStep||1);
  });
  const progress=form.querySelector(".merchant-step-progress");
  if(progress){progress.setAttribute("aria-valuenow",String(target));progress.querySelector("span").style.width=(target/max*100)+"%"}
  const back=form.querySelector("[data-merchant-back]"),next=form.querySelector("[data-merchant-next]"),submit=form.querySelector("[data-merchant-submit]");
  if(back)back.hidden=target===1;
  if(next)next.hidden=target===max;
  if(submit)submit.hidden=target!==max;
  if(focusHeading)form.querySelector('[data-merchant-step-panel="'+target+'"] h3')?.focus({preventScroll:true});
}
function setApplicationStep(event,target){
  const form=event.currentTarget.closest("form[data-merchant-wizard]");
  if(!form)return;
  const current=Number(form.dataset.currentStep||1),max=Number(form.dataset.maxStep||1),step=Number(target);
  if(!Number.isInteger(step)||step<1||step>merchantApplicationSteps.length||(step>max&&step!==current+1))return;
  if(step>current&&!validateMerchantStep(form,current))return;
  if(step>max)form.dataset.maxStep=String(step);
  showMerchantStep(form,step,true);
}
function markOperatingHoursChanged(event){
  const form=event.currentTarget.form,changed=form?.elements.namedItem("operating_hours_changed");
  if(changed)changed.value="true";
}
function toggleOperatingDay(event,day){
  const checkbox=event.currentTarget,form=checkbox.form;
  for(const period of ["open","close"]){
    const input=form?.elements.namedItem("hours_"+day+"_"+period);
    if(input){input.disabled=checkbox.checked;input.required=!checkbox.checked}
  }
  markOperatingHoursChanged(event);
}
function resetStoreAsset(event,assetType){
  const form=event.currentTarget.form,file=event.currentTarget.files?.[0];
  if(!file)return;
  form.elements.namedItem(assetType+"_path").value="";
  form.elements.namedItem(assetType+"_uploaded_file_name").value="";
  const status=form.querySelector('[data-store-image-status="'+assetType+'"]');
  if(status)status.textContent="Upload the selected image before submitting.";
  const preview=form.querySelector('[data-store-image-preview="'+assetType+'"]');
  if(preview)preview.replaceChildren();
  const remove=form.querySelector('[data-store-image-remove="'+assetType+'"]');
  if(remove)remove.hidden=true;
}
function clearStoreAsset(event,assetType){
  const form=event.currentTarget.form;
  form.elements.namedItem(assetType+"_path").value="";
  form.elements.namedItem(assetType+"_uploaded_file_name").value="";
  const input=form.elements.namedItem(assetType+"_file");
  if(input)input.value="";
  const preview=form.querySelector('[data-store-image-preview="'+assetType+'"]');
  if(preview)preview.replaceChildren();
  const status=form.querySelector('[data-store-image-status="'+assetType+'"]');
  if(status)status.textContent="Image will be removed when you save store settings.";
  event.currentTarget.hidden=true;
}
function resetIdentityDocument(event){
  const form=event.currentTarget.form,file=event.currentTarget.files?.[0];
  if(!file)return;
  const path=form.elements.namedItem("identity_document_path");
  if(path.value)form.dataset.previousIdentityPath=path.value;
  path.value="";
  const status=form.querySelector(".merchant-identity-status");
  if(status)status.textContent="Upload this selected document before continuing.";
  const remove=form.querySelector(".merchant-identity-remove");
  if(remove)remove.hidden=true;
}
function changeIdentityDocumentType(event){
  const form=event.currentTarget.form,path=form.elements.namedItem("identity_document_path");
  if(!path.value)return;
  form.dataset.previousIdentityPath=path.value;
  path.value="";
  const status=form.querySelector(".merchant-identity-status");
  if(status)status.textContent="The document type changed. Upload the document again to confirm it matches.";
  const remove=form.querySelector(".merchant-identity-remove");
  if(remove)remove.hidden=true;
}
async function uploadIdentityDocument(event){
  const button=event.currentTarget,form=button.closest("form"),input=form?.elements.namedItem("identity_document_file"),file=input?.files?.[0],status=form?.querySelector(".merchant-identity-status");
  if(!file){if(status)status.textContent="Choose your government ID file first.";return}
  const extension={"image/jpeg":"jpg","image/png":"png","application/pdf":"pdf"}[file.type];
  if(!extension||file.size>10*1024*1024){if(status)status.textContent="Choose a JPG, PNG or PDF file up to 10 MB.";input.value="";return}
  if(!form.elements.namedItem("identity_document_type").value||!form.elements.namedItem("identity_document_consent").checked){if(status)status.textContent="Choose the ID type and confirm the privacy notice before uploading.";return}
  const userId=ctx().user?.id,draftId=form.dataset.draftId;
  if(!userId||!draftId){if(status)status.textContent="Your sign-in expired. Sign in again before uploading.";return}
  button.disabled=true;
  if(status)status.textContent="Uploading securely to private storage…";
  try{
    const path=userId+"/"+draftId+"/"+crypto.randomUUID()+"."+extension;
    const {error}=await supabase().storage.from("merchant-verification-documents").upload(path,file,{contentType:file.type,cacheControl:"0",upsert:false});
    if(error)throw error;
    form.elements.namedItem("identity_document_path").value=path;
    const remove=form.querySelector(".merchant-identity-remove");
    if(remove)remove.hidden=false;
    if(status)status.textContent="Private ID upload complete ("+file.name+"). The daily cleanup job deletes it after 30 days.";
    const previousPath=form.dataset.previousIdentityPath;
    if(previousPath&&previousPath!==path){
      const {error:removeError}=await supabase().storage.from("merchant-verification-documents").remove([previousPath]);
      if(removeError&&status)status.textContent="New ID uploaded. An earlier unsubmitted copy could not be removed yet and will be cleaned up automatically.";
      delete form.dataset.previousIdentityPath;
    }
  }catch(error){if(status)status.textContent=error.message||"ID document upload failed. Try again."}
  finally{button.disabled=false}
}
async function removeIdentityDocument(event){
  const button=event.currentTarget,form=button.closest("form"),path=form?.elements.namedItem("identity_document_path").value,status=form?.querySelector(".merchant-identity-status");
  if(!path)return;
  button.disabled=true;
  try{
    const {error}=await supabase().storage.from("merchant-verification-documents").remove([path]);
    if(error)throw error;
    form.elements.namedItem("identity_document_path").value="";
    form.elements.namedItem("identity_document_file").value="";
    if(status)status.textContent="Document removed. Upload a government ID to continue.";
    button.hidden=true;
  }catch(error){if(status)status.textContent=error.message||"Could not remove the uploaded document."}
  finally{button.disabled=false}
}
async function attachIdentityDocument(event,applicationId){
  event.preventDefault();
  const form=event.currentTarget,path=form.elements.namedItem("identity_document_path").value,type=form.elements.namedItem("identity_document_type").value,status=form.querySelector(".merchant-identity-status");
  if(!path||!type||!form.elements.namedItem("identity_document_consent").checked){if(status)status.textContent="Choose an ID, upload it, and confirm the privacy notice.";return}
  const {error}=await supabase().rpc("attach_merchant_identity_document",{p_application_id:applicationId,p_identity_document_path:path,p_identity_document_type:type,p_identity_consent:true});
  if(error){if(status)status.textContent=error.message||"Could not attach the identity document.";return}
  const context=ctx();
  if(Array.isArray(context.applications)){
    context.applications=context.applications.map(application=>application.id===applicationId?{...application,identity_document_path:path,identity_document_type:type}:application);
  }
  state.merchantApplications=state.merchantApplications.map(application=>application.id===applicationId?{...application,identity_document_path:path,identity_document_type:type}:application);
  document.getElementById("partner-application-modal")?.remove();
  window.App?.showToast("Identity document submitted securely for review.");
  await load();
}
async function uploadStoreAsset(event,assetType){
  const button=event.currentTarget,form=button.closest("form"),input=form?.elements.namedItem(assetType+"_file"),file=input?.files?.[0];
  const status=form?.querySelector('[data-store-image-status="'+assetType+'"]');
  if(!file){if(status)status.textContent="Choose a JPG, PNG or WebP image first.";return}
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){if(status)status.textContent="Choose a JPG, PNG or WebP image up to 5MB.";input.value="";return}
  button.disabled=true;
  if(status)status.textContent="Uploading securely…";
  try{
    const target=form.dataset.businessId?{businessId:form.dataset.businessId}:{draftId:form.dataset.draftId};
    const imageUrl=await uploadCloudinaryImage(file,"/api/cloudinary/store-image-signature",{...target,assetType});
    form.elements.namedItem(assetType+"_path").value=imageUrl;
    form.elements.namedItem(assetType+"_uploaded_file_name").value=file.name;
    const preview=form.querySelector('[data-store-image-preview="'+assetType+'"]');
    if(preview){const image=document.createElement("img");image.src=imageUrl;image.alt="Uploaded store "+assetType;image.loading="lazy";preview.replaceChildren(image)}
    const remove=form.querySelector('[data-store-image-remove="'+assetType+'"]');
    if(remove)remove.hidden=false;
    if(status)status.textContent="Upload complete. This image will be saved with your store.";
  }catch(error){if(status)status.textContent=error.message||"Store image upload failed."}
  finally{button.disabled=false}
}
async function uploadRiderApplicationFile(userId,applicationId,kind,file){
  const extension={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file?.type];
  if(!extension||!file.size||file.size>10*1024*1024)throw new Error("Choose a JPG, PNG or WebP photo up to 10 MB.");
  const path=userId+"/"+applicationId+"/"+kind+"-"+crypto.randomUUID()+"."+extension;
  const {error}=await supabase().storage.from("rider-application-documents").upload(path,file,{contentType:file.type,cacheControl:"0",upsert:false});
  if(error)throw error;
  return path;
}
async function sendRiderApplication(form){
  const status=form.querySelector("[data-rider-submit-status]"),submit=form.querySelector("[data-rider-submit]");
  for(let step=1;step<=riderApplicationSteps.length;step++){
    showRiderStep(form,step,false);
    if(!validateRiderStep(form,step)){
      form.dataset.maxStep=String(Math.max(Number(form.dataset.maxStep||1),step));
      showRiderStep(form,step,true);
      return;
    }
  }
  if(ctx().riderApplicationAvailable===false){
    showRiderStep(form,2,true);
    if(status)status.textContent="Secure rider verification is not available yet. Ask an administrator to apply the rider verification database migration before submitting.";
    return;
  }
  if(ctx().onboarding?.completed!==true||!ctx().profile?.campus_id||!ctx().profile?.university_id){
    if(status)status.textContent="Complete your university and campus profile before sending a rider application.";
    return;
  }
  const userId=ctx().user?.id,applicationId=form.dataset.draftId,details={
    full_name:String(form.elements.namedItem("full_name").value||"").trim(),
    phone:normalizeNigerianPhone(form.elements.namedItem("phone").value),
    whatsapp_phone:form.elements.namedItem("whatsapp_same").checked
      ?normalizeNigerianPhone(form.elements.namedItem("phone").value)
      :normalizeNigerianPhone(form.elements.namedItem("whatsapp_phone").value),
    whatsapp_same:form.elements.namedItem("whatsapp_same").checked,
    emergency_contact_name:String(form.elements.namedItem("emergency_contact_name").value||"").trim(),
    emergency_contact_phone:normalizeNigerianPhone(form.elements.namedItem("emergency_contact_phone").value),
    vehicle_type:form.elements.namedItem("vehicle_type").value,
    vehicle_brand_model:String(form.elements.namedItem("vehicle_brand_model").value||"").trim(),
    vehicle_color:String(form.elements.namedItem("vehicle_color").value||"").trim(),
    vehicle_plate:String(form.elements.namedItem("vehicle_plate").value||"").trim().toUpperCase()
  };
  if(!userId){if(status)status.textContent="Your sign-in expired. Sign in again before sending this application.";return}
  const files=[
    ["identity",form.elements.namedItem("rider_identity_document_file").files?.[0]],
    ["face",form.elements.namedItem("rider_face_photo_file").files?.[0]],
    ["vehicle",form.elements.namedItem("rider_vehicle_photo_file").files?.[0]]
  ];
  const uploadedPaths=[];
  let submissionAttempted=false;
  const controls=Array.from(form.querySelectorAll("input,select,textarea,button")),disabledStates=controls.map(control=>control.disabled);
  controls.forEach(control=>{control.disabled=true});
  try{
    const paths={};
    for(let index=0;index<files.length;index++){
      const [kind,file]=files[index];
      if(status)status.textContent="Uploading private application photo "+(index+1)+" of "+files.length+"…";
      paths[kind]=await uploadRiderApplicationFile(userId,applicationId,kind,file);
      uploadedPaths.push(paths[kind]);
    }
    submissionAttempted=true;
    await submitRiderApplication(supabase(),{
      identity:ctx(),
      applicationId,
      details,
      identityDocumentType:form.elements.namedItem("identity_document_type").value,
      identityDocumentPath:paths.identity,
      facePhotoPath:paths.face,
      vehiclePhotoPath:paths.vehicle,
      consent:form.elements.namedItem("rider_application_consent").checked
    });
    const current=ctx(),application={
      id:applicationId,
      role:"rider",
      status:"pending",
      created_at:new Date().toISOString(),
      applicant_note:"Rider / Delivery Partner application",
      application_details:details,
      rider_identity_document_path:paths.identity,
      rider_identity_document_type:form.elements.namedItem("identity_document_type").value,
      rider_face_photo_path:paths.face,
      rider_vehicle_photo_path:paths.vehicle,
      rider_documents_consent_at:new Date().toISOString(),
      rider_verified_at:null,
      rider_verified_by:null
    };
    const updatedIdentity={
      ...current,
      applications:[application,...(current.applications||[]).filter(item=>item.id!==applicationId)]
    };
    document.getElementById("partner-application-modal")?.remove();
    window.UNIVERY_CONTEXT={...updatedIdentity,preview:false};
    window.App?.setIdentity?.(window.UNIVERY_CONTEXT);
    window.App?.showToast("Rider application sent securely for review.");
  }catch(error){
    let cleanupNote="";
    if(!submissionAttempted&&uploadedPaths.length){
      try{
        const {error:cleanupError}=await supabase().storage.from("rider-application-documents").remove(uploadedPaths);
        if(cleanupError)cleanupNote=" Temporary private uploads will be cleaned up automatically.";
      }catch{cleanupNote=" Temporary private uploads will be cleaned up automatically."}
    }
    if(status)status.textContent=(error?.message||"The rider application could not be sent. Please try again.")+cleanupNote;
  }finally{
    controls.forEach((control,index)=>{control.disabled=disabledStates[index]});
    if(submit&&submit.isConnected&&submit.disabled)submit.disabled=false;
  }
}
async function submitApplication(e,role){
  e.preventDefault();
  const form=e.currentTarget,fd=new FormData(form),user=ctx().user?.id,profile=ctx().profile;
  if(role==="rider"&&form.matches("[data-rider-wizard]")){await sendRiderApplication(form);return}
  if(role==="rider"){alert("Rider applications must use the secure five-step verification form.");return}
  if(role==="merchant"&&form.matches("[data-merchant-wizard]")){
    for(let step=1;step<=merchantApplicationSteps.length;step++){
      showMerchantStep(form,step,false);
      if(!validateMerchantStep(form,step)){form.dataset.maxStep=String(Math.max(Number(form.dataset.maxStep||1),step));showMerchantStep(form,step,true);return}
    }
    for(const assetType of ["logo","cover"]){
      const file=fd.get(assetType+"_file"),uploadedName=String(fd.get(assetType+"_uploaded_file_name")||"");
      if(file&&Number(file.size)>0&&file.name!==uploadedName){
        showMerchantStep(form,7,true);
        const status=form.querySelector('[data-store-image-status="'+assetType+'"]');
        if(status)status.textContent="Upload the selected image before submitting.";
        return;
      }
    }
  }
  if(!user||!profile?.campus_id||!profile?.university_id){alert("Complete your campus profile first.");return}
  if(role==="merchant"&&(!fd.get("latitude")||!fd.get("longitude")||fd.get("location_confirmed")!=="yes")){showMerchantStep(form,4,true);alert("Capture and confirm the GPS pin for your store before submitting.");return}
  let details=Object.fromEntries(fd.entries());
  if(role==="merchant"){
    const fee=Number(fd.get("delivery_fee_naira"));
    if(!Number.isSafeInteger(fee)||fee<0||fee>10000000000){showMerchantStep(form,5,true);alert("Enter a whole-naira delivery fee.");return}
    try{details.operating_hours=buildMerchantOperatingHours(fd)}catch(error){showMerchantStep(form,5,true);alert(error.message);return}
    details.delivery_fee_kobo=fee*100;
    details.logo_path=String(fd.get("logo_path")||"")||null;
    details.cover_path=String(fd.get("cover_path")||"")||null;
    for(const key of ["logo_file","cover_file","logo_uploaded_file_name","cover_uploaded_file_name","identity_document_file","delivery_fee_naira","operating_hours_changed"])delete details[key];
    for(const key of Object.keys(details))if(key.startsWith("hours_"))delete details[key];
  }
  try{
    const {error:applicationError}=await supabase().rpc("submit_role_application",{p_role:role,p_application_details:details,p_applicant_note:details.applicant_note||null});
    if(applicationError)throw applicationError;
  }catch(error){alert(error.message||"Application failed. Try again.");return}
  document.getElementById("partner-application-modal")?.remove();
  await load();
  window.App?.showToast("Application sent for review.");
}
async function captureStorePin(){const status=document.getElementById("store-pin-update-status");if(!navigator.geolocation){if(status)status.textContent="GPS is not supported in this browser.";return}if(status)status.textContent="Waiting for GPS permission…";navigator.geolocation.getCurrentPosition(async pos=>{const lat=pos.coords.latitude,lon=pos.coords.longitude,accuracy=pos.coords.accuracy||0;if(!confirm("Save this store pin?\\n"+lat.toFixed(6)+", "+lon.toFixed(6)+"\\nAccuracy: "+Math.round(accuracy)+"m\\nOnly the store location will be saved.")){if(status)status.textContent="Update cancelled.";return}const note=prompt("Optional store landmark or pickup note (not personal location details):")||null;const {error}=await supabase().rpc("merchant_update_store_location",{p_business_id:state.business.id,p_latitude:lat,p_longitude:lon,p_accuracy_m:accuracy,p_location_note:note});if(error){if(status)status.textContent=error.message;return}if(status)status.textContent="Store pin saved. Location may require admin verification.";await refresh();},err=>{if(status)status.textContent=err.code===1?"GPS permission denied. Enable location permission and retry.":"Could not capture GPS. Try outdoors.";},{enableHighAccuracy:true,timeout:20000,maximumAge:0})}
async function toggleStore(){if(!state.business)return;if(state.business.status!=="approved"){alert("Store availability can be changed after storefront approval.");return}const {error}=await supabase().rpc("merchant_set_store_open",{p_business_id:state.business.id,p_is_open:!state.business.is_open});if(error)alert(error.message);else await refresh()}
async function updateStore(e){
  e.preventDefault();
  const form=e.currentTarget,fd=new FormData(form),fee=Number(fd.get("delivery_fee"));
  if(!Number.isSafeInteger(fee)||fee<0||fee>10000000000)return alert("Enter a whole-naira delivery fee.");
  let operatingHours=null;
  if(fd.get("operating_hours_changed")==="true"){
    try{operatingHours=buildMerchantOperatingHours(fd)}catch(error){return alert(error.message)}
  }
  for(const assetType of ["logo","cover"]){
    const file=fd.get(assetType+"_file"),uploadedName=String(fd.get(assetType+"_uploaded_file_name")||"");
    if(file&&Number(file.size)>0&&file.name!==uploadedName)return alert("Upload the selected "+assetType+" image before saving.");
  }
  const {error}=await supabase().rpc("merchant_update_store_profile_extended",{
    p_business_id:state.business.id,
    p_name:String(fd.get("name")||"").trim(),
    p_business_type:fd.get("business_type"),
    p_public_address:String(fd.get("public_address")||"").trim()||null,
    p_description:String(fd.get("description")||"").trim()||null,
    p_delivery_fee_kobo:fee*100,
    p_operating_hours:operatingHours,
    p_logo_path:String(fd.get("logo_path")||""),
    p_cover_path:String(fd.get("cover_path")||"")
  });
  if(error)alert(error.message);else await refresh();
}
function productImageField(){return '<label>Product photo (optional · JPG, PNG, WebP · max 5MB)<input name="product_image" type="file" accept="image/jpeg,image/png,image/webp" onchange="Partner.previewProductImage(event)"></label><div class="partner-product-image-preview" id="product-image-preview" hidden></div>'}
function clearProductImagePreviewUrl(){if(productPreviewObjectUrl){URL.revokeObjectURL(productPreviewObjectUrl);productPreviewObjectUrl=null}}
function previewProductImage(e){const host=document.getElementById("product-image-preview"),file=e.target.files?.[0];if(!host)return;clearProductImagePreviewUrl();if(!file){host.hidden=true;host.innerHTML="";return}if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){e.target.value="";host.hidden=true;host.innerHTML="";return alert("Choose a JPG, PNG or WebP image up to 5MB.")}productPreviewObjectUrl=URL.createObjectURL(file);host.hidden=false;host.innerHTML='<img alt="Selected product image preview" src="'+productPreviewObjectUrl+'">'}
async function uploadCloudinaryImage(file,endpoint,payload){
  if(!file)return null;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)throw Error("Choose a JPG, PNG or WebP image up to 5MB.");
  const {data:{session}}=await supabase().auth.getSession();
  if(!session?.access_token)throw Error("Your session expired. Sign in again.");
  const sigRes=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify(payload)});
  const sig=await sigRes.json().catch(()=>null);
  if(!sigRes.ok)throw Error(sig?.error||"Image upload authorization failed.");
  const data=new FormData();
  data.append("file",file);data.append("api_key",sig.apiKey);data.append("timestamp",String(sig.timestamp));data.append("folder",sig.folder);data.append("public_id",sig.publicId);data.append("signature",sig.signature);
  const response=await fetch("https://api.cloudinary.com/v1_1/"+encodeURIComponent(sig.cloudName)+"/image/upload",{method:"POST",body:data});
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result?.secure_url)throw Error(result?.error?.message||"Image upload failed.");
  return result.secure_url;
}
async function uploadProductImage(file){return uploadCloudinaryImage(file,"/api/cloudinary/product-image-signature",{businessId:state.business.id})}
function showProductForm(){clearProductImagePreviewUrl();const host=document.getElementById("partner-product-form");if(!host)return;host.innerHTML='<form class="partner-form partner-product-add" onsubmit="Partner.addProduct(event)"><h3>New product</h3><label>Name<input name="name" required maxlength="160"></label><label>Description<textarea name="description" maxlength="3000"></textarea></label><label>Price (₦)<input name="price" type="number" min="1" max="10000000000" required></label>'+productImageField()+'<button class="partner-btn primary">Save product</button></form>'}
function editProduct(id){clearProductImagePreviewUrl();const host=document.getElementById("partner-product-form"),p=state.products.find(x=>x.id===id);if(!host||!p)return;host.innerHTML='<form class="partner-form partner-product-add" onsubmit="Partner.updateProduct(event,&quot;'+p.id+'&quot;)"><h3>Edit product</h3>'+(p.image_path?'<div class="partner-product-image-preview"><img alt="Current product image" src="'+esc(p.image_path)+'"></div>':'')+'<label>Name<input name="name" required maxlength="160" value="'+esc(p.name)+'"></label><label>Description<textarea name="description" maxlength="3000">'+esc(p.description||"")+'</textarea></label><label>Price (₦)<input name="price" type="number" min="1" max="10000000000" required value="'+Math.round(Number(p.price_kobo||0)/100)+'"></label>'+productImageField()+'<button class="partner-btn primary">Save changes</button><button type="button" class="partner-btn" onclick="Partner.showProductForm()">Cancel</button></form>';host.scrollIntoView({behavior:"smooth",block:"center"})}
async function updateProduct(e,id){e.preventDefault();const f=new FormData(e.currentTarget),name=String(f.get("name")||"").trim(),description=String(f.get("description")||"").trim(),price=Number(f.get("price")),file=f.get("product_image");if(name.length<2||name.length>160)return alert("Product name must be 2–160 characters.");if(description.length>3000)return alert("Description must be 3,000 characters or fewer.");if(!Number.isSafeInteger(price)||price<1||price>10000000000)return alert("Enter a valid product price in whole naira.");try{const {error}=await supabase().rpc("merchant_update_product",{p_product_id:id,p_name:name,p_description:description||null,p_price_kobo:price*100});if(error)throw error;if(file?.size){const imageUrl=await uploadProductImage(file);const imageRes=await supabase().rpc("merchant_update_product_image",{p_product_id:id,p_image_url:imageUrl});if(imageRes.error)throw imageRes.error}await refresh()}catch(error){alert(error.message||"Could not save product changes.")}}
async function addProduct(e){e.preventDefault();const f=new FormData(e.currentTarget),name=String(f.get("name")||"").trim(),slug=name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");if(name.length<2||name.length>160)return alert("Product name must be 2–160 characters.");const description=String(f.get("description")||"").trim();if(description.length>3000)return alert("Description must be 3,000 characters or fewer.");const price=Number(f.get("price")),file=f.get("product_image");if(!Number.isSafeInteger(price)||price<1||price>10000000000)return alert("Enter a valid product price in whole naira.");if(file?.size&&(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024))return alert("Choose a JPG, PNG or WebP image up to 5MB.");const uniqueSuffix=crypto.randomUUID().replace(/-/g,"").slice(0,8);try{const {data,error}=await supabase().from("products").insert({business_id:state.business.id,name,slug:(slug||"product")+"-"+uniqueSuffix,description:description||null,price_kobo:price*100,is_available:false}).select("id").single();if(error)throw error;if(file?.size){const imageUrl=await uploadProductImage(file);const imageRes=await supabase().rpc("merchant_update_product_image",{p_product_id:data.id,p_image_url:imageUrl});if(imageRes.error)throw imageRes.error}await refresh()}catch(error){alert(error.message||"Product could not be saved.")}
}
async function setStock(id){const current=state.inventory.find(x=>x.product_id===id);if(!current)return alert("Inventory record unavailable. Refresh and try again.");const availableNow=Math.max(0,Number(current.on_hand||0)-Number(current.reserved||0)),raw=prompt("Available units (reserved stock is protected):",String(availableNow));if(raw===null)return;const qty=Number(raw);if(!Number.isInteger(qty)||qty<0)return alert("Enter a whole number of zero or more.");const reserved=Number(current.reserved||0),on_hand=qty+reserved;const {error}=await supabase().rpc("merchant_set_product_stock",{p_product_id:id,p_on_hand:on_hand});if(error)alert(error.message);else await refresh()}async function setSoldOut(id){const current=state.inventory.find(x=>x.product_id===id);if(!current)return alert("Inventory record unavailable. Refresh and try again.");const reserved=Number(current.reserved||0);if(!confirm("Mark this product sold out? Reserved orders remain protected."))return;const {error}=await supabase().rpc("merchant_set_product_stock",{p_product_id:id,p_on_hand:reserved});if(error)alert(error.message);else await refresh()}async function toggleProduct(id,available){if(available){const raw=prompt("How many units are available to customers?","1");if(raw===null)return;const qty=Number(raw);if(!Number.isInteger(qty)||qty<1)return alert("Enter a whole number of at least 1.");const inventory=state.inventory.find(x=>x.product_id===id);if(!inventory)return alert("Inventory record unavailable. Refresh and try again.");const {error:stockError}=await supabase().rpc("merchant_set_product_stock",{p_product_id:id,p_on_hand:qty+Number(inventory.reserved||0)});if(stockError){alert(stockError.message);return}}const {error}=await supabase().rpc("merchant_set_product_availability",{p_product_id:id,p_is_available:available});if(error)alert(error.message);else await refresh()}
async function toggleOnline(){
  const workspace=state;
  if(workspace.mode!=="rider"||workspace.riderProfile?.status!=="approved"||!isCurrentWorkspace(workspace))return;
  const next=!workspace.online;
  if(next&&!window.App?.isRiderLocationSharing?.()){
    return alert("Start live GPS sharing and allow browser location access before going online. You control when sharing starts.");
  }
  const {error}=await supabase().rpc("rider_set_availability",{p_is_available:next});
  if(!isCurrentWorkspace(workspace))return;
  if(error){alert(error.message);return}
  workspace.online=next;
  await refresh();
}
async function refresh(){if(state.loading)return;clearProductImagePreviewUrl();await load()}
function go(page){state.page=page;if(window.App?.setPage){window.App.setPage(page);return}render();window.scrollTo({top:0,behavior:"smooth"})}
function applicationForm(role){
  const existing=document.getElementById("partner-application-modal");
  if(existing){existing.remove();return}
  const heading=role==="merchant"?"a merchant":role==="rider"?"a rider":"a campus ambassador";
  const pendingMerchant=role==="merchant"?(ctx().applications||[]).find(application=>application.role==="merchant"&&application.status==="pending"&&!application.identity_document_path):null;
  const modal=document.createElement("div");
  modal.id="partner-application-modal";
  modal.className="partner-modal";
  modal.setAttribute("role","dialog");
  modal.setAttribute("aria-modal","true");
  modal.setAttribute("aria-labelledby","partner-application-heading");
  if(role==="merchant"){
    modal.innerHTML=pendingMerchant
      ?'<div class="partner-modal-card merchant-application-modal"><button type="button" class="partner-modal-close" aria-label="Close application">×</button><span class="partner-eyebrow">IDENTITY VERIFICATION</span><h2 id="partner-application-heading">Complete your merchant application</h2><p>Your existing application is pending. Upload one government ID so operations can continue reviewing it.</p><form class="partner-form merchant-pending-id-form" data-draft-id="'+crypto.randomUUID()+'">'+merchantIdentityDocumentField()+'<button type="submit" class="partner-btn primary">Submit ID for review</button></form></div>'
      :'<div class="partner-modal-card merchant-application-modal"><button type="button" class="partner-modal-close" aria-label="Close application">×</button><span class="partner-eyebrow">PARTNER APPLICATION</span><h2 id="partner-application-heading">Apply as '+heading+'</h2><p>Complete these details for operations review.</p>'+merchantApplicationWizard(false)+'</div>';
  }else if(role==="rider"){
    const pendingRider=(ctx().applications||[]).find(application=>application.role==="rider"&&application.status==="pending");
    const content=ctx().riderApplicationAvailable===false
      ?'<p class="partner-error" role="alert">Secure rider verification is not available yet. An administrator must apply the rider verification database migration before applications can be accepted.</p>'
      :riderApplicationWizard(pendingRider?.id||crypto.randomUUID(),Boolean(pendingRider));
    modal.innerHTML='<div class="partner-modal-card merchant-application-modal rider-application-modal"><button type="button" class="partner-modal-close" aria-label="Close application">×</button><span class="partner-eyebrow">RIDER APPLICATION</span><h2 id="partner-application-heading">Rider / Delivery Partner</h2><p>Complete all five steps before sending your application.</p>'+content+'</div>';
  }else{
    const influencerFields='<label>Social media platform<input name="platform" required placeholder="Instagram, TikTok, YouTube…"></label><label>Profile link<input name="profile_url" type="url" required placeholder="https://"></label><label>Audience size<input name="audience_size" type="number" min="0" required></label><label>Why do you want to represent UNIVERY?<textarea name="verification_note" required></textarea></label>';
    modal.innerHTML='<div class="partner-modal-card"><button type="button" class="partner-modal-close" aria-label="Close application">×</button><span class="partner-eyebrow">PARTNER APPLICATION</span><h2 id="partner-application-heading">Apply as '+heading+'</h2><p>Complete these details for operations review.</p><form class="partner-form">'+influencerFields+'<button type="submit" class="partner-btn primary">Send application</button></form></div>';
  }
  modal.querySelector(".partner-modal-close").addEventListener("click",()=>modal.remove());
  const form=modal.querySelector("form");
  if(pendingMerchant)form.addEventListener("submit",event=>attachIdentityDocument(event,pendingMerchant.id));
  else form?.addEventListener("submit",event=>submitApplication(event,role));
  if(role==="merchant"&&!pendingMerchant)form.dataset.modalWizard="true";
  document.body.append(modal);
  modal.querySelector(".partner-modal-close").focus();
}
window.Partner={refresh,go,action,replyReview,openSupport:openPartnerSupport,saveDeliveryZone,editDeliveryZone,toggleDeliveryZone,applicationForm,submitApplication,captureStoreLocation,captureStorePin,toggleStore,updateStore,showProductForm,previewProductImage,addProduct,editProduct,updateProduct,toggleProduct,setStock,setSoldOut,toggleOnline,setApplicationStep,setRiderApplicationStep,previewRiderFile,toggleRiderWhatsapp,markOperatingHoursChanged,toggleOperatingDay,resetStoreAsset,clearStoreAsset,uploadStoreAsset,resetIdentityDocument,changeIdentityDocumentType,uploadIdentityDocument,removeIdentityDocument,attachIdentityDocument};
window.UNIVERY_PARTNER_WORKSPACE={render,refresh,stopRealtime};
