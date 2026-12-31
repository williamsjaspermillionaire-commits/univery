const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'..','src','admin-locations.js'),'utf8').replaceAll('export ', '');

test('admin marker drag updates the same coordinates submitted by the location form', () => {
  let currentPoint, drag, markerCount=0;
  const marker={addTo(){return this},setLatLng(point){currentPoint=point},on(event,handler){assert.equal(event,'dragend');drag=handler},getLatLng(){return {lat:currentPoint[0],lng:currentPoint[1]}}};
  const context={window:{L:{marker(point,options){markerCount++;currentPoint=point;assert.equal(options.draggable,true);return marker}}}};
  vm.runInNewContext(source+'\nthis.drawPin = drawPin;',context);
  const map={}; let saved;
  assert.equal(context.drawPin(map,null,'','6.93',()=>{}),null);
  assert.equal(markerCount,0);
  assert.equal(context.drawPin(map,null,4.9,6.93,point=>{saved=point}),marker);
  currentPoint=[4.901,6.931];drag();
  assert.equal(saved.lat,4.901);assert.equal(saved.lng,6.931);
  assert.equal(context.drawPin(map,marker,4.902,6.932,()=>{}),marker);
  assert.equal(markerCount,1);
  assert.deepEqual(Array.from(currentPoint),[4.902,6.932]);
});

test('admin verified filter excludes unverified records even when the visible status includes the same suffix',()=>{
  const context={};
  vm.runInNewContext(source+'\nthis.matchesLocationFilter=matchesLocationFilter; this.renderLocationRow=renderLocationRow;',context);
  const row={textContent:'Library unverified',dataset:{verificationStatus:'unverified'}};
  assert.equal(context.matchesLocationFilter(row,'library','verified'),false);
  assert.equal(context.matchesLocationFilter(row,'library','unverified'),true);
  assert.equal(context.matchesLocationFilter(row,'missing',''),false);
  assert.match(context.renderLocationRow({id:'1',canonical_name:'Library',verification_status:'unverified'}),/data-verification-status="unverified"/);
});
