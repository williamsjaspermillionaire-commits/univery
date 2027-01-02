import fs from 'node:fs';import assert from 'node:assert/strict';import{execFileSync,spawn}from'node:child_process';
const container='univery-v3-p0-db',docker=['--host=unix:///var/run/docker.sock'];
if(execFileSync('docker',[...docker,'inspect','--format','{{.Config.Image}}',container],{encoding:'utf8'}).trim()!=='postgres:17-alpine')throw new Error('Unexpected QA container.');
const psql=[...docker,'exec','-i',container,'psql','-U','postgres','-v','ON_ERROR_STOP=1','-q'];
const migration=fs.readdirSync('supabase/migrations').find(n=>n.endsWith('_v3_notification_delivery_queue.sql'));
const setup=[fs.readFileSync('qa/notification-delivery/schema-fixture.sql','utf8'),fs.readFileSync('supabase/migrations/'+migration,'utf8'),fs.readFileSync('qa/notification-delivery/assertions.sql','utf8')].join('\n');
execFileSync('docker',psql,{input:setup,stdio:['pipe','inherit','inherit']});
function run(sql){return new Promise((resolve,reject)=>{const child=spawn('docker',[...psql,'-t','-A']);let out='',err='';child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);child.on('error',reject);child.on('exit',code=>code?reject(new Error(err)):resolve(out.trim().split('\n').filter(Boolean)));child.stdin.end(sql);});}
const claim="set role service_role;begin;select job_id from public.claim_notification_delivery_jobs(1);select pg_sleep(1);commit;";
const [a,b]=await Promise.all([run(claim),run(claim)]);
assert.equal(a.length,1);assert.equal(b.length,1);assert.notEqual(a[0],b[0]);console.log('PASS simultaneous claimers acquire different jobs; no duplicate lease.');
console.log('Notification delivery SQL assertions passed in the dedicated no-network PostgreSQL 17 fixture.');
