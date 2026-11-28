import { supabase, isSupabaseConfigured } from "./lib/supabase.js";

const OWNER_EMAIL = "williamsjaspermillionaire@gmail.com";
const app = document.getElementById("app");
const css = `
:root{color-scheme:dark;--bg:#090d18;--panel:rgba(24,31,50,.78);--line:rgba(185,198,230,.15);--ink:#f5f7ff;--muted:#9ca8c4;--brand:#b7e36a;--brand2:#8fc443;--glass:blur(22px)}
[data-theme=light]{color-scheme:light;--bg:#f4f6f2;--panel:rgba(255,255,255,.78);--line:rgba(35,51,71,.13);--ink:#172033;--muted:#66738b;--brand:#83b83b;--brand2:#679c28}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 12% 5%,rgba(132,181,63,.14),transparent 35%),radial-gradient(ellipse at 90% 85%,rgba(91,119,177,.16),transparent 38%),var(--bg);color:var(--ink);font:15px/1.5 Inter,ui-sans-serif,system-ui,sans-serif;min-height:100vh}
.admin-wrap{min-height:100vh;display:grid;place-items:center;padding:24px}.admin-card{width:min(100%,470px);padding:clamp(24px,5vw,40px);border:1px solid var(--line);border-radius:30px;background:var(--panel);backdrop-filter:var(--glass);box-shadow:0 30px 100px #0003}
.brand{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:850;letter-spacing:-.8px}.brand-mark{display:grid;place-items:center;width:38px;height:38px;border-radius:14px;background:var(--brand);color:#18220d;font-weight:900}.eyebrow{margin:28px 0 8px;color:var(--brand);font-size:11px;font-weight:800;letter-spacing:2px}.admin-card h1{font-size:clamp(30px,7vw,42px);letter-spacing:-1.7px;line-height:1.08;margin:0 0 12px}.sub{color:var(--muted);margin:0 0 26px}.tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:5px;border:1px solid var(--line);border-radius:16px;background:#808ba014;margin-bottom:22px}.tabs button{border:0;border-radius:12px;padding:11px;background:transparent;color:var(--muted);font:inherit;font-weight:700}.tabs button[aria-selected=true]{background:var(--panel);color:var(--ink);box-shadow:0 5px 18px #0002}
.field{display:grid;gap:7px;margin:15px 0}.field label{font-size:13px;font-weight:700}.field input{width:100%;border:1px solid var(--line);border-radius:14px;background:#808ba012;color:var(--ink);padding:14px 15px;font:inherit;outline:none}.field input:focus{border-color:var(--brand);box-shadow:0 0 0 3px color-mix(in srgb,var(--brand) 20%,transparent)}.primary{width:100%;border:0;border-radius:15px;background:var(--brand);color:#17210d;padding:15px;font:inherit;font-weight:850;margin-top:12px}.primary:disabled{opacity:.55}.note{padding:12px 14px;border-radius:13px;background:#8caa591a;color:var(--muted);font-size:12px;margin:18px 0}.message{margin:15px 0;padding:12px;border-radius:12px;background:#8caa591a;color:var(--ink)}.top{position:fixed;top:18px;right:18px;display:flex;gap:8px}.ghost{border:1px solid var(--line);background:var(--panel);backdrop-filter:var(--glass);color:var(--ink);padding:10px 14px;border-radius:999px}.dashboard{width:min(1180px,100%);margin:auto;padding:30px 22px 110px}.dash-head{display:flex;justify-content:space-between;align-items:center;gap:14px;margin:28px 0}.dash-head h1{font-size:clamp(30px,5vw,46px);letter-spacing:-1.5px;margin:4px 0}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}.metric,.section{border:1px solid var(--line);background:var(--panel);backdrop-filter:var(--glass);border-radius:23px;padding:22px}.metric small{color:var(--muted)}.metric strong{display:block;font-size:32px;margin-top:12px}.section{margin-top:16px}.bottom{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);display:flex;gap:7px;padding:8px;border:1px solid var(--line);border-radius:999px;background:var(--panel);backdrop-filter:var(--glass);box-shadow:0 18px 55px #0004}.bottom button{border:0;background:transparent;color:var(--muted);border-radius:999px;padding:12px 17px;font:inherit;font-weight:700}.bottom button.active{background:var(--brand);color:#19220e}@media(max-width:650px){.grid{grid-template-columns:1fr}.dashboard{padding:18px 15px 120px}.dash-head{align-items:flex-start;flex-direction:column}.admin-card{border-radius:24px}}
`;
const style=document.createElement("style");style.textContent=css;document.head.append(style);
let mode="login", busy=false;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const msg=s=>s?'<div class="message" role="status">'+esc(s)+'</div>':"";
function frame(content){app.innerHTML='<div class="top"><button class="ghost" id="theme">◐ Theme</button></div>'+content;document.getElementById("theme").onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==="light"?"dark":"light"}}
function renderAuth(message=""){
 if(!isSupabaseConfigured){frame('<main class="admin-wrap"><section class="admin-card"><h1>Admin access unavailable</h1><p class="sub">Authentication is not configured.</p></section></main>');return}
 frame('<main class="admin-wrap"><section class="admin-card"><div class="brand"><span class="brand-mark">u</span>univery / owner</div><p class="eyebrow">PRIVATE OWNER ACCESS</p><h1>Welcome back.</h1><p class="sub">Sign in to the UNIVERY operations centre.</p>'+msg(message)+'<form id="admin-form"><div class="field"><label for="username">Admin username</label><input id="username" name="username" autocomplete="username" value="univery@adminuser" required></div><div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required></div><button class="primary" type="submit">Sign in securely</button></form><div class="note">Private owner access. Account creation is disabled. Authentication and permissions are enforced by Supabase.</div></section></main>');
 document.getElementById("admin-form").onsubmit=submitAuth;
}
async function submitAuth(e){
 e.preventDefault();if(busy)return;busy=true;const fd=new FormData(e.currentTarget);const username=String(fd.get("username")||"").trim().toLowerCase();const password=String(fd.get("password")||"");renderAuth();
 try{
  if(username!=="univery@adminuser")throw new Error("Invalid admin credentials.");
  const {data,error}=await supabase.auth.signInWithPassword({email:OWNER_EMAIL,password});if(error)throw error;
  if(data.user?.email?.toLowerCase()!==OWNER_EMAIL)throw new Error("This account is not authorized.");
  const {data:roles,error:re}=await supabase.from("user_roles").select("role,status").eq("user_id",data.user.id).eq("role","admin").eq("status","approved");
  if(re)throw re;if(!roles?.length){await supabase.auth.signOut();throw new Error("Owner access has not been activated. Contact the system owner.");}
  location.assign("/admin/dashboard");
 }catch(err){busy=false;renderAuth(err.message||"Sign-in failed.");}
}
const MODULES={
 overview:{title:"Overview",table:null},
 orders:{title:"Orders",table:"orders",cols:["id","customer_id","business_id","campus_id","status","payment_status","total_kobo","created_at"]},
 customers:{title:"Customers",table:"profiles",cols:["id","full_name","phone","campus_id","suspended_at","created_at"]},
 merchants:{title:"Merchants",table:"merchant_businesses",cols:["id","name","business_type","campus_id","status","is_open","delivery_fee_kobo"]},
 riders:{title:"Riders",table:"user_roles",cols:["user_id","role","status","approved_by","approved_at"],filter:["role","rider"]},
 applications:{title:"Role applications",table:"role_applications",cols:["id","user_id","role","campus_id","status","applicant_note","created_at"]},
 products:{title:"Products",table:"products",cols:["id","business_id","name","price_kobo","is_available","category_id"]},
 campuses:{title:"Campuses",table:"campuses",cols:["id","name","slug","campus_type","is_active","university_id"]},
 universities:{title:"Universities",table:"universities",cols:["id","name","city","state","is_active"]},
 referrals:{title:"Referrals",table:"referral_attributions",cols:["id","referrer_id","referred_user_id","referred_role","status","reward_kobo","created_at"]},
 audit:{title:"Audit log",table:"audit_logs",cols:["id","actor_id","action","entity_type","entity_id","created_at"]}
};
let activeModule="overview";
async function loadModule(key){
 activeModule=key;const m=MODULES[key];const content=document.getElementById("admin-content");if(!m.table){content.innerHTML='<section class="section"><h2>Owner overview</h2><p class="sub">Live operational metrics</p><div class="grid" id="metrics"><div class="metric">Loading…</div></div></section>';const specs=[["profiles","Customers"],["orders","Orders"],["merchant_businesses","Merchants"],["role_applications","Applications"]];const vals=await Promise.all(specs.map(async([t,n])=>{const {count,error}=await supabase.from(t).select("*",{count:"exact",head:true});return {n,count:error?"—":count??0}}));document.getElementById("metrics").innerHTML=vals.map(v=>'<article class="metric"><small>'+v.n+'</small><strong>'+v.count+'</strong><small>Live database count</small></article>').join("");return}
 content.innerHTML='<section class="section"><h2>'+m.title+'</h2><p class="sub">Live records · changes are subject to database permissions.</p><div id="table-status">Loading records…</div><div style="overflow:auto"><table id="records" style="width:100%;border-collapse:collapse;text-align:left"></table></div></section>';
 let q=supabase.from(m.table).select(m.cols.join(",")).limit(100).order(m.cols.includes("created_at")?"created_at":m.cols[0],{ascending:false});if(m.filter)q=q.eq(m.filter[0],m.filter[1]);const {data,error}=await q;
 if(error){document.getElementById("table-status").textContent=error.message;return}
 const table=document.getElementById("records");table.innerHTML='<thead><tr>'+m.cols.map(c=>'<th style="padding:10px;border-bottom:1px solid var(--line)">'+c+'</th>').join("")+'<th>Actions</th></tr></thead><tbody>'+ (data||[]).map((row,i)=>'<tr>'+m.cols.map(c=>'<td style="padding:10px;border-bottom:1px solid var(--line);max-width:220px;overflow-wrap:anywhere">'+esc(typeof row[c]==="object"?JSON.stringify(row[c]):row[c])+'</td>').join("")+'<td style="padding:10px"><button class="ghost" data-edit="'+i+'">Edit</button> <button class="ghost" data-delete="'+i+'">Delete</button></td></tr>').join("")+'</tbody>';
 table.querySelectorAll("[data-edit]").forEach(b=>b.onclick=async()=>{const row=data[Number(b.dataset.edit)];const keycol=m.cols.includes("id")?"id":m.cols[0];const col=prompt("Column to update (editable fields only): "+m.cols.filter(c=>!["id","created_at","user_id","approved_by","actor_id"].includes(c)).join(", "));if(!col||!m.cols.includes(col)||["id","created_at","user_id","approved_by","actor_id"].includes(col))return;const value=prompt("New value for "+col,row[col]??"");if(value===null)return;let parsed=value;if(value==="true")parsed=true;else if(value==="false")parsed=false;else if(value!==""&&!isNaN(Number(value)))parsed=Number(value);const {error}=await supabase.from(m.table).update({[col]:parsed}).eq(keycol,row[keycol]);if(error)alert(error.message);else loadModule(key)});
 table.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("Delete this record? This may be irreversible."))return;const row=data[Number(b.dataset.delete)];const keycol=m.cols.includes("id")?"id":m.cols[0];const {error}=await supabase.from(m.table).delete().eq(keycol,row[keycol]);if(error)alert(error.message);else loadModule(key)});
}
async function renderDashboard(){
 const {data:{user},error}=await supabase.auth.getUser();if(error||!user){renderAuth("Please sign in.");return}
 const {data:roles,error:re}=await supabase.from("user_roles").select("role,status").eq("user_id",user.id).eq("role","admin").eq("status","approved");if(re||!roles?.length){await supabase.auth.signOut();renderAuth("Owner access required.");return}
 frame('<main class="dashboard" style="max-width:1440px"><header class="dash-head"><div><div class="brand"><span class="brand-mark">u</span>univery / owner console</div><p class="eyebrow">PRIVATE OPERATIONS</p><h1>Control everything.</h1><p class="sub">Signed in as '+esc(OWNER_EMAIL)+'</p></div><button class="ghost" id="logout">Sign out</button></header><nav class="bottom" style="max-width:96vw;overflow:auto" id="admin-nav">'+Object.entries(MODULES).map(([k,v])=>'<button data-module="'+k+'">'+v.title+'</button>').join("")+'</nav><div id="admin-content"></div></main>');
 document.getElementById("logout").onclick=async()=>{await supabase.auth.signOut();location.assign("/admin/login")};
 document.querySelectorAll("[data-module]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-module]").forEach(x=>x.classList.toggle("active",x===b));loadModule(b.dataset.module)});
 document.querySelector('[data-module="overview"]').classList.add("active");loadModule("overview");
}
export function startAdminPortal(){if(location.pathname.startsWith("/admin/dashboard"))void renderDashboard();else renderAuth()}
