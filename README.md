# NovaShrink Lab 0.8.3 — recuperación de carga

Esta edición modifica exclusivamente la carga de archivos; mantiene el motor de compresión 0.8.1, el auditor y Zstandard.

Cambios:
- El selector nativo no se vacía desde el evento `change`.
- Los eventos de metadatos se registran antes de cargar el archivo.
- Se evita aceptar respuestas atrasadas de cargas anteriores.
- Mensajes de error de lectura y auditoría; botón **Reiniciar selector**.
- Versionado de archivos JS para evitar caché antigua de GitHub Pages.

## Publicar
Subir el contenido de esta carpeta a la raíz de `novashrink-web` en GitHub y reemplazar los archivos anteriores. Abrir con Ctrl+F5 o una ventana privada.

## Pruebas recomendadas
1. Cerrar todas las pestañas de NovaShrink que estén procesando.
2. Abrir una ventana privada y probar un MP4 corto usando el selector nativo.
3. Comprimir y descargar. Probar un segundo video en esa misma pestaña.
4. Comprobar que aparecen duración y cuadros. No procesar dos videos simultáneamente hasta validar memoria/estabilidad.

No se ha verificado una codificación completa en navegador desde este entorno. En caso de error, consultar la consola (F12) y el mensaje de la aplicación.
