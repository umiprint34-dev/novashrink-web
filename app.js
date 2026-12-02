import {auditContainer} from './frame-audit.js';
'use strict';
// NovaShrink Lab 0.7 — browser-native codec laboratory, NOT a neural codec.
const $ = id => document.getElementById(id);
const source = $('sourceVideo');
let inputFile=null,inputURL=null,resultURL=null,reportURL=null,working=false,aborted=false;
let activeRecorder=null, sourceAudit=null;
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
const selectedCodecs=()=>{
 const main=supported.find(c=>c.key==='vp9')||supported[0];if(!main)return [];
 if(!$('labToggle').checked)return [{...main,scale:1}];
 const extras=supported.filter(c=>c.key!=='webm'&&c.key!==main.key).slice(0,2);
 return [{...main,scale:.72},{...main,scale:1},...extras.map(c=>({...c,scale:1}))].slice(0,4);
};
$('featureStatus').textContent=supported.length?supported.map(c=>c.name).join(' · '):'Sin codificador compatible';
$('availableCodecs').textContent=supported.length?'Códecs disponibles: '+supported.map(c=>c.name).join(', '):'Necesitás Chrome o Edge en computadora con MediaRecorder.';
$('codecNote').textContent='Se verifican fotogramas MP4/WebM y se rechazan salidas incompletas. MediaRecorder todavía puede descartar cuadros: esta versión detecta el fallo, no lo elimina. No incluye AV1 ni IA neuronal propia.';
function clearOutput(){if(resultURL)URL.revokeObjectURL(resultURL);if(reportURL)URL.revokeObjectURL(reportURL);resultURL=reportURL=null;window.NovaShrinkVideo={blob:null,name:null};window.dispatchEvent(new Event('novashrink:clear'));visible('resultBox',false);visible('zstdPanel',false);}
function eventWait(el,ev,ms=15000){return new Promise((resolve,reject)=>{
 let done=false;const timer=setTimeout(()=>finish(new Error('Se agotó el tiempo esperando '+ev)),ms);
 function finish(error){if(done)return;done=true;clearTimeout(timer);el.removeEventListener(ev,ok);el.removeEventListener('error',bad);error?reject(error):resolve();}
 function ok(){finish();}function bad(){finish(new Error('No se pudo decodificar el video'));}
 el.addEventListener(ev,ok);el.addEventListener('error',bad);
 });}
function clearInput(){if(working)return;clearOutput();if(inputURL)URL.revokeObjectURL(inputURL);inputURL=null;inputFile=null;sourceAudit=null;$('fileInput').value='';source.pause();source.removeAttribute('src');source.load();visible('dropzone');visible('fileInfo',false);visible('sourceVideo',false);visible('errorBox',false);$('startButton').disabled=true;}
async function loadFile(f){if(!f||working)return;clearInput();inputFile=f;inputURL=URL.createObjectURL(f);source.src=inputURL;source.muted=true;source.controls=true;visible('dropzone',false);visible('fileInfo');visible('sourceVideo');$('fileName').textContent=f.name;$('fileMeta').textContent='Leyendo metadatos…';try{
 if(source.readyState<1)await eventWait(source,'loadedmetadata');if(!Number.isFinite(source.duration)||source.duration<=0)throw Error('El archivo no declara una duración válida.');
 $('fileMeta').textContent=`${fmt(f.size)} · ${source.duration.toFixed(2)} s · ${source.videoWidth}×${source.videoHeight}`;
 sourceAudit=await auditContainer(f); $('fileMeta').textContent += sourceAudit.videoFrames!=null ? ` · ${sourceAudit.videoFrames} cuadros` : ' · conteo no disponible';
 if(typeof source.captureStream!=='function')throw Error('Este navegador no permite capturar video con audio. Usá Chrome/Edge en computadora.');
 $('startButton').disabled=!supported.length;
 }catch(e){failure(e.message);$('startButton').disabled=true;}}
$('fileInput').addEventListener('change',e=>loadFile(e.target.files[0]));
$('chooseButton').addEventListener('click',e=>{e.stopPropagation();$('fileInput').click();});
$('dropzone').addEventListener('click',()=>$('fileInput').click());
$('dropzone').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('fileInput').click();}});
for(const kind of ['dragenter','dragover','dragleave','drop'])$('dropzone').addEventListener(kind,e=>{e.preventDefault();$('dropzone').classList.toggle('drag',kind==='dragenter'||kind==='dragover');if(kind==='drop')loadFile([...e.dataTransfer.files][0]);});
$('clearButton').addEventListener('click',clearInput);
$('cancelButton').addEventListener('click',()=>{aborted=true;source.pause();$('cancelButton').disabled=true;progress(0,'Cancelando…');});
function targetRate(scale=1){const pixels=source.videoWidth*source.videoHeight;const base={small:.048,balanced:.085,quality:.145}[$('modeSelect').value]||.085;
 return Math.max(150000,Math.min(14000000,Math.round(pixels*25*base*scale)));}
async function seekTo(el,time){if(Math.abs(el.currentTime-time)<.03)return;const p=eventWait(el,'seeked',15000);el.currentTime=time;await p;}
async function inspect(blob,durationExpected){
 const video=document.createElement('video'),url=URL.createObjectURL(blob);video.src=url;video.muted=true;video.preload='auto';video.playsInline=true;
 try{if(video.readyState<1)await eventWait(video,'loadedmetadata',20000);
 let duration=video.duration;if(!Number.isFinite(duration)){const p=eventWait(video,'seeked',15000);video.currentTime=1e9;await p;duration=video.currentTime;}
 if(!Number.isFinite(duration)||duration<=0)throw Error('Duración del resultado no verificable.');
 const tolerance=Math.max(1.0,durationExpected*.018);if(Math.abs(duration-durationExpected)>tolerance)throw Error(`Resultado truncado: ${duration.toFixed(2)} s frente a ${durationExpected.toFixed(2)} s.`);
 await seekTo(video,Math.max(.1,durationExpected-1.3));if(video.readyState<2)await eventWait(video,'loadeddata');
 if(video.videoWidth!==source.videoWidth||video.videoHeight!==source.videoHeight)throw Error('Resolución del resultado distinta de la original.');
 return {duration,width:video.videoWidth,height:video.videoHeight,audioStatus:'No verificable mediante HTMLVideoElement'};
 }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
}
async function encode(candidate,index,total){
 const v=source;v.pause();v.muted=false;await seekTo(v,0);
 // After seeking, Chrome needs a frame before capturing.
 if(v.readyState<2)await eventWait(v,'loadeddata',15000);
 const stream=v.captureStream();let recorder=null,ticker=null;const chunks=[];
 try{
 // Some browsers expose tracks only after playback starts. In that case refuse rather than silently omit audio.
 const playPromise=v.play();await playPromise;
 const timeout=Date.now()+2500;while((!stream.getVideoTracks().length||!stream.getAudioTracks().length)&&Date.now()<timeout)await delay(70);
 if(!stream.getVideoTracks().length)throw Error('No se capturó pista de video.');
 if(!stream.getAudioTracks().length)throw Error('No se detectó pista de audio: se evita una exportación silenciosa.');
 recorder=new MediaRecorder(stream,{mimeType:candidate.mime,videoBitsPerSecond:targetRate(candidate.scale),audioBitsPerSecond:112000});activeRecorder=recorder;
 const done=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};recorder.onerror=e=>reject(Error(e.error?.message||'Error en MediaRecorder'));recorder.onstop=resolve;});
 recorder.start(1000);
 // Report progress using media time, not wall time.
 ticker=setInterval(()=>progress(((index+Math.min(1,v.currentTime/v.duration))/total)*87,`Codificando ${index+1}/${total}: ${candidate.name}`,`${v.currentTime.toFixed(1)} / ${v.duration.toFixed(1)} s · ${Math.round(targetRate(candidate.scale)/1000)} kbps solicitados`),350);
 await new Promise((resolve,reject)=>{const limit=Date.now()+Math.max(30000,v.duration*3600);const timer=setInterval(()=>{
 if(aborted){clearInterval(timer);resolve();}else if(v.ended||v.currentTime>=v.duration-.12){clearInterval(timer);resolve();}
 else if(recorder.state==='inactive'){clearInterval(timer);reject(Error('El codificador se detuvo antes de tiempo.'));}
 else if(Date.now()>limit){clearInterval(timer);reject(Error('Se agotó el plazo de reproducción.'));}
 },110);});
 if(aborted)throw Error('Proceso cancelado');await delay(350);if(recorder.state!=='inactive')recorder.stop();await done;
 const blob=new Blob(chunks,{type:recorder.mimeType||candidate.mime});if(blob.size<1500)throw Error('Archivo de salida vacío.');
 progress((index+.94)/total*87,'Verificando integridad…');const meta=await inspect(blob,source.duration);
 const audit=await auditContainer(blob);
 const expected=sourceAudit?.videoFrames, observed=audit.videoFrames;
 if(expected!=null && observed!=null){
   const delta=Math.abs(observed-expected),tol=Math.max(2,Math.ceil(expected*.01));
   if(delta>tol)throw Error(`Cuadros perdidos o agregados: original ${expected}, resultado ${observed} (máximo tolerado ${tol}). Candidato descartado.`);
 }else throw Error('No fue posible verificar el número de fotogramas: candidato descartado por seguridad.');
 if(audit.audioPresent===false)throw Error('La salida no contiene una pista de audio.');
 return {...candidate,blob,bytes:blob.size,meta,audit,bitrate:targetRate(candidate.scale)};
 }finally{clearInterval(ticker);try{if(recorder?.state==='recording')recorder.stop();}catch{};try{stream.getTracks().forEach(t=>t.stop());}catch{};activeRecorder=null;v.pause();v.muted=true;}
}
async function decodedVideo(blob){const v=document.createElement('video'),url=URL.createObjectURL(blob);v.src=url;v.preload='auto';v.muted=true;v.playsInline=true;try{if(v.readyState<1)await eventWait(v,'loadedmetadata');return {v,url};}catch(e){URL.revokeObjectURL(url);throw e;}}
function framePixels(v,canvas,ctx,w=256){let h=Math.round(w*v.videoHeight/v.videoWidth);canvas.width=w;canvas.height=h;ctx.drawImage(v,0,0,w,h);return ctx.getImageData(0,0,w,h).data;}
function metrics(a,b){const n=Math.min(a.length,b.length)/4;let sumA=0,sumB=0,mse=0,valsA=new Float64Array(n),valsB=new Float64Array(n);
 for(let i=0,j=0;i<a.length&&i<b.length;i+=4,j++){const aa=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];const bb=.2126*b[i]+.7152*b[i+1]+.0722*b[i+2];valsA[j]=aa;valsB[j]=bb;sumA+=aa;sumB+=bb;mse+=(aa-bb)**2;}
 const ma=sumA/n,mb=sumB/n;let va=0,vb=0,cov=0;for(let i=0;i<n;i++){let x=valsA[i]-ma,y=valsB[i]-mb;va+=x*x;vb+=y*y;cov+=x*y;}
 va/=n;vb/=n;cov/=n;mse/=n;const c1=(.01*255)**2,c2=(.03*255)**2;
 const ssim=((2*ma*mb+c1)*(2*cov+c2))/((ma*ma+mb*mb+c1)*(va+vb+c2));return {ssim,psnr:mse===0?99:10*Math.log10(255*255/mse)};}
async function qualityMeasure(blob){const a=await decodedVideo(inputFile),b=await decodedVideo(blob),ca=document.createElement('canvas'),cb=document.createElement('canvas'),xa=ca.getContext('2d',{willReadFrequently:true}),xb=cb.getContext('2d',{willReadFrequently:true});let totalS=0,totalP=0,count=0;
 try{const dur=Math.min(a.v.duration,b.v.duration);for(const frac of [.04,.10,.17,.24,.31,.38,.45,.52,.59,.66,.73,.80,.87,.94]){
 if(aborted)throw Error('Proceso cancelado');const t=Math.min(dur-1,Math.max(.2,dur*frac));await seekTo(a.v,t);await seekTo(b.v,t);
 const x=framePixels(a.v,ca,xa,384);const y=framePixels(b.v,cb,xb,384);const m=metrics(x,y);totalS+=m.ssim;totalP+=m.psnr;count++;
 }return {ssim:totalS/count,psnr:totalP/count,framesSampled:count};
 }finally{for(const {v,url} of [a,b]){v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}}
}
function addRow(r){const tr=document.createElement('tr');const cells=[r.name+(r.scale!==1?' · bajo bitrate':''),r.bytes?fmt(r.bytes):'—',r.score?`${r.score.ssim.toFixed(4)}`:'—',r.score?`${r.score.psnr.toFixed(1)} dB`:'—',r.audit?.videoFrames??'—',r.verdict||'—'];for(const val of cells){const td=document.createElement('td');td.textContent=val;tr.appendChild(td);}if(r.verdict==='Seleccionado')tr.className='winning';else if(r.verdict?.startsWith('Rechazado'))tr.className='rejected';$('benchmarkRows').appendChild(tr);}
function saveReport(data){if(reportURL)URL.revokeObjectURL(reportURL);reportURL=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));$('reportButton').onclick=()=>{const a=document.createElement('a');a.href=reportURL;a.download='NovaShrink_Lab07_informe.json';a.click();};}
async function run(){if(working||!inputFile)return;working=true;aborted=false;$('startButton').disabled=true;clearOutput();visible('errorBox',false);visible('statusBox');$('cancelButton').disabled=false;$('benchmarkRows').replaceChildren();
 const candidates=selectedCodecs(),threshold=Number($('qualityTarget').value);const results=[];let winner=null;
 try{if(!candidates.length)throw Error('No hay codificadores compatibles.');
 for(let i=0;i<candidates.length;i++){
 if(aborted)throw Error('Proceso cancelado');try{const r=await encode(candidates[i],i,candidates.length);progress(87+(i/candidates.length)*12,'Comparando fotogramas…');r.score=await qualityMeasure(r.blob);r.verdict=r.score.ssim>=threshold?'Cumple umbral muestral':'Rechazado: similitud insuficiente';results.push(r);
 }catch(e){if(aborted)throw e;results.push({...candidates[i],error:String(e.message||e),verdict:'Rechazado: error'});}
 }
 const valid=results.filter(r=>r.blob&&r.score?.ssim>=threshold);valid.sort((a,b)=>a.bytes-b.bytes);winner=valid[0];
 if(!winner){results.forEach(addRow);throw Error(`Ningún candidato alcanzó SSIM ${threshold.toFixed(2)} en la muestra. No se ofrece un video de calidad insuficiente. Probá otro perfil o menor exigencia.`);}
 winner.verdict='Seleccionado';results.forEach(addRow);
 resultURL=URL.createObjectURL(winner.blob);const filename=inputFile.name.replace(/\.[^.]+$/,'')+`_NovaShrink_07_${winner.key}.${winner.extension}`;
 $('downloadLink').href=resultURL;$('downloadLink').download=filename;$('originalSize').textContent=fmt(inputFile.size);$('compressedSize').textContent=fmt(winner.bytes);
 const saving=(1-winner.bytes/inputFile.size)*100;$('reduction').textContent=`${saving>=0?'-':'+'}${Math.abs(saving).toFixed(1)}%`;
 $('resultMessage').textContent=`Mejor candidato: ${winner.name}. Duración: ${winner.meta.duration.toFixed(2)} s; pista de audio solicitada y capturada (presencia final no comprobable con esta API). Cuadros: ${winner.audit.videoFrames}/${sourceAudit.videoFrames}. SSIM muestral ${winner.score.ssim.toFixed(4)} / umbral ${threshold.toFixed(2)}. ${saving>=0?'Ahorro':'Aumento'} ${Math.abs(saving).toFixed(1)}%. Calidad perceptual y FPS exactos requieren auditoría externa.`;
 window.NovaShrinkVideo={blob:winner.blob,name:filename};window.dispatchEvent(new Event('novashrink:ready'));
 saveReport({app:'NovaShrink Lab',version:'0.7',created:new Date().toISOString(),original:{name:inputFile.name,bytes:inputFile.size,duration:source.duration,width:source.videoWidth,height:source.videoHeight,videoFrames:sourceAudit?.videoFrames},threshold,note:'SSIM/PSNR calculados sobre 14 fotogramas a 384px con alineación temporal aproximada. No certifican equivalencia visual ni audio final.',results:results.map(r=>({codec:r.name,scale:r.scale,bytes:r.bytes||null,bitrateRequested:r.bitrate||null,duration:r.meta?.duration||null,videoFrames:r.audit?.videoFrames||null,audioTrack:r.audit?.audioPresent??null,ssim:r.score?.ssim||null,psnr:r.score?.psnr||null,verdict:r.verdict,error:r.error||null})),winner:filename});
 visible('resultBox');progress(100,'Laboratorio completado');
 }catch(e){failure(e.message||String(e));progress(0,'Laboratorio detenido');}
 finally{working=false;$('startButton').disabled=!inputFile||!supported.length;$('cancelButton').disabled=true;source.pause();source.muted=true;source.controls=true;}
}
$('startButton').addEventListener('click',run);
window.addEventListener('beforeunload',()=>{for(const url of [inputURL,resultURL,reportURL])if(url)URL.revokeObjectURL(url);});
