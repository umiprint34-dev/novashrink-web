// NovaShrink 0.9.1: bounded-memory output audit for the WebM written by webm-writer.js.
// Counts SimpleBlocks by track in each Cluster. No full-file ArrayBuffer allocation.
function vint(d,p,id=false){if(p>=d.length)return null;let mask=128,n=1;while(n<=8&&!(d[p]&mask)){mask>>=1;n++;}if(n>8||p+n>d.length)return null;let val=id?d[p]:(d[p]&(mask-1));for(let j=1;j<n;j++)val=val*256+d[p+j];return {n:val,len:n,unknown:!id&&val===Math.pow(2,7*n)-1};}
async function header(blob,p){const d=new Uint8Array(await blob.slice(p,p+16).arrayBuffer());const id=vint(d,0,true);if(!id)return null;const size=vint(d,id.len);if(!size)return null;return {id:id.n,size:size.n,unknown:size.unknown,body:p+id.len+size.len,end:size.unknown?blob.size:p+id.len+size.len+size.n};}
function scanCluster(d){let video=0,audio=0,p=0;while(p<d.length){const id=vint(d,p,true);if(!id)break;const s=vint(d,p+id.len);if(!s||s.unknown)throw Error('Cluster WebM incompleto.');const body=p+id.len+s.len,end=body+s.n;if(end>d.length)throw Error('Bloque WebM incompleto.');if(id.n===0xA3){const track=vint(d,body);if(track?.n===1)video++;if(track?.n===2)audio++;}p=end;}return {video,audio};}
export async function auditWebmProgressive(blob){let p=0,video=0,audio=0;let seg=null;
 while(p<blob.size){const h=await header(blob,p);if(!h)break;if(h.id===0x18538067){seg=h;break;}p=h.end;}
 if(!seg)throw Error('WebM sin segmento EBML.');p=seg.body;
 while(p<blob.size){const h=await header(blob,p);if(!h)break;if(h.end>blob.size)throw Error('WebM incompleto.');if(h.id===0x1F43B675){const len=h.end-h.body;if(len>16*1024*1024)throw Error('Cluster demasiado grande para auditoría progresiva.');const bytes=new Uint8Array(await blob.slice(h.body,h.end).arrayBuffer());const r=scanCluster(bytes);video+=r.video;audio+=r.audio;}if(h.end<=p||h.unknown)throw Error('Segmento WebM no verificable.');p=h.end;
 }
 return {format:'webm',videoFrames:video,audioPresent:audio>0,audioBlocks:audio};
}
