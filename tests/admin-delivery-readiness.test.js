const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261210203000_admin_delivery_readiness_metrics.sql"),"utf8");
const admin=fs.readFileSync(path.join(root,"src/admin-access.js"),"utf8");
test("delivery readiness counts are returned only to approved admins or the owner",()=>{
 assert.match(sql,/role='admin' and status='approved'/i);
 assert.match(sql,/Admin access required/i);
 assert.match(sql,/revoke all on function public\.admin_get_delivery_readiness\(\) from public,anon,authenticated/i);
 assert.match(sql,/grant execute on function public\.admin_get_delivery_readiness\(\) to authenticated/i);
});
test("admin overview uses secure delivery readiness counts, not RLS-filtered direct table reads",()=>{
 assert.match(admin,/admin_get_delivery_readiness/);
 assert.match(admin,/active_merchant_zone_count/);
 assert.match(admin,/active_campus_zone_count/);
 assert.doesNotMatch(admin,/from\("merchant_delivery_zones"\)\.select/);
});
