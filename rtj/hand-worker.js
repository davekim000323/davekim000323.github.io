// Hand tracking off the main thread, so the hand simulation keeps running while MediaPipe works.
// classic worker: the MediaPipe wasm loader uses importScripts, which module workers do not allow
self.module={exports:{}}; self.exports=self.module.exports; importScripts('mpt/vision_bundle.js');
const {FilesetResolver,HandLandmarker}=self.module.exports;
let hl=null;
async function init(){
  const fs=await FilesetResolver.forVisionTasks(new URL('mpt/wasm',self.location.href).href);
  const opt=d=>({baseOptions:{modelAssetPath:new URL('mpt/hand_landmarker.task',self.location.href).href,delegate:d},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:0.5,minHandPresenceConfidence:0.5,minTrackingConfidence:0.5});
  let dev='GPU';
  try{ if(typeof OffscreenCanvas==='undefined') throw 0; hl=await HandLandmarker.createFromOptions(fs,opt('GPU')); }
  catch(e){ dev='CPU'; hl=await HandLandmarker.createFromOptions(fs,opt('CPU')); }
  postMessage({type:'ready',dev});
}
const plain=a=>a&&a[0]?a[0].map(p=>({x:p.x,y:p.y,z:p.z})):null;
onmessage=e=>{ const m=e.data;
  if(m.type==='init'){ init().catch(err=>postMessage({type:'error',msg:String(err&&err.message||err)})); return; }
  if(m.type==='frame'){ let out={type:'result',landmarks:null,world:null};
    try{ if(hl){ const r=hl.detectForVideo(m.bmp,m.ts); out.landmarks=plain(r.landmarks); out.world=plain(r.worldLandmarks); } }
    catch(err){ out={type:'error',msg:String(err&&err.message||err)}; }
    m.bmp.close&&m.bmp.close(); postMessage(out); } };
