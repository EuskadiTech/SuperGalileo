// Run from repository parent with NODE_PATH pointing to harness/node_modules.
const fs=require('fs'),path=require('path');
const {compile,compileModule}=require('svelte/compiler');
const out=path.resolve('harness/dom');fs.mkdirSync(out,{recursive:true});
function component(name,source){fs.writeFileSync(path.join(out,name+'.mjs'),compile(source,{filename:name+'.svelte',generate:'client'}).js.code)}
component('Icon','<svg></svg>');
component('Button',fs.readFileSync('SuperGalileo/src/lib/comp/buttons/Button.svelte','utf8').replace("import SvgIcon from '@jamescoyle/svelte-icon';","import SvgIcon from './Icon.mjs';").replace("import { mdiLink } from '@mdi/js';","const mdiLink='';"));
fs.writeFileSync(path.join(out,'page.mjs'),compileModule("export const page = $state({params:{id:'_new'}});",{filename:'page.svelte.js',generate:'client'}).js.code);
fs.writeFileSync(path.join(out,'adapters.mjs'),`import {page} from './page.mjs';
export const getActiveDb=()=>globalThis.fixtureDb;
export const getActiveDbConfig=()=>({localDatabase:'synthetic'});
export const safeRandomString=()=> 'created';
export const toast={success:x=>globalThis.events.success.push(x),error:x=>globalThis.events.error.push(x)};
export const m={db_load_error:()=> 'synthetic load failure'};
export async function goto(url){globalThis.events.urls.push(url);if(url.startsWith('/notes/')) page.params.id=decodeURIComponent(url.slice(7));}
`);
let s=fs.readFileSync('SuperGalileo/src/routes/notes/[id]/+page.svelte','utf8');
s=s.replace("'$app/state'","'./page.mjs'").replace("'$app/navigation'","'./adapters.mjs'").replace("'$lib/db'","'./adapters.mjs'").replace("'$lib/comp/buttons/Button.svelte'","'./Button.mjs'").replace("'$lib/paraglide/messages'","'./adapters.mjs'").replace("'svelte5-toaster'","'./adapters.mjs'");
s=s.replace(/\s*import SvgIcon[^;]+;/,'').replace(/\s*import PersonSelector[^;]+;/,'').replace(/import \{ mdiArrowLeft[^;]+;/,"const mdiContentSave='', mdiDelete='', mdiPrinter='';");component('Editor',s);
fs.writeFileSync(path.join(out,'run.mjs'),`
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import http from 'node:http';import https from 'node:https';import net from 'node:net';
for(const mod of [http,https]) for(const key of ['request','get']) mod[key]=()=>{throw Error('Network forbidden')};
net.connect=net.createConnection=globalThis.fetch=()=>{throw Error('Network forbidden')};
const dom=new JSDOM('<div id="app"></div>',{url:'https://synthetic.invalid/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Text','Comment','Event','CustomEvent','HTMLFormElement','HTMLInputElement','HTMLTextAreaElement','HTMLMediaElement']) Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true});
globalThis.events={urls:[],success:[],error:[]};let confirmed=false;globalThis.confirm=()=>confirmed;
const docs=new Map();let fail=false;let pending=new Map();const puts=[],removes=[];
globalThis.fixtureDb={async get(id){if(pending.has(id))return pending.get(id).promise;return structuredClone(docs.get(id));},async put(doc){if(fail)throw Error('synthetic failure');puts.push(structuredClone(doc));const rev=String(puts.length);docs.set(doc._id,{...structuredClone(doc),_rev:rev});return {id:doc._id,rev};},async remove(doc){removes.push(doc);docs.delete(doc._id);}};
const {mount,tick,unmount}=await import('svelte');const {page}=await import('./page.mjs');const {default:Editor}=await import('./Editor.mjs');
const app=mount(Editor,{target:document.querySelector('#app')});
async function settle(){await tick();await new Promise(r=>setTimeout(r,0));await tick();}
const title=()=>document.querySelector('textarea.title');
function edit(value){title().value=value;title().dispatchEvent(new Event('input',{bubbles:true}));}
async function save(){document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await settle();}
const deleteButton=()=>[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Eliminar'));
async function route(id){page.params.id=id;await settle();}
await settle();assert.equal(deleteButton(),undefined);edit('first');await save();assert.equal(page.params.id,'created');assert.equal(events.urls.at(-1),'/notes/created');assert.equal(title().value,'first');edit('second');await save();assert.equal(puts.length,2);assert.equal(puts[0]._id,puts[1]._id);assert.equal(puts[1]._rev,'1');assert.equal(title().value,'second');assert.ok(deleteButton());
for(const id of ['a','b'])docs.set('notas:'+id,{_id:'notas:'+id,_rev:'1',data:{Asunto:id,Contenido:id}});
await route('a');assert.equal(title().value,'a');await route('b');assert.equal(title().value,'b');await route('_new');assert.equal(title().value,'');assert.equal(deleteButton(),undefined);
fail=true;edit('keep draft');const successes=events.success.length;await save();assert.equal(title().value,'keep draft');assert.equal(events.success.length,successes);assert.equal(page.params.id,'_new');fail=false;
let resolve;const promise=new Promise(r=>resolve=r);pending.set('notas:a',{promise});await route('a');await route('b');assert.equal(title().value,'b');resolve(docs.get('notas:a'));await settle();assert.equal(title().value,'b');
pending.delete('notas:a');let resolve2;pending.set('notas:a',{promise:new Promise(r=>resolve2=r)});await route('a');await route('_new');edit('new draft');resolve2(docs.get('notas:a'));await settle();assert.equal(title().value,'new draft');assert.equal(deleteButton(),undefined);
await route('b');confirmed=false;deleteButton().click();await settle();assert.equal(removes.length,0);confirmed=true;deleteButton().click();await settle();assert.equal(removes.length,1);assert.equal(removes[0]._id,'notas:b');assert.equal(events.urls.at(-1),'/notes');
await unmount(app);console.log('PASS DOM: real Svelte runes/onMount/effect, create URL, second save, routes, draft failure, pending reads, cancel/delete');
`);
