# NovaShrink Web 0.8.1 — corrección de modo inteligente

## Cambios
- Modo inteligente: analiza hasta 3 clips y reintenta hasta **3 codificaciones completas** si la primera no alcanza el umbral o falla la auditoría.
- Prueba de respaldo de mayor bitrate cuando los candidatos previos fallan.
- Conserva auditoría de cantidad de fotogramas, duración, resolución y presencia de audio declarada.
- Muestra la tabla de intentos aunque no haya un video aprobado y permite descargar un JSON de diagnóstico.
- Mantiene Zstandard opcional (sin cambios en su motor).

## Publicación
Subí todos los archivos de esta carpeta a la raíz de https://github.com/umiprint34-dev/novashrink-web y reemplazá los anteriores. Confirmá el commit y recargá GitHub Pages con Ctrl+F5.

## Advertencias
No contiene códec neuronal ni codificación AV1 propia. El modo inteligente **no garantiza elegir el mínimo global**: termina al primer candidato completo que pasa las pruebas. MediaRecorder sigue siendo el codificador y puede descartar cuadros. SSIM se calcula por muestreo, no es una garantía perceptual. No se realizó una prueba de navegador de extremo a extremo en esta entrega.
