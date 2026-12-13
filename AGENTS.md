# Instrucciones para agentes: medium-downloader

## Propósito del proyecto

Crear una extensión de navegador que permita descargar un artículo de Medium como Markdown, junto con sus imágenes y los archivos de texto mostrados dentro del artículo que sean necesarios para leerlo sin conexión. Los archivos que solo aparezcan como enlaces conservarán su nombre y destino, sin descargarse.

El primer destino es Google Chrome. La arquitectura debe permitir adaptar la extensión a Microsoft Edge y Mozilla Firefox sin reescribir la extracción ni la conversión del contenido.

La extensión será software libre bajo licencia MIT, con repositorio público en GitHub, distribución gratuita y donaciones voluntarias mediante Ko-fi. Publicar la extensión no implica republicar los artículos descargados.

La primera entrega será una versión local instalable manualmente en Chrome, con instrucciones sencillas. Validarla antes de preparar la publicación en tiendas. Edge y Firefox son destinos posteriores.

## Alcance funcional

- Exportar el artículo que el usuario tiene abierto mediante una acción explícita en la extensión.
- Admitir artículos en `medium.com`, sus subdominios y dominios propios de publicaciones de Medium identificados mediante señales de la página. Desde la versión 0.1.2, por petición expresa del propietario, no limitar la detección al hostname: exigir estructura visible de artículo y señales concordantes de la plataforma, con ID de artículo. Las páginas ajenas a Medium deben rechazarse.
- Extraer título, autor, fecha y URL original cuando estén disponibles, además del cuerpo del artículo.
- Conservar encabezados, párrafos, listas, citas, enlaces, énfasis, separadores y bloques de código con su lenguaje cuando pueda identificarse.
- Conservar pies de imagen y texto alternativo cuando existan.
- Excluir navegación, recomendaciones, publicidad y otros elementos ajenos al artículo.
- Incluir siempre las imágenes utilizadas por el artículo y sustituir sus URLs por rutas relativas a los archivos locales. No ofrecer una opción para omitirlas; los fallos de descarga deben comunicarse.
- Incluir las imágenes y los archivos de texto o código efectivamente mostrados dentro del artículo, sin ofrecer una opción para omitirlos. No descargar un archivo por aparecer únicamente como enlace, aunque su URL termine en `.txt`, `.csv`, `.json`, `.ipynb` o una extensión de código fuente.
- Por petición expresa del propietario, los notebooks `.ipynb` incrustados como GitHub Gist deben conservar su nombre y enlace original, sin descargar el archivo ni solicitar permisos para su host. Esta decisión no afecta a los bloques de código visibles del Gist que sí se incorporan al Markdown.
- Mantener el nombre o texto de cada enlace y su destino original como enlace clicable. Las tarjetas de previsualización y los enlaces dentro de pies, listas, citas o tablas tampoco autorizan la descarga del destino.
- Informar de contenido incompleto, recursos inaccesibles y formatos no compatibles sin presentar una exportación parcial como completa.
- Descargar siempre un ZIP con el Markdown y los recursos disponibles, incluso cuando el artículo solo contenga texto.
- Generar Markdown compatible con Obsidian, GitHub y VS Code, usando rutas relativas estándar y evitando sintaxis exclusiva de una aplicación.
- Incluir una cabecera YAML con los campos `title`, `author`, `source`, `published` y `downloaded`. Omitir los metadatos de origen que no puedan extraerse con fiabilidad; generar `downloaded` a partir de la fecha de exportación. Usar fechas ISO 8601 y serializar los valores de forma segura para YAML.
- Mantener también el título, la atribución disponible y el enlace original visibles en el cuerpo del Markdown.
- Conservar vídeos y contenido interactivo mediante su enlace y una descripción, sin descargar el vídeo ni intentar reproducir la interacción sin conexión.

## Interfaz de la primera versión

- Usar inglés para todos los textos visibles de la extensión: etiquetas, estados, errores y mensajes de donación. Conservar el idioma original del artículo.
- Al pulsar el icono, abrir un panel con el título del artículo, las opciones disponibles y un botón explícito de descarga.
- Mostrar el progreso, el resultado y los avisos de exportación parcial en el panel.
- Mantener el panel sencillo; un editor o una vista previa del Markdown no forman parte del alcance inicial.
- Incluir un enlace discreto de donación cuando exista un destino configurado.

No ampliar el alcance a descargas masivas, sincronización, cuentas propias, servicios remotos o republicación de contenido sin una petición expresa.

## Arquitectura y portabilidad

Separar responsabilidades y mantener las dependencias dirigidas hacia un núcleo independiente del navegador:

1. **Extracción:** transformar el DOM del artículo en un modelo de contenido normalizado. Debe poder probarse con documentos de muestra, sin una sesión real de Medium.
2. **Conversión:** transformar ese modelo en Markdown. No debe depender del DOM, de APIs de extensiones ni de peticiones de red.
3. **Recursos:** identificar, validar, descargar y asignar nombres locales a imágenes y adjuntos, además de resolver las referencias del documento.
4. **Empaquetado:** producir los archivos y el ZIP a partir del Markdown y de los recursos disponibles.
5. **Adaptadores del navegador:** encapsular APIs de pestañas, mensajería, permisos, almacenamiento y descargas.
6. **Interfaz:** iniciar la exportación y comunicar progreso, resultados y errores.

- Usar el modelo WebExtensions y aislar las diferencias entre navegadores en adaptadores y configuración de compilación.
- Preparar Chrome con Manifest V3 y comprobar los requisitos vigentes de cada navegador cuando se implemente o publique su versión.
- No dispersar referencias directas a `chrome.*` o `browser.*` por el núcleo.
- Mantener los manifiestos específicos de cada navegador mínimos y generarlos desde una configuración común cuando resulte práctico.
- No asumir que una operación seguirá viva mientras el popup esté abierto. Diseñar el ciclo de exportación teniendo en cuenta el cierre de la interfaz y el ciclo de vida del proceso de fondo.
- Preferir TypeScript con tipos estrictos para el código nuevo, salvo una decisión técnica documentada que justifique otra elección.
- Evitar frameworks, dependencias y servicios que no resuelvan una necesidad concreta del proyecto.

## Extracción y fidelidad

- Consultar [la investigación y el catálogo de traducción](analysis/medium-to-markdown.md) antes de implementar el extractor o el conversor. Distinguir las observaciones verificadas de las reglas propuestas.
- Usar el DOM como autoridad sobre contenido accesible, jerarquía y agrupación; enriquecerlo con datos estructurados del artículo cuando existan, manteniendo una alternativa que funcione sin Apollo. No depender de consultas GraphQL internas para la primera versión.
- Normalizar los tipos internos según su contexto: `H3` puede representar el título y varios fragmentos `PRE` pueden pertenecer a un único bloque de código. No convertir los tipos con sustituciones literales sin reconciliarlos con el documento.
- Preferir la semántica y la estructura del documento a clases CSS generadas o selectores frágiles.
- Encapsular los selectores y las particularidades de Medium para poder actualizarlos sin cambiar el resto del sistema.
- Reconocer dominios personalizados mediante señales combinadas del DOM, metadatos de Medium, enlaces de la app y/o datos concordantes del artículo. La presencia aislada de Apollo o una imagen de Medium no basta. Usar `activeTab` para inspeccionar la pestaña invocada, sin añadir permisos permanentes para todos los sitios. No convertir estas señales de compatibilidad en una garantía de autenticidad del servidor.
- Ignorar datos estructurados de otro artículo y URLs canónicas que no correspondan al ID actual. Resolver los enlaces relativos respecto a la página abierta, aunque la URL de atribución canónica use otro dominio de Medium.
- Resolver URLs relativas respecto al documento original y tratar imágenes con carga diferida y variantes de resolución.
- Escapar correctamente Markdown y conservar los caracteres Unicode y el código sin alteraciones innecesarias.
- No inventar metadatos ni contenido ausente. Conservar la atribución y el enlace a la fuente.
- Definir el comportamiento para tablas, fórmulas y otros elementos que Markdown no represente fielmente; usar enlaces o una indicación clara cuando no puedan conservarse. Para vídeos y contenido interactivo, conservar siempre el enlace y una descripción.

## Archivos y recursos

- Usar nombres de archivo seguros y deterministas, evitando colisiones, rutas absolutas y segmentos `..`.
- Mantener una estructura sencilla, por ejemplo `articulo.md` y `assets/`, dentro del ZIP.
- Deduplicar recursos repetidos y preservar extensiones coherentes con el tipo de contenido validado.
- Limitar tamaño, cantidad de recursos y concurrencia de descargas; documentar los límites elegidos.
- Validar protocolos, respuestas HTTP y tipos de contenido antes de incorporar un recurso. No tratar HTML de error o de inicio de sesión como una imagen o un adjunto válido.
- No ejecutar archivos descargados ni incorporar código remoto ejecutable a la extensión.
- Si falla un recurso, mantener una referencia útil al original y comunicar el fallo. Permitir conservar el resultado parcial cuando sea posible.

## Privacidad, permisos y acceso al contenido

- Procesar los artículos localmente. No enviar el contenido, el historial ni credenciales a servidores externos.
- Solicitar únicamente los permisos necesarios para la función implementada; preferir permisos temporales o concedidos por el usuario cuando sea viable.
- No incluir telemetría ni seguimiento de forma predeterminada.
- No registrar cookies, tokens, contenido privado ni URLs sensibles en mensajes de diagnóstico.
- Exportar solo el contenido al que el usuario tenga acceso legítimo en su sesión. No implementar evasión de muros de pago ni de controles de acceso.
- Tratar el DOM y todos los recursos externos como datos no confiables. Evitar la ejecución de contenido extraído al mostrar vistas previas.
- Mantener las descargas separadas de cualquier función futura de publicación. La exportación local no autoriza la redistribución del artículo.

## Distribución y donaciones

- Mantener disponible la funcionalidad principal de exportación sin pago, suscripción ni donación obligatoria.
- Mostrar un enlace externo a Ko-fi con el texto “Support this project”, discreto y voluntario, en el panel y en la documentación, sin interrumpir cada descarga.
- Usar el destino confirmado `https://ko-fi.com/luisjavierjn`, configurado en `src/config.ts`, el README y `.github/FUNDING.yml`. No sustituirlo por otras cuentas ni proveedores sin indicación del propietario.
- Preferir un enlace externo de donación frente a gestionar datos de pago dentro de la extensión.
- Antes de publicar, revisar las políticas vigentes de las tiendas de destino y documentar los permisos y el tratamiento de datos reales.
- Priorizar una compilación local instalable en Chrome y documentar cómo cargarla como extensión descomprimida. Facilitar la instalación para usuarios sin experiencia en desarrollo.
- El repositorio de destino será público en GitHub. No crear ni publicar el repositorio como parte de una tarea limitada a documentación o implementación local.
- Preparar la distribución en tiendas después de validar la versión local. Publicar en una tienda o configurar cobros requiere una instrucción expresa del propietario.
- Usar la licencia MIT del archivo `LICENSE`, con `luisjavierjn` como titular de derechos. Conservar los avisos de licencia y atribución exigidos por las dependencias.

## Verificación y mantenimiento

- Probar extracción y conversión con muestras locales representativas, sanitizadas o sintéticas; evitar depender de la disponibilidad del sitio para las pruebas habituales.
- Cubrir los comportamientos relevantes: bloques de código, listas anidadas, enlaces relativos, imágenes repetidas, nombres conflictivos, recursos fallidos y artículos incompletos.
- Verificar que todas las referencias locales del Markdown correspondan a archivos del paquete y que el ZIP pueda extraerse y leerse sin conexión.
- Comprobar manualmente el flujo completo en Chrome antes de considerar lista la primera versión.
- Validar por separado Edge y Firefox antes de anunciar compatibilidad. La arquitectura portable no sustituye esas comprobaciones.
- Para cambios de código, ejecutar las comprobaciones pertinentes de tipos, formato, compilación y pruebas que ya existan. Comunicar qué se verificó y qué no pudo verificarse.
- Mantener el README actualizado con instalación de desarrollo, compilación, uso, navegadores comprobados, permisos, limitaciones y donaciones cuando estén configuradas.

### Artículos de referencia para validación manual

El propietario ha seleccionado estos artículos como casos de aceptación:

- https://medium.com/@mykidong/howto-grpc-java-client-side-load-balancing-using-consul-8f729668d3f8
- https://medium.com/food-for-ai/15-advanced-bar-chart-techniques-built-with-ai-aa756610a6be
- https://python.plainenglish.io/how-to-write-a-book-in-markdown-a-complete-guide-for-everyone-be02c6fa90e7 (dominio personalizado autorizado como caso de la versión 0.1.2).

Al validar la versión local, abrir cada artículo con el acceso disponible en la sesión del usuario, exportarlo y comparar el resultado con el contenido visible. Comprobar orden y fidelidad del texto, bloques de código, imágenes, enlaces y adjuntos cuando existan; verificar la lectura del ZIP extraído en Obsidian, GitHub y VS Code. Registrar recursos fallidos o contenido inaccesible sin eludir restricciones. Estas URLs son referencias de validación, no evidencia de compatibilidad ya comprobada ni autorización para incorporar los artículos completos al repositorio.

## Forma de trabajar en este repositorio

- Leer el código y las instrucciones locales antes de modificarlo. Este archivo define la dirección del proyecto; no afirma que las funciones descritas ya estén implementadas.
- Avanzar con decisiones reversibles dentro del alcance solicitado y documentar las decisiones de arquitectura que afecten a portabilidad, privacidad o formato de exportación.
- No añadir funciones ajenas al objetivo ni realizar refactorizaciones amplias sin necesidad.
- No incorporar secretos, credenciales, artículos privados ni descargas reales del usuario al repositorio.
- Usar español para la comunicación con el propietario y estas instrucciones; preferir inglés para identificadores de código y nombres técnicos. La interfaz del producto será en inglés. El idioma de la documentación pública puede decidirse al prepararla.
