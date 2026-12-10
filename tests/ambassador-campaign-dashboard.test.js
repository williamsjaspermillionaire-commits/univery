const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261210193000_ambassador_campaign_dashboard.sql"),"utf8");
const admin=fs.readFileSync(path.join(root,"src/admin-access.js"),"utf8");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
test("campaign data is protected by RLS and admin permission-checked RPCs",()=>{
 assert.match(sql,/alter table public\.ambassador_campaigns enable row level security/i);
 assert.match(sql,/permission in \('influencers','\*'\)/i);
 assert.match(sql,/admin_save_ambassador_campaign/);
 assert.match(sql,/revoke all on function public\.admin_save_ambassador_campaign/i);
 assert.match(admin,/admin_list_ambassador_campaigns/);
 assert.match(admin,/admin_save_ambassador_campaign/);
 assert.match(admin,/campaigns:\["Ambassador campaigns","influencers"\]/);
});
test("ambassadors see only current active campaigns for their campus or all campuses",()=>{
 assert.match(sql,/role='influencer' and status='approved'/i);
 assert.match(sql,/c\.status='active'/i);
 assert.match(sql,/c\.campus_id is null or c\.campus_id=v_campus/i);
 assert.match(app,/ambassador_list_my_campaigns/);
 assert.match(app,/pageAmbassadorCampaigns/);
});
