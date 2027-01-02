import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppleAvailability } from '../src/lib/apple-provider.mjs';
const url='https://test.supabase.invalid';
test('Apple provider readiness reads only public settings; true/false/unknown are distinct',async()=>{
  for (const value of [true,false,undefined]) {
    const result=await readAppleAvailability(url,'test-public-key',async(endpoint,options)=>{
      assert.equal(endpoint.href,url+'/auth/v1/settings');
      assert.equal(options.credentials,'omit');
      assert.equal(options.cache,'no-store');
      assert.equal(options.headers.apikey,'test-public-key');
      return {ok:true,json:async()=>({external:{apple:value}})};
    });
    assert.equal(result,value===undefined?null:value);
  }
});
test('network or endpoint errors keep provider unavailable',async()=>{
  assert.equal(await readAppleAvailability(url,'test-public-key',async()=>({ok:false})),null);
  assert.equal(await readAppleAvailability(url,'test-public-key',async()=>{throw new Error('offline')}),null);
});
test('Apple UI uses provider gate and the existing Supabase OAuth callback, without altering Google',()=>{
  const auth=readFileSync(new URL('../src/auth.js',import.meta.url),'utf8');
  assert.match(auth,/googleButton\(\) \+ appleButton\(\)/);
  assert.match(auth,/data-action="apple"/);
  assert.match(auth,/!available \|\| state\.busy/);
  assert.match(auth,/appleAvailability !== true \|\| state\.busy/);
  assert.match(auth,/provider: "apple",\s*options: \{ redirectTo: redirectUrl\(\) \}/);
  assert.match(auth,/provider: "google"/);
  assert.match(auth,/button\.disabled = state\.busy \|\| appleAvailability !== true/);
});
