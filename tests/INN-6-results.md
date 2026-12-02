# INN-6 — Verificación del almacén e inventario

Verificado el 2 de diciembre de 2026.

- `node --test tests/inventory.test.js`: 5 pruebas correctas. Entradas, salidas, traslados, conservación de totales, cantidades inválidas, precisión decimal, referencias duplicadas, unidades con historial y exportación CSV.
- `node tests/inventory-dom.cjs`: correcto. Compila el componente real de Svelte y lo ejecuta en JSDOM con PouchDB en memoria. Comprueba creación de ubicaciones, categorías y productos, entrada y traslado, bloqueo por stock insuficiente, existencias resultantes, bloqueo de archivado con stock, filtros del historial, cambio de base y ausencia de base activa.
- `node node_modules/vite/bin/vite.js build`: correcto; salida estática generada en `build`. Avisos existentes de selectores CSS en otras pantallas, tamaño de paquetes y patrón de precaché sin coincidencias.
- ESLint de los cuatro archivos nuevos: correcto con la clave `svelte/no-navigation-without-resolve` de la configuración existente movida a `rules` solamente en memoria. La configuración original del repositorio impide ejecutar ESLint directamente; no se ha modificado en esta tarea.
- `git diff --check`: correcto.
- Pruebas existentes `tests/wallets.test.js`: sin veredicto; el adaptador nativo LevelDB de sus dependencias no está disponible para Node 26 en darwin-arm64. La prueba de interfaz de inventario utiliza el adaptador en memoria.

La prueba de interfaz no sustituye una revisión visual en navegador real. No se ha desplegado ni se han usado bases de datos del usuario. La sincronización sigue siendo eventual; las salidas simultáneas desde terminales sin sincronizar pueden producir stock negativo, que se resalta en la consulta.
