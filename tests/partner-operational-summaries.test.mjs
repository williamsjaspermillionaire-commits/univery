import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {fetchPartnerOperationalSummary,normalizePartnerSummary} from '../src/services/partner-summaries.mjs';
const business='20000000-0000-4000-8000-000000000001';
const merchant={business_id:business,paid_orders_today:80,in_progress_orders:3,awaiting_acceptance:1,paid_completed_orders:75,gross_sales_kobo:'7500000',commission_kobo:'750000',net_sales_kobo:'6750000',total_products:1005,published_products:1005,available_units:6024,low_stock_count:1,top_products:[{product_id:'product-1',product_name:'Synthetic product',quantity:150,revenue_kobo:'7500000'}],low_stock:[{product_id:'product-1',product_name:'Synthetic product',on_hand:4,reserved:4,available_units:0,missing:false}],reporting_timezone:'Africa/Lagos',period_start:null,period_end:'2027-01-02T12:00:00Z',generated_at:'2027-01-02T12:00:00Z'};
const rider={paid_orders_today:80,in_progress_orders:3,paid_completed_orders:75,gross_delivery_fees_kobo:'2250000',reporting_timezone:'Africa/Lagos',period_start:null,period_end:'2027-01-02T12:00:00Z',generated_at:'2027-01-02T12:00:00Z'};
test('summary values preserve exact kobo arithmetic and validate complete reporting metadata',()=>{
 const result=normalizePartnerSummary(merchant,'merchant');assert.equal(result.gross_sales_kobo,7500000);assert.equal(result.commission_kobo+result.net_sales_kobo,result.gross_sales_kobo);assert.equal(result.top_products[0].quantity,150);assert.equal(result.available_units,6024);assert.equal(normalizePartnerSummary(rider,'rider').gross_delivery_fees_kobo,2250000);
});
test('summary parser fails closed for missing, unsafe, non-integer or contradictory totals',()=>{
 for(const value of [null,[],{}, {...merchant,gross_sales_kobo:'9007199254740993'},{...merchant,commission_kobo:'-5'},{...merchant,net_sales_kobo:'1'},{...merchant,paid_completed_orders:1.5},{...merchant,reporting_timezone:'unknown'},{...merchant,generated_at:'bad'},{...merchant,low_stock_count:1006},{...merchant,top_products:new Array(6).fill({})}])assert.throws(()=>normalizePartnerSummary(value,'merchant'));
});
test('RPC selection uses caller identity and rejects a mismatched store or provider error',async()=>{
 const calls=[];const client={async rpc(name,args){calls.push([name,args]);return {data:merchant,error:null}}};
 assert.equal((await fetchPartnerOperationalSummary(client,'merchant',business)).paid_completed_orders,75);assert.deepEqual(calls[0],['get_my_merchant_operational_summary',{p_business_id:business}]);
 await assert.rejects(fetchPartnerOperationalSummary(client,'merchant','other'),/context changed/);
 await assert.rejects(fetchPartnerOperationalSummary({rpc:async()=>({error:{message:'private backend implementation'}})},'rider'),/Current totals could not be verified/);
 await assert.rejects(fetchPartnerOperationalSummary(client,'admin'),/unavailable/);
});
const source=fs.readFileSync(new URL('../src/partner-workspaces.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
function workspaceFixture({summaryError=false,delayedMerchant=null}={}){
 const calls=[];const user='10000000-0000-4000-8000-000000000003';const snapshot=Array.from({length:60},(_,i)=>({id:'order-'+i,status:'completed',payment_status:'paid',subtotal_kobo:100000,merchant_commission_kobo:10000,merchant_net_kobo:90000,assigned_rider_id:user,order_items:[],created_at:'2027-01-02T12:00:00Z',updated_at:'2027-01-02T12:00:00Z'}));
 const client={from(table){const q={select(){return q},eq(){return q},order(){return q},limit(){return q},in(){return q},maybeSingle(){return q},then(resolve,reject){const data=table==='merchant_businesses'?[{id:business,name:'Synthetic Store',status:'approved',is_open:true}]:table==='orders'?snapshot:table==='rider_profiles'?{status:'approved',is_available:true}:[];return Promise.resolve({data,error:null}).then(resolve,reject)}};return q},async rpc(name,args){calls.push([name,args]);if(name==='get_my_merchant_operational_summary'){if(delayedMerchant)return delayedMerchant;if(summaryError)return {data:null,error:{code:'PGRST202',message:'database implementation detail'}};return {data:merchant,error:null}}if(name==='get_my_rider_operational_summary')return {data:rider,error:null};return {data:[],error:null}},channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){}};
 const window={UNIVERY_SUPABASE:client,UNIVERY_CONTEXT:{user:{id:user},roles:['customer','merchant','rider'],profile:{}},setTimeout,clearTimeout,setInterval,clearInterval,App:{isRiderLocationSharing:()=>false}};
 vm.runInNewContext(source,{window,document:{getElementById:()=>null},console,fetchPartnerOperationalSummary});
 return {workspace:window.UNIVERY_PARTNER_WORKSPACE,calls};
}
const tick=()=>new Promise(setImmediate);
test('merchant UI displays exact RPC totals beyond its 60-row snapshot and distinguishes payout records',async()=>{
 const {workspace,calls}=workspaceFixture();try{workspace.render('merchant','overview');await tick();const overview=workspace.render('merchant','overview');assert.match(overview,/<strong>75<\/strong>/);assert.match(overview,/<strong>₦75,000<\/strong>/);assert.match(overview,/1005 products/);assert.match(overview,/150 units sold/);assert.ok(calls.some(([name])=>name==='get_my_merchant_operational_summary'));const earnings=workspace.render('merchant','earnings');assert.match(earnings,/₦67,500/);assert.match(earnings,/not a payout balance/);assert.match(earnings,/Up to 60 recently loaded orders/);}finally{workspace.stopRealtime()}
});
test('missing summary endpoint displays unknown totals and retry rather than misleading snapshot sums',async()=>{
 const {workspace}=workspaceFixture({summaryError:true});try{workspace.render('merchant','overview');await tick();const html=workspace.render('merchant','overview');assert.match(html,/Totals unavailable/);assert.match(html,/Retry totals/);assert.match(html,/<strong>—<\/strong>/);assert.doesNotMatch(html,/₦60,000|database implementation detail|PGRST202/);}finally{workspace.stopRealtime()}
});
test('late merchant summary cannot overwrite a rider workspace after a role switch',async()=>{
 let release;const delayedMerchant=new Promise(resolve=>{release=resolve});const {workspace}=workspaceFixture({delayedMerchant});try{workspace.render('merchant','overview');await tick();workspace.render('rider','earnings');await tick();assert.match(workspace.render('rider','earnings'),/₦22,500/);release({data:merchant,error:null});await tick();const html=workspace.render('rider','earnings');assert.match(html,/₦22,500/);assert.doesNotMatch(html,/₦75,000|1005 products/);}finally{workspace.stopRealtime()}
});
