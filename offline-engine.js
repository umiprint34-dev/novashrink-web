// NovaShrink Lab 0.9.1.1 — progressive MP4 extraction and WebCodecs backpressure.
// No captureStream, no video playback and no whole-input-file decoding.
import {openMp4,readSample} from './mp4-demux.js?v=0911';
import {muxWebM} from './webm-writer.js?v=0911';
const MICROS=1000000;
const aborted=signal=>{if(signal?.aborted)throw Error('Proceso cancelado.');};
const fmt=e=>String(e?.message||e);
const yieldUI=()=>new Promise(r=>setTimeout(r,0));
async function waitForDecoder(decoder,limit,signal){let start=performance.now();while(decoder.decodeQueueSize>=limit){aborted(signal);if(performance.now()-start>60000)throw Error('El decodificador no libera su cola en 60 segundos.');await new Promise(r=>setTimeout(r,12));}}

export async function probeMp4Offline(file){
 const mp4=await openMp4(file);
 for(const [kind,track,klass] of [['video',mp4.video,VideoDecoder],['audio',mp4.audio,AudioDecoder]]){
  if(typeof klass==='undefined')throw Error('El navegador no dispone de '+kind+'Decoder.');
  const conf={codec:track.codec,description:track.description,...(kind==='audio'?{sampleRate:track.sampleRate,numberOfChannels:track.numberOfChannels}:{})};const probe=await klass.isConfigSupported(conf);
  if(!probe.supported)throw Error('El decodificador no admite '+track.codec+'.');
 }
 return mp4;
}
function audioFeed({encoder,packets,signal}){
 let channels=2,filled=0,totalOutput=0,decodedFrames=0,lastDecodedEnd=0,totalInputSamples=0,totalResampledSamples=0;
 const pcm=new Float32Array(960*2);let sampleRate=48000;
 function emit(){const data=new Float32Array(channels*960);for(let ch=0;ch<channels;ch++)data.set(pcm.subarray(ch*960,ch*960+960),ch*960);const packet=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:960,numberOfChannels:channels,timestamp:Math.round(totalOutput/48000*MICROS),data});encoder.encode(packet);packet.close();totalOutput+=960;filled=0;pcm.fill(0);}
 function receive(decoded){
  try{
   aborted(signal);
   sampleRate=decoded.sampleRate;const sourceChannels=Math.min(2,decoded.numberOfChannels);
   if(sourceChannels<1)throw Error('Pista de audio sin canales.');
   const source=Array.from({length:sourceChannels},(_,c)=>{const dst=new Float32Array(decoded.numberOfFrames);decoded.copyTo(dst,{planeIndex:c,format:'f32-planar'});return dst;});
   const wanted=Math.round((totalInputSamples+decoded.numberOfFrames)*48000/sampleRate);
   const targetCount=wanted-totalResampledSamples;
   for(let i=0;i<targetCount;i++){
    const pos=Math.max(0,Math.min(decoded.numberOfFrames-1,(totalResampledSamples+i)*sampleRate/48000-totalInputSamples));
    const lo=Math.floor(pos),hi=Math.min(decoded.numberOfFrames-1,lo+1),frac=pos-lo;
    for(let c=0;c<channels;c++)pcm[c*960+filled]=source[Math.min(c,sourceChannels-1)][lo]*(1-frac)+source[Math.min(c,sourceChannels-1)][hi]*frac;
    if(++filled===960)emit();
   }
   totalInputSamples+=decoded.numberOfFrames;totalResampledSamples+=targetCount;
   decodedFrames+=decoded.numberOfFrames;lastDecodedEnd=Math.max(lastDecodedEnd,decoded.timestamp+decoded.duration);
  }finally{decoded.close();}
 }
 function finish(){if(filled)emit();return {channels,decodedFrames,audioDuration:lastDecodedEnd/MICROS,packetCount:packets.filter(x=>x.type==='audio').length};}
 return {receive,finish};
}
export async function compressMp4Offline({file,width,height,duration,expectedFrames,bitrate,signal,onProgress=()=>{},videoCodec='vp09.00.10.08',webmCodec='V_VP9',mp4:nullMp4=null}){
 aborted(signal);
 const tracks=nullMp4||await probeMp4Offline(file);
 const {video:srcVideo,audio:srcAudio}=tracks;
 if(srcVideo.sizes.length!==expectedFrames)throw Error(`El índice MP4 indica ${srcVideo.sizes.length} cuadros y la auditoría original ${expectedFrames}.`);
 const packets=[];let videoError=null,audioError=null;
 const fps=expectedFrames/duration;
 const encoderConf={codec:videoCodec,width,height,bitrate,framerate:fps,latencyMode:'quality'};
 const supported=await VideoEncoder.isConfigSupported(encoderConf);if(!supported.supported)throw Error('El codificador VP9/VP8 no admite esta configuración.');
 const videoEncoder=new VideoEncoder({output:chunk=>{const b=new Uint8Array(chunk.byteLength);chunk.copyTo(b);packets.push({type:'video',timestamp:chunk.timestamp,duration:chunk.duration||Math.round(MICROS/fps),data:b,key:chunk.type==='key'});},error:e=>{videoError=e;}});
 const audioEncoder=new AudioEncoder({output:chunk=>{const b=new Uint8Array(chunk.byteLength);chunk.copyTo(b);packets.push({type:'audio',timestamp:chunk.timestamp,duration:chunk.duration??20000,data:b,key:true});},error:e=>{audioError=e;}});
 let decodedVideo=0,lastVideoTs=-1,peakVideoQueue=0,peakAudioQueue=0,videoFlushes=0,audioFlushes=0;
 const videoDecoder=new VideoDecoder({output:frame=>{
   try{aborted(signal);const ts=Math.max(lastVideoTs+1,Math.max(0,frame.timestamp));lastVideoTs=ts;const wrapped=new VideoFrame(frame,{timestamp:ts,duration:Math.max(1,Math.round(MICROS/fps))});
    videoEncoder.encode(wrapped,{keyFrame:decodedVideo%Math.max(1,Math.round(fps*4))===0});wrapped.close();decodedVideo++;peakVideoQueue=Math.max(peakVideoQueue,videoEncoder.encodeQueueSize);
   }catch(e){videoError=e;}finally{frame.close();}
  },error:e=>{videoError=e;}});
 
 try{
  videoEncoder.configure(encoderConf);
  videoDecoder.configure({codec:srcVideo.codec,description:srcVideo.description,optimizeForLatency:false});
  onProgress(4,'Video','Decodificando H.264 por muestras, sin reproducción en tiempo real.');
  for(let i=0;i<srcVideo.sizes.length;i++){
   aborted(signal);if(videoError)throw videoError;
   const data=await readSample(file,srcVideo,i);
   const timestamp=Math.round((srcVideo.dts[i]+srcVideo.cts[i])*MICROS/srcVideo.timescale);
   videoDecoder.decode(new EncodedVideoChunk({type:!srcVideo.keySet||srcVideo.keySet.has(i)?'key':'delta',timestamp:Math.max(0,timestamp),data}));
   // Decoder produces ordered decoded frames. Stop feeding when the encoder is busy.
   if(videoDecoder.decodeQueueSize>=8)await waitForDecoder(videoDecoder,4,signal);
   if(videoError)throw videoError;
   if(videoEncoder.encodeQueueSize>=8){await videoEncoder.flush();videoFlushes++;}
   if(i%240===0)await yieldUI();
   if(i%240===0)onProgress(5+65*i/srcVideo.sizes.length,'Video',`${i}/${srcVideo.sizes.length} muestras · cola ${videoEncoder.encodeQueueSize}`);
  }
  await videoDecoder.flush();if(videoError)throw videoError;
  await videoEncoder.flush();videoFlushes++;if(videoError)throw videoError;
  if(decodedVideo!==expectedFrames)throw Error(`El decodificador produjo ${decodedVideo} fotogramas de ${expectedFrames}; no se exporta.`);
  onProgress(73,'Audio','Extrayendo AAC y convirtiendo progresivamente a Opus.');
  audioEncoder.configure({codec:'opus',sampleRate:48000,numberOfChannels:2,bitrate:112000});
  let channels=2;const {receive,finish}=audioFeed({encoder:audioEncoder,packets,signal});
  const decoder=new AudioDecoder({output:receive,error:e=>{audioError=e;}});
  try{
   decoder.configure({codec:srcAudio.codec,description:srcAudio.description,sampleRate:srcAudio.sampleRate,numberOfChannels:srcAudio.numberOfChannels});
   for(let i=0;i<srcAudio.sizes.length;i++){
    aborted(signal);if(audioError)throw audioError;
    const data=await readSample(file,srcAudio,i);
    const timestamp=Math.round(srcAudio.dts[i]*MICROS/srcAudio.timescale);
    decoder.decode(new EncodedAudioChunk({type:'key',timestamp,data}));
    if(decoder.decodeQueueSize>=24||audioEncoder.encodeQueueSize>16||i%64===63){
     await decoder.flush();if(audioError)throw audioError;
     if(audioEncoder.encodeQueueSize>12){await audioEncoder.flush();audioFlushes++;}
    }
    if(i%3000===0){onProgress(73+17*i/srcAudio.sizes.length,'Audio',`${i}/${srcAudio.sizes.length} muestras AAC`);await yieldUI();}
   }
   await decoder.flush();if(audioError)throw audioError;
   const a=finish();channels=a.channels;
   // Our audio encoder config requests stereo. Mono sources are upmixed inside audioFeed in v0.9.1.
   await audioEncoder.flush();audioFlushes++;
   if(audioError)throw audioError;
   if(Math.abs(a.audioDuration-duration)>Math.max(1,duration*.005))throw Error(`Duración AAC ${a.audioDuration.toFixed(2)} s frente a video ${duration.toFixed(2)} s; posible desincronización.`);
   if(!packets.some(p=>p.type==='audio'))throw Error('No se produjo audio Opus.');
   onProgress(94,'Generando WebM','Construcción por clusters de tamaño limitado.');
   const blob=muxWebM({packets,width,height,channels:2,durationSeconds:duration,codec:webmCodec});
   return {blob,telemetry:{engine:'WebCodecs MP4 por muestras 0.9.1',codec:videoCodec,sourceFrames:expectedFrames,encodedFrames:decodedVideo,missingSourceFrames:0,videoFlushes,audioFlushes,peakVideoQueue,peakAudioQueue,audioPackets:a.packetCount,audioDuration:a.audioDuration,source:'MP4 H.264/AAC',memoryPolicy:'lectura por muestras, decodificación acotada, multiplexor por clusters'}};
  }finally{decoder.close();}
 }finally{
  videoDecoder.close();videoEncoder.close();audioEncoder.close();
 }
}
