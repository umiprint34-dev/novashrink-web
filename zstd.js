// NovaShrink Lab 0.6.1 — etapa opcional y reversible Zstandard.
// ZSTD comprime bytes ya codificados; no garantiza ahorro sobre WebM/VP9.
const $ = id => document.getElementById(id);
let libraryPromise = null, packedURL = null, restoredURL = null;
const fmt = n => (n / (1024 * 1024)).toFixed(2) + ' MiB';
const maxBytes = 96 * 1024 * 1024; // espacio de seguridad para memoria WASM del navegador
const MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
const pause = () => new Promise(resolve => setTimeout(resolve, 70));
function revoke(url){if(url) URL.revokeObjectURL(url);}
function hasZstdHeader(bytes){return bytes.length>=4 && MAGIC.every((b,i)=>bytes[i]===b);}
function setStatus(id, msg){$(id).textContent = msg;}
function explainError(e){
 const msg=String(e?.message || e);
 if(/code -10|memory|alloc|rangeerror|out of bounds/i.test(msg)) return 'Zstandard no pudo reservar memoria o procesar el archivo con este nivel. Probamos niveles inferiores automáticamente cuando es posible. Si persiste, usá el WebM original o un video más pequeño. Detalle: '+msg;
 return msg;
}
async function getZstd(){
 if(!libraryPromise){libraryPromise=(async()=>{
   const mod=await import('https://cdn.jsdelivr.net/npm/@bokuweb/zstd-wasm@0.0.27/+esm');
   await mod.init();
   if(typeof mod.compress!=='function'||typeof mod.decompress!=='function')throw Error('Biblioteca ZSTD incompleta.');
   return mod;
 })().catch(err=>{libraryPromise=null;throw err;});}
 return libraryPromise;
}
function equal(a,b){if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;}
function cleanCompression(){revoke(packedURL);packedURL=null;$('zstdResult').classList.add('hidden');}
window.addEventListener('novashrink:clear',()=>{
 $('zstdPanel').classList.add('hidden');cleanCompression();
 setStatus('zstdStatus','ZSTD es opcional: el archivo WebM seguirá disponible.');
});
window.addEventListener('novashrink:ready',()=>{$('zstdPanel').classList.remove('hidden');cleanCompression();});
function retryLevels(requested){
 // Siempre comienza por el nivel solicitado, luego intenta niveles progresivamente menos exigentes.
 const levels=[requested, ...[9,6,3,1].filter(l=>l<requested)];
 return [...new Set(levels)];
}
$('zstdCompress').addEventListener('click', async()=>{
 const button=$('zstdCompress'), video=window.NovaShrinkVideo;
 if(!video?.blob){setStatus('zstdStatus','Primero generá un video con NovaShrink.');return;}
 button.disabled=true; cleanCompression();
 try{
  if(video.blob.size>maxBytes) throw Error(`Esta versión web limita Zstandard a ${fmt(maxBytes)} para evitar bloqueos de memoria. Podés descargar el WebM normal.`);
  setStatus('zstdStatus','Cargando Zstandard…'); await pause();
  const zstd=await getZstd();
  const bytes=new Uint8Array(await video.blob.arrayBuffer());
  const selected=Number($('zstdLevel').value);
  if(!Number.isInteger(selected)||selected<1||selected>19)throw Error('Nivel ZSTD fuera del intervalo permitido (1–19).');
  const attempts=retryLevels(selected);let packed=null,applied=null,lastError=null;
  for(const level of attempts){
   setStatus('zstdStatus',`Probando Zstandard nivel ${level}…`);await pause();
   try{
    const candidate=zstd.compress(bytes,level);
    if(!(candidate instanceof Uint8Array) || !hasZstdHeader(candidate))throw Error('ZSTD devolvió un archivo inválido.');
    setStatus('zstdStatus',`Verificando recuperación exacta (nivel ${level})…`);await pause();
    const restored=zstd.decompress(candidate);
    if(!equal(bytes,restored))throw Error('No se recuperan los mismos bytes.');
    packed=candidate;applied=level;break;
   }catch(e){lastError=e;await pause();}
  }
  if(!packed)throw Error(`Fallaron ${attempts.length} intentos (${attempts.join(', ')}). ${explainError(lastError)}`);
  const saving=100*(1-packed.length/bytes.length);
  if(packed.length>=bytes.length){
   setStatus('zstdStatus',`Zstandard nivel ${applied} funcionó, pero no ahorró espacio (${fmt(bytes.length)} → ${fmt(packed.length)}). Conservamos el WebM. No hace falta descargar un .zst mayor.`);
   return;
  }
  packedURL=URL.createObjectURL(new Blob([packed],{type:'application/zstd'}));
  $('zstdDownload').href=packedURL;$('zstdDownload').download=video.name+'.zst';
  $('zstdStats').textContent=`Nivel utilizado: ${applied}. ${fmt(bytes.length)} → ${fmt(packed.length)} · ahorro adicional ${saving.toFixed(3)}%. Recuperación exacta verificada byte por byte.`;
  $('zstdResult').classList.remove('hidden');
  setStatus('zstdStatus','Zstandard completado. El archivo WebM original continúa disponible.');
 }catch(e){setStatus('zstdStatus','No se pudo comprimir con Zstandard: '+explainError(e));}
 finally{button.disabled=false;}
});
$('zstdRestore').addEventListener('click',async()=>{
 const file=$('zstdInput').files[0], button=$('zstdRestore');
 if(!file){setStatus('zstdRestoreStatus','Seleccioná un archivo .zst antes de pulsar Descomprimir.');return;}
 button.disabled=true;revoke(restoredURL);restoredURL=null;$('zstdRestoreDownload').classList.add('hidden');
 try{
  if(!/\.zst$/i.test(file.name))throw Error('El archivo debe terminar en .zst.');
  if(file.size>maxBytes)throw Error(`El archivo supera el límite de seguridad de ${fmt(maxBytes)}.`);
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(!hasZstdHeader(bytes))throw Error('El archivo seleccionado no tiene encabezado Zstandard. No selecciones un .webm aquí: este botón es solo para .zst.');
  setStatus('zstdRestoreStatus','Recuperando archivo Zstandard…');await pause();
  const zstd=await getZstd();const output=zstd.decompress(bytes);
  const name=file.name.replace(/\.zst$/i,'');
  restoredURL=URL.createObjectURL(new Blob([output],{type:/\.webm$/i.test(name)?'video/webm':'application/octet-stream'}));
  $('zstdRestoreDownload').href=restoredURL;$('zstdRestoreDownload').download=name;
  $('zstdRestoreDownload').classList.remove('hidden');
  setStatus('zstdRestoreStatus',`Archivo recuperado correctamente: ${fmt(output.length)}. Descargalo con el botón de abajo.`);
 }catch(e){setStatus('zstdRestoreStatus','No se pudo recuperar el archivo .zst: '+explainError(e));}
 finally{button.disabled=false;}
});
window.addEventListener('beforeunload',()=>{revoke(packedURL);revoke(restoredURL);});
