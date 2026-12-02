# Lista de pruebas (0.9.0)

## Comprobaciones automatizadas realizadas
- Sintaxis de módulos JS mediante `node --check`.
- Referencias a elementos de la interfaz y archivos publicados.
- Estructura del archivo ZIP.

## Pendientes en Chrome/Edge del usuario
- MP4 H.264/AAC de 58.65 s, 1080x1080 y 1466 cuadros.
- MP4 3 s, 24 FPS con audio mono.
- WebM VP9/Opus, video sin audio (rechazo esperado), cancelación, nueva carga.
- Control con ffprobe: duración, pista de audio, recuento real de fotogramas.
- Escucha del audio para descartar desfases.

**No declarar como validada una compresión sin hacer estas pruebas.** El entorno de Chromium de autoría impide navegar a servidores locales y `file://`, por lo que la prueba de extremo a extremo no pudo ejecutarse aquí.
