const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261130061210_customer_refund_status_visibility.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"src/services/customer-commerce.mjs"),"utf8");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
test("customer refund visibility RPC only returns current user's records",()=>{
 assert.match(sql,/where r\.requester_id=\(select auth\.uid\(\)\)/i);
 assert.match(sql,/security definer set search_path=''/i);
 assert.match(sql,/revoke all on function public\.get_my_refund_requests\(\) from public,anon/i);
 assert.match(sql,/grant execute on function public\.get_my_refund_requests\(\) to authenticated/i);
});
test("customer commerce service calls scoped refund RPC",()=>{
 assert.match(service,/listMyRefundRequests/);
 assert.match(service,/rpc\("get_my_refund_requests"\)/);
});
test("customer order history renders refund statuses and resolution details",()=>{
 assert.match(app,/refundStatusSection\(\)/);
 assert.match(app,/Refund completed/);
 assert.match(app,/Refund processing/);
 assert.match(app,/provider_reference/);
});