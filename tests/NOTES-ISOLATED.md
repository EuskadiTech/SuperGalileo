# INN-4: revisión local de notas

Base: f390ae1cdde8d313e935090672d64f190d1c7e98. Rama local: fix/legacy-notes.

El editor conserva el documento cargado y su revisión, modifica solo Asunto,
Contenido y Autor y mantiene el formato plano o anidado. Una creación mantiene
ID y revisión y navega a edición. Eliminar usa la revisión cargada y solo se
ofrece para notas persistidas. La portada oculta los siete módulos sin ruta.

El wrapper deja los campos reservados `_…` fuera del cifrado y descarta el
antiguo marcador interno `_encrypted` al escribir. Los campos ordinarios siguen
usando CryptoJS AES con envoltura RSA{…}; este nombre no significa cifrado RSA.
Se conserva la API de callbacks que PouchDB usa internamente, además de promesas.
No se cambian los bytes de adjuntos ni se añade gestión de adjuntos al editor.

## Reproducción
Desde la raíz del repositorio, crear un directorio dedicado `.notes-harness`:

```
npm install --prefix .notes-harness --cache ./.notes-harness/cache --ignore-scripts --no-audit --no-fund pouchdb-core@9.0.0 pouchdb-adapter-memory@9.0.0 crypto-js@4.2.0 svelte@5.56.1
NODE_PATH="$PWD/.notes-harness/node_modules" node tests/notes-isolated.cjs
```

La instalación descarga paquetes npm, sin ejecutar scripts. La prueba bloquea
HTTP, HTTPS, fetch y conexiones net; solo registra el adaptador memory y no carga
la aplicación, Header, configuración del usuario ni sincronización. `destroy`
se limita a bases sintéticas en memoria. No usa almacenamiento PouchDB de disco.

Resultado: exit 0, cuatro combinaciones plano/anidado × sin/con clave y
compilación de ambos componentes con Svelte 5.56.1. Comprueba campos adicionales,
bytes/tipo/digest, ciphertext real, ausencia de marcador, creación sin adjuntos,
segundo guardado sobre el mismo ID, error que conserva borrador, conflicto de
edición y eliminación, cancelar/confirmar eliminación, condición del botón y
rutas restantes. Se ejecutan las funciones reales extraídas del editor en VM,
con navegación, confirmación y toast sustituidos; wrapper real con PouchDB y AES.

## Límites
No se ejecutaron navegador/DOM, build completo, lint global, IndexedDB, CouchDB,
replicación, claves erróneas ni migración/reparación de adjuntos ya dañados. La
compilación no sustituye una prueba de navegación y reactividad en navegador.
No se garantiza recuperación de pérdidas previas ni equivalencia con todos los
casos históricos de TeleSec; se valida su formato AES, no su aplicación completa.

Se intentó ejecutar las ocho pruebas existentes de monederos con fixture adaptada
a PouchDB memory, sin borrado de disco y red bloqueada. No pudieron iniciarse:
ERR_MODULE_NOT_FOUND en src/lib/paraglide/messages.js importado por coffee.js.
No hay veredicto de regresión de monederos. No se generaron traducciones ni se
instalaron todas las dependencias de la aplicación para ocultar este límite.
`git diff --check` pasa. Sin datos reales, deploy, push, merge ni migraciones.

## Revisión 2: validación solicitada por QA

Se añade `notes-dom.cjs`. Compila y monta el editor y Button reales con Svelte y
jsdom. Conserva `$state`, `$derived`, `$effect`, `onMount`, binding de textarea y
handlers DOM; sustituye solo adaptadores externos (base sintética, notificaciones,
icono, configuración y navegación). El adaptador de navegación cambia el estado
reactivo `page.params.id`; no es el router completo de SvelteKit ni un motor de
navegador. Prueba _new → URL persistida → segundo guardado con ID/revisión,
navegación a/a b/_new, borrar y cancelar, borrador tras fallo, lectura de a que
termina después de b y lectura de a que termina después de abrir un borrador.
No se carga la aplicación ni Header. No hay servidor HTTP.

La prueba confirmó una carrera: una respuesta antigua sobrescribía la nota actual.
`loadVersion` invalida lecturas anteriores incluso al pasar a _new, y evita que un
guardado pendiente cambie el editor tras navegar. Al quitar el control en el
componente compilado, la aserción de DOM falla `a !== b`; con el control pasa.

Receta completa desde el directorio PADRE de una copia llamada `SuperGalileo`
(Node usado: 26.13.1). El manifiesto y lock adjuntos fijan dependencias transitivas:

```
mkdir -p harness
cp SuperGalileo/tests/isolated-harness/package*.json harness/
npm ci --prefix harness --cache ./harness/cache --ignore-scripts --no-audit --no-fund
cd SuperGalileo
../harness/node_modules/.bin/paraglide-js compile --project ./project.inlang --outdir ./src/lib/paraglide
cd ..
NODE_PATH="$PWD/harness/node_modules" node SuperGalileo/tests/notes-isolated.cjs
NODE_PATH="$PWD/harness/node_modules" node SuperGalileo/tests/notes-dom.cjs
node --conditions=browser harness/dom/run.mjs
node SuperGalileo/tests/wallets-isolated-prepare.cjs
node --test harness/wallets-isolated.mjs
```

La generación usa Paraglide 2.22.0 y el project.inlang del proyecto, igual que
paraglideVitePlugin; puede descargar los plugins públicos declarados por ese
archivo. Se ejecuta antes del bloqueo de red de las pruebas, sin abrir bases ni
iniciar Vite. El output src/lib/paraglide es generado/ignorado, no parte del patch.
El generador de la suite de monederos conserva las ocho pruebas y código del
producto: solo cambia su import PouchDB por core+memory y su fixture de disco por
bases sintéticas en memoria. Añade bloqueo HTTP/HTTPS/fetch/net. `destroy` opera
exclusivamente sobre esas bases memory; se elimina la limpieza de directorios.

Resultados revisión 2: generación exit 0; notas cuatro combinaciones exit 0;
DOM exit 0; monederos 8/8 exit 0; git diff --check exit 0. Se resuelve el límite
anterior de messages.js ausente y la falta de prueba de reactividad DOM. Siguen
sin ejecutarse navegador real, router SvelteKit completo, build/lint global,
IndexedDB ni replicación. Las comprobaciones DOM y PouchDB/AES se ejecutan en
harness separados: no se afirma un E2E completo del navegador con base real.

## Revisión 3: R1, contrato al abrir PouchDB

R1 fue reproducido con la regresión derivada del qa-ready.cjs de Vera: antes del
arreglo, `await get` devolvía undefined en la primera lectura. El wrapper ahora
retorna `result` tanto con callback como sin él; el callback sigue observando esa
misma promesa. Esto conserva el retorno que adapterFun/taskqueue espera cuando
reentra en el método con un callback interno antes de estar isReady.

Añadir a la receta desde el directorio padre:

```
NODE_PATH="$PWD/harness/node_modules" node SuperGalileo/tests/wrapper-ready.cjs
```

Resultado: 16 PASS. Cada caso usa un handle memory nuevo y comprueba isReady=false
antes de invocar la operación; no se espera info ni se añade demora previa.
Matriz: sin/con cifrado × sin/con callback × primera lectura existente, primera
lectura inexistente (404), bulkDocs válido y bulkDocs inválido (400). Se siembra
la nota existente mediante otro handle, con AES real cuando corresponde.
Las llamadas con callback también deben retornar una promesa: se comprueba que
promesa y callback reciben el mismo resultado/error y el callback se notifica
exactamente una vez, incluyendo un turno adicional del event loop. Bulk válido
comprueba ok/id/rev y lectura posterior, sin interpretar undefined como éxito.
Red bloqueada antes de cargar PouchDB; solo claves y almacenamiento memory
sintéticos. Sin nuevas dependencias, instalación, limpieza de disco ni servicios.

Repetición tras R1: notes-isolated 4 combinaciones PASS, DOM PASS, monederos 8/8,
git diff --check PASS. Se reutilizó el output Paraglide generado en la revisión 2;
no se regeneró ni se reinstalaron dependencias en esta revisión. Se conservan los
límites de navegador real/router completo, IndexedDB y replicación no probados.
