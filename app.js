'use strict';
// NovaShrink Web v0.3: local real-time browser video re-encoder.
// No files are sent over the network. It does NOT implement a neural codec.
const $ = (id) => document.getElementById(id);
const fileInput = $('fileInput');
const sourceVideo = $('sourceVideo');
const dropzone = $('dropzone');
const startButton = $('startButton');
const statusBox = $('statusBox');
let selectedFile = null;
let inputURL = null;
let outputURL = null;
let cancelRequested = false;
let running = false;
let recorder = null;
let audioContext = null;
let canvasStream = null;
let raf = 0;
let durationTimer = null;

function readableSize(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0; let value = bytes;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
function show(id, visible = true) { $(id).classList.toggle('hidden', !visible); }
function reportError(message) { $('errorBox').textContent = message; show('errorBox'); }
function clearError() { show('errorBox', false); }
function updateProgress(pct, msg) {
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  $('progressBar').style.width = `${value}%`;
  $('percentage').textContent = `${value}%`;
  $('statusText').textContent = msg;
}
function chooseMimeType() {
  if (typeof MediaRecorder === 'undefined') return null;
  const options = [
    {mime:'video/webm;codecs=vp9,opus', ext:'webm', video:'VP9'},
    {mime:'video/webm;codecs=vp8,opus', ext:'webm', video:'VP8'},
    {mime:'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext:'mp4', video:'H.264'},
    {mime:'video/webm', ext:'webm', video:'WebM'},
    {mime:'video/mp4', ext:'mp4', video:'H.264'}
  ];
  return options.find(x => MediaRecorder.isTypeSupported(x.mime)) || null;
}
const chosen = chooseMimeType();
$('featureStatus').textContent = chosen ? `Salida disponible: ${chosen.video}` : 'Este navegador no admite la codificación necesaria';
$('codecNote').textContent = chosen ? `Códec disponible: ${chosen.video}. La grabación se realiza en tiempo real, a una resolución máxima de 1080p.` : 'Tu navegador no ofrece un codificador compatible; probá Chrome o Edge actualizado.';

function disposeResult() { if (outputURL) URL.revokeObjectURL(outputURL); outputURL = null; show('resultBox', false); }
function releaseFile() {
  disposeResult();
  if (inputURL) URL.revokeObjectURL(inputURL);
  inputURL = null; selectedFile = null; fileInput.value = '';
  sourceVideo.removeAttribute('src'); sourceVideo.load();
  show('sourceVideo', false); show('fileInfo', false); show('dropzone');
  startButton.disabled = true; clearError();
}
async function selectFile(file) {
  if (running || !file) return;
  releaseFile();
  selectedFile = file;
  inputURL = URL.createObjectURL(file);
  sourceVideo.src = inputURL;
  sourceVideo.muted = true;
  sourceVideo.controls = true;
  $('fileName').textContent = file.name;
  $('fileMeta').textContent = readableSize(file.size) + ' · comprobando video…';
  show('dropzone', false); show('fileInfo'); show('sourceVideo');
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error('No se pudo leer este formato de video.')); }, 12000);
      function cleanup(){clearTimeout(timer);sourceVideo.removeEventListener('loadedmetadata', done);sourceVideo.removeEventListener('error', fail);}
      function done(){cleanup();resolve();}
      function fail(){cleanup();reject(new Error('El navegador no puede decodificar este archivo. Probá con MP4 (H.264) o WebM.'));}
      sourceVideo.addEventListener('loadedmetadata',done);sourceVideo.addEventListener('error',fail);
      if (sourceVideo.readyState >= 1) done();
    });
    const d = sourceVideo.duration;
    if (!Number.isFinite(d) || d <= 0) throw new Error('La duración de este video no está disponible.');
    const min = Math.floor(d/60), sec = String(Math.floor(d%60)).padStart(2,'0');
    $('fileMeta').textContent = `${readableSize(file.size)} · ${min}:${sec} · ${sourceVideo.videoWidth}×${sourceVideo.videoHeight}`;
    startButton.disabled = !chosen;
    if (!chosen) reportError('Este navegador no admite la grabación de video. Probá la última versión de Chrome o Edge.');
  } catch (err) { reportError(err.message); startButton.disabled = true; }
}
fileInput.addEventListener('change', e => selectFile(e.target.files[0]));
$('chooseButton').addEventListener('click', e => { e.stopPropagation(); fileInput.click(); });
dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') {e.preventDefault();fileInput.click();} });
for (const type of ['dragenter','dragover']) dropzone.addEventListener(type, e=>{e.preventDefault();dropzone.classList.add('drag');});
for (const type of ['dragleave','drop']) dropzone.addEventListener(type, e=>{e.preventDefault();dropzone.classList.remove('drag');});
dropzone.addEventListener('drop',e=>selectFile(Array.from(e.dataTransfer.files).find(x=>x.type.startsWith('video/') || /\.(mp4|mkv|mov|webm)$/i.test(x.name))));
$('clearButton').addEventListener('click',releaseFile);

function getConfig(w,h) {
  const limitChoice = $('resolutionSelect').value;
  const maxHeight = limitChoice === 'source' ? 1080 : Number(limitChoice);
  const scale = Math.min(1, maxHeight / h, 1920 / w);
  const width = Math.max(2, Math.floor(w*scale/2)*2);
  const height = Math.max(2, Math.floor(h*scale/2)*2);
  const pixels = width * height;
  const fps = Number($('fpsSelect').value);
  // Modest target bitrates for browser encoding. The actual encoder may differ.
  const factors = {small: 0.045, balanced:0.075, quality:0.13};
  const bitrate = Math.round(Math.max(160000,Math.min(12000000, pixels * fps * factors[$('modeSelect').value])));
  return {width,height,fps,bitrate};
}
function waitEvent(target, name, timeout=10000){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{clear();reject(new Error(`Tiempo agotado esperando ${name}.`));},timeout);
    const done=()=>{clear();resolve();}; const fail=()=>{clear();reject(new Error('Error al preparar la reproducción.'));};
    function clear(){clearTimeout(timer);target.removeEventListener(name,done);target.removeEventListener('error',fail);}
    target.addEventListener(name,done,{once:true});target.addEventListener('error',fail,{once:true});
  });
}
async function cleanupTracks(stream) {
  try{stream?.getTracks().forEach(track=>track.stop());}catch{}
  if (canvasStream){try{canvasStream.getTracks().forEach(track=>track.stop());}catch{}canvasStream=null;}
  if (audioContext){try{await audioContext.close();}catch{}audioContext=null;}
  if (durationTimer){clearInterval(durationTimer);durationTimer=null;}
  if (raf){cancelAnimationFrame(raf);raf=0;}
  try{sourceVideo.pause();sourceVideo.muted=true;sourceVideo.controls=true;}catch{}
}
async function compress() {
  if (running || !selectedFile || !chosen) return;
  running=true;cancelRequested=false;
  startButton.disabled=true;
  show('statusBox');show('resultBox',false);clearError();disposeResult();
  $('cancelButton').disabled=false;
  $('statusHint').textContent='Mantené esta pestaña abierta y visible. El proceso transcurre en tiempo real.';
  updateProgress(0,'Preparando video…');
  let stream=null;
  try {
    if (!('captureStream' in HTMLCanvasElement.prototype)) throw new Error('Este navegador no permite capturar los fotogramas. Usá Chrome o Edge actualizado.');
    sourceVideo.pause();sourceVideo.controls=false;sourceVideo.muted=true;
    if (sourceVideo.currentTime > 0.05) {
      const seek=waitEvent(sourceVideo,'seeked');sourceVideo.currentTime=0;await seek;
    }
    const config=getConfig(sourceVideo.videoWidth,sourceVideo.videoHeight);
    const canvas=document.createElement('canvas');canvas.width=config.width;canvas.height=config.height;
    const context=canvas.getContext('2d',{alpha:false});
    if (!context) throw new Error('No se pudo inicializar el procesamiento gráfico.');
    context.fillStyle='#000';context.fillRect(0,0,canvas.width,canvas.height);
    canvasStream=canvas.captureStream(config.fps);
    stream=new MediaStream(canvasStream.getVideoTracks());
    let hasAudio=false;
    try {
      const AudioCtx=window.AudioContext||window.webkitAudioContext;
      if (AudioCtx) {
        audioContext=new AudioCtx();
        const source=audioContext.createMediaElementSource(sourceVideo);
        const dest=audioContext.createMediaStreamDestination();
        source.connect(dest);
        // Avoid playing the sound locally, while retaining it in the recording.
        const silent=audioContext.createGain();silent.gain.value=0;source.connect(silent);silent.connect(audioContext.destination);
        dest.stream.getAudioTracks().forEach(track=>stream.addTrack(track));
        hasAudio=dest.stream.getAudioTracks().length>0;
        await audioContext.resume();
      }
    } catch (audioErr) {
      // The video can still be processed without an audio channel.
      console.warn('Audio unavailable:',audioErr);
    }
    const chunks=[];
    try {recorder=new MediaRecorder(stream,{mimeType:chosen.mime,videoBitsPerSecond:config.bitrate,audioBitsPerSecond:96000});}
    catch(err){throw new Error('No fue posible iniciar el codificador. Probá con Chrome o Edge actualizados.');}
    const finalization=new Promise((resolve,reject)=>{
      recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
      recorder.onerror=e=>reject(new Error('Falló la codificación: '+(e.error?.message||'error del navegador')));
      recorder.onstop=()=>resolve();
    });
    let lastDraw=0;
    const interval=1000/config.fps;
    function draw(now){
      if(!running||cancelRequested||sourceVideo.ended)return;
      if(now-lastDraw>=interval-2){
        try{context.drawImage(sourceVideo,0,0,config.width,config.height);}catch{}
        lastDraw=now;
      }
      raf=requestAnimationFrame(draw);
    }
    recorder.start(1000);
    sourceVideo.muted=false; // Mute is applied via the zero-gain audio node, preserving recorded audio.
    try{await sourceVideo.play();}catch{throw new Error('No se pudo iniciar la reproducción del video. Interactuá con la página y volvé a intentar.');}
    raf=requestAnimationFrame(draw);
    durationTimer=setInterval(()=>{
      const pct=sourceVideo.duration?100*sourceVideo.currentTime/sourceVideo.duration:0;
      updateProgress(Math.min(99,pct),'Comprimiendo…');
      $('statusHint').textContent=`${config.width}×${config.height} · ${config.fps} FPS · ${chosen.video}${hasAudio?' · audio incluido':' · audio no disponible'}. No cierres esta pestaña.`;
    },300);
    await new Promise(resolve => {
      const tick = setInterval(() => {
        if (cancelRequested || sourceVideo.ended) { clearInterval(tick); resolve(); }
      }, 150);
    });
    if(recorder.state!=='inactive')recorder.stop();
    await finalization;
    if(cancelRequested) { updateProgress(0,'Cancelado'); return; }
    const output=new Blob(chunks,{type:recorder.mimeType||chosen.mime});
    if(!output.size)throw new Error('El navegador produjo un archivo vacío.');
    outputURL=URL.createObjectURL(output);
    const base=selectedFile.name.replace(/\.[^.]+$/,'');
    $('downloadLink').href=outputURL;
    $('downloadLink').download=base+'_NovaShrink.'+chosen.ext;
    $('originalSize').textContent=readableSize(selectedFile.size);
    $('compressedSize').textContent=readableSize(output.size);
    const pct=(1-output.size/selectedFile.size)*100;
    $('reduction').textContent=(pct>=0?'-':'+')+Math.abs(pct).toFixed(1)+'%';
    $('reduction').style.color=pct>=0?'#65e3bb':'#ffab9b';
    $('resultMessage').textContent=pct>=0?`Reducción de ${pct.toFixed(1)}% frente al archivo original. Esto no compara la calidad con AV1.`:`El nuevo video resultó ${Math.abs(pct).toFixed(1)}% más grande que el original. Probá «Máxima reducción» o una resolución menor.`;
    updateProgress(100,'Compresión finalizada');show('resultBox');
  } catch(err) {
    if(!cancelRequested)reportError(err.message||String(err));
    $('statusText').textContent=cancelRequested?'Cancelado':'No se pudo comprimir';
  } finally {
    try{if(recorder?.state!=='inactive')recorder.stop();}catch{}
    await cleanupTracks(stream);
    recorder=null;running=false;startButton.disabled=!selectedFile||!chosen;
    $('cancelButton').disabled=true;
  }
}
startButton.addEventListener('click',compress);
$('cancelButton').addEventListener('click',()=>{cancelRequested=true;sourceVideo.pause();$('cancelButton').disabled=true;$('statusText').textContent='Cancelando…';});
window.addEventListener('beforeunload',()=>{if(outputURL)URL.revokeObjectURL(outputURL);if(inputURL)URL.revokeObjectURL(inputURL);});
