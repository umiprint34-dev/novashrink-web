// NovaShrink 0.5 — segunda capa opcional sin pérdida; no altera el WebM.
// La dependencia WebAssembly se carga bajo demanda desde jsDelivr.
const $ = id => document.getElementById(id);
let libraryPromise=null, packedURL=null, restoredURL=null;
async function getZstd(){
  if (!libraryPromise) libraryPromise=(async()=>{
    const mod=await import('https://cdn.jsdelivr.net/npm/@bokuweb/zstd-wasm@0.0.27/+esm');
    await mod.init();
    return mod;
  })().catch(e=>{libraryPromise=null;throw e;});
  return libraryPromise;
}
const fmt=n=>(n/1024/1024).toFixed(2)+' MiB';
function removeUrl(url){if(url)URL.revokeObjectURL(url);}
window.addEventListener('novashrink:clear',()=>{
  $('zstdPanel').classList.add('hidden');$('zstdResult').classList.add('hidden');
  $('zstdStatus').textContent='ZSTD es opcional: el archivo WebM seguirá disponible.';
  removeUrl(packedURL);packedURL=null;
});
window.addEventListener('novashrink:ready',()=>{$('zstdPanel').classList.remove('hidden');});
const maxBytes=250*1024*1024;
async function arraysMatch(a,b){
 if(a.byteLength!==b.byteLength)return false;
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
 return true;
}
$('zstdCompress').addEventListener('click',async()=>{
 const btn=$('zstdCompress'), state=$('zstdStatus'), video=window.NovaShrinkVideo;
 if(!video?.blob)return;
 btn.disabled=true; $('zstdResult').classList.add('hidden'); removeUrl(packedURL);packedURL=null;
 try{
  if(video.blob.size>maxBytes)throw Error('Por seguridad de memoria, esta edición limita ZSTD a 250 MiB. Descargá el video sin ZSTD.');
  state.textContent='Cargando Zstandard WASM…';await new Promise(r=>setTimeout(r,30));
  const zstd=await getZstd();
  const bytes=new Uint8Array(await video.blob.arrayBuffer());
  state.textContent='Comprimiendo con ZSTD. No cierres la pestaña…';await new Promise(r=>setTimeout(r,70));
  const packed=zstd.compress(bytes,Number($('zstdLevel').value));
  state.textContent='Verificando recuperación exacta…';await new Promise(r=>setTimeout(r,70));
  const unpacked=zstd.decompress(packed);
  if(!(await arraysMatch(bytes,unpacked)))throw Error('La comprobación sin pérdida falló. Se descartó el archivo ZSTD.');
  const change=(1-packed.byteLength/bytes.byteLength)*100;
  if(packed.byteLength>=bytes.byteLength){
    state.textContent=`ZSTD no ahorró espacio (${fmt(bytes.length)} → ${fmt(packed.length)}). Conservamos el WebM original; no se genera un archivo mayor.`;
    return;
  }
  packedURL=URL.createObjectURL(new Blob([packed],{type:'application/zstd'}));
  $('zstdDownload').href=packedURL;
  $('zstdDownload').download=video.name+'.zst';
  $('zstdStats').textContent=`${fmt(bytes.length)} → ${fmt(packed.length)} · ahorro ZSTD: ${change.toFixed(2)}%. Integridad comprobada byte por byte.`;
  state.textContent='Segunda compresión finalizada. El video original comprimido también sigue disponible.';
  $('zstdResult').classList.remove('hidden');
 }catch(e){state.textContent='No se pudo aplicar Zstandard: '+(e.message||String(e));}
 finally{btn.disabled=false;}
});
$('zstdRestore').addEventListener('click',async()=>{
 const f=$('zstdInput').files[0],btn=$('zstdRestore'),state=$('zstdRestoreStatus');
 if(!f){state.textContent='Seleccioná primero un archivo .zst';return;}
 btn.disabled=true; removeUrl(restoredURL);restoredURL=null;$('zstdRestoreDownload').classList.add('hidden');
 try{
  if(f.size>maxBytes)throw Error('Este archivo supera el límite de 250 MiB de esta versión.');
  state.textContent='Descomprimiendo Zstandard…';await new Promise(r=>setTimeout(r,40));
  const zstd=await getZstd();const out=zstd.decompress(new Uint8Array(await f.arrayBuffer()));
  const name=f.name.replace(/\.zst$/i,'');
  if(name===f.name)throw Error('El archivo debe tener extensión .zst');
  restoredURL=URL.createObjectURL(new Blob([out],{type:name.endsWith('.webm')?'video/webm':'application/octet-stream'}));
  $('zstdRestoreDownload').href=restoredURL;$('zstdRestoreDownload').download=name;
  $('zstdRestoreDownload').classList.remove('hidden');state.textContent='Archivo recuperado: '+fmt(out.length);
 }catch(e){state.textContent='Error al recuperar archivo: '+(e.message||String(e));}
 finally{btn.disabled=false;}
});
window.addEventListener('beforeunload',()=>{removeUrl(packedURL);removeUrl(restoredURL)});
