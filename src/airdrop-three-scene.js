import * as THREE from "three";
import { getAirdrop3DFrame } from "./airdrop-scene-state.mjs";

const C = { white: 0xf2f4ec, silver: 0xb9c5c7, frame: 0x52677b, dark: 0x172b3b, lime: 0xc8ff45, cardboard: 0xc9a779, ground: 0x526b48 };
const standard = (color, extras = {}) => new THREE.MeshStandardMaterial({ color, roughness: .64, metalness: .14, ...extras });
const mesh = (group, geometry, material, position = [0,0,0], rotation = [0,0,0], scale = [1,1,1]) => {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(...position); item.rotation.set(...rotation); item.scale.set(...scale);
  group.add(item); return item;
};
const box = (g, dims, m, pos, rot) => mesh(g, new THREE.BoxGeometry(...dims), m, pos, rot);
const sphere = (g, r, m, pos, scale) => mesh(g, new THREE.SphereGeometry(r,32,20), m, pos, [0,0,0], scale);
const cylinderX = (g, r1, r2, len, mat, pos) => mesh(g, new THREE.CylinderGeometry(r1,r2,len,32), mat, pos, [0,0,Math.PI/2]);

function labelTexture(text, color, background, font = "800 76px system-ui") {
  const canvas = document.createElement("canvas"); canvas.width = 768; canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas texture unavailable");
  ctx.fillStyle = background; ctx.fillRect(0,0,768,256);
  ctx.font = font; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = color; ctx.fillText(text,384,128,730);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function label(g, texture, width, height, pos, rot=[0,0,0]) {
  return mesh(g,new THREE.PlaneGeometry(width,height),
    new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),pos,rot);
}

// Curved aluminium skin. A section of the visible rear cargo bay side is
// intentionally open, so the branded parcel is visible while still onboard.
function fuselageGeometry() {
  const sections = [[-3.08,.05],[-2.66,.30],[-2.42,.59],[-.75,.67],[-.62,.70],[.9,.70],[1.72,.66],[2.12,.53],[2.64,.22],[2.84,.02]];
  const verts=[], idx=[], sides=40;
  for (const [x,r] of sections) for(let j=0;j<=sides;j++){
    const a=j/sides*Math.PI*2; verts.push(x,Math.sin(a)*r*.87,Math.cos(a)*r);
  }
  for(let i=0;i<sections.length-1;i++) for(let j=0;j<sides;j++){
    const angle=(j+.5)/sides*Math.PI*2;
    const visibleBay=i===2 && (angle<1.02 || angle>Math.PI*2-1.02);
    if(visibleBay) continue;
    const a=i*(sides+1)+j,b=a+sides+1; idx.push(a,b,a+1,b,b+1,a+1);
  }
  const geo=new THREE.BufferGeometry(); geo.setAttribute("position",new THREE.Float32BufferAttribute(verts,3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// Tapered wing uses a real extruded aerodynamic planform, not flat CSS.
function wing(g, mat, points, thickness, pos=[0,0,0], rot=[0,0,0]) {
  const shape=new THREE.Shape(); points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y)); shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,bevelThickness:.035,bevelSize:.035,bevelSegments:2,steps:1,curveSegments:8});
  geo.translate(0,0,-thickness/2);
  return mesh(g,geo,mat,pos,rot);
}
function makeAircraft() {
  const g=new THREE.Group(), white=standard(C.white,{roughness:.39,metalness:.34,side:THREE.DoubleSide}), silver=standard(C.silver), dark=standard(C.dark), frame=standard(C.frame), lime=standard(C.lime,{metalness:.04});
  mesh(g,fuselageGeometry(),white);
  // Black, recessed cargo hold, floor and structural ribs frame the same crate.
  box(g,[1.8,.085,.91],frame,[-1.62,-.52,-.05]);
  box(g,[1.8,.70,.055],dark,[-1.62,-.10,-.42]);
  for(const x of [-2.42,-.75]) {
    box(g,[.06,.72,.075],silver,[x,-.13,.44]);
  }
  box(g,[1.73,.075,.09],silver,[-1.585,.43,.42]);
  box(g,[1.73,.07,.09],lime,[-1.585,-.47,.43]);
  // Hinged rear ramp lowers before the crate slides through it.
  const ramp=new THREE.Group(); ramp.position.set(-2.40,-.51,.04); g.add(ramp);
  box(ramp,[1.22,.08,.93],silver,[-.60,0,0]);
  for(let i=0;i<6;i++) box(ramp,[.04,.028,.83],frame,[-.13-.19*i,.058,0]);
  // Wings in X/Z plane (shape Y maps to Z), tailplanes and swept vertical tail.
  for(const sign of [-1,1]) {
    wing(g,white,[[.9,.43],[.26,2.80],[-1.10,2.64],[-.7,.52]],.13,[0,.07,0],[sign*Math.PI/2,0,0]);
    wing(g,silver,[[-2.00,.17],[-2.27,1.46],[-3.05,1.35],[-2.94,.22]],.095,[0,.20,0],[sign*Math.PI/2,0,0]);
    for(const z of [1.12,2.08]) {
      const epos=[.15,-.24,sign*z];
      cylinderX(g,.29,.24,1.10,white,epos);
      cylinderX(g,.253,.253,.075,dark,[.73,-.24,sign*z]);
      cylinderX(g,.10,.12,.10,silver,[.785,-.24,sign*z]);
      cylinderX(g,.19,.19,.08,frame,[-.43,-.24,sign*z]);
      box(g,[.53,.38,.16],silver,[.12,-.08,sign*z]);
    }
  }
  wing(g,white,[[-2.95,.10],[-2.72,1.58],[-2.18,1.58],[-1.86,.18]],.12,[0,0,0]);
  box(g,[.55,.11,.15],lime,[-2.48,1.28,.005],[0,0,-.14]);
  // Subtle windows, lime stripe, aircraft branding, no exterior photograph.
  for(const x of [1.86,2.05,2.24]) {
    box(g,[.15,.145,.032],dark,[x,.22,.52-(x-1.86)*.47],[0,.03,-.16]);
  }
  for(const z of [-1,1]) box(g,[1.15,.065,.04],lime,[.88,-.18,z*.69]);
  const logo=labelTexture("UNIVERY","#172b3b","#c8ff45","900 77px system-ui");
  label(g,logo,1.13,.27,[.92,.06,.708]); label(g,logo,1.13,.27,[.92,.06,-.708],[0,Math.PI,0]);
  return { group:g,ramp };
}
function makeCargo() {
  const g=new THREE.Group(), cardboard=standard(C.cardboard,{roughness:.91,metalness:0}), edges=standard(0x8c6f49), tape=standard(C.lime,{metalness:0});
  box(g,[.75,.70,.70],cardboard,[0,0,0]);
  for(const sign of [-1,1]) {
    box(g,[.09,.705,.705],edges,[sign*.29,0,0]);
    box(g,[.76,.10,.704],edges,[0,sign*.30,0]);
  }
  box(g,[.12,.708,.708],tape,[0,0,0]);
  const branding=labelTexture("UNIVERY","#142332","#c8ff45","900 83px system-ui");
  label(g,branding,.59,.20,[0,-.01,.356]);
  label(g,branding,.59,.20,[0,-.01,-.356],[0,Math.PI,0]);
  return g;
}
function makeParachute() {
  const g=new THREE.Group(), canopy=new THREE.Group(); g.add(canopy);
  const white=standard(0xf4f5ed,{roughness:.87,metalness:0,side:THREE.DoubleSide}), lime=standard(C.lime,{roughness:.83,metalness:0,side:THREE.DoubleSide});
  const radius=1.17, slices=12;
  // Alternate panels create a recognizable 3D dome with fabric seams.
  for(let i=0;i<slices;i++) {
    mesh(canopy,new THREE.SphereGeometry(radius,8,18,i*Math.PI*2/slices,Math.PI*2/slices,0,Math.PI/2),i%4===0?lime:white,[0,1.43,0],[0,0,0],[1,.63,1]);
  }
  const ropes=[], material=new THREE.LineBasicMaterial({color:0xf3f6e8,transparent:true,opacity:.92});
  for(let j=0;j<8;j++){
    const a=j*Math.PI/4;
    const geometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
    const rope=new THREE.Line(geometry,material); g.add(rope); ropes.push({rope,a});
  }
  return {group:g,canopy,ropes,radius};
}
function makePlatform() {
  const g=new THREE.Group(), dark=standard(0x203833,{roughness:.93}), concrete=standard(0x9fae9a), lime=standard(C.lime,{metalness:0});
  mesh(g,new THREE.CylinderGeometry(1.76,1.82,.24,64),dark,[0,0,0]);
  mesh(g,new THREE.CylinderGeometry(1.68,1.68,.06,64),concrete,[0,.09,0]);
  mesh(g,new THREE.RingGeometry(1.38,1.48,64),lime,[0,.123,0],[-Math.PI/2,0,0]);
  for(let i=0;i<16;i++){
    const a=i*Math.PI*2/16;
    const mark=box(g,[.24,.018,.08],lime,[Math.cos(a)*1.57,.124,Math.sin(a)*1.57],[0,-a,0]);
    mark.material=lime;
  }
  const padLogo=labelTexture("U","#c8ff45","#203833","900 210px system-ui");
  label(g,padLogo,.82,.35,[0,.126,0],[-Math.PI/2,0,0]);
  return g;
}
function makeGround() {
  const g=new THREE.Group(), grass=standard(C.ground,{roughness:1,metalness:0}), road=standard(0x555e55,{roughness:1}), building=standard(0xa4af9d,{roughness:.9}), roof=standard(0x46685a);
  mesh(g,new THREE.CylinderGeometry(5.8,6.0,.18,72),grass,[0,-.09,-.65],[0,0,0],[1,1,.70]);
  box(g,[2.35,.035,5.8],road,[0,.016,1.3]);
  const layout=[[-3.5,.7,-2.1],[3.2,.9,-2.4],[-2.4,.56,-3.0],[2.2,.63,-3.7]];
  for(const [x,h,z] of layout){
    box(g,[1.1,h,.86],building,[x,h/2,z]); box(g,[1.2,.08,.96],roof,[x,h+.04,z]);
    for(const xOffset of [-.31,0,.31]) box(g,[.15,.20,.035],roof,[x+xOffset,h*.60,z+.445]);
  }
  return g;
}
/** Build the actual geometry independently of GPU creation so its scene
 * structure can also be validated by CPU-only regression tests. */
export function buildAirdropSceneObjects(scene) {
  const aircraft=makeAircraft(),cargo=makeCargo(),chute=makeParachute(),platform=makePlatform(),ground=makeGround();
  aircraft.group.name="cargo-aircraft"; cargo.name="univery-parcel"; chute.group.name="parachute"; platform.name="landing-platform"; ground.name="campus-ground";
  scene.add(ground,platform,aircraft.group,cargo,chute.group);
  const contactShadow=mesh(scene,new THREE.CircleGeometry(.53,32),
    new THREE.MeshBasicMaterial({color:0x14231f,transparent:true,opacity:.24,depthWrite:false}),[0,0,0],[-Math.PI/2,0,0]);
  contactShadow.name="parcel-contact-shadow"; contactShadow.visible=false;
  return {aircraft,cargo,chute,platform,ground,contactShadow};
}
export function applyAirdropScenePose({aircraft,cargo,chute,platform,ground,contactShadow}, state) {
      const {plane,cargo:parcel,platform:pad}=state;
      aircraft.group.position.set(plane.x,plane.y,plane.z); aircraft.group.rotation.set(plane.rx,plane.ry,plane.rz); aircraft.group.scale.setScalar(plane.scale); aircraft.group.visible=plane.visible;
      aircraft.ramp.rotation.z=plane.ramp*.72;
      cargo.position.set(parcel.x,parcel.y,parcel.z); cargo.rotation.set(parcel.rx,parcel.ry,parcel.rz); cargo.scale.setScalar(parcel.scale);
      chute.group.visible=state.canopy>.005;
      chute.group.position.copy(cargo.position); chute.group.scale.setScalar(parcel.scale);
      chute.canopy.scale.set(Math.max(.05,state.canopy),Math.max(.05,state.canopy),Math.max(.05,state.canopy));
      for(const {rope,a} of chute.ropes){
        const positions=rope.geometry.attributes.position;
        positions.setXYZ(0, Math.cos(a)*.29,.34,Math.sin(a)*.29);
        positions.setXYZ(1, Math.cos(a)*chute.radius*state.canopy,1.43*state.canopy,Math.sin(a)*chute.radius*state.canopy);
        positions.needsUpdate=true; rope.geometry.computeBoundingSphere();
      }
      platform.position.set(pad.x,pad.y,pad.z); platform.scale.set(pad.scale,1,pad.scale); platform.visible=pad.reveal>.002;
      ground.position.set(pad.x,pad.y-.12,pad.z); ground.scale.setScalar(pad.scale); ground.visible=pad.reveal>.002;
      contactShadow.position.set(pad.x,pad.y+.128,pad.z); contactShadow.scale.setScalar(pad.scale*(state.landed?1:.75));
      contactShadow.material.opacity=state.landed?.32:.16*pad.reveal; contactShadow.visible=pad.reveal>.1;
}

function disposeScene(scene, renderer) {
  const geometries=new Set(),materials=new Set(),textures=new Set();
  scene.traverse(obj=>{
    if(obj.geometry) geometries.add(obj.geometry);
    for(const m of (Array.isArray(obj.material)?obj.material:[obj.material])) if(m){
      materials.add(m); for(const value of Object.values(m)) if(value?.isTexture) textures.add(value);
    }
  });
  textures.forEach(x=>x.dispose()); geometries.forEach(x=>x.dispose()); materials.forEach(x=>x.dispose());
  renderer.dispose();
}

/**
 * Render only on a valid WebGL context. A draw with no rendered calls is not
 * evidence of a frame. This same gate is exercised without a GPU in tests.
 */
export function drawAirdropFrame(renderer, scene, camera) {
  const context=renderer.getContext();
  if(context.isContextLost()) return false;
  renderer.render(scene,camera);
  return !context.isContextLost() && renderer.info.render.calls>0;
}

/** One renderer, one world, no external model dependency. Called only after
 * WebGL2 preflight. The caller's scroll rAF supplies every render pose. */
export function createAirdropThreeScene(host,{ onReady=()=>{}, onFailure=()=>{} }={}) {
  const canvas=document.createElement("canvas");
  canvas.className="univery-airdrop-three-canvas"; canvas.setAttribute("aria-hidden","true");
  let renderer, scene, disposed=false, ready=false, sizeKey="";
  const contextLost=(event)=>{ event.preventDefault(); fail(); };
  const cleanup=()=>{
    if(disposed) return;
    disposed=true; canvas.removeEventListener("webglcontextlost",contextLost); canvas.remove();
    if(renderer && scene) disposeScene(scene,renderer);
    else renderer?.dispose();
    try{renderer?.forceContextLoss();}catch{/* already lost */}
  };
  const fail=()=>{ cleanup(); onFailure(); };
  let camera,aircraft,cargo,chute,platform,ground,contactShadow;
  try {
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power"});
    renderer.setClearColor(0x000000,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.15;
    scene=new THREE.Scene();
    camera=new THREE.OrthographicCamera(-5,5,5,-5,.1,80);
    camera.position.set(0,3.2,19); camera.lookAt(0,0,0);
    scene.add(new THREE.HemisphereLight(0xe7f6ff,0x536650,2.7));
    const key=new THREE.DirectionalLight(0xfff2db,3.1); key.position.set(4,9,10); scene.add(key);
    const rim=new THREE.DirectionalLight(0xa4d6ff,1.5); rim.position.set(-6,5,-8); scene.add(rim);
    const objects=buildAirdropSceneObjects(scene);
    ({aircraft,cargo,chute,platform,ground,contactShadow}=objects);
    canvas.addEventListener("webglcontextlost",contextLost);
    host.append(canvas);
  } catch(error) { cleanup(); throw error; }

  const render=(progress,width,height,{reduced=false}={})=>{
    if(disposed) return false;
    try {
      const context=renderer.getContext();
      if(context.isContextLost()) {fail();return false;}
      const state=getAirdrop3DFrame(progress,width,height,reduced), {layout}=state;
      const dpr=Math.min(window.devicePixelRatio||1,layout.mobile?1.5:2);
      const nextSize=[width,height,dpr].join(":");
      if(sizeKey!==nextSize){
        sizeKey=nextSize; renderer.setPixelRatio(dpr); renderer.setSize(Math.max(1,width),Math.max(1,height),false);
        camera.left=-layout.halfWidth; camera.right=layout.halfWidth; camera.updateProjectionMatrix();
      }
      applyAirdropScenePose({aircraft,cargo,chute,platform,ground,contactShadow},state);
      camera.position.y=state.cameraY; camera.lookAt(0,0,0);
      if(!drawAirdropFrame(renderer,scene,camera)){fail();return false;}
      if(!ready){ready=true;onReady();}
      return true;
    } catch {fail();return false;}
  };
  return {render,dispose:cleanup};
}
