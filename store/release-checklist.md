# Publicación en Chrome Web Store

Estado: versión **0.1.1 enviada**, con último estado confirmado **Revisión pendiente**, y actualización **0.1.2 preparada localmente, todavía sin enviar**. [Repositorio público](https://github.com/luisjavierjn/medium-downloader), con rama principal `master`. El tag `v0.1.1-cws-submitted` conserva la referencia del código enviado. Contacto público confirmado: ciudadtecnologica@yahoo.com. Titular: luisjavierjn. Ko-fi: https://ko-fi.com/luisjavierjn.

## Archivos

- `dist/medium-downloader-chrome.zip`: **único ZIP que se sube como extensión**. Contiene manifest.json en la raíz.
- `store/assets/`: icono, dos capturas de demostración y promoción opcional.
- `store/listing.md`: descripción y campos de la ficha en inglés.
- `store/privacy-practices.md`: propósito, permisos y declaraciones de datos.
- `store/reviewer-instructions.md`: instrucciones para revisores, sin credenciales.
- `docs/`: página de soporte y política de privacidad listas para alojamiento estático.
- `dist/medium-downloader-source.zip`: copia del código fuente para el repositorio público, no para subir como extensión.
- `dist/medium-downloader-publication-kit.zip`: documentación, web y materiales gráficos. No subir como extensión.
- `dist/SHA256SUMS.txt`: integridad de los paquetes anteriores.

## 1. Comprobación local del propietario

La versión local anterior se probó en Chrome con tres artículos reales. La 0.1.2 añade identificación por señales de Medium en dominios personalizados y conserva el acceso temporal a la pestaña activa, sin nuevos permisos permanentes. Las pruebas automáticas y la compilación no sustituyen una última comprobación del paquete exacto a enviar.

1. Genera el ZIP siguiendo las instrucciones de abajo. Usa `npm run release` si también necesitas regenerar los materiales de publicación.
2. En `chrome://extensions`, recarga la extensión descomprimida desde `dist/chrome` y confirma la versión 0.1.2.
3. Exporta un artículo accesible con imágenes y código, tanto en medium.com como en una publicación de dominio personalizado reconocida. Comprueba también que una página ajena a Medium es rechazada. Comprueba el ZIP, encabezados numerados, imágenes y enlaces normales. Prueba los enlaces Privacy, Contact y Support this project.
4. Comprueba lectura en tus aplicaciones. VS Code ya se revisó con la versión local anterior; Obsidian y la vista de GitHub siguen pendientes de comprobación directa. No publiques artículos ajenos para hacer la prueba; usa contenido propio o sintético.

Las acciones de cuenta, verificación de correo y envío siguen a cargo del propietario. Cualquier inspección de la sesión de Chrome debe limitarse al artículo expresamente autorizado.

### Generar solo el ZIP de la extensión

Desde la carpeta del proyecto, ejecuta:

```sh
npm ci
npm run check
```

`npm ci` instala las dependencias del archivo de bloqueo. `npm run check` comprueba los tipos, ejecuta las pruebas y compila. Si termina correctamente, genera `dist/medium-downloader-chrome.zip`, el archivo que debes subir al elemento existente en Chrome Web Store, sin descomprimirlo ni volver a comprimirlo. También actualiza `dist/chrome/` para la comprobación local. Estos comandos no generan los materiales gráficos ni publican la extensión.

Antes de compilar, comprueba que la versión de `package.json` sea superior a la ya subida a la tienda. Si necesitas cambiarla, actualiza también `package-lock.json` con `npm install --package-lock-only` antes de ejecutar los comandos anteriores.

Para preparar además las imágenes, el ZIP de fuentes, el kit de publicación y las sumas de comprobación, ejecuta `npm run release` después de `npm ci`.

El ZIP original 0.1.1 está conservado localmente en `artifacts/releases/0.1.1/medium-downloader-chrome-v0.1.1-cws-submitted.zip`, con su suma SHA-256. No reemplazar ese artefacto con una compilación 0.1.2.

## 2. Publicar código y política de privacidad

El repositorio público ya existe: https://github.com/luisjavierjn/medium-downloader. Su rama principal es `master` y el remoto local `origin` ya apunta a él.

Sube los cambios locales, incluyendo `docs/index.html`, `docs/privacy.html`, `docs/site.css` y `docs/.nojekyll`. `docs/` está incluido en el repositorio; la investigación interna se conserva en `analysis/`, excluido mediante `.gitignore`. Conserva MIT y package-lock.json. Si añades .github/FUNDING.yml para el botón Sponsor, su contenido debe ser `ko_fi: luisjavierjn`. No subas node_modules, artículos personales ni dist. El archivo de fuentes contiene solo rutas explícitamente seleccionadas del proyecto.

En el repositorio, ve a **Settings → Pages → Deploy from a branch → master → /docs → Save**. Si usas otra rama, selecciónala. Espera al despliegue y abre sin iniciar sesión:

- https://luisjavierjn.github.io/medium-downloader/
- https://luisjavierjn.github.io/medium-downloader/privacy.html

Las dos URLs se comprobaron con HTTP 200 tras la configuración de Pages. Los cambios locales deben subirse a master para que la política y el soporte públicos reflejen la nueva versión antes de su envío. Puedes alojar docs/ en otro servicio HTTPS y usar sus URLs reales. La política no necesita estar dentro de Chrome para poder leerse.

## 3. Cuenta del desarrollador — a tu cargo

Abre tú https://chrome.google.com/webstore/devconsole. Usa tu cuenta de Google elegida para publicar. No hace falta abrir Gmail ni dar acceso a tu correo al asistente. Configura la verificación en dos pasos y completa el registro, las condiciones y la tasa que indique Google si aún no lo hiciste. El contacto público de soporte puede ser Yahoo; es independiente de la cuenta de Google del panel. Verifica los correos que te pida Google desde tus propias cuentas.

Si el panel solicita declaraciones adicionales sobre tu condición de comerciante, distribución o identidad, complétalas según tu situación real; no están inferidas por este proyecto.

## 4. Crear ficha y enviar

1. Para la **actualización 0.1.2**, usa el elemento ya creado y sube `dist/medium-downloader-chrome.zip` desde **Paquete** cuando decidas enviar la actualización. Si la revisión de 0.1.1 sigue pendiente, consulta el estado y las opciones actuales del panel antes de reemplazar ese envío. No crees un segundo elemento para una actualización.
2. Copia los campos de `store/listing.md`, idioma inglés y categoría de productividad adecuada a las opciones disponibles.
3. Añade `icon-128.png` y las dos capturas de 1280 × 800. La promoción de 440 × 280 es opcional.
4. Añade la URL pública y comprobada de privacidad y la de soporte. Usa ciudadtecnologica@yahoo.com como contacto de soporte donde corresponda.
5. Completa Privacy practices con `store/privacy-practices.md`. Declara contenido de sitios web y las URLs seleccionadas procesadas localmente; no afirmes que la extensión no maneja datos. No hay código remoto ejecutable.
6. Añade las instrucciones de `store/reviewer-instructions.md` donde el panel ofrezca notas o instrucciones de prueba. No compartas credenciales personales de Medium ni Google.
7. Selecciona distribución gratuita y pública, revisa países disponibles y las certificaciones. Vista previa de ficha y comprobación final antes de **Submit for review**.

Preparar este kit no implica aprobación de Google ni envío a revisión. Las políticas y campos pueden cambiar; revisa los mensajes actuales del panel.

## Referencias oficiales consultadas el 10 de diciembre de 2026

- Registro: https://developer.chrome.com/docs/webstore/register
- Cuenta: https://developer.chrome.com/docs/webstore/set-up-account
- Ficha y dimensiones: https://developer.chrome.com/docs/webstore/cws-dashboard-listing
- Privacidad: https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
- Tratamiento local: https://developer.chrome.com/docs/webstore/program-policies/user-data-faq
- Políticas: https://developer.chrome.com/docs/webstore/program-policies/policies/
