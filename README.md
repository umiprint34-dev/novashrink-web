# NovaShrink Lab 0.8.4 — Corrección de arranque y selección

## Error corregido
La versión 0.8.3 tenía dos `else` consecutivos en el bloque final de `run()` de `app.js`. El navegador rechazaba el archivo completo con `SyntaxError: Unexpected token else`, por eso el selector nativo mostraba el nombre de un archivo, pero JavaScript no lo registraba y el botón de inicio seguía deshabilitado.

Esta versión reemplaza esos `else` por un bloque válido, integra `frame-audit.js` en `app.js` para evitar un fallo adicional de carga de módulos y agrega diagnóstico visible de arranque. El motor de compresión se conserva.

## Actualizar GitHub Pages
1. Descomprimí el ZIP.
2. Subí el contenido a la raíz del repositorio `novashrink-web`, reemplazando archivos anteriores. **No subas el ZIP** como único archivo.
3. Conservá `index.html`, `app.js`, `styles.css`, `zstd.js`, `.nojekyll`. `frame-audit.js` se incluye para compatibilidad, pero ya no se importa desde `app.js`.
4. Al publicar, abrí la página y recargala con Ctrl+F5. Debajo del selector debe figurar el mensaje de selección y luego los metadatos.

## Validación
`node --check` superado para `app.js` y `zstd.js`, ZIP verificado. No se ejecutó una prueba integral en navegador porque el acceso a páginas locales está restringido en este entorno.

Procesá un video a la vez: el modo inteligente puede usar recursos importantes.
