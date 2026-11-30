const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root=path.join(__dirname,"..");
const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261130060944_admin_refund_review_workflow.sql"),"utf8");
const admin=fs.readFileSync(path.join(root,"src/admin-access.js"),"utf8");
test("refund queue is protected by owner or finance admin authorization",()=>{
 assert.match(sql,/admin_list_refund_requests/i);
 assert.match(sql,/role='admin'\s+and status='approved'/i);
 assert.match(sql,/permission in \('finance','\*'\)/i);
 assert.match(sql,/revoke all on function public.admin_list_refund_requests\\(\\) from public,anon,authenticated/i);
 assert.match(sql,/grant execute on function public.admin_list_refund_requests\\(\\) to authenticated/i);
});
test("refund state transitions are constrained and require real reference to finalize",()=>{
 assert.match(sql,/v_ref\.status='requested' and p_next_status in \('under_review','approved','rejected'\)/i);
 assert.match(sql,/v_ref\.status='processing' and p_next_status='refunded'/i);
 assert.match(sql,/p_next_status='refunded' and \(v_reference is null/i);
 assert.match(sql,/length\\(v_note\\)>1000/i);
});
test("admin UI exposes finance-permission refund review and calls protected RPC",()=>{
 assert.match(admin,/refunds:["Refund review","finance"]/);
 assert.match(admin,/admin_list_refund_requests/);
 assert.match(admin,/admin_update_refund_request/);
 assert.match(admin,/refund_status_updated/);
});