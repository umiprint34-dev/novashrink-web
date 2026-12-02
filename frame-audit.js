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
export async function auditContainer(blob){const bytes=new Uint8Array(await blob.arrayBuffer());const mp4=mp4Info(bytes);if(mp4?.videoFrames!=null)return mp4;return webmInfo(bytes)||{format:'unknown',videoFrames:null,audioPresent:null};}
