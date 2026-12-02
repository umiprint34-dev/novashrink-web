# NovaShrink Lab 0.8.5 — Corrección de sincronización temporal

Sitio estático para GitHub Pages. Sustituí TODOS los archivos en la raíz del repositorio; luego recargá con Ctrl+F5. No subir el ZIP sin extraer.

## Qué cambió
- La grabación MediaRecorder se pausa durante eventos `waiting`, `stalled` y `seeking`, y se reanuda cuando vuelve la reproducción; esto intenta no registrar pausas como segundos extras.
- Se elimina la espera artificial de 350 ms previa a detener MediaRecorder.
- Errores de duración diferenciados (exceso o recorte) y telemetría de captura: tiempo real de grabación, pausas y duración en el mensaje de error.
- Si falla el candidato de modo rápido, se intenta un códec alternativo disponible (o uno alternativo cuando la similitud no llega al umbral).
- Se mantienen auditoría estricta de duración, recuento de cuadros, audio y SSIM muestral; no se amplía la tolerancia para aprobar archivos defectuosos.
- Motor local VP9/VP8/H.264 según navegador y segunda capa Zstandard opcional.

## Límites
MediaRecorder asigna marcas de tiempo según reloj real del navegador. Pausar durante interrupciones puede reducir discrepancias, pero NO garantiza eliminar cualquier desviación ni conservar el número exacto de cuadros en equipos sobrecargados. No se ha integrado un codificador WebCodecs con sincronización propia. No incluye códec neuronal. La prueba integral de navegador no pudo ejecutarse por una restricción de acceso local del entorno; la sintaxis y paquete sí se validaron.

## Prueba recomendada
1. Cerrá otras pestañas NovaShrink.
2. Cargá el mismo video de 58,65 s.
3. Ejecutá Modo rápido, Equilibrada, SSIM 0,95.
4. Si falla, descargá el informe JSON y revisá los tiempos de captura en el error.
5. Si funciona, compará duración, cuadros, audio, tamaño y calidad visual.
