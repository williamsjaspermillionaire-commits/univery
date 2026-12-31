import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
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

// Stations along the longitudinal axis carry radius and keel rise. Omit the
// near cargo wall and underside of the upswept tail for a continuous exit.
function fuselageGeometry() {
  const stations = [
    [-4,.025,.56],[-3.62,.18,.49],[-2.75,.32,.34],[-2.42,.54,.06],
    [-1.23,.59,0],[2.44,.59,0],[2.87,.57,0],[3.12,.50,-.03],
    [3.37,.37,-.10],[3.67,.27,-.14],[3.86,.16,-.16],[3.94,.01,-.17]
  ];
  const verts=[], idx=[], sides=64;
  for (const [x,r,rise] of stations) for(let j=0;j<=sides;j++){
    const a=j/sides*Math.PI*2;
    verts.push(x,rise+Math.sin(a)*r,Math.cos(a)*r);
  }
  for(let i=0;i<stations.length-1;i++) for(let j=0;j<sides;j++){
    if(i===3 && (j<9 || j>=39)) continue;
    if(i<3 && j>=32) continue;
    const a=i*(sides+1)+j,b=a+sides+1;
    idx.push(a,b,a+1,b,b+1,a+1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
// Tapered wing uses a real extruded aerodynamic planform, not flat CSS.
function wing(g, mat, points, thickness, pos=[0,0,0], rot=[0,0,0]) {
  const shape=new THREE.Shape(); points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y)); shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,bevelThickness:.035,bevelSize:.035,bevelSegments:2,steps:1,curveSegments:8});
  geo.translate(0,0,-thickness/2);
  return mesh(g,geo,mat,pos,rot);
}
function turbofan(parent, sign, paint, metal, graphite) {
  const engine = new THREE.Group();
  parent.add(engine);
  engine.position.set(.72,-.24,sign*1.52);
  // Rounded intake lip, fan disk, spinner, tapered exhaust and wing pylon.
  const profile = [[.26,-.59],[.36,-.32],[.39,.28],[.38,.43],[.35,.49],[.315,.47],[.31,.29]];
  mesh(engine,new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),48),
    paint,[0,0,0],[0,0,-Math.PI/2]);
  mesh(engine,new THREE.TorusGeometry(.337,.025,10,48),metal,[.478,0,0],[0,Math.PI/2,0]);
  cylinderX(engine,.315,.315,.06,graphite,[.30,0,0]);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    box(engine,[.018,.22,.025],metal,[.336,.193*Math.cos(a),.193*Math.sin(a)],[a,.3,0]);
  }
  sphere(engine,.086,metal,[.35,0,0],[1.38,1,1]);
  cylinderX(engine,.19,.30,.38,graphite,[-.58,0,0]);
  box(engine,[.66,.37,.095],metal,[-.23,.48,0],[0,0,-.27]);
}

function makeAircraft() {
  const g=new THREE.Group();
  const paint=new THREE.MeshPhysicalMaterial({color:0xf6f9ff,roughness:.32,metalness:.18,clearcoat:.36,clearcoatRoughness:.27,side:THREE.DoubleSide});
  const metal=standard(0x92a6bd,{roughness:.31,metalness:.48});
  const navy=standard(0x112748,{roughness:.35}), lime=standard(C.lime);
  const glass=standard(0x092036,{roughness:.12,metalness:.55});
  mesh(g,fuselageGeometry(),paint);
  box(g,[1.25,.055,.9],metal,[-1.835,-.412,0]);
  box(g,[1.23,.87,.045],navy,[-1.835,0,-.4]);
  for(const x of [-2.42,-1.23]) box(g,[.045,.84,.055],metal,[x,0,.33]);
  box(g,[1.21,.035,.05],lime,[-1.825,-.38,.43]);
  const ramp=new THREE.Group();
  ramp.position.set(-2.42,-.405,0);
  g.add(ramp);
  box(ramp,[1.19,.05,.86],navy,[-.595,0,0]);
  for(let i=0;i<8;i++) box(ramp,[.036,.018,.8],metal,[-.09-.14*i,.03,0]);

  const brand=labelTexture("UNIVERY","#102649","transparent","1000 148px system-ui");
  for(const sign of [-1,1]) {
    const flat=[sign*Math.PI/2,0,0];
    wing(g,paint,[[.94,.23],[-.69,4.05],[-1.05,4.02],[-.54,.22]],.055,[0,.415,0],flat);
    wing(g,metal,[[-.62,.69],[-1.08,3.87],[-1.16,3.86],[-.8,.69]],.008,[0,.41,0],flat);
    wing(g,navy,[[-1.04,.41],[-.72,.41],[-1,.87],[-1.12,.86]],.025,[0,0,sign*4]);
    box(g,[.16,.065,.09],lime,[-1.055,.84,sign*4]);
    wing(g,paint,[[-3.13,0],[-3.85,1.55],[-4.17,1.53],[-3.94,0]],.042,[0,1.8,0],flat);
    turbofan(g,sign,navy,metal,glass);
    for(const x of [-.97,-.72,-.47,-.22,.03,.28,.53,.78]) {
      sphere(g,.043,glass,[x,.085,sign*.583],[.76,1.12,.26]);
    }
    box(g,[3.94,.038,.028],lime,[.76,-.185,sign*.557]);
    label(g,brand,1.66,.46,[1.85,.052,sign*.597],[0,sign<0?Math.PI:0,0]);
    // Wrap the cockpit glazing around the crown.
    for(const [x,y,z,yaw] of [[2.97,.18,.49,.32],[3.16,.14,.418,.48],[3.32,.11,.294,.9],[3.41,.1,.109,1.32]]){
      box(g,[.202,.149,.032],glass,[x,y,sign*z],[-sign*.44,sign*yaw,-.14]);
    }
  }
  wing(g,navy,[[-3.92,.53],[-3.94,1.82],[-3.49,1.82],[-2.67,.48]],.084);
  wing(g,lime,[[-3.94,.79],[-3.94,1],[-3.23,1.43],[-3.13,1.29]],.095);
  label(g,labelTexture("U","white","transparent","900 198px system-ui"),.82,.41,[-3.683,1.47,.083]);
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
  mesh(g,new THREE.CylinderGeometry(1.76,1.82,.18,64),dark,[0,-.03,0]);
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
  mesh(g,new THREE.BoxGeometry(65,.18,32),grass,[0,-.09,10.7]);
  box(g,[1.86,.035,20],road,[0,.016,6]);
  box(g,[50,.03,1.31],road,[0,.016,-1.87]);
  const lines=standard(0xfff1c4);
  for (const side of [-1,1]){
    box(g,[.075,.014,15],lines,[side*.79,.04,7.5]);
    box(g,[16,.015,.054],lines,[side*9,.04,-1.88]);
  }
  for(let i=0;i<6;i++) box(g,[.12,.012,.57],lines,[-.65+i*.26,.04,2.4]);
  const layout=[[-4.7,1.24,-3.54],[4.4,1.55,-3.5],[-2.8,1.05,-3.45],[2.7,1.25,-3.7],[0,1.6,-4.5]];
  for(const [x,h,z] of layout){
    box(g,[1.1,h,.86],building,[x,h/2,z]); box(g,[1.2,.08,.96],roof,[x,h+.04,z]);
    for(const row of [.35,.69]) box(g,[.97,.16,.035],roof,[x,h*row,z+.445]);
    for(const column of [-.45,-.15,.15,.45]) box(g,[.045,h,.08],building,[x+column,h/2,z+.46]);
    if (!x) label(g,labelTexture("UNIVERY","#c8ff45","#142332","900 128px system-ui"),1.04,.29,[0,h-.13,z+.51]);
  }
  for(const side of [-1,1]) {
    for(let i=0;i<4;i++){
      const x=side*(1.94+i*.75), z=-.56+.45*(i%2);
      box(g,[.08,.52,.08],road,[x,.26,z]);
      sphere(g,.26,roof,[x,.61,z],[1,1.6,1]);
    }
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
      aircraft.ramp.rotation.z=-1.52 + 1.66 * plane.ramp;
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

/** Optional lighting quality is deterministic and independent of scroll direction.
 * Unknown device limits use the lighter path until capability is established. */
export function getAirdropRenderQuality(width,height,{dpr=1,cores=2,memory=2,reduced=false,software=false}={}) {
  const detailed = width >= 900 && height >= 500 && cores >= 4 && memory >= 4 && !reduced && !software;
  return {
    reflections:detailed, shadows:detailed,
    pixelRatio:Math.min(Math.max(1,dpr), width < 900 ? 1.5 : 2,
      Math.sqrt(2400000/Math.max(1,width*height))),
  };
}

export function lightAirdropScene(scene) {
  // Exponential haze is a lightweight depth cue. It does not simulate
  // volumetric scattering or introduce a full-screen postprocessing pass.
  scene.fog=new THREE.FogExp2(0x9eb0c1,.009);
  scene.add(new THREE.HemisphereLight(0xd7eaff,0x334a51,1.65));
  const sun=new THREE.DirectionalLight(0xffd4a0,3.1);
  sun.position.set(6,9,4);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.5,far:40});
  sun.shadow.normalBias=.025;sun.shadow.bias=-.00015;
  scene.add(sun);
  const rim=new THREE.DirectionalLight(0xb6dfff,2.8);
  rim.position.set(-6,5,-8);scene.add(rim);
  return sun;
}

export function disposeScene(scene, renderer, environmentTarget) {
  const geometries=new Set(),materials=new Set(),textures=new Set();
  scene.traverse(obj=>{
    if(obj.isLight) obj.shadow?.dispose();
    if(obj.geometry) geometries.add(obj.geometry);
    for(const m of (Array.isArray(obj.material)?obj.material:[obj.material])) if(m){
      materials.add(m); for(const value of Object.values(m)) if(value?.isTexture) textures.add(value);
    }
  });
  textures.forEach(x=>x.dispose()); geometries.forEach(x=>x.dispose()); materials.forEach(x=>x.dispose());
  scene.environment=null;
  environmentTarget?.dispose();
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
export function createAirdropThreeScene(host,{ onReady=()=>{}, onFailure=()=>{}, allowSoftwareEffects=false }={}) {
  const canvas=document.createElement("canvas");
  canvas.className="univery-airdrop-three-canvas"; canvas.setAttribute("aria-hidden","true");
  let softwareRenderer=true;
  let renderer, scene, environmentTarget, environmentAttempted=false, disposed=false, ready=false, sizeKey="";
  const contextLost=(event)=>{ event.preventDefault(); fail(); };
  const cleanup=()=>{
    if(disposed) return;
    disposed=true; canvas.removeEventListener("webglcontextlost",contextLost); canvas.remove();
    if(renderer && scene) disposeScene(scene,renderer,environmentTarget);
    else renderer?.dispose();
    try{renderer?.forceContextLoss();}catch{/* already lost */}
  };
  const fail=()=>{ cleanup(); onFailure(); };
  let camera,aircraft,cargo,chute,platform,ground,contactShadow;
  try {
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power"});
    const gl=renderer.getContext();
    const debug=gl.getExtension("WEBGL_debug_renderer_info");
    softwareRenderer=!debug || /swiftshader|llvmpipe|softpipe|software/i.test(
      String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)));
    renderer.setClearColor(0x000000,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.01;
    scene=new THREE.Scene();
    camera=new THREE.OrthographicCamera(-5,5,5,-5,.1,80);
    camera.position.set(0,3.2,19); camera.lookAt(0,0,0);
    lightAirdropScene(scene);
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    const objects=buildAirdropSceneObjects(scene);
    ({aircraft,cargo,chute,platform,ground,contactShadow}=objects);
    scene.traverse(object=>{
      if(object.isMesh && object.material?.isMeshStandardMaterial) {
        object.castShadow=true;object.receiveShadow=true;
      }
    });
    canvas.addEventListener("webglcontextlost",contextLost);
    host.append(canvas);
  } catch(error) { cleanup(); throw error; }

  const render=(progress,width,height,{reduced=false}={})=>{
    if(disposed) return false;
    try {
      const context=renderer.getContext();
      if(context.isContextLost()) {fail();return false;}
      const state=getAirdrop3DFrame(progress,width,height,reduced), {layout}=state;
      const quality=getAirdropRenderQuality(width,height,{
        dpr:window.devicePixelRatio||1,cores:navigator.hardwareConcurrency||2,
        memory:navigator.deviceMemory||2,reduced,software:softwareRenderer && !allowSoftwareEffects,
      });
      renderer.shadowMap.enabled=quality.shadows;
      if(quality.reflections && !environmentAttempted){
        environmentAttempted=true;
        let studio,generator;
        try {
          studio=new RoomEnvironment();
          generator=new THREE.PMREMGenerator(renderer);
          environmentTarget=generator.fromScene(studio,.06,.1,100,{size:128});
        } catch {
          // Reflections are optional. Direct lighting keeps the scene usable.
        } finally { studio?.dispose();generator?.dispose(); }
      }
      scene.environment=quality.reflections ? environmentTarget?.texture || null : null;
      scene.environmentIntensity=.28;
      canvas.dataset.airdropLighting=scene.environment ? "detailed" : "standard";
      canvas.dataset.airdropShadows=String(quality.shadows);
      const dpr=quality.pixelRatio;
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
