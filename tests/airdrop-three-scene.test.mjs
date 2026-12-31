import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { getAirdrop3DFrame, getSceneLayout, CARGO_RELEASE, TOUCHDOWN } from "../src/airdrop-scene-state.mjs";
import { buildAirdropSceneObjects, applyAirdropScenePose, drawAirdropFrame } from "../src/airdrop-three-scene.js";

const viewports = [[1440,840],[1363,866],[1024,768],[820,1100],[390,774],[360,575],[844,325],[320,476],[760,645],[1024,1000],[1920,840]];
const phases=[0,.10,.20,.29,.32,.36,.39,.41,.43,.50,.70,.90,.985,1];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test("scene pose is deterministic and reversible for all five chapters and viewport sizes",()=>{
  for(const [w,h] of viewports){
    const forward=phases.map(p=>getAirdrop3DFrame(p,w,h));
    const reverse=[...phases].reverse().map(p=>getAirdrop3DFrame(p,w,h)).reverse();
    assert.deepEqual(forward,reverse);
    assert.equal(forward[0].chapter,0); assert.equal(forward.at(-1).chapter,4);
    for(const frame of forward) {
      assert.ok(Number.isFinite(frame.cargo.x)&&Number.isFinite(frame.cargo.y)&&Number.isFinite(frame.cargo.z));
      assert.equal(frame.cargo.scale,frame.layout.cargoScale);
    }
  }
});
test("one carried parcel moves with aircraft and continues seamlessly through ramp release",()=>{
  for(const [w,h] of viewports){
    const f=p=>getAirdrop3DFrame(p,w,h);
    assert.notDeepEqual(f(0).cargo,f(.20).cargo);
    assert.equal(f(0).canopy,0);
    assert.equal(f(.25).plane.ramp,0);
    assert.ok(f(.36).plane.ramp>.5);
    assert.equal(f(CARGO_RELEASE).plane.ramp,1);
    const before=f(CARGO_RELEASE-1e-6),release=f(CARGO_RELEASE),after=f(CARGO_RELEASE+1e-6);
    assert.ok(dist(before.cargo,release.cargo)<1e-3);
    assert.ok(dist(release.cargo,after.cargo)<1e-3);
    assert.equal(after.cargo.scale,release.cargo.scale);
    assert.ok(dist(f(.7).plane,f(.7).cargo)>3,"departed aircraft and parcel are independent");
  }
});
test("canopy opens and folds, and parcel meets the final platform exactly and stays put",()=>{
  for(const [w,h] of viewports){
    const f=p=>getAirdrop3DFrame(p,w,h);
    assert.equal(f(.48).canopy,0); assert.equal(f(.64).canopy,1);
    assert.equal(f(.8).platform.reveal,1);
    assert.ok(f(.84).cargo.y>f(TOUCHDOWN).cargo.y);
    const landed=f(TOUCHDOWN),end=f(1);
    assert.equal(landed.cargo.x,landed.platform.x);
    assert.equal(landed.cargo.z,landed.platform.z);
    assert.ok(Math.abs(landed.cargo.y-.35*landed.cargo.scale-(landed.platform.y+.12))<1e-9);
    assert.equal(end.canopy,0); assert.equal(end.plane.visible,false);
    assert.deepEqual(landed.cargo,end.cargo); assert.deepEqual(landed.platform,end.platform);
  }
});
test("mobile and tablet composition remains centered; reduced motion renders static landed state",()=>{
  assert.equal(getSceneLayout(390,774).mobile,true);
  assert.equal(getSceneLayout(820,1100).mobile,true);
  assert.equal(getSceneLayout(1440,840).mobile,false);
  for(const [w,h] of viewports){
    const f=getAirdrop3DFrame(0,w,h,true);
    assert.equal(f.p,1); assert.equal(f.landed,true);
    assert.equal(f.plane.visible,false); assert.equal(f.canopy,0);
    assert.ok(Math.abs(f.cargo.x)+.38*f.cargo.scale<f.layout.halfWidth);
  }
});
test("actual Three.js geometry contains a unique parcel and one aircraft and lands on the platform",()=>{
  // CPU-only: create texture canvases without asking for a GPU; verifies the
  // real scene graph and pose application rather than a second mock scene.
  const original=globalThis.document;
  globalThis.document={createElement(){return {width:0,height:0,getContext(){return {fillRect(){},fillText(){}};}}}};
  try {
    const scene=new THREE.Scene();
    const objects=buildAirdropSceneObjects(scene);
    assert.equal(scene.children.filter(x=>x.name==="univery-parcel").length,1);
    assert.equal(scene.children.filter(x=>x.name==="cargo-aircraft").length,1);
    assert.ok(objects.aircraft.group.children.some(x=>x.geometry?.type==="BufferGeometry"));
    assert.ok(objects.aircraft.group.children.some(x=>x.geometry?.type==="ExtrudeGeometry"));
    assert.equal(objects.chute.ropes.length,8);
    applyAirdropScenePose(objects,getAirdrop3DFrame(0,1363,866));
    assert.equal(objects.aircraft.group.visible,true);
    assert.equal(objects.chute.group.visible,false);
    assert.equal(objects.platform.visible,false);
    applyAirdropScenePose(objects,getAirdrop3DFrame(.70,1363,866));
    assert.equal(objects.chute.group.visible,true);
    const final=getAirdrop3DFrame(1,1363,866);
    applyAirdropScenePose(objects,final);
    scene.updateMatrixWorld(true);
    assert.equal(objects.chute.group.visible,false);
    assert.equal(objects.aircraft.group.visible,false);
    assert.equal(objects.platform.visible,true);
    const bounds=new THREE.Box3().setFromObject(objects.cargo);
    assert.ok(Math.abs(bounds.min.y-(objects.platform.position.y+.12))<.006);
    const endPose=objects.cargo.position.toArray();
    applyAirdropScenePose(objects,getAirdrop3DFrame(.43,1363,866));
    applyAirdropScenePose(objects,final);
    assert.deepEqual(objects.cargo.position.toArray(),endPose);
  } finally { globalThis.document=original; }
});
test("CPU projection keeps aircraft before release, parcel at all chapters and platform at touchdown inside all tested viewports",()=>{
  const original=globalThis.document;
  globalThis.document={createElement(){return {width:0,height:0,getContext(){return {fillRect(){},fillText(){}};}}}};
  try {
    const scene=new THREE.Scene(), objects=buildAirdropSceneObjects(scene);
    const projectBounds=(obj,camera)=>{
      const box=new THREE.Box3().setFromObject(obj), points=[];
      for(const x of [box.min.x,box.max.x]) for(const y of [box.min.y,box.max.y]) for(const z of [box.min.z,box.max.z]){
        points.push(new THREE.Vector3(x,y,z).project(camera));
      }
      return points;
    };
    const inside=(obj,camera,context)=>{
      for(const point of projectBounds(obj,camera)) {
        assert.ok(Math.abs(point.x)<=1.01 && Math.abs(point.y)<=1.01,context);
      }
    };
    for(const [w,h] of viewports) for(const p of phases){
      const frame=getAirdrop3DFrame(p,w,h);
      applyAirdropScenePose(objects,frame); scene.updateMatrixWorld(true);
      const camera=new THREE.OrthographicCamera(-frame.layout.halfWidth,frame.layout.halfWidth,5,-5,.1,80);
      camera.position.set(0,frame.cameraY,19); camera.lookAt(0,0,0); camera.updateMatrixWorld();
      inside(objects.cargo,camera,`parcel ${w}x${h} at ${p}`);
      if(p<=CARGO_RELEASE) inside(objects.aircraft.group,camera,`aircraft ${w}x${h} at ${p}`);
      if(p>=.90) inside(objects.platform,camera,`platform ${w}x${h} at ${p}`);
    }
  } finally {globalThis.document=original;}
});
test("actual draw gate rejects unsupported/lost/empty frame and accepts a successful draw",()=>{
  let lost=false,draws=0,calls=0,loseDuring=false;
  const renderer={
    getContext:()=>({isContextLost:()=>lost}),
    get info(){return {render:{calls}};},
    render(){draws++;if(loseDuring) lost=true;}
  };
  lost=true; assert.equal(drawAirdropFrame(renderer,null,null),false); assert.equal(draws,0);
  lost=false; calls=0; assert.equal(drawAirdropFrame(renderer,null,null),false);
  calls=1; assert.equal(drawAirdropFrame(renderer,null,null),true);
  loseDuring=true; assert.equal(drawAirdropFrame(renderer,null,null),false);
  assert.equal(draws,3);
});
test("renderer lifecycle is fail closed: loss, detach and no successful draw retain fallback",async()=>{
  const renderer=await readFile(new URL("../src/airdrop-three-scene.js",import.meta.url),"utf8");
  const hero=await readFile(new URL("../src/airdrop-hero.js",import.meta.url),"utf8");
  assert.match(renderer,/context\.isContextLost\(\)/);
  assert.match(renderer,/renderer\.info\.render\.calls>0/);
  assert.match(renderer,/canvas\.addEventListener\("webglcontextlost",contextLost\)/);
  assert.match(renderer,/canvas\.removeEventListener\("webglcontextlost",contextLost\)/);
  assert.match(renderer,/renderer\.dispose\(\)/);
  assert.match(renderer,/renderer\?\.forceContextLoss\(\)/);
  assert.match(hero,/onFailure: \(\) => \{ threeScene = undefined; fallback\(\); \}/);
  assert.match(hero,/if \(signal\.aborted \|\| !section\.isConnected\) return/);
  assert.doesNotMatch(renderer,/requestAnimationFrame|setAnimationLoop/);
  assert.doesNotMatch(hero,/addEventListener\("(wheel|touchmove)"/);
});

test("render quality reserves reflections and shadows for larger capable devices", async () => {
  const {getAirdropRenderQuality} = await import('../src/airdrop-three-scene.js');
  for(const [w,h,device] of [[390,844,{cores:8,memory:8}],[1440,900,{}],[1440,900,{cores:8,memory:8,reduced:true}],[1440,900,{cores:8,memory:8,software:true}]]) {
    const q=getAirdropRenderQuality(w,h,device);
    assert.equal(q.reflections,false);assert.equal(q.shadows,false);
  }
  const desktop=getAirdropRenderQuality(1440,900,{cores:8,memory:8,dpr:3});
  assert.equal(desktop.reflections,true);assert.equal(desktop.shadows,true);
  assert.ok(desktop.pixelRatio**2*1440*900<=2400001);
});

test("lighting resources are released once, including environment and shadow targets", async () => {
  const {lightAirdropScene,disposeScene} = await import('../src/airdrop-three-scene.js');
  const scene=new THREE.Scene();
  const sun=lightAirdropScene(scene);
  assert.equal(scene.fog.isFogExp2,true);
  assert.equal(sun.castShadow,true);
  const geometry=new THREE.BoxGeometry(), material=new THREE.MeshStandardMaterial();
  scene.add(new THREE.Mesh(geometry,material),new THREE.Mesh(geometry,material));
  let geometries=0,materials=0,shadows=0,environments=0,renderers=0;
  geometry.addEventListener('dispose',()=>geometries++);
  material.addEventListener('dispose',()=>materials++);
  sun.shadow.map={dispose(){shadows++}};
  scene.environment=new THREE.Texture();
  disposeScene(scene,{dispose(){renderers++}},{dispose(){environments++}});
  assert.deepEqual([geometries,materials,shadows,environments,renderers],[1,1,1,1,1]);
  assert.equal(scene.environment,null);
});
