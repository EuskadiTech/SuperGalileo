// Install tests/isolated-harness dependencies, then run: node tests/inventory-dom.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { compile } = require('./isolated-harness/node_modules/svelte/compiler');
const out = path.resolve('tests/isolated-harness/.inventory-temp');
fs.mkdirSync(out, { recursive: true });
const source = fs
	.readFileSync('src/routes/inventory/+page.svelte', 'utf8')
	.replace("'$lib/db'", "'./adapter.mjs'")
	.replace("'$lib/inventory'", "'./inventory.mjs'");
fs.writeFileSync(
	path.join(out, 'Component.mjs'),
	compile(source, { filename: 'Inventory.svelte', generate: 'client', runes: true }).js.code
);
fs.copyFileSync('src/lib/inventory.js', path.join(out, 'inventory.mjs'));
fs.writeFileSync(
	path.join(out, 'adapter.mjs'),
	'export const getActiveDb = () => globalThis.fixtureDb;'
);
fs.writeFileSync(
	path.join(out, 'run.mjs'),
	`
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import PouchDB from 'pouchdb-core';
import memory from 'pouchdb-adapter-memory';
PouchDB.plugin(memory);
const dom = new JSDOM('<div id="app"></div>', { url: 'https://synthetic.invalid/' });
for (const key of ['window','document','navigator','HTMLElement','Element','Node','Text','Comment','Event','CustomEvent','HTMLFormElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLOptionElement','MutationObserver','HTMLMediaElement']) Object.defineProperty(globalThis, key, {value: dom.window[key], configurable: true});
const db = new PouchDB('inventory-dom', {adapter: 'memory'});
globalThis.fixtureDb = db;
const { mount, unmount, tick } = await import('svelte');
const { default: Inventory } = await import('./Component.mjs');
const app = mount(Inventory, {target: document.querySelector('#app')});
async function settle() { for(let i=0;i<5;i++){await tick(); await new Promise(r=>setTimeout(r,5));} }
const button = (text) => [...document.querySelectorAll('button')].find(e=>e.textContent.trim()===text);
const field = (text) => [...document.querySelectorAll('label')].find(e=>e.textContent.trim().startsWith(text))?.querySelector('input,select,textarea');
async function set(text, value) {const el=field(text); assert.ok(el, text); el.value=value; el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input', {bubbles:true})); await settle();}
async function submit() {document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); await settle();}
await settle(); button('Catálogo').click(); await settle();
await set('Gestionar', 'location'); await set('Nombre','Almacén'); await submit();
await set('Nombre','Cocina'); await submit();
await set('Gestionar','category'); await set('Nombre','Alimentos'); await submit();
const docs = async () => (await db.allDocs({include_docs:true})).rows.map(r=>r.doc);
const id = async (name) => (await docs()).find(r=>r.name===name)._id;
await set('Gestionar','product'); await set('Nombre','Café'); await set('Unidad','kg'); await set('Categoría', await id('Alimentos')); await submit();
button('Registrar movimiento').click(); await settle();
await set('Producto',await id('Café')); await set('Destino',await id('Almacén')); await set('Cantidad','5'); await submit();
assert.equal((await docs()).filter(r=>r.kind==='movement').length,1);
await set('Tipo','transfer'); await set('Origen',await id('Almacén')); await set('Destino',await id('Cocina')); await set('Cantidad','2'); await submit();
await set('Cantidad','99'); await submit(); assert.match(document.querySelector('[role=alert]').textContent,/suficientes/);
assert.equal((await docs()).filter(r=>r.kind==='movement').length,2);
button('Existencias').click(); await settle();
assert.match(document.querySelector('tbody').textContent,/3 kg/); assert.match(document.querySelector('tbody').textContent,/2 kg/);
button('Catálogo').click(); await settle(); button('Archivar').click(); await settle(); assert.match(document.querySelector('[role=alert]').textContent,/existencias/);
button('Historial').click(); await settle(); assert.equal(document.querySelectorAll('tbody tr').length,2);
await set('Buscar','ausente'); assert.match(document.querySelector('tbody').textContent,/No hay movimientos/);
globalThis.fixtureDb = new PouchDB('inventory-empty',{adapter:'memory'}); window.dispatchEvent(new Event('database-changed')); await settle();
button('Catálogo').click(); await settle(); assert.match(document.querySelector('ul').textContent,/No hay registros/);
globalThis.fixtureDb = null; window.dispatchEvent(new Event('database-changed')); await settle(); assert.match(document.body.textContent,/Conecta una base/);
await unmount(app); await db.destroy();
console.log('PASS: real Svelte DOM + PouchDB memory: catalog, entries, transfers, overselling, stock, archive protection, history filters, database switch, no database.');
`
);
const result = spawnSync(process.execPath, ['--conditions=browser', path.join(out, 'run.mjs')], {
	stdio: 'inherit'
});
fs.rmSync(out, { recursive: true, force: true });
process.exitCode = result.status ?? 1;
