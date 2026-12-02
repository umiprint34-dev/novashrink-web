# Pruebas efectuadas
- Sintaxis `app.js`, `zstd.js` y `frame-audit.js`: `node --check`.
- Conteo de cuadros sobre los archivos proporcionados: original 1466, MP4 fragmentado 1323, WebM 1465; coinciden con `ffprobe -count_packets`.
- La interfaz web y la compresión completa quedan por probar en Chrome/Edge con el hardware del usuario. No se declara superioridad sobre AV1.
