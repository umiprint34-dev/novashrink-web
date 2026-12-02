# NovaShrink Lab 0.7 — laboratorio online con auditoría de fotogramas

## Qué cambia desde 0.6.1

- Comprueba **cantidad de muestras de video** para MP4 (incluidos MP4 fragmentados) y WebM, antes de aceptar un resultado. Máxima diferencia permitida: 1% (o al menos dos cuadros). Si no puede contar, **rechaza el candidato**.
- Mantiene los controles existentes de duración, resolución y pista de audio declarada; el conteo no equivale a certificar reproducción fluida o sincronización exacta.
- Calcula SSIM/PSNR aproximados con 14 muestras a 384 píxeles, frente a las 5 muestras a 256 píxeles de la versión anterior.
- Registra la cantidad de fotogramas de entrada/salida en el informe JSON y en la tabla de candidatos.
- Conserva la segunda capa Zstandard como función opcional. No se añaden algoritmos neuronales ni AV1 propios.

## Instalación en GitHub Pages

Reemplazá en la raíz del repositorio `index.html`, `app.js`, `styles.css`, `zstd.js`, `README.md` y subí el **nuevo archivo `frame-audit.js`**. Conservá `.nojekyll`. Cargá la página con recarga forzada (Ctrl+F5).

`app.js` ahora es un módulo ES (`type=module`) e importa `frame-audit.js`: abrir `index.html` directamente como `file://` no está soportado. Publicalo en GitHub Pages o en un servidor local.

## Limitaciones y honestidad técnica

El motor sigue siendo **MediaRecorder**: comprime en tiempo real y puede descartar cuadros por falta de recursos. Esta versión **detecta y rechaza** videos cuya pérdida de cuadros supere 1%, pero **no elimina la causa** ni garantiza que se genere un resultado aceptable. Si todos los candidatos fallan, mostrará un error en lugar de proporcionar un video incompleto.

La comparación SSIM es muestral, no una prueba de calidad completa y sincronizada. Para comparar oficialmente contra AV1 hacen falta evaluaciones por fotograma y de audio, y controlar el bitrate. Zstandard comprime sin pérdida los bytes del resultado y puede no producir ahorro. La compresión neuronal prometida sigue pendiente.

## Prueba de regresión confirmada

El auditor de contenedores detectó lo siguiente en las muestras suministradas:

| Archivo | Cuadros detectados |
|---|---:|
| Original MP4 | 1466 |
| NovaShrink H.264 + AAC anterior, 7,74 MiB | 1323 (se rechazaría) |
| NovaShrink VP9 + Opus 0.4, 16,73 MB | 1465 (pasa el conteo) |

Estas cifras son del parser; la confirmación integral de codificación en Chrome/Edge queda pendiente.
