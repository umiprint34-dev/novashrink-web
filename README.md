# NovaShrink Web 0.8.2 — Corrección de carga de videos

Versión basada en NovaShrink 0.8.1. Soluciona un punto frágil de la interfaz reemplazando la activación del selector por JavaScript por un `<label for="fileInput">` nativo. Además expone un control de archivos alternativo, visible en la zona de carga.

## Actualización en GitHub Pages
Reemplazá los archivos del repositorio por los de este ZIP (`index.html`, `app.js`, `styles.css`, `frame-audit.js`, `zstd.js`, `.nojekyll`). Después recargá la página forzando la actualización con Ctrl+F5.

## Prueba
1. Hacé clic en **Seleccionar video**; debe abrir el selector de Windows.
2. Si no se abre, probá **Selector alternativo de archivos** dentro del mismo recuadro.
3. Elegí un MP4. La página debería mostrar el nombre y los metadatos.
4. Probá arrastrar el archivo como alternativa.

Si aparece un mensaje de error después de seleccionar el archivo, se trata de la carga/decodificación, no del botón selector. Compartí el mensaje exacto.

El motor de compresión, la auditoría y Zstandard se conservaron sin cambios funcionales. Revisión estática y validación de sintaxis; todavía requiere prueba real en Windows/Chrome.
