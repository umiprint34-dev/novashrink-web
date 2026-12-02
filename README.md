# NovaShrink Web 0.9.0 — motor WebCodecs experimental

## Instalación en GitHub Pages

Descomprimir y subir a la **raíz** de `umiprint34-dev/novashrink-web`:
`index.html`, `styles.css`, `app.js`, `webcodecs-engine.js`, `webm-writer.js`, `zstd.js`.
No subir el ZIP directamente. Confirmar la publicación y actualizar la página con Ctrl+F5.

## Qué cambia

- Motor **WebCodecs VideoEncoder + AudioEncoder** para archivos con video y audio en Chrome/Edge reciente.
- Video con timestamps definidos desde el índice de fotograma y la duración original, **no** desde el reloj de MediaRecorder.
- Audio extraído mediante Web Audio y codificado a Opus en bloques de 20 ms; WebM multiplexado localmente sin proveedores externos.
- Auditoría antes de ofrecer la descarga: duración, resolución, número exacto de bloques de video y presencia de audio; SSIM/PSNR muestrales.
- Registro JSON 0.9 con telemetría del motor.
- El motor antiguo **MediaRecorder** permanece accesible en el selector «Compatibilidad».
- Zstandard opcional, sin cambios en su mecanismo de descarga.

## Límites importantes

**Esta versión es experimental, no constituye una solución de calidad validada para cualquier video.**
La decodificación visual sigue dependiendo de `HTMLVideoElement.requestVideoFrameCallback` a velocidad de reproducción reducida. No hay demultiplexor MP4/VideoDecoder nativo: el navegador todavía podría no entregar todos los cuadros. Si se detecta más de 1 % de cuadros no observados, se rechaza la salida. La corrección de duración no implica calidad visual ni sincronía perfecta. Para una solución totalmente determinista en versiones futuras se necesitará extracción de muestras MP4/WebM y `VideoDecoder` o un motor de transcodificación completo.

El audio se decodifica con `AudioContext.decodeAudioData` y requiere un formato de audio admitido y memoria suficiente para la pista completa. Archivos sin audio o cuyo audio no pueda decodificarse **se rechazan** para impedir entregas silenciosas.

El códec de salida depende de lo disponible en Chrome (VP9 o VP8 con Opus). No hay codificador neuronal ni se promete superar AV1.

## Prueba recomendada

1. Abrir una sola ventana en Chrome. Seleccionar video MP4 con audio.
2. Motor «WebCodecs», modo «Rápido», bitrate «Equilibrada» y SSIM 0.95.
3. Mantener la pestaña visible. La compresión puede durar más que el video.
4. Si el resultado es rechazado, descargar `NovaShrink_Lab09_informe.json` y comprobar `telemetry`, `duration`, `videoFrames`, `audioTrack` y `ssim`.
5. Verificar manualmente el audio y la imagen de los archivos aprobados.

## Privacidad

La codificación se procesa en la propia computadora. La segunda capa Zstandard puede requerir descargar bibliotecas externas al activarla; no se suben los videos al proveedor.
