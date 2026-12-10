# Validación de la primera versión local

Validación realizada el 10 de diciembre de 2026 para Medium Downloader 0.1.0, en Chrome con la sesión de Medium del propietario. La extensión se cargó mediante **Load unpacked** desde `dist/chrome` y se invocó desde su icono real en la barra del navegador.

## Comprobaciones automáticas

`npm run check` completado: comprobación estricta de TypeScript, 23 pruebas de comportamiento y compilación del directorio instalable y del ZIP de distribución.

Las pruebas usan documentos sintéticos y respuestas de red simuladas. Cubren agrupación de código antiguo, saltos de línea, imágenes con carga diferida y variantes, exclusión de avatares, referencias Apollo, contenido oculto, encabezados, código con delimitadores, listas anidadas, citas, Unicode, enlaces inseguros, extractos, tipos de bloque desconocidos, YAML, nombres de archivo, paquetes ZIP, deduplicación, adjuntos UTF-8 y recursos inválidos o fallidos.

## Exportaciones reales desde Chrome

| Caso | Bloques de código | Imágenes locales | Resultado |
| --- | --- | --- | --- |
| Artículo de gRPC, ID `8f729668d3f8` | 8 | 0 | ZIP descargado sin avisos |
| Artículo de gráficos, ID `aa756610a6be` | 16 | 20 | ZIP descargado sin avisos |
| Artículo de visualizaciones, ID `36342208374b` | 10 | 12 | ZIP descargado sin avisos, con el estado inicial de otro artículo |

Para los tres artículos se comparó el SHA-256 del texto de cada bloque exportado con el texto renderizado de su contenedor `pre` en Medium. Coincidieron todos los bloques, incluidos espacios y saltos de línea.

Las 20 imágenes del segundo ZIP se abrieron y verificaron con un decodificador de imágenes. Todas las referencias locales del Markdown corresponden a archivos incluidos en el paquete. No se incluyeron el avatar ni los controles del lector. Las descargas de artículos y sus versiones extraídas se conservaron en Downloads, fuera del repositorio.

También se comprobó que la exportación del segundo artículo termina después de cerrar el panel y navegar a otra página. Al reabrir el panel se recupera el estado de la última exportación.

## Corrección de navegación entre artículos

Al abrir [10 Unusual Data Visualizations You Can Build With AI](https://medium.com/food-for-ai/10-unusual-data-visualizations-you-can-build-with-ai-36342208374b) mediante navegación interna, el estado inicial de Apollo no contenía la entrada del artículo actual. El extractor anterior conservaba párrafos e imágenes, pero omitía sus diez bloques de código, catorce encabezados del cuerpo, tres listas y dos citas.

La detección ahora utiliza los identificadores de los bloques renderizados y el contexto de los párrafos del cuerpo sin exigir una coincidencia en Apollo. La corrección se comprobó sobre la misma página, sin recargarla, y mediante pruebas sintéticas con un estado perteneciente a un artículo anterior. El ZIP final incluye las doce imágenes, los diez bloques de código, las listas, citas y encabezados.

El enlace de documentación de `pywaffle.readthedocs.io` termina en `.html`, pero es un enlace normal. Se conserva su texto y destino sin solicitar el recurso ni marcarlo como un adjunto fallido. Una respuesta HTML inesperada para una imagen o para un archivo efectivamente mostrado en el artículo continúa generando un aviso.

## Enlaces y archivos mostrados

Los enlaces normales conservan su nombre o texto y su destino original. No se descargan sus archivos, independientemente de que terminen en `.txt`, `.json`, `.csv`, `.ipynb`, `.md` u otra extensión. Las tarjetas de previsualización y los enlaces dentro de pies, listas, citas y tablas siguen la misma regla. Tampoco se solicitan permisos para los destinos de esos enlaces.

La exportación del artículo `aa756610a6be` se volvió a comprobar con esta regla. El ZIP contiene las 20 imágenes y los 16 bloques de código del artículo, sin descargar el cuaderno de Colab ni el README de GitHub que solo aparecen como enlaces. Ambos conservan su texto y su URL original en el Markdown. No hay notas de exportación, las imágenes son válidas y los bloques de código coinciden con sus hashes de referencia. El ZIP permanece en Downloads, fuera del repositorio.

Los archivos compatibles mostrados dentro de un iframe visible pueden incorporarse como recursos locales. El código ya renderizado se conserva directamente en el Markdown. Las pruebas distinguen estas incrustaciones de los enlaces normales, las tarjetas y los marcos ocultos; también comprueban que un enlace normal conserva su URL aunque otra incrustación descargue ese mismo archivo.

Para archivos efectivamente mostrados, las pruebas cubren la resolución de visores de GitHub y Colab, permisos para el origen de descarga, incorporación al ZIP y conservación del enlace cuando falla la descarga. Otra prueba comprueba que el proceso de fondo conserva el artículo y arranca el trabajo tras conceder un permiso aunque el panel ya se haya cerrado. No se descargan repositorios ni se ejecutan cuadernos.

## Lectura del resultado

El Markdown extraído del artículo de gráficos se abrió en la vista previa de VS Code y se comprobaron texto, listas, énfasis, pies e imágenes locales.

La lectura directamente en Obsidian y en la interfaz web de GitHub queda pendiente. No se ha publicado contenido del propietario para realizar estas comprobaciones. La validación estructural de enlaces y la vista previa de VS Code no sustituyen esos dos pasos.

## Límites de la validación

- Los adjuntos, errores de red y extractos están cubiertos mediante pruebas sintéticas; los artículos reales no ejercitan todos esos casos.
- No se ha validado una colección amplia de proveedores de embeds, cuadrículas, fórmulas ni tablas complejas.
- El recorrido real incluye artículos con datos estructurados disponibles y un artículo ausente del estado inicial de Apollo. La ausencia total del estado y otras variantes del documento se cubren con pruebas sintéticas.
- No se ha probado la recuperación tras cerrar completamente Chrome ni tras terminar forzosamente el documento offscreen. La interfaz permite detectar una ejecución interrumpida y reintentar; no existe reanudación de descargas parciales.
- Edge, Firefox y la distribución a través de tiendas continúan pendientes.


## Preparación local para la tienda — versión 0.1.1

El 10 de diciembre de 2026 se ejecutó `npm run release`: comprobación estricta de tipos, 24 pruebas correctas, compilación MV3 y generación del kit local. La prueba añadida comprueba que los recursos HTTP no solicitan permisos ni se descargan y que su enlace original permanece en el Markdown con un aviso.

La versión se obtiene de package.json para mantener sincronizados manifiesto y panel. Se incluyeron la política de privacidad local y los enlaces de contacto y Ko-fi. La política y la página de soporte están también en docs/ para alojarlas públicamente. Este directorio dejó de estar excluido en .gitignore para que GitHub Pages pueda publicarlo.

Las capturas de 1280 × 800 usan el HTML, CSS y JavaScript compilados del panel con una API de Chrome simulada y un artículo sintético. Se generaron en procesos headless con perfiles temporales propios y resolución de hosts externos bloqueada; no se usó la ventana del propietario ni su cuenta. Se revisó visualmente que aparecen los estados preparado y completado y los tres enlaces del pie. La imagen promocional mide 440 × 280 y el icono 128 × 128.

El ZIP sintético de ejemplo se genera con el empaquetador real y contiene Markdown y una imagen original, con enlace normal externo conservado. Las rutas locales y la integridad de los paquetes se verificaron. El paquete de extensión contiene manifest.json en la raíz y los avisos de licencia. Se generan sumas SHA-256 de los tres archivos de distribución.

No se repitió la descarga real desde la sesión del propietario para esta revisión: la última comprobación del paquete exacto 0.1.1 debe realizarla el propietario. La política pública y el repositorio aún no están publicados y no se ha enviado nada a Chrome Web Store. Las comprobaciones directas pendientes en Obsidian, GitHub, Edge y Firefox siguen pendientes.
