import {muxWebM} from './webm-writer.js';

export async function checkWebCodecs(){
 if(!globalThis.VideoEncoder||!globalThis.AudioEncoder||!globalThis.AudioData||!globalThis.VideoFrame)return {ok:false,reason:'WebCodecs VideoEncoder/AudioEncoder no está disponible en este navegador.'};
 const probes=[['vp09.00.10.08','V_VP9'],['vp8','V_VP8']];
 for(const [codec,webmCodec] of probes){
  try {const x=await VideoEncoder.isConfigSupported({codec,width:640,height:360,bitrate:800000,framerate:25});
   if(x.supported){const a=await AudioEncoder.isConfigSupported({codec:'opus',sampleRate:48000,numberOfChannels:2,bitrate:112000});if(a.supported)return {ok:true,codec,webmCodec};}
  }catch(_){}
 }
 return {ok:false,reason:'Tu Chrome no admite la combinación WebCodecs VP9/VP8 y Opus requerida.'};
}

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const raceTimeout=(p,ms,message)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(Error(message)),ms))]);
async function makeAudio(file,signal,notify){
 const audioContext=new (window.AudioContext||window.webkitAudioContext)({sampleRate:48000});
 try{
  const buffer=await audioContext.decodeAudioData(await file.arrayBuffer());
  if(signal.aborted)throw Error('Cancelado');
  // Keep channel count within Opus WebM support. For now, mono/stereo only.
  const channels=Math.min(2,buffer.numberOfChannels);
  if(!channels)throw Error('El archivo no contiene una pista de audio decodificable.');
  const pcm=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  const packets=[];let encodeError=null;
  const encoder=new AudioEncoder({output:chunk=>{const a=new Uint8Array(chunk.byteLength);chunk.copyTo(a);packets.push({type:'audio',timestamp:chunk.timestamp,duration:chunk.duration??20000,data:a,key:true});},error:e=>{encodeError=e;}});
  encoder.configure({codec:'opus',sampleRate:buffer.sampleRate,numberOfChannels:channels,bitrate:112000});
  try{
   const chunkFrames=960; // 20ms at 48k; final packet padded with silence.
   for(let i=0;i<buffer.length;i+=chunkFrames){
    if(signal.aborted)throw Error('Cancelado');
    const data=new Float32Array(channels*chunkFrames);
    for(let ch=0;ch<channels;ch++)data.set(pcm[ch].subarray(i,Math.min(buffer.length,i+chunkFrames)),ch*chunkFrames);
    const a=new AudioData({format:'f32-planar',sampleRate:buffer.sampleRate,numberOfFrames:chunkFrames,numberOfChannels:channels,timestamp:Math.round(i/buffer.sampleRate*1e6),data});
    encoder.encode(a);a.close();
    if(encoder.encodeQueueSize>24)await encoder.flush();
   }
   await encoder.flush();if(encodeError)throw encodeError;
  }finally{encoder.close();}
  notify?.(`Audio procesado: ${channels} canales, ${packets.length} paquetes.`);
  return {packets,channels,duration:buffer.duration};
 }catch(e){throw Error('No se pudo extraer y codificar el audio sin pérdidas de sincronización: '+(e.message||e));}
 finally{await audioContext.close();}
}

/** Encode a browser-decodable video with explicit frame timestamps and Opus audio.
 * Uses requestVideoFrameCallback for source extraction; rejects if too many input frames are missed.
 * Browser rendering may drop frames: this is guarded, not a frame-perfect demuxer.
 */
export async function compressWebCodecs({file,video,width,height,duration,expectedFrames,bitrate,playbackRate=0.75,onProgress=()=>{},signal,codec='vp09.00.10.08',webmCodec='V_VP9'}){
 if(!video.requestVideoFrameCallback)throw Error('Chrome no ofrece requestVideoFrameCallback.');
 if(!Number.isFinite(expectedFrames)||expectedFrames<1)throw Error('No se pudo determinar la cantidad original de fotogramas.');
 const fps=expectedFrames/duration;
 if(fps<1||fps>120)throw Error(`Frecuencia de cuadros no admitida: ${fps.toFixed(2)} FPS.`);
 const videoSupport=await VideoEncoder.isConfigSupported({codec,width,height,bitrate,framerate:fps,latencyMode:'quality'});
 if(!videoSupport.supported)throw Error('WebCodecs no admite la codificación '+codec+' a esta resolución.');
 const audio=await makeAudio(file,signal,m=>onProgress(8,'Preparando audio',m));
 if(Math.abs(audio.duration-duration)>Math.max(.7,duration*.02))throw Error(`Audio con duración ${audio.duration.toFixed(2)} s frente a ${duration.toFixed(2)} s. Se rechaza por posible desincronización.`);
 const packets=[...audio.packets];let encodeError=null;
 const encoder=new VideoEncoder({output:(chunk)=>{const a=new Uint8Array(chunk.byteLength);chunk.copyTo(a);packets.push({type:'video',timestamp:chunk.timestamp,duration:chunk.duration??Math.round(1e6/fps),data:a,key:chunk.type==='key'});},error:e=>{encodeError=e;}});
 encoder.configure({codec,width,height,bitrate,framerate:fps,latencyMode:'quality'});
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('No se pudo crear la superficie para los fotogramas.');
 let captured=0,missing=0,seen=0,firstMediaTime=null,lastIndex=-1,callbackId=null,ended=false,failed=null,lastCanvasReady=false;
 const tsFor=i=>Math.round(i*duration*1e6/expectedFrames);
 let wakeResolve;const done=new Promise(r=>{wakeResolve=r;});
 const addFrame=(index,key=false)=>{
  const frame=new VideoFrame(canvas,{timestamp:tsFor(index),duration:Math.max(1,tsFor(index+1)-tsFor(index))});
  encoder.encode(frame,{keyFrame:key||index%Math.max(1,Math.round(fps*4))===0});frame.close();captured++;
 };
 const frameCallback=(now,meta)=>{
  if(ended||signal.aborted)return;
  try{
   seen++;
   if(firstMediaTime===null)firstMediaTime=meta.mediaTime;
   let index=Math.round(meta.mediaTime*fps);
   if(index<0)return;
   index=Math.min(expectedFrames-1,index);
   if(index<=lastIndex){callbackId=video.requestVideoFrameCallback(frameCallback);return;}
   if(lastCanvasReady){for(let i=lastIndex+1;i<index;i++){addFrame(i);missing++;}}
   ctx.drawImage(video,0,0,width,height);lastCanvasReady=true;
   if(lastIndex===-1 && index>0){for(let i=0;i<index;i++){addFrame(i);missing++;}}
   addFrame(index);lastIndex=index;
   if(encoder.encodeQueueSize>60){ // Never accumulate unbounded GPU memory.
    failed=Error('El codificador no puede seguir el ritmo de captura (cola de fotogramas saturada).');ended=true;wakeResolve();return;
   }
   onProgress(10+Math.min(70,70*captured/expectedFrames),'Codificando video',`${captured}/${expectedFrames} fotogramas · faltantes reconstruidos ${missing}`);
   callbackId=video.requestVideoFrameCallback(frameCallback);
  }catch(e){failed=e;ended=true;wakeResolve();}
 };
 const endedFn=()=>{ended=true;wakeResolve();};
 const errorFn=()=>{failed=Error('Error de reproducción del video original.');ended=true;wakeResolve();};
 const abortedFn=()=>{ended=true;wakeResolve();};
 video.pause();video.muted=true;video.controls=false;
 try{
  if(Math.abs(video.currentTime)>0.035){await new Promise((resolve,reject)=>{let t=setTimeout(()=>reject(Error('No se pudo regresar al principio del video.')),12000);video.addEventListener('seeked',()=>{clearTimeout(t);resolve();},{once:true});video.currentTime=0;});}
  video.playbackRate=playbackRate;
  video.addEventListener('ended',endedFn,{once:true});video.addEventListener('error',errorFn,{once:true});signal.addEventListener('abort',abortedFn,{once:true});
  callbackId=video.requestVideoFrameCallback(frameCallback);
  await video.play();
  await raceTimeout(done,Math.max(25000,duration/playbackRate*3000),'Se agotó el tiempo de procesamiento de fotogramas.');
  if(signal.aborted)throw Error('Proceso cancelado.');
  if(failed)throw failed;
  if(!lastCanvasReady)throw Error('El navegador no entregó fotogramas.');
  // Last frame has display duration; use the last decoded frame for exact output count.
  for(let i=lastIndex+1;i<expectedFrames;i++){addFrame(i);missing++;}
  const maxMissing=Math.max(2,Math.ceil(expectedFrames*.01));
  if(missing>maxMissing)throw Error(`Captura incompleta: se perdieron ${missing} fotogramas de ${expectedFrames} (máximo ${maxMissing}). No se exporta un video reconstruido artificialmente.`);
  onProgress(85,'Terminando codificación','Codificando los últimos fotogramas…');
  await encoder.flush();if(encodeError)throw encodeError;
  const videoCount=packets.filter(x=>x.type==='video').length;
  if(videoCount!==expectedFrames)throw Error(`WebCodecs emitió ${videoCount} fotogramas frente a ${expectedFrames} esperados.`);
  if(!packets.some(x=>x.type==='audio'))throw Error('No se codificó la pista de audio.');
  onProgress(92,'Multiplexando video y audio','Construyendo archivo WebM con tiempos controlados…');
  const blob=muxWebM({packets,width,height,channels:audio.channels,durationSeconds:duration,codec:webmCodec});
  return {blob,telemetry:{engine:'WebCodecs 0.9',codec,sourceFrames:expectedFrames,encodedFrames:videoCount,missingSourceFrames:missing,sourceCallbacks:seen,playbackRate,audioPackets:audio.packets.length,audioDuration:audio.duration}};
 }finally{
  ended=true;if(callbackId!==null)video.cancelVideoFrameCallback(callbackId);
  video.removeEventListener('ended',endedFn);video.removeEventListener('error',errorFn);signal.removeEventListener('abort',abortedFn);
  video.pause();video.playbackRate=1;video.muted=true;video.controls=true;
  encoder.close();
 }
}
