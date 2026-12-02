# NovaShrink Lab 0.8 — aplicación web experimental

Sitio estático para GitHub Pages. Conserva las herramientas de NovaShrink 0.7, añade tres estrategias de proceso y un perfil SSIM 0,93. **No incluye inteligencia artificial neuronal ni AV1 propios.**

## Cómo publicar

Subí a la raíz del repositorio `index.html`, `app.js`, `frame-audit.js`, `zstd.js`, `styles.css`, `.nojekyll` y opcionalmente `test_sample.mp4`. Activá GitHub Pages desde la rama `main` y `/(root)`. Recargá con Ctrl+F5.

## Modos

- **Rápido**: una sola codificación completa con el códec principal. Verificación final de duración, cuadros, audio por estructura del contenedor y SSIM muestral.
- **Inteligente**: prueba hasta tres candidatos con fragmentos de aproximadamente 2,5 a 7 segundos; toma el menor que supere el SSIM en la muestra y lo codifica una única vez completo. Si el resultado final no alcanza el umbral, se rechaza. Las muestras rápidas podrían no representar escenas difíciles.
- **Exhaustivo**: codifica hasta cinco candidatos completos y selecciona el menor que pase verificación final y SSIM. Más lento.

## Perfiles

SSIM 0,98, 0,95 (predeterminado), 0,93 (pérdida leve) y 0,90 (agresivo). Ninguno es un porcentaje literal de pérdida. La medición se hace sobre 14 fotogramas a 384 px, no en todo el video.

## Limitaciones

Usa MediaRecorder y los códecs disponibles en Chrome o Edge. La reproducción en tiempo real limita la velocidad, especialmente para el archivo completo. El conteo de cuadros y la duración pueden detectar pérdidas grandes, pero no todas las irregularidades temporales. Las pistas de audio se buscan en el contenedor; no se evalúa su calidad subjetiva. Zstandard sigue siendo opcional y la biblioteca se carga de CDN. Sin servicio de backend. El objetivo de superar AV1 en un 50% no se ha demostrado.

## Recomendación para probar

Usá el mismo video de 58,64 s con el modo Inteligente y SSIM 0,93. Descargá el informe JSON; contrastá con Exhaustivo 0,95 y con el original.
