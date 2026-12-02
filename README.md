# NovaShrink Lab 0.6 — Laboratorio comparativo

Aplicación web **estática**, para GitHub Pages. Sin instalación y sin subir videos a un servidor. Requiere Chrome o Edge de escritorio que permita `captureStream` y `MediaRecorder`. Si no hay soporte, la aplicación informa que no puede comprimir.

## Uso
1. Abrir `index.html` (recomendado: mediante GitHub Pages con HTTPS).
2. Seleccionar un MP4/WebM con audio compatible.
3. Elegir tolerancia: **SSIM 0,98 Alta fidelidad**, **0,95 Equilibrado (recomendado)**, **0,90 Experimental (mayor pérdida)**. **0,90 no significa 10% de pérdida perceptual**.
4. Activar o desactivar el laboratorio. El navegador codifica cada candidato **en tiempo real**, uno tras otro. Para 1 minuto y 3 candidatos puede demorar más de 3 minutos. Evitar suspender la pestaña.
5. Al finalizar, el programa compara 5 fotogramas a 256 px (métrica **aproximada**, no certificada). Elige el candidato de menor tamaño que pasa el umbral y la validación de duración y resolución; ofrece video e informe JSON.
6. Opcional: probar Zstandard tras generar el video. Se ofrece `.zst` solo cuando ahorra bytes y la recuperación coincide bit por bit.

## Límites importantes
- Esta versión **NO integra un códec neuronal**, ni genera archivos AV1; usa los codificadores VP9, VP8 o H.264 que provee el navegador.
- SSIM/PSNR se calculan en 5 cuadros de 256px: las diferencias de sincronización influyen. El umbral mide similitud estructural, NO un porcentaje de pérdida visual. La opción recomendada es 0,95; 0,98 es preferible para detalles finos y texto en pantalla.
- Audio: la aplicación exige una pista al capturar y la incluye en el flujo grabado. La API de video HTML no permite comprobar siempre que el audio esté presente al finalizar; debe validarse también escuchando la salida.
- FPS exactos y coincidencia fotograma-a-fotograma no están certificados por el navegador; una comparación técnica final requiere herramientas como ffprobe y VMAF/SSIM con sincronización.
- Un WebM ya comprimido suele ganar poco o nada con Zstandard. ZSTD puede exigir mucha memoria, especialmente en niveles 19–22.
- Sin servidor, GitHub Pages solo entrega los archivos HTML/JS/CSS. No garantiza rendimiento en móviles.

## Publicar en GitHub Pages
Subir a la **raíz** de `umiprint34-dev/novashrink-web` `index.html`, `app.js`, `styles.css`, `zstd.js` y `.nojekyll` desde este paquete. En Settings > Pages configurar `Deploy from a branch`, `main`, `/(root)`.

## Pruebas recomendadas
1. Cargar `test_sample.mp4`, comprimir y escuchar salida.
2. Con el video original de 58,64 s, comprobar duración completa, sonido, resolución y fotogramas.
3. Comparar contra codificación AV1 **a calidad equivalente**. Una diferencia de MB, por sí sola, no demuestra mejor compresión.


## Actualización 0.6.1 — Zstandard

- Elegí primero **Comprimir resultado con Zstandard** una vez generado el video.
- Nivel inicial recomendado 3; disponibles 3, 9, 15 y 19. Si un nivel falla, se reintenta automáticamente con niveles menores hasta 1.
- Antes de ofrecer descarga se verifica por descompresión y comparación exacta de bytes.
- Si el archivo .zst no es menor que el WebM, se conserva el WebM. No se garantiza ahorro.
- La herramienta **Descomprimir** solo acepta archivos `.zst` existentes y valida su cabecera.
- Límite de seguridad web: 96 MiB por operación ZSTD. Aun así equipos con poca RAM pueden fallar.
- Dependencia: la biblioteca zstd-wasm se obtiene desde jsDelivr al pulsar el botón; requiere conexión en la primera carga.
- Esta versión no cambia el codificador de video ni incorpora un modelo de IA.

### Despliegue GitHub Pages
Subí `index.html`, `app.js`, `styles.css`, `zstd.js`, `README.md` y `.nojekyll` a la raíz del repositorio, reemplazando versiones anteriores. Recargá con Ctrl+F5.
