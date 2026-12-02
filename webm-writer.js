// NovaShrink 0.9.1 — compact EBML/WebM muxer. No CDN/network or third-party runtime.
const cat=(...parts)=>{const n=parts.reduce((s,p)=>s+p.length,0),a=new Uint8Array(n);let j=0;for(const p of parts){a.set(p,j);j+=p.length;}return a;};
const bytes=(value,width)=>{const a=new Uint8Array(width);let n=BigInt(value);for(let i=width-1;i>=0;i--){a[i]=Number(n&255n);n>>=8n;}return a;};
const str=v=>new TextEncoder().encode(v);
const eid=id=>{let n=id,arr=[];while(n){arr.unshift(n&255);n=Math.floor(n/256);}return new Uint8Array(arr);};
const size=n=>{let width=1;while(width<8&&BigInt(n)>=(1n<<BigInt(7*width))-1n)width++;return bytes((1n<<BigInt(width*7))|BigInt(n),width);};
const element=(id,payload)=>cat(eid(id),size(payload.length),payload);
const uint=(id,n)=>{let w=1;while(BigInt(n)>=(1n<<BigInt(8*w))&&w<8)w++;return element(id,bytes(n,w));};
const f64=(id,n)=>{const a=new Uint8Array(8);new DataView(a.buffer).setFloat64(0,n,false);return element(id,a);};
const text=(id,v)=>element(id,str(v));
const master=(id,...parts)=>element(id,cat(...parts));
const opusHead=(channels,preSkip=312)=>{const a=new Uint8Array(19);a.set(str('OpusHead'));a[8]=1;a[9]=channels;const d=new DataView(a.buffer);d.setUint16(10,preSkip,true);d.setUint32(12,48000,true);d.setInt16(16,0,true);a[18]=0;return a;};
const block=(track,relative,key,data)=>{
 const h=new Uint8Array(4);h[0]=0x80|track;new DataView(h.buffer).setInt16(1,relative,false);h[3]=key?0x80:0;
 return element(0xA3,cat(h,data));
};
/** packets = {type:'video'|'audio', timestamp: microseconds, duration, data: Uint8Array, key:boolean} */
export function muxWebM({packets,width,height,channels=0,durationSeconds,codec='V_VP9'}){
 if(!packets.length)throw Error('No hay paquetes para multiplexar.');
 if(!Number.isFinite(durationSeconds)||durationSeconds<=0)throw Error('Duración final inválida.');
 const ebml=master(0x1A45DFA3,uint(0x4286,1),uint(0x42F7,1),uint(0x42F2,4),uint(0x42F3,8),text(0x4282,'webm'),uint(0x4287,4),uint(0x4285,2));
 const video=master(0xAE,uint(0xD7,1),uint(0x73C5,1),uint(0x83,1),uint(0x9C,0),text(0x86,codec),master(0xE0,uint(0xB0,width),uint(0xBA,height)));
 const audio=channels?master(0xAE,uint(0xD7,2),uint(0x73C5,2),uint(0x83,2),uint(0x9C,0),text(0x86,'A_OPUS'),element(0x63A2,opusHead(channels)),uint(0x56AA,6500000),uint(0x56BB,80000000),master(0xE1,f64(0xB5,48000),uint(0x9F,channels))):new Uint8Array();
 const segmentInfo=master(0x1549A966,uint(0x2AD7B1,1000000),text(0x4D80,'NovaShrink 0.9.1'),text(0x5741,'NovaShrink WebCodecs'),f64(0x4489,durationSeconds*1000));
 const tracks=master(0x1654AE6B,video,audio);
 const items=packets.map(p=>({...p,ms:Math.max(0,Math.round(p.timestamp/1000))})).sort((a,b)=>a.ms-b.ms||(a.type==='video'?-1:1));
 // Build each cluster separately and append it as a Blob part. Never concatenate
 // the entire movie into a single enormous Uint8Array (90-minute RAM safety).
 const segments=[ebml,cat(eid(0x18538067),new Uint8Array([0x01,255,255,255,255,255,255,255])),segmentInfo,tracks];
 let group=[],start=0;
 const flush=()=>{if(!group.length)return;segments.push(master(0x1F43B675,uint(0xE7,start),...group));group=[];};
 for(const p of items){if(!group.length)start=p.ms;
  if(p.ms-start>=3000){flush();start=p.ms;}
  group.push(block(p.type==='video'?1:2,p.ms-start,p.type==='audio'||p.key,p.data));
 }
 flush();
 return new Blob(segments,{type:'video/webm'});
}
