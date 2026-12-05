const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const base = fs.readFileSync(path.join(root,"supabase/migrations/20261130100000_smart_rider_dispatch_offers.sql"),"utf8");
const hardening = fs.readFileSync(path.join(root,"supabase/migrations/20261130100500_smart_dispatch_offer_rotation_and_offline_guard.sql"),"utf8");
const nearest = fs.readFileSync(path.join(root,"supabase/migrations/20261206140000_nearest_rider_dispatch_15s.sql"),"utf8");
const workspace = fs.readFileSync(path.join(root,"src/partner-workspaces.js"),"utf8");

test("dispatch offers are campus-bound, authenticated, expiring and atomic",()=>{
 assert.match(base,/rp\.campus_id=o\.campus_id/);
 assert.match(base,/expires_at>now\(\)/);
 assert.match(base,/for update/);
 assert.match(base,/private\.is_current_user_active\(\)/);
 assert.match(base,/private\.has_approved_role\('rider'::public\.univery_role\)/);
 assert.match(base,/grant execute on function public\.rider_respond_dispatch_offer\(uuid,boolean\) to authenticated/);
 assert.match(nearest,/interval '15 seconds'/);
 assert.match(nearest,/rider_live_locations/);
 assert.match(nearest,/accuracy_m <= 100/);
 assert.match(nearest,/updated_at > now\(\) - interval '90 seconds'/);
 assert.match(nearest,/order by[\s\S]*distance\.distance_km/);
});
test("riders must explicitly go online and offers can be declined/rotated",()=>{
 assert.match(hardening,/rider_set_availability/);
 assert.match(hardening,/set status='expired'/);
 assert.match(hardening,/status='declined'/);
 assert.match(hardening,/not exists\(select 1 from public\.rider_dispatch_offers x where x\.order_id=p_order_id and x\.rider_id=rp\.user_id\)/);
 assert.match(workspace,/rider_get_dispatch_offers/);
 assert.match(workspace,/pollDispatchOffers/);
 assert.match(workspace,/},5000\);/);
 assert.match(workspace,/rider_respond_dispatch_offer/);
 assert.match(workspace,/rider_set_availability/);
 assert.match(workspace,/Accept offer/);
 assert.match(workspace,/Decline/);
});
