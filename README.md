# NovaShrink Web 0.4 — corrección de integridad audiovisual

Aplicación estática gratuita para GitHub Pages. Los archivos se procesan **localmente** en el navegador. No utiliza IA ni un códec neuronal y no demuestra superar AV1.

## Cambios frente a 0.3

- Eliminación del lienzo y de la captura de audio por WebAudio separados: ahora se utiliza `HTMLVideoElement.captureStream()` para tomar ambas pistas del mismo video y reducir riesgos de desincronización o pérdida de audio.
- Se exige detección de una pista de audio en la fuente. Si no aparece (o el archivo no tiene audio), se detiene por seguridad en vez de producir un video silencioso. No procesa intencionadamente videos sin audio en esta versión.
- Se conserva la resolución del original: se retiraron los selectores de resolución y FPS que no correspondían a una captura directa.
- La descarga queda bloqueada si falla la validación de duración y de decodificación hacia el final. La pista de audio de salida se comprueba **solo cuando el navegador expone la API `audioTracks`**, por lo que aún se necesita una escucha humana para verificar el sonido.
- Tiempo máximo de procesamiento y errores más explícitos.

## Uso

1. Abrir `index.html` con Chrome/Edge de escritorio actualizado, o publicar los archivos de esta carpeta directamente en la raíz del repositorio GitHub Pages.
2. Elegir un video MP4 (H.264/AAC recomendado).
3. Elegir máxima reducción, equilibrada o alta calidad.
4. Mantener la pestaña visible durante la captura a tiempo real. Descargar solo si aparece **Archivo validado**.
5. Reproducir el archivo final hasta el último segundo y escuchar el audio. Comparar el tamaño, duración, resolución, FPS y calidad con el original.

## Limitaciones

- El método es en tiempo real y depende de `captureStream` y MediaRecorder del navegador. Funciona mejor en Chrome o Edge de escritorio. Safari/iOS y determinados formatos pueden no ser compatibles.
- La duración se verifica mediante reproducción/seek del WebM y puede fallar en implementaciones que no permitan buscar al final. En ese caso la descarga se bloquea antes de aprobar un archivo no verificado.
- La presencia y calidad del audio **no están garantizadas en todos los navegadores**; el mensaje «audio detectado» se refiere a la pista de entrada capturada, no a una auditoría de decodificación del resultado.
- Si la pestaña queda en segundo plano, la batería está baja o el navegador suspende la captura, puede fallar. El programa intenta bloquear descargas truncadas.
- El programa usa codificadores VP9, VP8 o H.264 ofrecidos por el navegador; no codifica en AV1 ni garantiza archivos más pequeños.

## Publicar en GitHub Pages

En el repositorio `umiprint34-dev/novashrink-web`, subir/reemplazar `index.html`, `app.js`, `styles.css` y `README.md`. En Settings → Pages, elegir rama `main` y carpeta `/(root)`.

## QA realizado

- `node --check app.js`: válido.
- Archivos HTML y recursos comprobados localmente.
- **La prueba real en Chromium no pudo completarse porque el entorno restringe el acceso del navegador a la página local**; por ello v0.4 es una corrección candidata pendiente de prueba real con el video de 58,64 s original.

## Control de aceptación

- Video original: 58,64 s, 1080×1080, 25 fps, con audio AAC.
- Resultado esperado: duración aproximadamente igual (±1,6 s como límite programático), pista de audio audible, video completo y resolución intacta.
- Comparación de compresión frente a AV1: solo válida si son equivalentes duración, audio, FPS y calidad visual.
