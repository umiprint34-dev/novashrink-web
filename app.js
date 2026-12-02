import {checkWebCodecs,compressWebCodecs} from './webcodecs-engine.js?v=0911';
import {probeMp4Offline,compressMp4Offline} from './offline-engine.js?v=0911';
import {auditWebmProgressive} from './webm-audit.js';
// Auditoria integrada para evitar fallos al importar un segundo modulo.
// NovaShrink 0.7 — static container frame audit (no external dependencies).
// Counts encoded samples/blocks; does not certify visual equivalence or actual rendering.
const u32=(d,p)=>((d[p]*0x1000000)+(d[p+1]<<16)+(d[p+2]<<8)+d[p+3])>>>0;
const ascii=(d,p,n)=>String.fromCharCode(...d.subarray(p,p+n));
function mp4Boxes(d,start,end){const out=[];let p=start;while(p+8<=end){let size=u32(d,p),head=8;const typ=ascii(d,p+4,4);if(size===1){if(p+16>end)break;const hi=u32(d,p+8),lo=u32(d,p+12);size=hi*4294967296+lo;head=16;}if(size===0)size=end-p;if(!Number.isSafeInteger(size)||size<head||p+size>end)break;out.push({typ,start:p,body:p+head,end:p+size});p+=size;}return out;}
const child=(d,box,type)=>mp4Boxes(d,box.body,box.end).find(x=>x.typ===type);
function mp4Info(d){const moov=mp4Boxes(d,0,d.length).find(x=>x.typ==='moov');if(!moov)return null;const tracks=[];for(const trak of mp4Boxes(d,moov.body,moov.end).filter(x=>x.typ==='trak')){const mdia=child(d,trak,'mdia');if(!mdia)continue;const hdlr=child(d,mdia,'hdlr');const handler=hdlr&&hdlr.body+12<=hdlr.end?ascii(d,hdlr.body+8,4):'';const minf=child(d,mdia,'minf'),stbl=minf&&child(d,minf,'stbl');if(!stbl)continue;const stsz=child(d,stbl,'stsz');const stz2=child(d,stbl,'stz2');let count=null;if(stsz&&stsz.body+12<=stsz.end)count=u32(d,stsz.body+8);else if(stz2&&stz2.body+12<=stz2.end)count=u32(d,stz2.body+8);const tkhd=child(d,trak,'tkhd');let trackId=null;if(tkhd){let vers=d[tkhd.body];let off=vers===1?20:12;if(tkhd.body+off+4<=tkhd.end)trackId=u32(d,tkhd.body+off);}tracks.push({handler,count,trackId});}
let count=tracks.find(x=>x.handler==='vide')?.count??null;
 // Fragmented MP4 (MediaRecorder): stsz may be zero; count trun samples in moof/traf.
 if(!count){let total=0;for(const moof of mp4Boxes(d,0,d.length).filter(x=>x.typ==='moof')){for(const traf of mp4Boxes(d,moof.body,moof.end).filter(x=>x.typ==='traf')){const tfhd=child(d,traf,'tfhd');const id=tfhd&&tfhd.body+8<=tfhd.end?u32(d,tfhd.body+4):null;const videoId=tracks.find(x=>x.handler==='vide')?.trackId;if(videoId!=null&&id!==videoId)continue;for(const trun of mp4Boxes(d,traf.body,traf.end).filter(x=>x.typ==='trun'))if(trun.body+8<=trun.end)total+=u32(d,trun.body+4);}}if(total)count=total;}
 return {format:'mp4',videoFrames:count,audioPresent:tracks.some(x=>x.handler==='soun')};}
function ebmlVint(d,p,forId=false){if(p>=d.length)return null;let b=d[p],mask=128,len=1;while(len<=8&&!(b&mask)){mask>>=1;len++;}if(len>8||p+len>d.length)return null;let n=forId?b:(b&(mask-1));for(let i=1;i<len;i++)n=n*256+d[p+i];const unknown=!forId && n===Math.pow(2,7*len)-1;return {n,len,unknown};}
function webmInfo(d){let count=0,hasVideo=false,hasAudio=false,videoTrack=1;const containerIDs=new Set([0x1a45dfa3,0x18538067,0x114d9b74,0x1549a966,0x1654ae6b,0xae,0x1f43b675,0xa0]);
 function scan(start,end,depth){if(depth>8)return;let p=start;while(p<end){const id=ebmlVint(d,p,true);if(!id)break;const s=ebmlVint(d,p+id.len);if(!s)break;const base=p+id.len+s.len;let limit=s.unknown?end:Math.min(end,base+s.n);if(limit<base)break;
 // Unknown-size Cluster ends at the next Cluster; do not swallow following clusters.
 if(s.unknown&&id.n===0x1f43b675){for(let k=base+1;k+4<=end;k++){if(d[k]===0x1f&&d[k+1]===0x43&&d[k+2]===0xb6&&d[k+3]===0x75){limit=k;break;}}}
 if(id.n===0x83&&base<limit){if(d[base]===1)hasVideo=true;if(d[base]===2)hasAudio=true;}
 if(id.n===0xa3||id.n===0xa1){const t=ebmlVint(d,base);if(t&&t.n===videoTrack&&base+t.len+3<limit){const flags=d[base+t.len+2];let frames=1;const lacing=(flags>>1)&3;if(lacing!==0&&base+t.len+3<limit)frames=1+d[base+t.len+3];count+=frames;}}
 if(containerIDs.has(id.n))scan(base,limit,depth+1);
 if(s.unknown&&id.n!==0x1f43b675)break;p=limit;
 }}scan(0,d.length,0);return count?{format:'webm',videoFrames:count,audioPresent:hasAudio||null}:null;}
async function auditContainer(blob){const bytes=new Uint8Array(await blob.arrayBuffer());const mp4=mp4Info(bytes);if(mp4?.videoFrames!=null)return mp4;return webmInfo(bytes)||{format:'unknown',videoFrames:null,audioPresent:null};}

'use strict';
// NovaShrink Lab 0.9.1.1 — controlled-timestamp WebCodecs laboratory, NOT a neural codec.
const $ = id => document.getElementById(id);
window.__novaAppBooted = true;
window.dispatchEvent(new Event('novashrink:booted'));
const source = $('sourceVideo');
let inputFile=null,inputURL=null,resultURL=null,reportURL=null,working=false,aborted=false;
let activeRecorder=null, sourceAudit=null, loadSequence=0, codecProbe=null, cancelController=null;
window.NovaShrinkVideo={blob:null,name:null};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const fmt=n=>{let u=0;while(n>=1024&&u<3){n/=1024;u++;}return `${n.toFixed(u?2:0)} ${['B','KiB','MiB','GiB'][u]}`;};
const visible=(id,show=true)=>$(id).classList.toggle('hidden',!show);
const progress=(pct,label,detail='')=>{$('progressBar').style.width=`${Math.max(0,Math.min(100,pct))}%`;$('percentage').textContent=`${Math.round(pct)}%`;$('statusText').textContent=label;$('statusHint').textContent=detail;};
const failure=message=>{$('errorBox').textContent=message;visible('errorBox',true);};
const supported=[
 {key:'vp9',name:'VP9 + Opus',mime:'video/webm;codecs=vp9,opus',extension:'webm'},
 {key:'vp8',name:'VP8 + Opus',mime:'video/webm;codecs=vp8,opus',extension:'webm'},
 {key:'webm',name:'WebM (navegador)',mime:'video/webm',extension:'webm'},
 {key:'h264',name:'H.264 + AAC',mime:'video/mp4;codecs=avc1.42E01E,mp4a.40.2',extension:'mp4'}
].filter(c=>typeof MediaRecorder!=='undefined'&&MediaRecorder.isTypeSupported(c.mime));
const principal=()=>supported.find(c=>c.key==='vp9')||supported.find(c=>c.key==='vp8')||supported[0];
const selectedCodecs=()=>{
 const main=principal();if(!main)return [];
 const extras=supported.filter(c=>c.key!=='webm'&&c.key!==main.key).slice(0,2);
 return [{...main,scale:.58,label:'Bajo bitrate'}, {...main,scale:.78,label:'Bitrate moderado'}, {...main,scale:1,label:'Calidad base'},...extras.map(c=>({...c,scale:.80,label:'Otro códec'}))].slice(0,5);
};
function updateWorkflow(){const mode=$('workflowMode').value,controlled=$('engineSelect').value==='webcodecs';const notes=controlled?{fast:'Una compresión completa y, si falla, un reintento con bitrate mayor.',smart:'Hasta tres codificaciones completas con bitrate creciente; detenerse al aprobar SSIM, audio y fotogramas.',deep:'Hasta tres codificaciones completas, con reproducción lenta para priorizar captura de fotogramas.'}:{fast:'Una codificación MediaRecorder con opción alternativa.',smart:'Pruebas cortas y hasta tres codificaciones completas.',deep:'Comparación exhaustiva de varios archivos completos.'};$('workflowNote').textContent=notes[mode];}
$('workflowMode').addEventListener('change',updateWorkflow);$('engineSelect').addEventListener('change',updateWorkflow);updateWorkflow();
$('featureStatus').textContent='WebCodecs: verificando…'; checkWebCodecs().then(x=>{codecProbe=x;$('featureStatus').textContent=x.ok?'Motor WebCodecs disponible ('+x.codec+')':x.reason; $('codecNote').textContent=x.ok?'WebCodecs con tiempos explícitos y audio Opus. Se auditan duración, cuadros y audio antes de descargar.':'WebCodecs no disponible: '+x.reason+' Elegí modo de compatibilidad para usar MediaRecorder.';}).catch(e=>{codecProbe={ok:false,reason:String(e)};$('featureStatus').textContent='WebCodecs no disponible';});
$('availableCodecs').textContent='Motor WebCodecs: VP9/VP8 + Opus (si está disponible). Compatibilidad MediaRecorder: '+(supported.length?supported.map(c=>c.name).join(', '):'no disponible')+'.';

function clearOutput(){if(resultURL)URL.revokeObjectURL(resultURL);if(reportURL)URL.revokeObjectURL(reportURL);resultURL=reportURL=null;window.NovaShrinkVideo={blob:null,name:null};window.dispatchEvent(new Event('novashrink:clear'));visible('resultBox',false);visible('zstdPanel',false);}
function eventWait(el,ev,ms=15000){return new Promise((resolve,reject)=>{
 let done=false;const timer=setTimeout(()=>finish(new Error('Se agotó el tiempo esperando '+ev)),ms);
 function finish(error){if(done)return;done=true;clearTimeout(timer);el.removeEventListener(ev,ok);el.removeEventListener('error',bad);error?reject(error):resolve();}
 function ok(){finish();}function bad(){finish(new Error('No se pudo decodificar el video'));}
 el.addEventListener(ev,ok);el.addEventListener('error',bad);
 });}
// A fresh media element avoids stale metadata after repeated uploads or tabs.
function releaseInput({resetPicker=true}={}){
 loadSequence++;
 if(inputURL){URL.revokeObjectURL(inputURL);inputURL=null;}
 inputFile=null;sourceAudit=null;
 try{source.pause();source.removeAttribute('src');source.load();}catch(_){}
 if(resetPicker)$('fileInput').value='';
 $('startButton').disabled=true;
}
function clearInput(){
 if(working){failure('Hay una compresión activa en esta pestaña. Cancelala antes de cargar otro archivo.');return;}
 releaseInput();clearOutput();visible('dropzone');visible('fileInfo',false);visible('sourceVideo',false);visible('errorBox',false);
 $('fileMeta').textContent='';
}
async function loadFile(f){
 if(!f)return;
 if(working){failure('Esta pestaña está comprimiendo. Cancelá primero la tarea o usá una pestaña libre.');return;}
 // We preserve the chosen File object and do not reset the picker from its change event.
 releaseInput({resetPicker:false});clearOutput();visible('errorBox',false);
 const token=loadSequence;
 inputFile=f;
 inputURL=URL.createObjectURL(f);
 $('fileName').textContent=f.name;
 $('fileMeta').textContent=`Archivo seleccionado: ${fmt(f.size)}. Leyendo metadatos…`;
 visible('dropzone',false);visible('fileInfo');visible('sourceVideo');
 source.preload='metadata';source.muted=true;source.controls=true;
 try{
   // Register listeners before beginning a new load to avoid missing the event.
   const metadata=eventWait(source,'loadedmetadata',20000);
   source.src=inputURL;source.load();
   await metadata;
   if(token!==loadSequence)return;
   if(!Number.isFinite(source.duration)||source.duration<=0)throw Error('El video no declara una duración válida. Probá con MP4 o WebM compatible.');
   $('fileMeta').textContent=`${fmt(f.size)} · ${source.duration.toFixed(2)} s · ${source.videoWidth}×${source.videoHeight}`;
   // Container audit must not permanently block file selection; report failure explicitly.
   try{
     if(/\.mp4$/i.test(f.name)||/mp4/i.test(f.type)){
      try{const mp4=await probeMp4Offline(f);sourceAudit={format:'mp4',videoFrames:mp4.video.sizes.length,audioPresent:true};}
      catch(_){if(f.size>250*1024*1024)throw Error('MP4 grande sin índice H.264/AAC compatible con lectura progresiva.');sourceAudit=await auditContainer(f);}
     }else{if(f.size>250*1024*1024)throw Error('Para archivos mayores de 250 MiB se requiere MP4 H.264/AAC compatible con lectura progresiva.');sourceAudit=await auditContainer(f);}
     if(token!==loadSequence)return;
     $('fileMeta').textContent+= sourceAudit.videoFrames!=null?` · ${sourceAudit.videoFrames} cuadros`:' · conteo no disponible';
   }catch(err){if(token!==loadSequence)return;sourceAudit=null;throw Error('No se pudo auditar el archivo: '+(err.message||String(err)));}
   if(!sourceAudit?.videoFrames)throw Error('El archivo no permite contar fotogramas; no se puede garantizar la integridad.');
   if(source.duration>=900 && $('engineSelect').value==='webcodecs'){$('workflowMode').value='fast';updateWorkflow();}
   $('startButton').disabled=false;
   $('fileMeta').textContent+=' · listo para comprimir';
 }catch(err){if(token!==loadSequence)return;failure('No se pudo cargar el video: '+(err.message||String(err)));$('startButton').disabled=true;}
}
// Native file input: use the selection BEFORE any reset. Drop and select share this handler.
$('fileInput').addEventListener('change',e=>{
 const selected=e.currentTarget.files?.[0];
 if(selected){document.getElementById('uploadHealth').textContent='Video elegido: '+selected.name+'. Analizando...';void loadFile(selected);}
});
for(const kind of ['dragenter','dragover','dragleave','drop'])$('dropzone').addEventListener(kind,e=>{
 e.preventDefault();
 $('dropzone').classList.toggle('drag',kind==='dragenter'||kind==='dragover');
 if(kind==='drop'){
   const selected=e.dataTransfer?.files?.[0];
   if(selected)void loadFile(selected);
 }
});
$('clearButton').addEventListener('click',clearInput);
$('resetUploader').addEventListener('click',()=>{
 if(working){failure('Para reiniciar, cancelá primero la compresión en curso.');return;}
 clearInput();
 $('uploadHealth').textContent='Selector reiniciado. Elegí un video para continuar.';
});
window.addEventListener('error',e=>{
 if(!working && !inputFile)$('uploadHealth').textContent='Error de interfaz detectado: '+e.message;
});
$('cancelButton').addEventListener('click',()=>{aborted=true;cancelController?.abort();source.pause();$('cancelButton').disabled=true;progress(0,'Cancelando…');});
function targetRate(scale=1){const pixels=source.videoWidth*source.videoHeight;const base={small:.048,balanced:.085,quality:.145}[$('modeSelect').value]||.085;
 return Math.max(150000,Math.min(14000000,Math.round(pixels*25*base*scale)));}
async function seekTo(el,time){if(Math.abs(el.currentTime-time)<.03)return;const p=eventWait(el,'seeked',15000);el.currentTime=time;await p;}
async function inspect(blob,durationExpected){
 const video=document.createElement('video'),url=URL.createObjectURL(blob);video.src=url;video.muted=true;video.preload='auto';video.playsInline=true;
 try{if(video.readyState<1)await eventWait(video,'loadedmetadata',20000);
 let duration=video.duration;if(!Number.isFinite(duration)){const p=eventWait(video,'seeked',15000);video.currentTime=1e9;await p;duration=video.currentTime;}
 if(!Number.isFinite(duration)||duration<=0)throw Error('Duración del resultado no verificable.');
 const tolerance=Math.max(1.0,durationExpected*.018);if(Math.abs(duration-durationExpected)>tolerance)throw Error(`Duración incorrecta: ${duration.toFixed(2)} s frente a ${durationExpected.toFixed(2)} s (${duration>durationExpected?'exceso':'recorte'} de ${Math.abs(duration-durationExpected).toFixed(2)} s).`);
 await seekTo(video,Math.max(.1,durationExpected-1.3));if(video.readyState<2)await eventWait(video,'loadeddata');
 if(video.videoWidth!==source.videoWidth||video.videoHeight!==source.videoHeight)throw Error('Resolución del resultado distinta de la original.');
 return {duration,width:video.videoWidth,height:video.videoHeight,audioStatus:'No verificable mediante HTMLVideoElement'};
 }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
}
async function encode(candidate,index,total,clip=null){
 const v=source;
 v.pause();v.playbackRate=1;v.muted=false;
 await seekTo(v,clip?.start??0);
 if(v.readyState<2)await eventWait(v,'loadeddata',15000);
 const stream=v.captureStream();let recorder=null,ticker=null;
 const chunks=[],telemetry={stalls:0,pausedMs:0,elapsedWallMs:null,lastMediaTime:null,stopReason:null};
 let stalledAt=0,recordingStart=0;
 function onStall(){
   if(!recorder||recorder.state!=='recording'||v.ended)return;
   try{recorder.pause();stalledAt=performance.now();telemetry.stalls++;}catch(_){/* El navegador puede rechazar pause() */}
 }
 function onResume(){
   if(!recorder||recorder.state!=='paused'||aborted)return;
   if(stalledAt){telemetry.pausedMs+=performance.now()-stalledAt;stalledAt=0;}
   try{recorder.resume();}catch(_){/* se validará el resultado */}
 }
 const events=[['waiting',onStall],['stalled',onStall],['seeking',onStall],['playing',onResume],['seeked',onResume]];
 try{
   const playPromise=v.play();await playPromise;
   const timeout=Date.now()+2500;
   while((!stream.getVideoTracks().length||!stream.getAudioTracks().length)&&Date.now()<timeout)await delay(70);
   if(!stream.getVideoTracks().length)throw Error('No se capturó pista de video.');
   if(!stream.getAudioTracks().length)throw Error('No se detectó pista de audio.');
   recorder=new MediaRecorder(stream,{mimeType:candidate.mime,videoBitsPerSecond:targetRate(candidate.scale),audioBitsPerSecond:112000});
   activeRecorder=recorder;
   const done=new Promise((resolve,reject)=>{
     recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
     recorder.onerror=e=>reject(Error(e.error?.message||'Error en MediaRecorder'));
     recorder.onstop=resolve;
   });
   for(const [evt,fn] of events)v.addEventListener(evt,fn);
   recordingStart=performance.now();recorder.start(1000);
   ticker=setInterval(()=>{
     const f=clip?Math.min(1,Math.max(0,(v.currentTime-clip.start)/clip.length)):Math.min(1,v.currentTime/v.duration);
     progress(((index+f)/total)*87,`${clip?'Prueba breve':'Codificando'} ${index+1}/${total}: ${candidate.name}`,`${v.currentTime.toFixed(1)} s · ${Math.round(targetRate(candidate.scale)/1000)} kbps solicitados · pausas ${telemetry.stalls}`);
   },350);
   await new Promise((resolve,reject)=>{
     const limit=Date.now()+Math.max(30000,v.duration*3600);
     const timer=setInterval(()=>{
       if(aborted){telemetry.stopReason='cancelado';clearInterval(timer);resolve();}
       else if(v.ended||v.currentTime>=(clip?clip.start+clip.length-.08:v.duration-.12)){
         telemetry.stopReason='fin de medio';clearInterval(timer);resolve();
       }else if(recorder.state==='inactive'){
         telemetry.stopReason='codificador inactivo';clearInterval(timer);reject(Error('El codificador se detuvo antes de tiempo.'));
       }else if(Date.now()>limit){clearInterval(timer);reject(Error('Se agotó el plazo de reproducción.'));}
     },110);
   });
   if(aborted)throw Error('Proceso cancelado');
   telemetry.elapsedWallMs=performance.now()-recordingStart;
   telemetry.lastMediaTime=v.currentTime;
   // Detener inmediatamente: agregar tiempo artificial al final genera duraciones erróneas.
   if(recorder.state==='paused')onResume();
   if(recorder.state!=='inactive')recorder.stop();
   await done;
   const blob=new Blob(chunks,{type:recorder.mimeType||candidate.mime});
   if(blob.size<1500)throw Error('Archivo de salida vacío.');
   progress((index+.94)/total*87,'Verificando integridad…');
   let meta;
   try{meta=await inspect(blob,clip?.length??source.duration);}
   catch(err){throw Error((err.message||String(err))+` [captura ${(telemetry.elapsedWallMs/1000).toFixed(2)} s, pausas ${telemetry.stalls}, tiempo pausado ${(telemetry.pausedMs/1000).toFixed(2)} s]`);}
   const audit=clip?{videoFrames:null,audioPresent:null,format:'sample'}:await auditContainer(blob);
   const expected=sourceAudit?.videoFrames,observed=audit.videoFrames;
   if(!clip&&expected!=null&&observed!=null){
      const delta=Math.abs(observed-expected),tol=Math.max(2,Math.ceil(expected*.01));
      if(delta>tol)throw Error(`Cuadros perdidos o agregados: original ${expected}, resultado ${observed} (máximo ${tol}).`);
   }else if(!clip)throw Error('No fue posible verificar fotogramas: candidato descartado.');
   if(!clip&&audit.audioPresent===false)throw Error('La salida no contiene audio.');
   return {...candidate,blob,bytes:blob.size,meta,audit,telemetry,bitrate:targetRate(candidate.scale)};
 }finally{
   clearInterval(ticker);
   for(const [evt,fn] of events)v.removeEventListener(evt,fn);
   try{if(recorder?.state!=='inactive')recorder?.stop();}catch(_){}
   try{stream.getTracks().forEach(t=>t.stop());}catch(_){}
   activeRecorder=null;v.pause();v.playbackRate=1;v.muted=true;
 }
}
async function encodeControlled(candidate,index,total){
 if(!codecProbe?.ok)throw Error('WebCodecs no disponible: '+(codecProbe?.reason||'no inicializado'));
 const selected={...candidate,key:codecProbe.codec.startsWith('vp8')?'vp8':'vp9',name:(codecProbe.codec.startsWith('vp8')?'VP8':'VP9')+' + Opus · WebCodecs',extension:'webm'};
 // The browser cannot produce samples in offline order without an MP4 demuxer;
 // live source decoding is timestamped explicitly and missing frames are audited.
 let r,offlineReason=null;
 if(/\.mp4$/i.test(inputFile.name)||/mp4/i.test(inputFile.type)){
  try{
   const demux=await probeMp4Offline(inputFile);
   r=await compressMp4Offline({file:inputFile,width:source.videoWidth,height:source.videoHeight,duration:source.duration,expectedFrames:sourceAudit.videoFrames,bitrate:targetRate(candidate.scale),codec:codecProbe.codec,webmCodec:codecProbe.webmCodec,mp4:demux,signal:cancelController.signal,onProgress:(pct,label,detail)=>progress(Math.min(89,pct),label,detail)});
  }catch(err){
   // Do not hide decoding, memory or encoder errors by silently using another engine.
   if(!String(err?.message||err).includes('admite')&&!String(err?.message||err).includes('compatible')&&!String(err?.message||err).includes('MP4:')&&!String(err?.message||err).includes('No se encontró'))throw err;
   offlineReason=String(err?.message||err);
  }
 }
 if(!r){
  if(inputFile.size>250*1024*1024)throw Error('Este MP4 no es compatible con la ruta progresiva de NovaShrink 0.9.1 ('+(offlineReason||'formato no compatible')+'). Para proteger la memoria, no se usa la ruta anterior con archivos mayores de 250 MiB. Convertí a MP4 H.264/AAC estándar o usá un compresor local.');
  r=await compressWebCodecs({file:inputFile,video:source,width:source.videoWidth,height:source.videoHeight,duration:source.duration,expectedFrames:sourceAudit.videoFrames,bitrate:targetRate(candidate.scale),playbackRate:($('workflowMode').value==='deep'?.5:.75),codec:codecProbe.codec,webmCodec:codecProbe.webmCodec,signal:cancelController.signal,onProgress:(pct,label,detail)=>progress(Math.min(89,pct),label,detail)});
  r.telemetry={...r.telemetry,fallbackReason:offlineReason};
 }
 const meta=await inspect(r.blob,source.duration);
 const audit=await auditWebmProgressive(r.blob);
 const original=sourceAudit.videoFrames,output=audit.videoFrames;
 if(!Number.isFinite(output)||output!==original)throw Error(`Fotogramas no coinciden: original ${original}, resultado ${output}.`);
 if(audit.audioPresent!==true)throw Error('No se pudo confirmar pista de audio en WebM.');
 return {...selected,blob:r.blob,bytes:r.blob.size,bitrate:targetRate(candidate.scale),meta,audit,telemetry:r.telemetry};
}
async function decodedVideo(blob){const v=document.createElement('video'),url=URL.createObjectURL(blob);v.src=url;v.preload='auto';v.muted=true;v.playsInline=true;try{if(v.readyState<1)await eventWait(v,'loadedmetadata');return {v,url};}catch(e){URL.revokeObjectURL(url);throw e;}}
function framePixels(v,canvas,ctx,w=256){let h=Math.round(w*v.videoHeight/v.videoWidth);canvas.width=w;canvas.height=h;ctx.drawImage(v,0,0,w,h);return ctx.getImageData(0,0,w,h).data;}
function metrics(a,b){const n=Math.min(a.length,b.length)/4;let sumA=0,sumB=0,mse=0,valsA=new Float64Array(n),valsB=new Float64Array(n);
 for(let i=0,j=0;i<a.length&&i<b.length;i+=4,j++){const aa=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];const bb=.2126*b[i]+.7152*b[i+1]+.0722*b[i+2];valsA[j]=aa;valsB[j]=bb;sumA+=aa;sumB+=bb;mse+=(aa-bb)**2;}
 const ma=sumA/n,mb=sumB/n;let va=0,vb=0,cov=0;for(let i=0;i<n;i++){let x=valsA[i]-ma,y=valsB[i]-mb;va+=x*x;vb+=y*y;cov+=x*y;}
 va/=n;vb/=n;cov/=n;mse/=n;const c1=(.01*255)**2,c2=(.03*255)**2;
 const ssim=((2*ma*mb+c1)*(2*cov+c2))/((ma*ma+mb*mb+c1)*(va+vb+c2));return {ssim,psnr:mse===0?99:10*Math.log10(255*255/mse)};}
async function qualityMeasure(blob,clip=null){const a=await decodedVideo(inputFile),b=await decodedVideo(blob),ca=document.createElement('canvas'),cb=document.createElement('canvas'),xa=ca.getContext('2d',{willReadFrequently:true}),xb=cb.getContext('2d',{willReadFrequently:true});let totalS=0,totalP=0,count=0;
 try{const dur=Math.min(clip?.length??a.v.duration,b.v.duration);const fractions=clip?[.12,.27,.42,.58,.73,.88]:[.04,.10,.17,.24,.31,.38,.45,.52,.59,.66,.73,.80,.87,.94];for(const frac of fractions){
 if(aborted)throw Error('Proceso cancelado');const t=Math.min(dur-.2,Math.max(.12,dur*frac));await seekTo(a.v,t+(clip?.start??0));await seekTo(b.v,t);
 const x=framePixels(a.v,ca,xa,384);const y=framePixels(b.v,cb,xb,384);const m=metrics(x,y);totalS+=m.ssim;totalP+=m.psnr;count++;
 }return {ssim:totalS/count,psnr:totalP/count,framesSampled:count};
 }finally{for(const {v,url} of [a,b]){v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}}
}
function addRow(r){const tr=document.createElement('tr');const cells=[r.name+(r.label?' · '+r.label:''),r.bytes?fmt(r.bytes):'—',r.score?`${r.score.ssim.toFixed(4)}`:'—',r.score?`${r.score.psnr.toFixed(1)} dB`:'—',r.audit?.videoFrames??'—',r.verdict||'—'];for(const val of cells){const td=document.createElement('td');td.textContent=val;tr.appendChild(td);}if(r.verdict==='Seleccionado')tr.className='winning';else if(r.verdict?.startsWith('Rechazado'))tr.className='rejected';$('benchmarkRows').appendChild(tr);}
function saveReport(data){if(reportURL)URL.revokeObjectURL(reportURL);reportURL=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));$('reportButton').onclick=()=>{const a=document.createElement('a');a.href=reportURL;a.download='NovaShrink_Lab091_informe.json';a.click();};}
async function scoreAndRecord(candidate,index,total,results,clip=null){
 try{const r= $('engineSelect').value==='webcodecs' ? await encodeControlled(candidate,index,total) : await encode(candidate,index,total,clip);progress(87+(index/total)*12,'Midiendo similitud…');r.score=await qualityMeasure(r.blob,clip);r.verdict=r.score.ssim>=Number($('qualityTarget').value)?'Cumple umbral muestral':'Rechazado: similitud insuficiente';results.push(r);return r;}
 catch(e){if(aborted)throw e;results.push({...candidate,error:String(e.message||e),verdict:'Rechazado: error'});return null;}
}
function reportEntry(r){return {codec:r.name,scale:r.scale,bytes:r.bytes??null,bitrateRequested:r.bitrate??null,duration:r.meta?.duration??null,videoFrames:r.audit?.videoFrames??null,audioTrack:r.audit?.audioPresent??null,ssim:r.score?.ssim??null,psnr:r.score?.psnr??null,verdict:r.verdict,error:r.error??null,telemetry:r.telemetry??null};}
function showAttempts(results){$('benchmarkRows').replaceChildren();results.forEach(addRow);visible('resultBox',true);}
function writeAttemptReport(mode,threshold,results,pilots,winner=null){
 saveReport({app:'NovaShrink Lab',version:'0.9.1.1',engine:$('engineSelect').value,mode,created:new Date().toISOString(),original:{name:inputFile.name,bytes:inputFile.size,duration:source.duration,width:source.videoWidth,height:source.videoHeight,videoFrames:sourceAudit?.videoFrames},threshold,note:'SSIM/PSNR son muestrales. Los MP4 H.264/AAC compatibles se procesan por muestras con VideoDecoder y AudioDecoder, sin reproducción en tiempo real. Otros formatos emplean el motor 0.9 con límites de memoria.',pilots:pilots.map(reportEntry),results:results.map(reportEntry),winner});
}
async function run(){
 if(working||!inputFile)return;
 working=true;aborted=false;cancelController=new AbortController();$('startButton').disabled=true;clearOutput();visible('errorBox',false);visible('statusBox');$('cancelButton').disabled=false;$('benchmarkRows').replaceChildren();
 const mode=$('workflowMode').value,threshold=Number($('qualityTarget').value),results=[],pilots=[];let winner=null;
 try{
  const controlled=$('engineSelect').value==='webcodecs';
  if(controlled&&!codecProbe?.ok)throw Error('Motor WebCodecs no disponible: '+(codecProbe?.reason||'verificando compatibilidad'));
  const available=controlled?[{key:'webcodecs',name:'WebCodecs VP9/Opus',scale:.7,extension:'webm'},{key:'webcodecs',name:'WebCodecs VP9/Opus',scale:1.05,extension:'webm'},{key:'webcodecs',name:'WebCodecs VP9/Opus',scale:1.55,extension:'webm'}]:selectedCodecs();
  if(!available.length)throw Error('No hay codificadores compatibles.');
  if(mode==='fast'){
   const picked=controlled?{...available[0],scale:($('modeSelect').value==='small'?.62:1),label:'Modo rápido'}:{...principal(),scale:($('modeSelect').value==='small'?.62:1),label:'Modo rápido'};
   const first=await scoreAndRecord(picked,0,2,results);
   if(!first || first.score?.ssim<Number($('qualityTarget').value)){
     const backup=controlled?available[1]:(supported.find(c=>c.key==='vp8')||supported.find(c=>c.key==='h264'));
     if(backup&&(controlled||backup.key!==picked.key))await scoreAndRecord({...backup,scale:.85,label:'Alternativa automática'},1,2,results);
   }
  }else if(controlled){
    // Explicitly timestamped motor: no clip pilots to avoid extra full-duration runs.
    // Try up to three bitrate levels, stopping at the first approved result.
    for(let i=0;i<available.length;i++){
      if(aborted)throw Error('Proceso cancelado.');
      const r=await scoreAndRecord({...available[i],label:'WebCodecs '+(i+1)},i,available.length,results);
      if(r?.blob&&r.score?.ssim>=threshold)break;
    }
  }else if(mode==='smart'){
   const seconds=Math.min(7,Math.max(2.5,source.duration*.16));
   const clip={start:Math.max(0,Math.min(source.duration-seconds-.3,source.duration*.36)),length:seconds};
   const previewCandidates=available.slice(0,3);
   for(let i=0;i<previewCandidates.length;i++){
    if(aborted)throw Error('Proceso cancelado');
    await scoreAndRecord(previewCandidates[i],i,previewCandidates.length,pilots,clip);
   }
   // Sort all viable previews by size; if none passes, favor the highest measured SSIM.
   // No short pilot alone is sufficient for final acceptance.
   const ordered=pilots.filter(r=>r.blob&&r.score).sort((a,b)=>{
    const passA=a.score.ssim>=threshold,passB=b.score.ssim>=threshold;
    if(passA!==passB)return passA?-1:1;
    return passA ? a.bytes-b.bytes : b.score.ssim-a.score.ssim;
   });
   const attempts=[];
   for(const c of ordered){
    if(attempts.length>=3)break;
    const signature=c.key+':'+c.scale;
    if(attempts.some(x=>x.key+':'+x.scale===signature))continue;
    attempts.push({key:c.key,name:c.name,mime:c.mime,extension:c.extension,scale:c.scale,label:'Validación completa'});
   }
   // Add a fidelity-first fallback even when the previews were not usable.
   // Keep maximum three full attempts to avoid unbounded processing time.
   for(const c of [{...principal(),scale:1.35,label:'Reintento de calidad'},...available.filter(c=>c.scale>=.78)]){
    if(attempts.length>=3)break;
    if(!attempts.some(x=>x.key===c.key&&x.scale===c.scale))attempts.push(c);
   }
   if(!attempts.length)throw Error('No hay candidatos para la codificación completa. Revisá los errores de las pruebas.');
   for(let i=0;i<attempts.length;i++){
    if(aborted)throw Error('Proceso cancelado');
    const candidate=attempts[i];
    const r=await scoreAndRecord(candidate,i,attempts.length,results);
    // Stop at first valid output: short pilots prioritize smaller size, but do not guarantee global minimum.
    if(r?.blob && r.score?.ssim>=threshold){break;}
   }
  }else{
   for(let i=0;i<available.length;i++){
    if(aborted)throw Error('Proceso cancelado');await scoreAndRecord(available[i],i,available.length,results);
   }
  }
  const valid=results.filter(r=>r.blob&&r.score?.ssim>=threshold).sort((a,b)=>a.bytes-b.bytes);
  winner=valid[0];
  if(!winner)throw Error(`Ningún resultado superó la auditoría y SSIM ${threshold.toFixed(2)}. Revisá la tabla de intentos y el JSON; el archivo original no se modifica.`);
  winner.verdict='Seleccionado';
  resultURL=URL.createObjectURL(winner.blob);const filename=inputFile.name.replace(/\.[^.]+$/,'')+`_NovaShrink_091_${winner.key}.${winner.extension}`;
  $('downloadLink').href=resultURL;$('downloadLink').download=filename;
  $('originalSize').textContent=fmt(inputFile.size);$('compressedSize').textContent=fmt(winner.bytes);
  const saving=(1-winner.bytes/inputFile.size)*100;$('reduction').textContent=`${saving>=0?'-':'+'}${Math.abs(saving).toFixed(1)}%`;
  $('resultMessage').textContent=`Modo ${mode}. ${winner.name}; duración ${winner.meta.duration.toFixed(2)} s; cuadros ${winner.audit.videoFrames}/${sourceAudit.videoFrames}; audio ${winner.audit.audioPresent===true?'detectado':'no verificable'}. SSIM muestral ${winner.score.ssim.toFixed(4)} / ${threshold.toFixed(2)}. ${saving>=0?'Ahorro':'Aumento'} ${Math.abs(saving).toFixed(1)}%. La similitud perceptual y la sincronía requieren revisión adicional.`;
  window.NovaShrinkVideo={blob:winner.blob,name:filename};window.dispatchEvent(new Event('novashrink:ready'));
  progress(100,'Compresión completada');
 }catch(e){failure(e.message||String(e));progress(0,'Laboratorio detenido');}
 finally{
  // Leave complete diagnostics visible even if no candidate met the threshold.
  if(inputFile){showAttempts(results);writeAttemptReport(mode,threshold,results,pilots,winner?$('downloadLink').download:null);}
  if(!winner){$('resultHeading').textContent='Auditoría: ningún candidato aprobado';$('resultMessage').textContent='No se generó un archivo aprobado. Consultá los intentos y descargá el informe JSON.';visible('downloadLink',false);}
  else { $('resultHeading').textContent='✓ Archivo generado'; visible('downloadLink',true); }
  working=false;cancelController=null;$('startButton').disabled=!inputFile;$('cancelButton').disabled=true;
  source.pause();source.muted=true;source.controls=true;
 }
}
$('startButton').addEventListener('click',run);
window.addEventListener('beforeunload',()=>{for(const url of [inputURL,resultURL,reportURL])if(url)URL.revokeObjectURL(url);});
