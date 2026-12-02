# NovaShrink Web v0.3

Prototipo **funcional**, de código fuente abierto para desplegar como página estática. Comprime videos localmente mediante `HTMLVideoElement`, `Canvas.captureStream()` y `MediaRecorder`, sin subir los archivos a ningún servidor y sin librerías externas.

## Uso

1. Abrí `index.html` en Chrome o Edge actualizado (Windows recomendado). También podés publicarlo en GitHub Pages.
2. Elegí un video que el navegador pueda reproducir (MP4 H.264 y WebM son las mejores opciones).
3. Seleccioná calidad, resolución y FPS. Presioná **Comprimir video**.
4. Dejá la pestaña visible durante la reproducción completa del archivo, y descargá el resultado.

La aplicación selecciona el primer códec de grabación admitido entre VP9/WebM, VP8/WebM o H.264/MP4. **No utiliza AV1 ni un motor neuronal**, y puede generar un resultado más grande que el original. No hay garantía de calidad idéntica. El objetivo del -50% respecto a AV1 es una meta de investigación, no una característica del prototipo.

## Limitaciones

- La velocidad es aproximadamente tiempo real (un video de 10 minutos tarda aproximadamente 10 minutos).
- El navegador debe decodificar el archivo de origen, y debe soportar `MediaRecorder` y `canvas.captureStream`.
- El video sale como WebM o MP4 en función del navegador; no se puede garantizar el códec ni la extensión MP4.
- Limita la resolución a 1920×1080; FPS máximo 30. Puede requerir bajar resolución para reducir tamaño.
- En algunos navegadores el audio puede no estar disponible o quedar silencioso. Verificá la salida antes de borrar el original.
- La pestaña debe mantenerse visible; cambiar de pestaña o suspender el equipo puede producir fallos o ralentización.
- No es compatible necesariamente con MKV/MOV o formatos que el navegador no pueda leer.
- Los videos grandes consumen memoria porque la grabación se reúne para su descarga.
- No sirve para comparar calidad objetiva SSIM/VMAF ni superar AV1. Un benchmark real requiere un codificador AV1 de referencia y medición a igual calidad.

## Publicación gratis en GitHub Pages

1. Creá un repositorio nuevo en GitHub, por ejemplo `novashrink-web`.
2. Subí **index.html**, **styles.css** y **app.js** a la raíz.
3. En **Settings → Pages → Build and deployment** elegí **Deploy from a branch**; seleccioná `main`, directorio `/(root)` y guardá.
4. Accedé a `https://TU_USUARIO.github.io/novashrink-web/` cuando GitHub publique el sitio.

No necesitás contratar un backend para esta versión. GitHub Pages sirve los archivos estáticos y el video permanece en el dispositivo del visitante.

## Pruebas recomendadas

- MP4 H.264 con audio AAC de 5 a 10 segundos.
- Verificar que el archivo resultante se abra y contenga audio.
- Repetir con una escena rápida y una estática para observar las diferencias de calidad/tamaño.
- Probar Google Chrome y Microsoft Edge por separado.

## Arquitectura

`Archivo → video HTML → canvas 2D → MediaRecorder (VP9/VP8/H.264) → Blob → descarga`

Esta versión no usa servicios externos, API, permisos de cuenta ni cookies.
