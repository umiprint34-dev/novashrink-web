## NovaShrink 0.9.1.1 — Corrección de AudioDecoder (experimental)

Corrige el error `AudioDecoderConfig: numberOfChannels is undefined` en MP4 H.264/AAC al leer número de canales y frecuencia del AudioSampleEntry y pasarlos en `isConfigSupported` y `configure`. Conserva las limitaciones y el estado experimental de 0.9.1. **No se ha verificado aún una compresión completa en Chrome**.

# NovaShrink Web — 0.9.1 (experimental)

Aplicación web para comprimir videos **localmente** en Chrome/Edge con WebCodecs. Los videos no se envían a GitHub ni a servidores de procesamiento.

## Cambios respecto a 0.9.0

- Nueva ruta de MP4 H.264 (avc1) + AAC (mp4a) **no fragmentado**: lee las pistas por muestras utilizando `Blob.slice()`. No necesita reproducir el video a velocidad real para capturar cuadros.
- Uso de `VideoDecoder` y `AudioDecoder` para decodificar secuencialmente, y `VideoEncoder` / `AudioEncoder` para VP9/VP8 + Opus.
- Espera cuando la cola de decodificación o codificación alcanza un umbral; no se resuelve saturación elevando un límite de cola.
- Re-muestreo lineal AAC PCM a 48 kHz de forma acotada, con paquetes de 20 ms para Opus. El método es experimental; puede alterar ligeramente el audio.
- Auditoría del archivo MP4 original a partir del índice del contenedor, sin `file.arrayBuffer()` de todo el original.
- Escritura de salida WebM en clusters individuales dentro de un Blob, en vez de concatenar todos los bytes del video en un único array; auditoría WebM por clusters.
- Modo rápido automático al seleccionar videos de 15 minutos o más.
- Se conservan el informe JSON, control de SSIM/PSNR muestral, validación de audio, cuadro y duración, Zstandard opcional, y motor de compatibilidad para videos cortos.

## Compatibilidad

**Ruta progresiva:** MP4 H.264 (avc1/avc3) con pista AAC (mp4a) y tablas estándar `stts`, `stsz`, `stsc`, `stco`/`co64`, `stsd`, `ctts` y `stss`. Se requiere soporte de decodificación WebCodecs en el navegador. Algunos archivos MP4 fragmentados, edit lists complejas, pistas de audio múltiples, codecs HEVC/AV1, DRM y contenedores MOV pueden no funcionar. Para otros formatos se conserva el motor 0.9, pero está limitado a 250 MiB para impedir agotar memoria.

**Memoria:** la extracción y codificación no cargan toda la fuente en RAM, pero los paquetes VP9/Opus de salida se conservan hasta terminar la construcción del Blob. Esta versión **no ofrece escritura directa a disco ni garantía para todos los videos de 90 minutos**. Por ejemplo, si el resultado ocupa 500 MB, la memoria todavía puede ser importante.

**Calidad:** el SSIM compara una muestra de fotogramas, no es equivalencia visual. Puede haber diferencias de percepción, cambio de calidad de audio, desfases en videos especiales y variaciones según hardware/navegador. El proyecto no demuestra superar AV1 a calidad equivalente.

## Instalar en GitHub Pages

Descomprimir el ZIP y subir todos los archivos **sueltos** a la raíz de `umiprint34-dev/novashrink-web`, sin subir el ZIP. Confirmar el commit y recargar la página con Ctrl+F5. Para evitar la interfaz «Processing files», se puede usar GitHub Desktop. Son necesarios `mp4-demux.js`, `offline-engine.js` y `webm-audit.js` además de los archivos anteriores.

## Prueba recomendada

1. Probar primero un MP4 H.264/AAC corto y comprobar que la salida WebM reproduce audio/video.
2. Luego un MP4 de 10 minutos con modo **Rápido**, sin Zstandard.
3. Luego probar 60–90 minutos en 1080p, con la pestaña abierta y alimentación conectada.
4. Descargar JSON para revisar `engine`, `encodedFrames`, `peakVideoQueue`, `videoFlushes` y `audioDuration`. Comparar duración y audio reproduciendo el archivo completo.

**Estado de validación:** comprobadas sintaxis JS, extracción de tablas H.264/AAC en dos MP4 reales (uno de 58,65 s), multiplexor WebM y auditoría de clusters con FFprobe para la estructura del contenedor. No se pudo ejecutar una prueba funcional WebCodecs completa con Chrome por restricciones de navegación del entorno. Esta versión es experimental; conservar 0.9.0 como respaldo.
