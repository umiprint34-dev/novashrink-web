'use strict';
/* NovaShrink Web 0.4: no server. Real-time capture from the original media element
   keeps its A/V timeline together. Compression does NOT use AI or AV1. */
const $ = id => document.getElementById(id);
const video=$('sourceVideo'), fileInput=$('fileInput'), start=$('startButton');
let file=null, inputURL=null, outputURL=null, recording=false, cancel=false;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const size=n=>{let i=0;while(n>=1024&&i<3){n/=1024;i++}return `${n.toFixed(i?1:0)} ${['B','KB','MB','GB'][i]}`;};
const show=(id,on=true)=>$(id).classList.toggle('hidden',!on);
const status=(p,msg,hint='')=>{$('progressBar').style.width=Math.min(100,Math.max(0,p))+'%';$('percentage').textContent=Math.round(p)+'%';$('statusText').textContent=msg;if(hint)$('statusHint').textContent=hint;};
const err=msg=>{$('errorBox').textContent=msg;show('errorBox');};
const codecs=[{mime:'video/webm;codecs=vp9,opus',ext:'webm',name:'VP9 + Opus'}, {mime:'video/webm;codecs=vp8,opus',ext:'webm',name:'VP8 + Opus'}, {mime:'video/webm',ext:'webm',name:'WebM'}, {mime:'video/mp4;codecs=avc1.42E01E,mp4a.40.2',ext:'mp4',name:'H.264 + AAC'}];
const codec=typeof MediaRecorder==='undefined'?null:codecs.find(c=>MediaRecorder.isTypeSupported(c.mime));
$('featureStatus').textContent=codec?`${codec.name} disponible`:'Sin codificador compatible';
$('codecNote').textContent=codec?`Formato: ${codec.name}. Se conserva la resolución, frecuencia y sincronía originales en la medida que lo permite el navegador.`:'Usá Chrome o Edge de escritorio actualizado.';
function resetResult(){if(outputURL)URL.revokeObjectURL(outputURL);outputURL=null;show('resultBox',false);}
function waitFor(el,event,ms=14000){return new Promise((resolve,reject)=>{const t=setTimeout(()=>done(new Error('Tiempo agotado esperando '+event)),ms);function done(e){clearTimeout(t);el.removeEventListener(event,ok);el.removeEventListener('error',bad);e?reject(e):resolve();}function ok(){done();}function bad(){done(new Error('No se pudo reproducir el archivo'));}el.addEventListener(event,ok,{once:true});el.addEventListener('error',bad,{once:true});});}
function reset(){if(recording)return;resetResult();if(inputURL)URL.revokeObjectURL(inputURL);inputURL=null;file=null;fileInput.value='';video.pause();video.removeAttribute('src');video.load();show('dropzone');show('fileInfo',false);show('sourceVideo',false);show('errorBox',false);start.disabled=true;}
async function select(f){if(recording||!f)return;reset();file=f;inputURL=URL.createObjectURL(f);video.src=inputURL;video.muted=true;video.controls=true;$('fileName').textContent=f.name;$('fileMeta').textContent='Analizando…';show('dropzone',false);show('fileInfo');show('sourceVideo');try{if(video.readyState<1)await waitFor(video,'loadedmetadata');if(!isFinite(video.duration)||video.duration<=0)throw new Error('Este archivo no informa una duración válida.');$('fileMeta').textContent=`${size(f.size)} · ${video.duration.toFixed(2)} s · ${video.videoWidth}×${video.videoHeight}`;start.disabled=!codec||!video.captureStream;if(!video.captureStream)throw new Error('Este navegador no permite capturar video y audio sincronizados. Usá Chrome o Edge en computadora.');}catch(e){err(e.message);start.disabled=true;}}
fileInput.addEventListener('change',e=>select(e.target.files[0]));
$('chooseButton').addEventListener('click',e=>{e.stopPropagation();fileInput.click()});
$('dropzone').addEventListener('click',()=>fileInput.click());
$('dropzone').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fileInput.click();}});
for(const kind of ['dragenter','dragover','dragleave','drop'])$('dropzone').addEventListener(kind,e=>{e.preventDefault();$('dropzone').classList.toggle('drag',kind==='dragenter'||kind==='dragover');if(kind==='drop')select([...e.dataTransfer.files].find(f=>/\.(mp4|webm|mov|mkv)$/i.test(f.name)||f.type.startsWith('video/')));});
$('clearButton').addEventListener('click',reset);
$('cancelButton').addEventListener('click',()=>{cancel=true;video.pause();$('cancelButton').disabled=true;status(0,'Cancelando…')});
function bitrates(){const w=video.videoWidth,h=video.videoHeight;const fps=30;const factor={small:0.047,balanced:0.082,quality:0.14}[$('modeSelect').value];return Math.round(Math.max(170000,Math.min(12000000,w*h*fps*factor)));}
async function validate(blob,expectedSeconds,expectAudio){
  const url=URL.createObjectURL(blob),test=document.createElement('video');test.preload='auto';test.muted=true;test.playsInline=true;test.src=url;
  try{
    if(test.readyState<1)await waitFor(test,'loadedmetadata',16000);
    // Chrome MediaRecorder WebM often reports Infinity until a seek determines its end.
    let duration=test.duration;
    if(!isFinite(duration)){
      const seek=waitFor(test,'seeked',12000);test.currentTime=1e9;await seek;duration=test.currentTime;
    }
    if(!isFinite(duration)||duration<=0)throw new Error('No se pudo verificar la duración del archivo de salida. No se habilita la descarga.');
    if(Math.abs(duration-expectedSeconds)>Math.max(1.6,expectedSeconds*0.025))throw new Error(`Archivo incompleto: original ${expectedSeconds.toFixed(2)} s, resultado ${duration.toFixed(2)} s. No se habilita la descarga.`);
    const nearEnd=Math.max(0,expectedSeconds-1.4);
    if(test.currentTime>nearEnd+0.3||test.currentTime<nearEnd-0.3){const seek=waitFor(test,'seeked',12000);test.currentTime=nearEnd;await seek;}
    if(test.currentTime<nearEnd-0.4||test.readyState<2)throw new Error('No se pudo comprobar la decodificación del final del video.');
    // Existence of an output audio track is checked when the API exposes it.
    if(expectAudio && test.audioTracks && test.audioTracks.length===0)throw new Error('La salida perdió la pista de audio.');
    return {duration,outputAudioConfirmed:!!(test.audioTracks&&test.audioTracks.length>0)};
  }finally{test.pause();test.removeAttribute('src');test.load();URL.revokeObjectURL(url);}
}
async function compress(){
 if(recording||!file||!codec)return;
 recording=true;cancel=false;start.disabled=true;show('statusBox');show('errorBox',false);resetResult();show('resultBox',false);$('cancelButton').disabled=false;
 const expected=video.duration;let stream=null,rec=null,tick=null;
 try{
  video.pause();video.controls=false;video.muted=false;
  if(video.currentTime>0.01){const p=waitFor(video,'seeked');video.currentTime=0;await p;}
  status(0,'Preparando captura…','Esta versión conserva el video completo y su audio; mantené la pestaña visible.');
  stream=video.captureStream();
  // Capture from the media element directly instead of a canvas; this keeps
  // video and audio on the same timeline and avoids silent WebAudio tracks.
  await video.play();
  const limit=Date.now()+2500;
  while(stream.getVideoTracks().length===0&&Date.now()<limit)await sleep(80);
  if(stream.getVideoTracks().length===0)throw new Error('No fue posible capturar la pista de video.');
  const audioCount=stream.getAudioTracks().length;
  if(!audioCount)throw new Error('No se detectó audio en la fuente. Para evitar eliminar sonido accidentalmente, no se generará un archivo silencioso. Probá un MP4 con audio compatible en Chrome/Edge.');
  const chunks=[];
  rec=new MediaRecorder(stream,{mimeType:codec.mime,videoBitsPerSecond:bitrates(),audioBitsPerSecond:96000});
  const done=new Promise((resolve,reject)=>{rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};rec.onerror=e=>reject(new Error('Error del codificador: '+(e.error?.message||'desconocido')));rec.onstop=resolve;});
  // Start without pausing or seeking again: doing so can detach captured tracks.
  rec.start(1000);
  tick=setInterval(()=>{const p=video.currentTime/expected*100;status(Math.min(99,p),'Comprimiendo…',`${video.currentTime.toFixed(1)} / ${expected.toFixed(1)} s · ${codec.name} · audio detectado`);},300);
  await new Promise((resolve,reject)=>{
    const deadline=Date.now()+Math.max(25000, expected*3000+20000);
    const watchdog=setInterval(()=>{
      if(cancel||video.ended||video.currentTime>=expected-0.10){clearInterval(watchdog);resolve();}
      else if(rec.state==='inactive'){clearInterval(watchdog);reject(new Error('La grabación se detuvo antes de terminar.'));}
      else if(Date.now()>deadline){clearInterval(watchdog);reject(new Error('La reproducción tardó demasiado o se detuvo antes del final.'));}
    },100);
  });
  if(cancel)throw new Error('Proceso cancelado.');
  await sleep(350);if(rec.state!=='inactive')rec.stop();await done;
  const output=new Blob(chunks,{type:rec.mimeType||codec.mime});if(output.size<1000)throw new Error('El codificador produjo un archivo vacío.');
  status(99,'Verificando duración…','La descarga solo se habilita si el archivo conserva la duración completa.');
  const validation=await validate(output,expected,true);
  outputURL=URL.createObjectURL(output);$('downloadLink').href=outputURL;$('downloadLink').download=file.name.replace(/\.[^.]+$/,'')+'_NovaShrink_v04.'+codec.ext;
  $('originalSize').textContent=size(file.size);$('compressedSize').textContent=size(output.size);
  const pct=100*(1-output.size/file.size);$('reduction').textContent=(pct>=0?'-':'+')+Math.abs(pct).toFixed(1)+'%';$('reduction').style.color=pct>=0?'#65e3bb':'#ffab9b';
  $('resultMessage').textContent=`Duración verificada: ${validation.duration.toFixed(2)} s / ${expected.toFixed(2)} s. Audio capturado (${audioCount} pista). ${pct>=0?'Reducción':'Aumento'}: ${Math.abs(pct).toFixed(1)}%. Esta versión no garantiza superioridad frente a AV1.`;
  status(100,'Archivo validado');show('resultBox');
 }catch(e){err(e.message||String(e));status(0,'No se completó la compresión');}
 finally{clearInterval(tick);try{if(rec?.state!=='inactive')rec.stop()}catch{};try{stream?.getTracks().forEach(t=>t.stop())}catch{};video.pause();video.muted=true;video.controls=true;recording=false;start.disabled=!file||!codec;$('cancelButton').disabled=true;}
}
start.addEventListener('click',compress);
window.addEventListener('beforeunload',()=>{if(outputURL)URL.revokeObjectURL(outputURL);if(inputURL)URL.revokeObjectURL(inputURL)});
