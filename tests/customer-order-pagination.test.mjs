import test from 'node:test';
import assert from 'node:assert/strict';
import { createCustomerCommerceService } from '../src/services/customer-commerce.mjs';
const terminal=['delivered','completed','cancelled','rejected'];
function fixture({rows,error,countMissing=false,session='owner'}={}){
  rows ||= Array.from({length:75},(_,i)=>({id:String(1000+i),customer_id:i===74?'other':'owner',status:i%9===0?'in_transit':terminal[i%4],created_at:'2026-12-01'}));
  const calls=[];
  const client={auth:{async getUser(){return {data:{user:session?{id:session}:null}}}},from(table){
    const state={table,filters:[],sorts:[]};calls.push(state);const q={
      select(fields,options){state.fields=fields;state.options=options;return q},eq(key,value){state.filters.push(r=>r[key]===value);return q},in(key,values){state.filters.push(r=>values.includes(r[key]));return q},not(key,operator,value){assert.equal(operator,'in');const values=value.slice(1,-1).split(',');state.filters.push(r=>!values.includes(r[key]));return q},order(key,options){state.sorts.push([key,options]);return q},range(start,end){state.range=[start,end];return q},limit(value){state.range=[0,value-1];return q},then(resolve,reject){
        if(error)return Promise.resolve({error:{message:'Synthetic failure',code:error}}).then(resolve,reject);
        const selected=rows.filter(row=>state.filters.every(fn=>fn(row))).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
        const [start,end]=state.range;return Promise.resolve({data:selected.slice(start,end+1),count:countMissing?null:selected.length,error:null}).then(resolve,reject);
      }};return q;
  }};return {service:createCustomerCommerceService(client),calls};
}
test('history pages include every terminal status, stable ordering and exact owner-scoped counts beyond 50',async()=>{
 const {service,calls}=fixture();let all=[];let first;
 for(let page=1;page<=11;page++){
  const result=await service.listOrderPage({userId:'owner',page,pageSize:6});first ||= result;
  if(page>Math.ceil(first.total/6))break;
  all.push(...result.orders);assert.equal(result.page,page);assert.equal(result.total,65);
 }
 assert.equal(all.length,65);assert.equal(new Set(all.map(r=>r.id)).size,65);
 assert.ok(all.every(r=>r.customer_id==='owner'&&terminal.includes(r.status)));
 assert.ok(all.some(r=>r.status==='rejected'));assert.deepEqual(calls[0].range,[0,5]);assert.deepEqual(calls[1].range,[6,11]);assert.equal(calls[0].options.count,'exact');assert.deepEqual(calls[0].sorts.map(x=>x[0]),['created_at','id']);
});
test('active pages exclude declined and finished orders and clamp a now-empty last page',async()=>{
 const {service}=fixture();const active=await service.listOrderPage({scope:'active',page:99,pageSize:6});assert.equal(active.page,2);assert.equal(active.total,9);assert.equal(active.orders.length,3);assert.ok(active.orders.every(r=>r.status==='in_transit'));
 const empty=await fixture({rows:[]}).service.listOrderPage({page:9});assert.equal(empty.page,1);assert.equal(empty.total,0);assert.deepEqual(empty.orders,[]);
});
test('order pages reject invalid pagination and changed identities without issuing a query',async()=>{
 for(const params of [{page:0},{page:-1},{page:1.2},{page:Number.MAX_SAFE_INTEGER,pageSize:24},{pageSize:25},{pageSize:0},{scope:'all'}]){
  const {service,calls}=fixture();await assert.rejects(service.listOrderPage(params),e=>e.code==='INVALID_INPUT');assert.equal(calls.length,0);
 }
 const {service,calls}=fixture();await assert.rejects(service.listOrderPage({userId:'other'}),e=>e.code==='AUTH_MISMATCH');assert.equal(calls.length,0);
});
test('missing counts and server errors produce a retryable failure rather than invented totals',async()=>{
 await assert.rejects(fixture({countMissing:true}).service.listOrderPage(),e=>e.code==='ORDER_COUNT_UNAVAILABLE');
 await assert.rejects(fixture({error:'PGRST000'}).service.listOrderPage(),/Synthetic failure/);
});
test('selected order detail lookup remains owner-scoped outside the visible page',async()=>{
 const {service,calls}=fixture();const rows=await service.listOrders({userId:'owner',orderId:'1010',limit:1});assert.equal(rows[0].id,'1010');assert.equal(rows.length,1);assert.deepEqual(calls[0].range,[0,0]);
 const missing=await service.listOrders({userId:'owner',orderId:'1074',limit:1});assert.deepEqual(missing,[]);
});
