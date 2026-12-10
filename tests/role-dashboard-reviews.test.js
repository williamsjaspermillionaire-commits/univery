const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261210190000_role_dashboard_review_workflows.sql"),"utf8");
const admin=fs.readFileSync(path.join(root,"src/admin-access.js"),"utf8");
const partner=fs.readFileSync(path.join(root,"src/partner-workspaces.js"),"utf8");
test("review moderation RPCs enforce owner or approved product-admin permission",()=>{
 assert.match(sql,/admin_list_product_reviews/);
 assert.match(sql,/role='admin'\s+and status='approved'/i);
 assert.match(sql,/permission in \('products','\*'\)/i);
 assert.match(sql,/revoke all on function public\.admin_list_product_reviews\(\) from public,anon,authenticated/i);
 assert.match(sql,/grant execute on function public\.admin_list_product_reviews\(\) to authenticated/i);
});
test("admin review decisions are constrained to published or rejected",()=>{
 assert.match(sql,/p_next_status not in \('published','rejected'\)/i);
 assert.match(sql,/v_review\.status not in \('pending','published','rejected'\)/i);
 assert.match(admin,/admin_list_product_reviews/);
 assert.match(admin,/admin_update_product_review/);
 assert.match(admin,/reviews:\["Review moderation","products"\]/);
});
test("merchant review reads and replies are limited to approved store ownership",()=>{
 assert.match(sql,/b\.owner_id=v_uid and b\.status='approved'/i);
 assert.match(sql,/r\.status='published'/i);
 assert.match(sql,/length\(v_reply\)<2 or length\(v_reply\)>1000/i);
 assert.match(partner,/merchant_list_product_reviews/);
 assert.match(partner,/merchant_reply_product_review/);
 assert.match(partner,/merchantReviewsPage/);
});

const verificationSql=fs.readFileSync(path.join(root,"supabase/migrations/20261210191500_enforce_verified_product_reviews.sql"),"utf8");
test("database independently enforces a completed purchase and prevents duplicate product reviews",()=>{
 assert.match(verificationSql,/before insert on public\.product_reviews/i);
 assert.match(verificationSql,/o\.customer_id=auth\.uid\(\)/i);
 assert.match(verificationSql,/o\.status in \('delivered','completed'\)/i);
 assert.match(verificationSql,/i\.product_id=new\.product_id and i\.business_id=new\.business_id/i);
 assert.match(verificationSql,/product_reviews_one_per_order_product/i);
});

test("customers can see a merchant response after moderation",()=>{
 const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
 assert.match(app,/merchant_reply,created_at/);
 assert.match(app,/product-review-merchant-reply/);
});
