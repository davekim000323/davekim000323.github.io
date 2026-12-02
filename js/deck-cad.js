// Floating CAD in the front-page frames. One WebGL context renders every frame in turn
// and copies the picture into each frame's own 2D canvas, so frames keep their DOM stacking.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const holders=[...document.querySelectorAll('.pf-media[data-cad]')];
if(holders.length){
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let R;
try{R=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})}catch(e){R=null}
if(R){
R.outputColorSpace=THREE.SRGBColorSpace;R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;R.setClearColor(0x000000,0);
const env=new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;
const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);

// site palette, same as the hand
const M={
  ivory:()=>new THREE.MeshStandardMaterial({color:0xDCD6C8,roughness:.6,metalness:0}),
  steel:()=>new THREE.MeshPhysicalMaterial({color:0x2774AE,roughness:.3,metalness:.05,clearcoat:.6}),
  blue:()=>new THREE.MeshPhysicalMaterial({color:0x2774AE,roughness:.3,metalness:.05,clearcoat:.6}),
  gold:()=>new THREE.MeshStandardMaterial({color:0xFFD100,roughness:.45,metalness:0,emissive:0xFFD100,emissiveIntensity:.32}),
  glow:()=>new THREE.MeshStandardMaterial({color:0xFFD100,roughness:.5,emissive:0xFFB800,emissiveIntensity:.35})
};
function scene0(){
  const s=new THREE.Scene();s.environment=env;
  const k=new THREE.DirectionalLight(0xfff0d8,2.1);k.position.set(2.5,5,3.5);s.add(k);
  const r=new THREE.DirectionalLight(0x9cc4ff,1.3);r.position.set(-4,2.5,-3);s.add(r);
  s.add(new THREE.HemisphereLight(0xffffff,0x1a1a1a,.5));return s;
}
function recolor(root,map){root.traverse(o=>{if(o.isMesh){const n=(o.material&&o.material.name)||'';o.material=(M[map?map(n,o):n]||M.ivory)();o.castShadow=false}})}
function fit(view,box,pad){
  const c=box.getCenter(new THREE.Vector3()),sz=box.getSize(new THREE.Vector3());
  const k=pad||1.12,t=Math.tan(THREE.MathUtils.degToRad(view.cam.fov/2));
  view.hy=.5*Math.max(sz.y,.6*Math.max(sz.x,sz.z))*k;
  view.hx=.5*(view.key==='handtrack'?sz.x:Math.max(sz.x,sz.z)*.95)*k;
  view.center=c;view.tanv=t;view.dist=view.hy/t;
}
function bone(a,b,r,mat){ // capsule between two points, updated every frame
  const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,1,4,10),mat);m.userData={a,b};return m;
}
const up=new THREE.Vector3(0,1,0),tv=new THREE.Vector3();
function placeBone(m,P){
  const a=P[m.userData.a],b=P[m.userData.b];tv.subVectors(b,a);const L=tv.length();
  m.position.addVectors(a,b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(up,tv.normalize());
  const r=m.geometry.parameters.radius;m.scale.set(1,Math.max(.01,L/(1+2*r)),1);
}

// ---- builders: each returns {group, tick(t), box} ----
const B={};
B.glbAnim=(url,map)=>new Promise((ok,no)=>loader.load(url,g=>{
  recolor(g.scene,map||(()=>'ivory'));const mix=new THREE.AnimationMixer(g.scene),clip=g.animations[0];
  if(clip)mix.clipAction(clip).play();
  const box=new THREE.Box3();
  if(clip){for(let i=0;i<8;i++){mix.setTime(clip.duration*i/8);g.scene.updateMatrixWorld(true);box.union(new THREE.Box3().setFromObject(g.scene))}mix.setTime(0)}
  else box.setFromObject(g.scene);
  ok({group:g.scene,box,tick:(t)=>{if(clip)mix.setTime(t%clip.duration)}});
},undefined,no));

const anc=(o,re)=>{for(let q=o;q;q=q.parent)if(re.test(q.name||''))return true;return false};
B.g1=()=>B.glbAnim('models/cad/g1-dance.glb',n=>n==='blue'?'blue':'ivory');
B.panda=()=>B.glbAnim('models/cad/panda.glb',(n,o)=>anc(o,/^(left_finger|right_finger)/)?'gold':'ivory');
B.bibliobot=()=>B.glbAnim('models/cad/bibliobot.glb',(n,o)=>anc(o,/^(EndEffector|Manipulator)/)?'gold':anc(o,/^(Front|Left|Right)Wheel$/)?'gold':'ivory').then(o=>{
  // the tower shell is drawn see-through so the shelf sliders and the gripper inside stay visible
  o.group.traverse(n=>{if(n.isMesh&&(n.name==='world'||n.parent&&n.parent.name==='world')){n.material=new THREE.MeshStandardMaterial({color:0xDCD6C8,roughness:.6,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});n.renderOrder=2}});
  return o;});
B.so101=()=>B.glbAnim('models/cad/so101.glb',n=>n==='gold'?'gold':'ivory');

// D-TA finger flexing. Four links along z, flexing toward -y about x; each pivot sits
// in the overlap of two neighbouring links.
B.dta=()=>new Promise((ok,no)=>loader.load('models/cad/dta-finger.glb',f=>{
  const ms=[];f.scene.traverse(o=>{if(o.isMesh)ms.push(o)});
  ms.forEach(o=>{if(!o.geometry.attributes.normal){o.geometry=o.geometry.toNonIndexed();o.geometry.computeVertexNormals()}});
  f.scene.updateMatrixWorld(true);
  const bx=ms.map(o=>new THREE.Box3().setFromObject(o)),ord=ms.map((o,i)=>i).sort((i,j)=>bx[i].min.z-bx[j].min.z);
  const all=new THREE.Box3();bx.forEach(b=>all.union(b));const cx=(all.min.x+all.max.x)/2,wx=all.max.x-all.min.x;
  const g=new THREE.Group(),links=[],pivW=[],pal=[],dor=[];let par=g,prev=new THREE.Vector3();
  const pin=M.blue(),pinG=new THREE.CylinderGeometry(.2,.2,wx+.08,24);pinG.rotateZ(Math.PI/2);
  ord.forEach((i,k)=>{
    const o=ms[i];o.material=M.ivory();
    const j=new THREE.Group();let piv=new THREE.Vector3();
    if(k){const A=bx[ord[k-1]],Bx=bx[i],lo=Math.max(A.min.y,Bx.min.y),hi=Math.min(A.max.y,Bx.max.y);
      piv.set(cx,(lo+hi)/2,(Bx.min.z+A.max.z)/2);pal.push(lo);dor.push(hi);
      const p=new THREE.Mesh(pinG,pin);j.add(p);}
    j.position.copy(piv).sub(prev);par.add(j);
    o.removeFromParent();o.position.sub(piv);o.updateMatrix();j.add(o);
    links.push(j);pivW.push(piv.clone());par=j;prev=piv;
  });
  // tendon via points, each fixed to one link: flexor on the palmar side, extensor on the dorsal side
  const via=(side)=>{const v=[];const y=side<0?pal:dor,off=side<0?-.06:.06;
    v.push([0,new THREE.Vector3(cx,y[0]+off,all.min.z+.2)]);
    for(let k=1;k<links.length;k++){const pz=pivW[k].z,py=y[k-1]+off;v.push([k-1,new THREE.Vector3(cx,py,pz-.35)]);v.push([k,new THREE.Vector3(cx,py,pz+.35)])}
    const L=links.length-1,last=bx[ord[L]];v.push([L,new THREE.Vector3(cx,(side<0?last.min.y+.25:last.max.y-.25),last.max.z-.4)]);
    return v.map(([k,p])=>[k,p.sub(pivW[k])]);};
  const T=[via(-1)].map(v=>({v,mesh:new THREE.Mesh(new THREE.BufferGeometry(),M.gold())}));T.forEach(t=>g.add(t.mesh));
  const w=new THREE.Vector3(),inv=new THREE.Matrix4();
  const tendons=()=>{g.updateMatrixWorld(true);inv.copy(g.matrixWorld).invert();
    T.forEach(t=>{const pts=t.v.map(([k,p])=>w.copy(p).applyMatrix4(links[k].matrixWorld).applyMatrix4(inv).clone());
      t.mesh.geometry.dispose();t.mesh.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,false,'centripetal'),48,.07,6,false)})};
  g.rotation.x=-Math.PI/2;
  // hard stop at the exported pose: the finger only flexes from there, never past straight
  const Q=[0,.95,.85,.7],pose=p=>{for(let k=1;k<links.length;k++)links[k].rotation.x=Q[k]*p*1.1};
  const tick=(t)=>{pose(reduce?.4:.5-.5*Math.cos(t*Math.PI*2/2.8));tendons()};
  const box=new THREE.Box3();[0,1].forEach(p=>{pose(p);g.updateMatrixWorld(true);ms.forEach(o=>box.union(new THREE.Box3().setFromObject(o)))});
  const c=new THREE.Vector3();g.updateMatrixWorld(true);
  tick(0);ok({group:g,box,tick});
},undefined,no));

// pneumatic artificial muscle (McKibben). braid fibre length b and turns n are fixed,
// so length L = b cos(th) and diameter D = b sin(th)/(n pi): it shortens as it swells.
B.mckibben=()=>{
  const g=new THREE.Group(),n=3.2,b=1.62,th0=.32,th1=.62;
  const body=new THREE.Group();g.add(body);
  const prof=[];for(let i=0;i<=24;i++){const y=i/24,s=Math.sin(Math.PI*y);prof.push(new THREE.Vector2(.5*(.55+.45*Math.pow(s,.35)),y-.5))}
  const blad=new THREE.Mesh(new THREE.LatheGeometry(prof,40),M.gold());body.add(blad);
  const fib=M.gold(),fib2=M.gold();
  for(let h=0;h<2;h++)for(let k=0;k<8;k++){
    const pts=[];for(let i=0;i<=120;i++){const y=i/120,s=Math.sin(Math.PI*y),a=(h?1:-1)*2*Math.PI*n*y+k*Math.PI/4,r=.51*(.55+.45*Math.pow(s,.35));pts.push(new THREE.Vector3(r*Math.cos(a),y-.5,r*Math.sin(a)))}
    body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),160,.012,5,false),h?fib:fib2));
  }
  const st=M.ivory(),cw=M.ivory();
  const cap=()=>{const c=new THREE.Group();const a=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.16,28),cw);const n2=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.12,6),st);n2.position.y=.13;const t=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,.16,14),st);t.position.y=.25;c.add(a,n2,t);return c};
  const c0=cap(),c1=cap();c1.rotation.x=Math.PI;g.add(c0,c1);
  const hose=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(0,.12,0),new THREE.Vector3(.1,.24,0),new THREE.Vector3(.26,.28,0)]),30,.035,8,false),M.ivory());
  c0.add(hose);hose.position.y=.32;
  g.rotation.z=Math.PI/2.6;
  const tick=(t)=>{
    const p=reduce?.5:.5-.5*Math.cos(t*Math.PI*2/3.2),th=th0+(th1-th0)*p;
    const L=b*Math.cos(th),D=b*Math.sin(th)/(n*Math.PI)*2.4;
    body.scale.set(D,L,D);c0.position.y=L/2+.06;c1.position.y=-L/2-.06;
  };
  tick(0);g.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(g);
  return Promise.resolve({group:g,box,tick});
};

// human skeleton jumping. Bones from the OpenSim full-body model (Rajagopal 2016), each segment driven by the G1 jump clip.
// Blue spheres are motion-capture markers on bony landmarks, in the model's default frame (x forward, y up, z right).
const MK={pelvis:[[.01,.02,.12],[-.14,.03,.04]],femur:[[-.02,-.25,.12],[-.064,-.486,.125]],tibia:[[-.03,-.70,.11],[-.066,-.883,.12]],
  foot:[[-.13,-.905,.084],[.12,-.90,.085]],humerus:[[-.11,.32,.2],[-.09,.167,.205]],forearm:[[-.08,-.082,.23],[-.12,-.082,.17]],
  torso:[[-.1,.49,.17],[-.03,.70,.06],[-.17,.69,.06]],torsoMid:[[-.17,.52,0],[.0,.47,0],[.02,.35,0]]};
B.skeleton=()=>B.glbAnim('models/cad/skeleton.glb').then(o=>{
  const mat=M.blue(),geo=new THREE.SphereGeometry(.016,12,8);
  o.group.traverse(n=>{
    const m=/^(\w+?)(?:_([rl]))?$/.exec(n.name||'');if(!m||!n.isObject3D||n.isMesh&&n.parent&&n.parent.name===n.name)return;
    const seg=m[1],side=m[2],list=(MK[seg]||[]).slice();if(!list.length)return;
    const add=(p,z)=>{const s=new THREE.Mesh(geo,mat);s.position.set(p[0],p[1],p[2]*z);n.add(s)};
    if(seg==='pelvis'||seg==='torso'){list.forEach(p=>{add(p,1);add(p,-1)});if(seg==='torso')MK.torsoMid.forEach(p=>add(p,1))}
    else list.forEach(p=>add(p,side==='l'?-1:1));
  });
  return o;
});

// 21-landmark hand tracker, the layout MediaPipe uses, cycling through gestures
B.handtrack=()=>{
  const g=new THREE.Group(),dot=M.blue(),tip=M.glow(),line=new THREE.LineBasicMaterial({color:0xDCD6C8,transparent:true,opacity:.9});
  const base=[[0,0],[-.55,.25],[-.85,.6],[-1.05,.92],[-1.2,1.2],[-.42,1.05],[-.48,1.55],[-.52,1.85],[-.55,2.12],[-.08,1.12],[-.08,1.68],[-.08,2.02],[-.08,2.32],[.26,1.05],[.3,1.55],[.33,1.86],[.35,2.12],[.55,.9],[.66,1.3],[.73,1.55],[.78,1.78]];
  const fingers=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
  const E=[[0,1],[0,5],[5,9],[9,13],[13,17],[0,17]];fingers.forEach(f=>{E.push([f[0],f[1]],[f[1],f[2]],[f[2],f[3]])});
  const D=base.map((p,i)=>{const s=new THREE.Mesh(new THREE.SphereGeometry(i%4===0&&i?.075:.06,14,10),i%4===0&&i?tip:dot);g.add(s);return s});
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(E.length*6),3));g.add(new THREE.LineSegments(lg,line));
  const frame=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(3.1,3.3)),new THREE.LineBasicMaterial({color:0x2774AE,transparent:true,opacity:.7}));frame.position.set(-.2,1.05,-.3);const hand=new THREE.Group();while(g.children.length)hand.add(g.children[0]);g.add(hand,frame);hand.scale.setScalar(.62);
  // curl per finger for each gesture: open, fist, peace, point, ok
  const G=[[0,0,0,0,0],[1,1,1,1,1],[.9,0,0,1,1],[.9,0,1,1,1],[.75,.8,0,0,0]];
  const P=base.map(()=>new THREE.Vector3()),c=[0,0,0,0,0];
  const tick=(t)=>{
    const T=2.2,i=Math.floor(t/T)%G.length,j=(i+1)%G.length,u=THREE.MathUtils.smoothstep((t%T)/T,.55,1);
    for(let f=0;f<5;f++)c[f]=G[i][f]+(G[j][f]-G[i][f])*u;
    P[0].set(0,0,0);
    fingers.forEach((fi,f)=>{
      const r=new THREE.Vector3(base[fi[0]][0],base[fi[0]][1],0);P[fi[0]].copy(r);
      let dir=new THREE.Vector3(base[fi[1]][0]-base[fi[0]][0],base[fi[1]][1]-base[fi[0]][1],0).normalize(),ang=0;
      const ax=f===0?new THREE.Vector3(.6,.8,.4).normalize():new THREE.Vector3(1,0,0);
      for(let k=1;k<4;k++){
        const a=base[fi[k]],b=base[fi[k-1]],len=Math.hypot(a[0]-b[0],a[1]-b[1]);
        ang=c[f]*(f===0?.6:1.1);dir.applyAxisAngle(ax,ang*(k===1?.7:.9));
        P[fi[k]].copy(P[fi[k-1]]).addScaledVector(dir,len);
      }
    });
    P.forEach((p,k)=>{D[k].position.copy(p)});
    if(!reduce){hand.position.set(-.2+.55*Math.sin(t*.7),.42+.38*Math.sin(t*1.1+1),0);hand.rotation.set(.35*Math.sin(t*.5),.6*Math.sin(t*.8),.3*Math.sin(t*.6+2))}else hand.position.set(-.2,.42,0);
    const a=lg.attributes.position.array;E.forEach((e,k)=>{a.set([P[e[0]].x,P[e[0]].y,P[e[0]].z,P[e[1]].x,P[e[1]].y,P[e[1]].z],k*6)});lg.attributes.position.needsUpdate=true;
  };
  tick(0);const box=new THREE.Box3(new THREE.Vector3(-1.8,-.6,-.4),new THREE.Vector3(1.4,2.7,.4));
  return Promise.resolve({group:g,box,tick});
};


// Dr. CHA. A box platform with a ramp at each end and four roller cradles, two rollers with a
// brush between them, one under each wheel. The wheelchair rolls on, the rollers turn its wheels
// against the brushes while the solution sprays, then it rolls off the far ramp.
B.drcha=()=>{
  const g=new THREE.Group(),iv=M.ivory(),gd=M.gold(),V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const PW=1.1,PL=1.35,PH=.22,RL=.38;
  const box=new THREE.Mesh(new THREE.BoxGeometry(PW,PH,PL),iv);box.position.y=PH/2;g.add(box);
  const ramp=(dir)=>{const G=new THREE.BufferGeometry(),z0=dir*PL/2,z1=dir*(PL/2+RL),w=PW*.9/2;
    G.setAttribute('position',new THREE.Float32BufferAttribute([-w,0,z0, w,0,z0, w,PH,z0, -w,PH,z0, -w,0,z1, w,0,z1],3));
    G.setIndex(dir>0?[0,1,2,0,2,3,3,2,5,3,5,4,0,4,5,0,5,1,0,3,4,1,5,2]:[0,2,1,0,3,2,3,5,2,3,4,5,0,5,4,0,1,5,0,4,3,1,2,5]);G.computeVertexNormals();g.add(new THREE.Mesh(G,iv))};
  ramp(1);ramp(-1);
  const spin=[],brushes=[];
  const cradle=(x,z)=>{for(const dz of [-.09,.09]){const r=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.26,20),iv);r.rotation.z=Math.PI/2;r.position.set(x,PH+.01,z+dz);g.add(r);spin.push(r)}
    const b=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.22,14),gd);b.rotation.z=Math.PI/2;b.position.set(x,PH+.08,z);g.add(b);brushes.push(b);
    const n=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.12,8),iv);n.position.set(x+.17*Math.sign(x),PH+.06,z);n.rotation.z=.5*Math.sign(x);g.add(n)};
  const RZ=.32;for(const x of [-.36,.36])for(const z of [-RZ,RZ])cradle(x,z);
  // wheelchair: big rear wheels and small casters sit in the four cradles
  const wc=new THREE.Group();g.add(wc);
  const tube=(a,b,r=.018)=>{const d=new THREE.Vector3().subVectors(b,a),m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),8),iv);m.position.addVectors(a,b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());wc.add(m)};
  const R1=.3,R2=.08;
  for(const sx of [-1,1]){const x=sx*.3;
    tube(V(x,.38,-RZ),V(x,.38,RZ-.05));tube(V(x,.38,-RZ),V(x,.9,-RZ-.08));tube(V(x,.38,RZ-.05),V(x,R2,RZ));tube(V(x,.38,RZ-.05),V(x,.12,RZ+.2));
    tube(V(x,.58,-RZ+.02),V(x,.58,RZ-.1));tube(V(x,.9,-RZ-.08),V(x,.92,-RZ-.2))}
  const seat=new THREE.Mesh(new THREE.BoxGeometry(.6,.03,.48),iv);seat.position.set(0,.4,0);wc.add(seat);
  const back=new THREE.Mesh(new THREE.BoxGeometry(.6,.42,.02),iv);back.position.set(0,.66,-RZ-.04);back.rotation.x=-.12;wc.add(back);
  const fp=new THREE.Mesh(new THREE.BoxGeometry(.5,.02,.12),iv);fp.position.set(0,.12,RZ+.22);wc.add(fp);
  const wheels=[];
  const wheel=(x,z,R,big)=>{const w=new THREE.Group();w.position.set(x,R,z);wc.add(w);wheels.push([w,R]);
    w.add(new THREE.Mesh(new THREE.TorusGeometry(R,big?.022:.02,10,big?44:20),iv).rotateY(Math.PI/2));
    if(big){w.add(new THREE.Mesh(new THREE.TorusGeometry(R*.88,.008,6,40),iv).rotateY(Math.PI/2));for(let k=0;k<12;k++){const sp=new THREE.Mesh(new THREE.CylinderGeometry(.004,.004,2*R,4),iv);sp.rotation.x=k*Math.PI/12;w.add(sp)}}};
  for(const sx of [-1,1]){wheel(sx*.36,-RZ,R1,true);wheel(sx*.36,RZ,R2,false)}
  const tick=(t)=>{
    const T=14,u=(t%T)/T,Lz=PL/2+RL+.5;let z,s=0;
    if(u<.3)z=-Lz+(Lz)*THREE.MathUtils.smootherstep(u,0,.3);else if(u<.7){z=0;s=(u-.3)*T}else z=Lz*THREE.MathUtils.smootherstep(u,.7,1);
    // height follows the deck and both ramps under the wheelchair's centre
    const az=Math.abs(z),y=az<=PL/2?PH:az<PL/2+RL?PH*(1-(az-PL/2)/RL):0;
    wc.position.set(0,y,z);wc.rotation.x=az>PL/2&&az<PL/2+RL?Math.sign(z)*Math.atan(PH/RL):0;
    wheels.forEach(([w,R])=>w.rotation.x=(z+s*.6)/R);spin.forEach(r=>r.rotation.x=-s*8);brushes.forEach(b=>b.rotation.x=s*14);
  };
  tick(0);const bx=new THREE.Box3(V(-.65,0,-1.25),V(.65,1.15,1.25));
  return Promise.resolve({group:g,box:bx,tick});
};

// DEXTRA. Lower body of a 12-DOF Dynamixel humanoid, six servos per leg
// (hip yaw, roll, pitch, knee, ankle pitch, roll), stepping in place.
B.dextra=()=>{
  const g=new THREE.Group(),outer=new THREE.Group(),iv=M.ivory(),bl=M.ivory();outer.add(g);
  const servo=(rx)=>{const s=new THREE.Group();const b=new THREE.Mesh(new THREE.BoxGeometry(.28,.46,.34),bl);s.add(b);const h=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.04,20),iv);h.rotation.z=Math.PI/2;h.position.x=.16;s.add(h);if(rx)s.rotation.z=rx;return s};
  const plate=(w,h,d)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),iv);
  const pel=plate(1.2,.08,.7);pel.position.y=2.3;g.add(pel);
  const body=new THREE.Group();body.position.y=2.34;g.add(body);
  const shell=plate(1.3,1.15,1.0);shell.position.y=.6;body.add(shell);
  const lid=plate(1.36,.05,1.06);lid.position.y=1.19;body.add(lid);
  for(const y of [.3,.65,.95]){const r=plate(1.32,.03,1.02);r.position.y=y;body.add(r)}
  const brd=plate(.4,.04,.3);brd.position.set(.2,1.24,0);body.add(brd);
  const legs=[];
  for(const sx of [-1,1]){
    const J={};const yaw=new THREE.Group();yaw.position.set(sx*.34,2.26,0);g.add(yaw);
    const s1=servo();s1.rotation.x=Math.PI/2;s1.position.y=-.2;yaw.add(s1);
    const roll=new THREE.Group();roll.position.y=-.42;yaw.add(roll);const s2=servo();s2.position.y=-.12;s2.rotation.y=Math.PI/2;roll.add(s2);
    const pitch=new THREE.Group();pitch.position.y=-.34;roll.add(pitch);const s3=servo();s3.position.y=-.1;pitch.add(s3);
    const th=plate(.3,.4,.06);th.position.set(0,-.32,.2);pitch.add(th);const th2=th.clone();th2.position.z=-.2;pitch.add(th2);
    const knee=new THREE.Group();knee.position.y=-.55;pitch.add(knee);const s4=servo();s4.position.y=-.06;knee.add(s4);
    const sh=plate(.3,.4,.06);sh.position.set(0,-.32,.2);knee.add(sh);const sh2=sh.clone();sh2.position.z=-.2;knee.add(sh2);
    const ank=new THREE.Group();ank.position.y=-.55;knee.add(ank);const s5=servo();s5.position.y=0;ank.add(s5);
    const ar=new THREE.Group();ar.position.y=-.32;ank.add(ar);const s6=servo();s6.rotation.y=Math.PI/2;s6.position.y=0;ar.add(s6);
    const foot=plate(.62,.06,.95);foot.position.set(sx*.05,-.26,.12);ar.add(foot);const bat=plate(.18,.16,.45);bat.position.set(sx*.2,-.15,.1);ar.add(bat);
    legs.push({sx,roll,pitch,knee,ank,ar});
  }
  const tick=(t)=>{
    const w=t*Math.PI*2/3.2;
    legs.forEach((l,i)=>{const ph=w+i*Math.PI,lift=Math.max(0,Math.sin(ph));
      l.pitch.rotation.x=-.35-.35*lift;l.knee.rotation.x=.7+.7*lift;l.ank.rotation.x=-.35-.35*lift;
      l.roll.rotation.z=.06*Math.sin(w);l.ar.rotation.z=-.06*Math.sin(w)});
    g.position.y=-.05*Math.abs(Math.sin(w));body.rotation.z=.05*Math.sin(w);
  };
  tick(0);outer.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(outer);box.expandByScalar(.15);
  return Promise.resolve({group:outer,box,tick});
};

// ---- views ----
const views=[];
const io=new IntersectionObserver(es=>es.forEach(e=>{const v=e.target.__cad;if(v)v.on=e.isIntersecting}),{rootMargin:'80px'});
holders.forEach((h,i)=>{
  const key=h.dataset.cad;if(!B[key])return;
  const cv=document.createElement('canvas');cv.className='pf-cad';cv.setAttribute('aria-hidden','true');h.appendChild(cv);
  const v={h,cv,ctx:cv.getContext('2d'),scene:scene0(),cam:new THREE.PerspectiveCamera(24,4/3,.01,100),key,on:false,t0:i*1.7,yaw:.6-i*.35,ready:false};
  h.__cad=v;io.observe(h);views.push(v);
  B[key]().then(o=>{
    const piv=new THREE.Group();piv.add(o.group);v.scene.add(piv);v.piv=piv;v.o=o;
    const c=o.box.getCenter(new THREE.Vector3());o.group.position.sub(c);o.box.translate(c.clone().negate());
    fit(v,o.box,{g1:1.1,skeleton:1.0,mckibben:1.02,handtrack:1.0,panda:1.22,so101:1.12,bibliobot:1.05}[key]||1.08);v.ready=true;h.classList.add('cad-on');
  }).catch(()=>{});
});

let W=0,H=0;
function frame(now){
  requestAnimationFrame(frame);
  if(document.hidden)return;
  const t=now/1000;
  for(const v of views){
    if(!v.ready||!v.on)continue;
    const r=v.h.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2),w=Math.round(r.width*dpr),hh=Math.round(r.height*dpr);
    if(!w||!hh)continue;
    if(v.cv.width!==w||v.cv.height!==hh){v.cv.width=w;v.cv.height=hh}
    if(W!==w||H!==hh){R.setSize(w,hh,false);W=w;H=hh}
    const tt=reduce?0:t+v.t0;
    v.o.tick(tt*.5);
    v.piv.rotation.y=v.key==='handtrack'?0:v.yaw+(reduce?0:tt*.1);v.piv.position.y=reduce?0:Math.sin(tt*.6)*v.dist*.01;
    // overlapped frames show only their left part: sit the model in the part you can see
    const pf=v.h.closest('.pf'),nx=pf&&pf.nextElementSibling;
    let vis=1;if(nx&&!pf.matches(':hover')){vis=Math.min(1,Math.max(.2,(nx.getBoundingClientRect().left-r.left)/r.width))}
    v.vis=v.vis==null?vis:v.vis+(vis-v.vis)*.12;
    const z=Math.min(1,Math.max(.62,v.vis*1.35));
    v.dist=Math.max(v.hy,v.hx/(w/hh))/v.tanv;
    v.cam.aspect=w/hh;v.cam.setViewOffset(w,hh,(.5-v.vis/2)*w,0,w,hh);v.cam.updateProjectionMatrix();
    v.cam.position.set(0,v.dist*.18/z,v.dist/z);v.cam.lookAt(0,0,0);
    R.render(v.scene,v.cam);
    v.ctx.clearRect(0,0,w,hh);v.ctx.drawImage(R.domElement,0,0);
  }
}
requestAnimationFrame(frame);
}}
