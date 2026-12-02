// NovaShrink 0.9.1 – limited, offline, range-based MP4 sample extractor.
// Supports nonfragmented MP4 with avc1 H.264 and mp4a AAC-LC; no full-file arrayBuffer.
const dv=(a)=>new DataView(a.buffer,a.byteOffset,a.byteLength);
const u32=(a,p)=>dv(a).getUint32(p);const u16=(a,p)=>dv(a).getUint16(p);
const u64=(a,p)=>Number(dv(a).getBigUint64(p));
const text=(a,p,n)=>new TextDecoder('latin1').decode(a.subarray(p,p+n));
function boxes(a,start=0,end=a.length){const out=[];for(let p=start;p+8<=end;){let size=u32(a,p),h=8;const type=text(a,p+4,4);if(size===1){if(p+16>end)break;size=u64(a,p+8);h=16;}else if(size===0)size=end-p;if(!Number.isSafeInteger(size)||size<h||p+size>end)throw Error('MP4: caja inválida '+type);out.push({type,start:p,body:p+h,end:p+size});p+=size;}return out;}
const child=(a,b,name)=>boxes(a,b.body,b.end).find(x=>x.type===name);
const children=(a,b,name)=>boxes(a,b.body,b.end).filter(x=>x.type===name);
function fullBox(a,b){return {version:a[b.body],flags:(a[b.body+1]<<16)|(a[b.body+2]<<8)|a[b.body+3],start:b.body+4};}
async function readSlice(file,start,length){if(length>32*1024*1024)throw Error('Muestra demasiado grande.');return new Uint8Array(await file.slice(start,start+length).arrayBuffer());}
async function findMoov(file){let p=0;while(p+8<=file.size){const a=await readSlice(file,p,16);let n=u32(a,0),h=8,type=text(a,4,4);if(n===1){n=u64(a,8);h=16;}if(n===0)n=file.size-p;if(n<h||!Number.isSafeInteger(n)||p+n>file.size)throw Error('MP4: estructura de cajas inválida.');if(type==='moov'){if(n>100*1024*1024)throw Error('MP4: índice moov demasiado grande.');return new Uint8Array(await file.slice(p,p+n).arrayBuffer());}p+=n;}throw Error('MP4: no se encontró el índice moov (archivo fragmentado o incompatible).');}
function expandTime(a,b,count){if(!b)throw Error('MP4 sin tabla de tiempos.');let p=fullBox(a,b).start,entries=u32(a,p);p+=4;const out=new Float64Array(count);let index=0,at=0;for(let i=0;i<entries;i++){const n=u32(a,p),step=u32(a,p+4);p+=8;for(let j=0;j<n&&index<count;j++){out[index++]=at;at+=step;}}if(index!==count)throw Error('MP4: tabla de tiempos incompleta.');return out;}
function expandComposition(a,b,count){const out=new Float64Array(count);if(!b)return out;let p=fullBox(a,b).start,entries=u32(a,p);p+=4;const signed=a[b.body]===1;let index=0;for(let i=0;i<entries;i++){const n=u32(a,p),off=signed?dv(a).getInt32(p+4):u32(a,p+4);p+=8;for(let j=0;j<n&&index<count;j++)out[index++]=off;}if(index!==count)throw Error('MP4: tabla de composición incompleta.');return out;}
function sampleSizes(a,stbl){const stsz=child(a,stbl,'stsz');if(!stsz)throw Error('MP4: formato de tamaños de muestras no admitido.');let p=fullBox(a,stsz).start;const fixed=u32(a,p),count=u32(a,p+4);p+=8;if(count>2e6)throw Error('MP4: demasiadas muestras.');const sizes=new Uint32Array(count);if(fixed)sizes.fill(fixed);else for(let i=0;i<count;i++,p+=4)sizes[i]=u32(a,p);return sizes;}
function offsets(a,stbl,sizes){const co=child(a,stbl,'stco')||child(a,stbl,'co64'),sc=child(a,stbl,'stsc');if(!co||!sc)throw Error('MP4: offsets de muestras ausentes.');const wide=co.type==='co64';let p=fullBox(a,co).start;const count=u32(a,p);p+=4;const chunks=new Float64Array(count);for(let i=0;i<count;i++,p+=wide?8:4)chunks[i]=wide?u64(a,p):u32(a,p);
 p=fullBox(a,sc).start;const ent=u32(a,p);p+=4;const map=[];for(let i=0;i<ent;i++,p+=12)map.push({first:u32(a,p),samples:u32(a,p+4)});
 let sample=0,rule=0;const output=new Float64Array(sizes.length);for(let c=0;c<chunks.length;c++){while(rule+1<map.length&&c+1>=map[rule+1].first)rule++;let off=chunks[c];for(let k=0;k<map[rule].samples&&sample<sizes.length;k++){output[sample]=off;off+=sizes[sample++];}}
 if(sample!==sizes.length)throw Error('MP4: tabla de offsets incompleta.');return output;}
function codecData(a,stbl,kind){const stsd=child(a,stbl,'stsd');if(!stsd)throw Error('MP4: stsd ausente.');const entries=boxes(a,fullBox(a,stsd).start+4,stsd.end);const entry=entries[0];if(!entry)throw Error('MP4: descriptor de códec ausente.');if(kind==='video'){
  if(entry.type!=='avc1'&&entry.type!=='avc3')throw Error('Solo MP4 H.264 (avc1) admite decodificación progresiva en esta edición.');
  const avcC=boxes(a,entry.body+78,entry.end).find(x=>x.type==='avcC');if(!avcC)throw Error('MP4: no se encontró avcC.');const bytes=a.slice(avcC.body,avcC.end);
  const hex=n=>n.toString(16).padStart(2,'0');return {codec:`avc1.${hex(bytes[1])}${hex(bytes[2])}${hex(bytes[3])}`,description:bytes};
 }
 if(entry.type!=='mp4a')throw Error('Solo audio AAC en MP4 se admite en esta edición.');
 // ISO BMFF AudioSampleEntry: channelcount at byte 16, samplerate 16.16 at byte 24.
 // These are required AudioDecoderConfig members; do not guess stereo or 48 kHz.
 if(entry.body+28>entry.end)throw Error('MP4: AudioSampleEntry incompleto.');
 const numberOfChannels=u16(a,entry.body+16);
 const sampleRate=u32(a,entry.body+24)/65536;
 if(numberOfChannels<1||numberOfChannels>8||!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000)
  throw Error('MP4: canales o frecuencia de audio inválidos en mp4a.');
 const nested=boxes(a,entry.body+28,entry.end);const esds=nested.find(x=>x.type==='esds');if(!esds)throw Error('MP4: sin descripción AAC esds.');let p=fullBox(a,esds).start;const end=esds.end;let desc=null;
 // ES descriptor is TLV; find DecoderSpecificInfo (tag 0x05) and parse expandable length.
 while(p<end){if(a[p++]!==0x05)continue;let size=0,k=0;for(;k<4;k++){const b=a[p++];size=(size<<7)|(b&127);if(!(b&128))break;}if(size>=2&&p+size<=end){desc=a.slice(p,p+size);break;}}
 if(!desc)throw Error('MP4: no se encontró AudioSpecificConfig de AAC.');return {codec:'mp4a.40.2',description:desc,numberOfChannels,sampleRate};
}
function trackInfo(a,trak){const mdia=child(a,trak,'mdia'),hdlr=mdia&&child(a,mdia,'hdlr'),mdhd=mdia&&child(a,mdia,'mdhd');if(!hdlr||!mdhd)return null;const handler=text(a,hdlr.body+8,4);const kind=handler==='vide'?'video':handler==='soun'?'audio':null;if(!kind)return null;
 const info=fullBox(a,mdhd),p=info.start+(info.version===1?16:8),timescale=u32(a,p),duration=info.version===1?u64(a,p+4):u32(a,p+4);
 const minf=child(a,mdia,'minf'),stbl=minf&&child(a,minf,'stbl');if(!stbl)throw Error('MP4: tabla de muestras ausente.');const sizes=sampleSizes(a,stbl),positions=offsets(a,stbl,sizes),dts=expandTime(a,child(a,stbl,'stts'),sizes.length),cts=expandComposition(a,child(a,stbl,'ctts'),sizes.length);
 const sync=child(a,stbl,'stss');let keySet=null;if(sync){keySet=new Set();let q=fullBox(a,sync).start,count=u32(a,q);q+=4;for(let i=0;i<count;i++,q+=4)keySet.add(u32(a,q)-1);}
 return {kind,timescale,duration,sizes,positions,dts,cts,keySet,...codecData(a,stbl,kind)};
}
export async function openMp4(file){const bytes=await findMoov(file),moov=boxes(bytes).find(x=>x.type==='moov');if(!moov)throw Error('MP4 inválido.');const tracks=children(bytes,moov,'trak').map(t=>trackInfo(bytes,t)).filter(Boolean);const video=tracks.find(x=>x.kind==='video'),audio=tracks.find(x=>x.kind==='audio');if(!video||!audio)throw Error('MP4: falta una pista compatible de video o audio.');return {video,audio};}
export async function readSample(file,track,index){const size=track.sizes[index],offset=track.positions[index];if(offset+size>file.size)throw Error('MP4: muestra fuera del archivo.');return new Uint8Array(await file.slice(offset,offset+size).arrayBuffer());}
