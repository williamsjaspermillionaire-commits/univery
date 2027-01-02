const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const app=fs.readFileSync('app.js','utf8');
const css=fs.readFileSync('src/customer-dashboard.css','utf8');
function render({preview=false,apps=[],roles=['customer'],notification='ready',push=false,email='synthetic.long-account@example.invalid',name='QA Sample Customer'}={}){
 const fn=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
 const profileFn=fn('  function pageProfile() {','  }  function riderOrders()')+'}';
 const noteFn=fn('  function notificationPreferencesMarkup() {','  async function refreshFavorites(');
 const appearance=app.split('\n').find(line=>line.includes('function appearanceSetting()'));
 const window={}; const runtime={preview,user:preview?null:{id:'qa',email},profile:{full_name:name},roles,applications:apps};
 const data={campus:'QA campus',selectedAddress:'address',addresses:[{id:'address',addressLine1:'Synthetic location'}]};
 const liveAddressState={addresses:data.addresses};const pushStatus={loading:false,enabled:push};
 const notificationPreferencesState={status:notification,userId:'qa',preferences:{email_enabled:true,quiet_hours_start:'22:00',quiet_hours_end:'07:00'},error:'Synthetic error'};
 const ctx={window,runtime,data,liveAddressState,pushStatus,notificationPreferencesState,availableModes:()=>roles,roleLabels:{customer:'Customer',merchant:'Merchant'},byId:(rows,id)=>rows.find(x=>x.id===id),esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),icon:(n)=>`<svg class="icon" data-icon="${n}"></svg>`,refreshNotificationPreferences:()=>{throw Error('Fixture should not contact network')}};
 return vm.runInNewContext(profileFn+'\n'+noteFn+'\n'+appearance+'\npageProfile()',ctx);
}
test('profile uses scoped identity and settings hierarchy with keyboard-accessible photo input',()=>{
 const html=render({name:'QA <Example>'});
 assert.match(html,/class="page-content customer-profile-page"/);assert.match(html,/<h1>Profile<\/h1>/);
 assert.match(html,/QA &lt;Example&gt;/);assert.match(html,/class="profile-account-mode">Customer/);assert.match(html,/class="profile-account-email">synthetic.long-account@example.invalid/);
 assert.match(html,/type="file" accept="image\/jpeg,image\/png,image\/webp" aria-label="Change profile photo" onchange="App.uploadProfilePhoto\(this\)"/);
 assert.match(html,/<label class="profile-photo-change" for="profile-photo-upload">Change photo/);assert.doesNotMatch(html,/id="profile-photo-upload"[^>]* hidden/);
 assert.match(html,/class="settings-list" aria-label="Account settings"/);assert.match(html,/class="profile-secondary"/);
});
test('settings, notification and partner actions stay present without changing workflows',()=>{
 const html=render({apps:[{role:'merchant',status:'pending'}],push:true});
 for(const action of ['App.toggleCampus()','App.addAddress()',"App.setPage('favorites')",'App.togglePushNotifications()','App.openSecuritySettings()','App.installApp()','App.openSupport()','App.openTechSkillForm()','App.sendTechSkillRequest(event)','App.closeTechSkillForm()',"Partner.applicationForm('merchant')",'App.saveQuietHours(event)'])assert.ok(html.includes(action),action);
 assert.match(html,/data-univery-theme-select/);assert.match(html,/Device registered · push delivery not active/);assert.equal((html.match(/onchange="App.updateNotificationPreference/g)||[]).length,6);assert.match(html,/name="quiet_start" value="22:00"/);assert.match(html,/name="quiet_end" value="07:00"/);
 assert.match(html,/Upload required ID/);assert.match(html,/Complete required identity|Request access to this mode/);assert.match(html,/Continue to WhatsApp/);
});
test('preview retains its honest state and hides authenticated-only controls',()=>{
 const html=render({preview:true});assert.match(html,/PREVIEW/);assert.doesNotMatch(html,/profile-photo-upload|role-applications|notification-preference-row|App.installApp\(\)/);assert.match(html,/Personal details and preferences/);
});
test('scoped profile styles provide responsive grid, contrast tokens, focus, target sizes and reduced motion',()=>{
 const scoped=css.slice(css.indexOf('/* Profile only:'));
 assert.match(scoped,/\.customer-profile-page \.profile-layout\{[^}]*grid-template-columns:minmax\(0,1\.58fr\) minmax\(0,1fr\)!important/);
 assert.match(scoped,/@media\(max-width:1050px\).*grid-template-columns:minmax\(0,1fr\)!important/);
 assert.match(scoped,/--profile-ink:var\(--u-text\)/);assert.match(scoped,/--profile-muted:var\(--u-text-2\)/);assert.match(scoped,/profile-file-input:focus-visible\s*\+\s*\.profile-photo-change/);
 assert.match(scoped,/min-height:44px/);assert.match(scoped,/overflow-wrap:anywhere/);assert.match(scoped,/prefers-reduced-motion:reduce/);
});
module.exports={render};
