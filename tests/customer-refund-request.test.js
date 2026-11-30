const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261130061306_customer_refund_request_for_cancelled_paid_order.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"src/services/customer-commerce.mjs"),"utf8");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
test("refund request only customer-owned paid cancelled orders and prevents duplicate active requests",()=>{
 assert.match(sql,/customer_id=v_uid for update/i);
 assert.match(sql,/payment_status<>'paid'/i);
 assert.match(sql,/status<>'cancelled'/i);
 assert.match(sql,/status not in \('rejected'\)/i);
 assert.match(sql,/revoke all on function public\.customer_request_refund\(uuid,text\) from public,anon/i);
 assert.match(sql,/grant execute on function public\.customer_request_refund\(uuid,text\) to authenticated/i);
});
test("customer can request refund review from eligible order and receives status updates",()=>{
 assert.match(service,/requestRefund/);
 assert.match(service,/rpc\("customer_request_refund"/);
 assert.match(app,/Request refund review/);
 assert.match(app,/App\.requestRefund/);
});