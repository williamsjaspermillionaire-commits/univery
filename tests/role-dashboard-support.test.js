const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const migration=fs.readFileSync(path.join(root,"supabase/migrations/20261210204500_partner_support_ticket_submission.sql"),"utf8");
const partner=fs.readFileSync(path.join(root,"src/partner-workspaces.js"),"utf8");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
test("support submission requires an active approved customer, merchant or rider",()=>{
 assert.match(migration,/private\.is_current_user_active\(\)/i);
 assert.match(migration,/has_approved_role\('customer'::public\.univery_role\)/i);
 assert.match(migration,/has_approved_role\('merchant'::public\.univery_role\)/i);
 assert.match(migration,/has_approved_role\('rider'::public\.univery_role\)/i);
 assert.match(migration,/revoke all on function public\.submit_support_ticket[\s\S]*from public,anon,authenticated/i);
 assert.match(migration,/grant execute on function public\.submit_support_ticket[\s\S]*to authenticated/i);
});
test("support tickets cannot reference another user's order",()=>{
 assert.match(migration,/v_order\.customer_id<>v_uid/i);
 assert.match(migration,/b\.owner_id=v_uid/i);
 assert.match(migration,/v_order\.assigned_rider_id<>v_uid/i);
 assert.match(migration,/insert into public\.audit_logs/i);
});
test("customer, merchant and rider dashboards submit through the secure RPC",()=>{
 assert.match(app,/UNIVERY_SUPPORT\.submit\(/);
 const supportService=fs.readFileSync(path.join(__dirname,"../src/services/support-cases.mjs"),"utf8");
 assert.match(supportService,/rpc\('create_my_support_case'/);
 const wrapper=fs.readFileSync(path.join(__dirname,"../supabase/migrations/20270102115717_v3_persistent_support_cases.sql"),"utf8");
 assert.match(wrapper,/public\.submit_support_ticket\(p_order_id,p_category,'normal',p_subject,p_message\)/);
 assert.match(partner,/rpc\("submit_support_ticket"/);
 assert.match(partner,/partnerHelpPage\("merchant"\)/);
 assert.match(partner,/partnerHelpPage\("rider"\)/);
 assert.match(partner,/Partner\.openSupport/);
 assert.match(partner,/Report issue/);
});

test("admin support queue shows categories and supports assignment and resolution",()=>{
 const admin=fs.readFileSync(path.join(root,"src/admin-access.js"),"utf8");
 assert.match(admin,/id,user_id,order_id,category,subject,message,priority,status,assigned_to,created_at/);
 assert.match(admin,/x\.category\|\|"general"/);
 assert.match(admin,/admin_assign_support_ticket/);
 assert.match(admin,/admin_update_support_ticket/);
});
