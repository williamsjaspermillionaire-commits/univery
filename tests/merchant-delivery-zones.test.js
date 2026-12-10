const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261210194500_merchant_delivery_zone_controls.sql"),"utf8");
const partner=fs.readFileSync(path.join(root,"src/partner-workspaces.js"),"utf8");
test("merchant delivery zones are managed only by an approved store owner",()=>{
 assert.match(sql,/private\.has_approved_role\('merchant'::public\.univery_role\)/i);
 assert.match(sql,/b\.owner_id=v_uid and b\.status='approved'/i);
 assert.match(sql,/radius_meters between 100 and 50000/i);
 assert.match(sql,/merchant_save_delivery_zone/);
 assert.match(partner,/merchant_list_delivery_zones/);
 assert.match(partner,/merchantZonesPage/);
 assert.match(partner,/Partner\.saveDeliveryZone/);
});
test("delivery zone coverage is enforced in both quote and order creation",()=>{
 assert.match(sql,/private\.is_address_in_merchant_delivery_zone\(v_business\.id,v_address\.latitude,v_address\.longitude\)/i);
 assert.match(sql,/create or replace function public\.quote_delivery_for_cart/i);
 assert.match(sql,/create or replace function public\.create_order_from_cart/i);
 assert.match(sql,/outside the store delivery area/i);
});

const inventorySql=fs.readFileSync(path.join(root,"supabase/migrations/20261210201500_merchant_inventory_history.sql"),"utf8");
test("merchant inventory history is scoped to approved store ownership",()=>{
 assert.match(inventorySql,/private\.has_approved_role\('merchant'::public\.univery_role\)/i);
 assert.match(inventorySql,/b\.owner_id=v_uid and b\.status='approved'/i);
 assert.match(inventorySql,/a\.action='merchant\.inventory_adjusted'/i);
 assert.match(partner,/merchant_list_inventory_history/);
 assert.match(partner,/merchantInventoryHistoryMarkup/);
});
