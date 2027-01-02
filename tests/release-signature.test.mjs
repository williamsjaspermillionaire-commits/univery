import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { releaseSignature, hasNewRelease } from '../src/release-signature.mjs';
const origin='https://univery.example';
const doc=(scripts, styles)=>({querySelectorAll:s=>(s.startsWith('script')?scripts:styles).map(value=>({getAttribute:()=>value}))});
test('release signature detects exact hashed production module and css assets',()=>{
  const current=releaseSignature(doc(['/assets/index-abc.js'],['/assets/index-def.css']),origin);
  const next=releaseSignature(doc(['/assets/index-new.js'],['/assets/index-def.css']),origin);
  assert.equal(current,'/assets/index-abc.js|/assets/index-def.css');
  assert.equal(hasNewRelease(current,next),true);
  assert.equal(hasNewRelease(current,current),false);
});
test('release check ignores missing, dev and unrelated assets',()=>{
  assert.equal(releaseSignature(doc(['/src/main.js'],['/styles.css']),origin),null);
  assert.equal(releaseSignature(doc(['https://outside.example/assets/index-new.js'],['/assets/index-def.css']),origin),null);
  assert.equal(hasNewRelease('valid',null),false);
  assert.equal(hasNewRelease(null,'valid'),false);
});
test('signature order and duplicate links are stable',()=>{
  assert.equal(releaseSignature(doc(['/assets/index-abc.js','/assets/index-abc.js'],['/assets/index-def.css','/assets/other.css']),origin),'/assets/index-abc.js|/assets/index-def.css');
});
test('notice requests no-store public document and never auto-reloads or clears data',()=>{
  const ui=readFileSync(new URL('../src/release-notice.js',import.meta.url),'utf8');
  assert.match(ui,/cache: "no-store", credentials: "omit"/);
  assert.match(ui,/visibilitychange/);
  assert.match(ui,/addEventListener\("click", \(\) => \{[\s\S]*?window\.location\.reload\(\)/);
  assert.equal((ui.match(/window\.location\.reload\(\)/g)||[]).length,1);
  assert.doesNotMatch(ui,/localStorage|sessionStorage|caches\.delete|serviceWorker\.unregister/);
});
