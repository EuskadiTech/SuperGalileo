# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@0.16.6 create --template minimal --no-types --add prettier eslint paraglide="languageTags:es, en, eu+demo:no" --install npm supergalileo
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Monederos y cobros de cafetería

En **Monederos** se pueden consultar movimientos y saldos, registrar operaciones en el datáfono y seleccionar el monedero con un QR. El historial muestra un calendario con los ingresos, gastos y su diferencia por día; al seleccionar una fecha aparecen sus movimientos visibles. El color indica el volumen de ingresos más gastos en relación con el día de mayor actividad del mes, no la diferencia. Los totales incluyen operaciones completadas, incluso archivadas, pero no transferencias. Desde una comanda o desde cocina, **Cobrar** abre el datáfono con el importe y la persona de la comanda. Al cobrarla desaparece de las listas activas; al revertir el ticket vuelve a aparecer.

El módulo usa la base PouchDB activa y el mismo acceso que el resto de la aplicación. `personas:*` conserva `Monedero_Balance` como saldo inicial; los nuevos tickets `pagos:*` con `WalletLedger` aportan los cambios al saldo. Si ya hay tickets históricos sin esa marca, se muestran sin volver a aplicar sus importes. No se importan datos de otras bases ni se activa la promoción de recargas, que estaba deshabilitada en el módulo anterior.

Cada movimiento registra sus efectos en un solo documento. La sincronización entre dispositivos es eventual: para evitar que dos cobros simultáneos usen el mismo saldo, opera desde un único terminal si los dispositivos no están sincronizados.

Pruebas del módulo: `node --test tests/wallets.test.js`.

## Almacén e inventario

El acceso **Almacén** de la pantalla inicial abre `/inventory`. En **Catálogo** se crean y editan ubicaciones, categorías y productos (referencia, unidad y categoría). Registra las existencias iniciales como entradas; después puedes registrar entradas, salidas y traslados entre ubicaciones. Se admiten cantidades de hasta seis decimales. Las salidas se validan contra las existencias locales actuales.

Las existencias se calculan a partir de documentos `inventory:movement:*` de la base activa, usando el mismo cifrado y sincronización que el resto de la aplicación. Cada traslado se guarda en un único documento para conservar juntos origen y destino. Los movimientos guardan fecha UTC y los nombres, referencia, unidad y categoría del momento de la operación. El historial permite filtrar por fechas UTC, texto, ubicación y categoría, y exportar el resultado a CSV para analíticas.

Los movimientos no se editan ni eliminan desde la interfaz: las correcciones se registran como operaciones contrarias con su motivo. Los registros del catálogo se archivan y restauran; no se pueden archivar productos o ubicaciones con existencias, ni cambiar la unidad de un producto con movimientos. No hay conversión automática de unidades ni descuentos automáticos por ventas de cafetería.

La sincronización es eventual: dos terminales sin sincronizar podrían registrar salidas sobre las mismas existencias. Coordina las salidas desde un único terminal y revisa los saldos negativos que se resaltan tras sincronizar.

Verificación: `node --test tests/inventory.test.js`. Para la prueba de interfaz con Svelte y PouchDB en memoria, instala las dependencias de `tests/isolated-harness` y ejecuta `node tests/inventory-dom.cjs`.

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

## Git Pages

El workflow de Forgejo compila la aplicación en `build/` y la publica en `https://supergalileo.tech.eus/` mediante el servidor Git Pages `pages.16w.eu` al actualizar `main` o lanzarlo manualmente. Los pull requests solo compilan la aplicación. El runner necesita Node.js compatible con las dependencias y acceso al servidor Git Pages; la acción usa el token de Forgejo proporcionado al workflow.

La regla de `static/_redirects` permite abrir directamente las rutas de la aplicación y recargarlas.
