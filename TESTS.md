## Validación adicional v0.9.1.1

- Verificar presencia de `numberOfChannels` y `sampleRate` al configurar y consultar soporte de AudioDecoder.
- Probar MP4 con audio mono y estéreo.
- Probar la exportación real completa en Chrome (pendiente).

# NovaShrink 0.9.1 — Lista de pruebas pendientes

- [x] Sintaxis de todos los módulos JS.
- [x] MP4 H.264/AAC: extraer conteos, offsets y descripciones de códec sin leer el archivo completo (probar 75 fotogramas y 1466 fotogramas).
- [x] Multiplexor WebM: crear segmento de tamaño desconocido, pista VP9 y pista Opus reconocibles por FFprobe; bloques reconocidos por auditoría.
- [ ] Probar `VideoDecoder` + `AudioDecoder` + `VideoEncoder` + `AudioEncoder` con Chrome real y archivo H.264/AAC. El navegador de pruebas en este entorno no pudo acceder a una página local.
- [ ] Probar audio mono, estéreo 44,1 kHz y 48 kHz.
- [ ] Comprobar duración/audio en 10, 30, 60 y 90 minutos.
- [ ] Verificar RAM pico, CPU y duración de procesamiento con 1080p 30 FPS en diferentes equipos.
- [ ] Comprobar visualmente videos con B-frames, VFR y edit lists antes de declarar compatibilidad.
- [ ] Verificar exportación completa, ZSTD opcional y cancelación con cada duración.

No presentar los puntos pendientes como resultados confirmados.
