const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const sql=fs.readFileSync(require("node:path").join(__dirname,"../supabase/migrations/20261130111500_delivery_pin_attempt_lockout.sql"),"utf8");
test("PIN attempts lock for fifteen minutes after five wrong attempts",()=>{
 assert.match(sql,/failed_attempts\+1>=5/);
 assert.match(sql,/interval '15 minutes'/);
 assert.match(sql,/return null/);
 assert.match(sql,/for update/);
});
