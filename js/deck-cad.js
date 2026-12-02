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
  steel:()=>new THREE.MeshStandardMaterial({color:0x6b7078,roughness:.34,metalness:.8}),
  blue:()=>new THREE.MeshPhysicalMaterial({color:0x2774AE,roughness:.3,metalness:.05,clearcoat:.6}),
  gold:()=>new THREE.MeshStandardMaterial({color:0xFFD100,roughness:.42,metalness:.15}),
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
  const r=.5*Math.max(sz.x*.92,sz.y,sz.z*.92)*(pad||1.12);
  view.center=c;view.dist=r/Math.tan(THREE.MathUtils.degToRad(view.cam.fov/2));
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
  recolor(g.scene,map);const mix=new THREE.AnimationMixer(g.scene),clip=g.animations[0];
  if(clip)mix.clipAction(clip).play();
  const box=new THREE.Box3();
  if(clip){for(let i=0;i<8;i++){mix.setTime(clip.duration*i/8);g.scene.updateMatrixWorld(true);box.union(new THREE.Box3().setFromObject(g.scene))}mix.setTime(0)}
  else box.setFromObject(g.scene);
  ok({group:g.scene,box,tick:(t)=>{if(clip)mix.setTime(t%clip.duration)}});
},undefined,no));

B.g1=()=>B.glbAnim('models/cad/g1-dance.glb');
B.panda=()=>B.glbAnim('models/cad/panda.glb');
B.so101=()=>B.glbAnim('models/cad/so101.glb');

B.dta=()=>Promise.all(['models/dta-actuator.glb','models/dta-finger.glb'].map(u=>new Promise((ok,no)=>loader.load(u,ok,undefined,no)))).then(([a,f])=>{
  const g=new THREE.Group();recolor(a.scene,()=>'steel');recolor(f.scene,()=>'ivory');
  [a.scene,f.scene].forEach(s=>s.traverse(o=>{if(o.isMesh&&!o.geometry.attributes.normal){o.geometry=o.geometry.toNonIndexed();o.geometry.computeVertexNormals()}}));
  // the finger is a different body in the same assembly frame, so the two sit together as exported
  g.add(a.scene,f.scene);g.rotation.x=-Math.PI/2;g.updateMatrixWorld(true);
  return {group:g,box:new THREE.Box3().setFromObject(g),tick(){}};
});

// pneumatic artificial muscle (McKibben). braid fibre length b and turns n are fixed,
// so length L = b cos(th) and diameter D = b sin(th)/(n pi): it shortens as it swells.
B.mckibben=()=>{
  const g=new THREE.Group(),n=3.2,b=1.62,th0=.32,th1=.62;
  const body=new THREE.Group();g.add(body);
  const prof=[];for(let i=0;i<=24;i++){const y=i/24,s=Math.sin(Math.PI*y);prof.push(new THREE.Vector2(.5*(.55+.45*Math.pow(s,.35)),y-.5))}
  const blad=new THREE.Mesh(new THREE.LatheGeometry(prof,40),M.blue());body.add(blad);
  const fib=M.gold(),fib2=M.ivory();
  for(let h=0;h<2;h++)for(let k=0;k<8;k++){
    const pts=[];for(let i=0;i<=120;i++){const y=i/120,s=Math.sin(Math.PI*y),a=(h?1:-1)*2*Math.PI*n*y+k*Math.PI/4,r=.51*(.55+.45*Math.pow(s,.35));pts.push(new THREE.Vector3(r*Math.cos(a),y-.5,r*Math.sin(a)))}
    body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),160,.012,5,false),h?fib:fib2));
  }
  const st=M.steel();
  const cap=()=>{const c=new THREE.Group();const a=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.16,28),st);const n2=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.12,6),st);n2.position.y=.13;const t=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,.16,14),st);t.position.y=.25;c.add(a,n2,t);return c};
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

// human skeleton jumping, joints from the G1 jump clip retargeted at the joint level
B.skeleton=()=>fetch('models/cad/jump.json').then(r=>r.json()).then(J=>{
  const g=new THREE.Group(),iv=M.ivory(),ix={};J.names.forEach((n,i)=>ix[n]=i);
  const P=J.names.map(()=>new THREE.Vector3());
  const bones=[],jt=[];
  const L=(a,b,r)=>{const m=bone(a,b,r,iv);bones.push(m);g.add(m)};
  L('pelvis','waist',.022);L('waist','chest',.02);L('chest','neck',.016);
  for(const s of ['left','right']){
    L(s+'_sh',s+'_el',.02);L(s+'_el',s+'_wr',.017);L(s+'_wr',s+'_hd',.013);
    L(s+'_hp',s+'_kn',.026);L(s+'_kn',s+'_an',.022);L(s+'_hl',s+'_to',.016);L(s+'_an',s+'_hl',.014);
    L('neck',s+'_sh',.014);L('pelvis',s+'_hp',.022);
  }
  const skull=new THREE.Mesh(new THREE.SphereGeometry(.085,24,18),iv);skull.scale.set(.9,1.05,1);g.add(skull);
  const jaw=new THREE.Mesh(new THREE.SphereGeometry(.05,16,10,0,Math.PI*2,Math.PI/2,Math.PI/2),iv);g.add(jaw);
  const ribs=[];for(let i=0;i<5;i++){const r=new THREE.Mesh(new THREE.TorusGeometry(.085-.006*Math.abs(i-1.5),.008,6,26),iv);ribs.push(r);g.add(r)}
  const pel=new THREE.Mesh(new THREE.TorusGeometry(.075,.022,8,22),iv);g.add(pel);
  for(const n of J.names){if(/_(el|kn|sh|hp|wr|an)$/.test(n)){const s=new THREE.Mesh(new THREE.SphereGeometry(.026,14,10),M.gold());s.userData.n=ix[n];jt.push(s);g.add(s)}}
  for(const m of bones){m.userData.a=ix[m.userData.a];m.userData.b=ix[m.userData.b]}
  const F=J.frames,nF=F.length,dur=nF/J.fps,q=new THREE.Quaternion(),fw=new THREE.Vector3(),sd=new THREE.Vector3(),upv=new THREE.Vector3();
  const tick=(t)=>{
    const f=(t%dur)*J.fps,k=Math.floor(f),u=f-k,A=F[k%nF],Bf=F[(k+1)%nF];
    for(let i=0;i<P.length;i++)P[i].set(A[3*i]+(Bf[3*i]-A[3*i])*u,A[3*i+1]+(Bf[3*i+1]-A[3*i+1])*u,A[3*i+2]+(Bf[3*i+2]-A[3*i+2])*u);
    for(const m of bones)placeBone(m,P);
    for(const s of jt)s.position.copy(P[s.userData.n]);
    upv.subVectors(P[ix.neck],P[ix.waist]).normalize();sd.subVectors(P[ix.left_sh],P[ix.right_sh]).normalize();fw.crossVectors(sd,upv).normalize();
    q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(sd,upv,fw));
    skull.position.copy(P[ix.head]);skull.quaternion.copy(q);jaw.position.copy(P[ix.head]).addScaledVector(upv,-.03).addScaledVector(fw,.02);jaw.quaternion.copy(q);
    ribs.forEach((r,i)=>{r.position.copy(P[ix.chest]).lerp(P[ix.waist],i/6-.25);r.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2));r.scale.set(1,.75,1)});
    pel.position.copy(P[ix.pelvis]);pel.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2.4));
  };
  const box=new THREE.Box3();for(let i=0;i<nF;i+=6){for(let j=0;j<J.names.length;j++)box.expandByPoint(new THREE.Vector3(F[i][3*j],F[i][3*j+1],F[i][3*j+2]))}
  box.expandByScalar(.1);tick(0);return {group:g,box,tick};
});

// 21-landmark hand tracker, the layout MediaPipe uses, cycling through gestures
B.handtrack=()=>{
  const g=new THREE.Group(),dot=M.blue(),tip=M.glow(),line=new THREE.LineBasicMaterial({color:0xDCD6C8,transparent:true,opacity:.9});
  const base=[[0,0],[-.55,.25],[-.85,.6],[-1.05,.92],[-1.2,1.2],[-.42,1.05],[-.48,1.55],[-.52,1.85],[-.55,2.12],[-.08,1.12],[-.08,1.68],[-.08,2.02],[-.08,2.32],[.26,1.05],[.3,1.55],[.33,1.86],[.35,2.12],[.55,.9],[.66,1.3],[.73,1.55],[.78,1.78]];
  const fingers=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
  const E=[[0,1],[0,5],[5,9],[9,13],[13,17],[0,17]];fingers.forEach(f=>{E.push([f[0],f[1]],[f[1],f[2]],[f[2],f[3]])});
  const D=base.map((p,i)=>{const s=new THREE.Mesh(new THREE.SphereGeometry(i%4===0&&i?.075:.06,14,10),i%4===0&&i?tip:dot);g.add(s);return s});
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(E.length*6),3));g.add(new THREE.LineSegments(lg,line));
  const frame=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(3.1,3.3)),new THREE.LineBasicMaterial({color:0x2774AE,transparent:true,opacity:.7}));frame.position.set(-.2,1.05,-.3);g.add(frame);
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
    const w=0;
    P.forEach((p,k)=>{D[k].position.copy(p)});
    const a=lg.attributes.position.array;E.forEach((e,k)=>{a.set([P[e[0]].x,P[e[0]].y,P[e[0]].z,P[e[1]].x,P[e[1]].y,P[e[1]].z],k*6)});lg.attributes.position.needsUpdate=true;
    g.rotation.y=w;
  };
  tick(0);const box=new THREE.Box3(new THREE.Vector3(-1.75,-.6,-.6),new THREE.Vector3(1.35,2.7,.6));
  return Promise.resolve({group:g,box,tick});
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
    fit(v,o.box,{g1:1.1,skeleton:1.0,mckibben:.8,handtrack:1.0,panda:1.22,so101:1.15}[key]||1.08);v.ready=true;h.classList.add('cad-on');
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
    v.o.tick(tt);
    v.piv.rotation.y=v.key==='handtrack'?Math.sin(tt*.6)*.35:v.yaw+(reduce?0:tt*.35);v.piv.position.y=reduce?0:Math.sin(tt*1.1)*v.dist*.012;
    // overlapped frames show only their left part: sit the model in the part you can see
    const pf=v.h.closest('.pf'),nx=pf&&pf.nextElementSibling;
    let vis=1;if(nx&&!pf.matches(':hover')){vis=Math.min(1,Math.max(.2,(nx.getBoundingClientRect().left-r.left)/r.width))}
    v.vis=v.vis==null?vis:v.vis+(vis-v.vis)*.12;
    const z=Math.min(1,Math.max(.62,v.vis*1.35));
    v.cam.aspect=w/hh;v.cam.setViewOffset(w,hh,(.5-v.vis/2)*w,0,w,hh);v.cam.updateProjectionMatrix();
    v.cam.position.set(0,v.dist*.18/z,v.dist/z);v.cam.lookAt(0,0,0);
    R.render(v.scene,v.cam);
    v.ctx.clearRect(0,0,w,hh);v.ctx.drawImage(R.domElement,0,0);
  }
}
requestAnimationFrame(frame);
}}
