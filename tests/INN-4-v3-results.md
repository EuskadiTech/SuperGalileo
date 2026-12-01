# Resultados v3 — 1 diciembre 2026

Base f390ae1cdde8d313e935090672d64f190d1c7e98. Node 26.13.1.

- Antes del arreglo: wrapper-ready.cjs falla exit 1, primera lectura existente
  devuelve undefined; aserción notEqual(value, undefined).
- Después: `NODE_PATH="$PWD/harness/node_modules" node SuperGalileo/tests/wrapper-ready.cjs`
  exit 0, 16 PASS (cifrado/callback/operación), con taskqueue.isReady=false.
- `NODE_PATH="$PWD/harness/node_modules" node SuperGalileo/tests/notes-isolated.cjs`
  exit 0, cuatro combinaciones PASS y compilación/rutas PASS.
- `NODE_PATH="$PWD/harness/node_modules" node SuperGalileo/tests/notes-dom.cjs`
  exit 0 (generación); `node --conditions=browser harness/dom/run.mjs`
  exit 0, PASS DOM, runas/onMount/effect reales y lecturas pendientes.
- `node SuperGalileo/tests/wallets-isolated-prepare.cjs` exit 0;
  `node --test harness/wallets-isolated.mjs` exit 0, 8 pruebas, 8 pass, 0 fail.
- `/opt/homebrew/bin/git -C SuperGalileo diff --check` exit 0.

Los comandos se ejecutan desde el padre de SuperGalileo. Receta y lock incluidos.
Solo bases memory y datos/claves sintéticos; red bloqueada en las pruebas.
No se ejecutaron navegador real/router completo, IndexedDB, build/lint global,
replicación ni TeleSec completo. Sin push/merge/deploy. No se repitió generación
Paraglide en v3: se reutilizaron los archivos generados localmente en v2.
