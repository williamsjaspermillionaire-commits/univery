// Tests Vite production output without browser/network/credentials. Run npm run build first.
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import vm from 'node:vm';
import {test} from 'node:test';
const cwd=process.cwd();
const index=await readFile(`${cwd}/dist/index.html`,'utf8');
const manifest=JSON.parse(await readFile(`${cwd}/dist/manifest.webmanifest`,'utf8'));
const sw=await readFile(`${cwd}/dist/service-worker.js`,'utf8');
const assets=[...index.matchAll(/(?:src|href)="(\/assets\/[^"?]+)"/g)].map(x=>x[1]);
test('Vite production index points to physical bundle assets and manifest icons',async()=>{
 assert.ok(assets.some(p=>p.endsWith('.js'))); assert.ok(assets.some(p=>p.endsWith('.css')));
 for(const path of [...assets,...manifest.icons.map(x=>x.src),'/service-worker.js']) assert.ok((await stat(`${cwd}/dist${path}`)).isFile(),path);
});
test('service-worker cold install precaches the actual built entry JS and CSS',async()=>{
 const cached=new Set(); const handlers={}; let installation;
 const fake={URL,Response,console:{warn(){}},importScripts(){throw Error('optional CDN disabled in QA')},self:{location:{origin:'https://test.invalid'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}},caches:{open:async()=>({put:async(path)=>cached.add(typeof path==='string'?new URL(path,'https://test.invalid').pathname:new URL(path.url).pathname)}),keys:async()=>[]},fetch:async(input)=>{const pathname=new URL(typeof input==='string'?input:input.url,'https://test.invalid').pathname; const file=pathname==='/'?'/index.html':pathname; try{const bytes=await readFile(`${cwd}/dist${file}`);return new Response(bytes,{status:200,headers:{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'}})}catch{return new Response('Not found',{status:404})}}};
 vm.runInNewContext(sw,fake); assert.ok(handlers.install); handlers.install({waitUntil(p){installation=p}}); await installation;
 const missing=assets.filter(path=>!cached.has(path)); assert.deepEqual(missing,[],`Cold install does not cache production bundle assets: ${missing.join(', ')}`);
});
