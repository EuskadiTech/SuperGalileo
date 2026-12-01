// Run with NODE_PATH pointing to the isolated harness dependencies. No app startup.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const http = require('node:http'), https = require('node:https'), net = require('node:net');
for (const mod of [http, https]) for (const name of ['request', 'get']) mod[name] = () => { throw Error('Network forbidden'); };
net.connect = net.createConnection = global.fetch = () => { throw Error('Network forbidden'); };
const PouchDB = require('pouchdb-core').plugin(require('pouchdb-adapter-memory'));
const CryptoJS = require('crypto-js');
const {compile} = require('svelte/compiler');
const path = require('node:path');
const root = path.join(__dirname, '..');
const editor = fs.readFileSync(path.join(root, 'src/routes/notes/[id]/+page.svelte'), 'utf8');
compile(editor, {filename: 'notes.svelte', generate: 'client'});
const dbSource = fs.readFileSync(path.join(root,'src/lib/db.js'),'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'');
const context = {CryptoJS, browser:true, console, localStorage:{getItem:()=>JSON.stringify([{localDatabase:'fixture',encryptionKey:'synthetic-key'}])}};
vm.createContext(context);vm.runInContext(dbSource+'\nthis.wrap = wrapPouchDBWithEncryption;',context);
function editorFor(db, id) {
 const events = {success:[],error:[],goto:[]};
 let code = editor.split('<script>')[1].split('</script>')[0].replace(/^\s*import .*;$/gm,'');
 code=code.slice(0,code.indexOf('\n\tonMount(')).replace(/\$state\(([^\n]*?)\)/g,'($1)');
 code=code.replace("let idParam = $derived(page.params.id);",'let idParam = initialId;').replace("let isNew = $derived(idParam === '_new' && !savedId);",'');
 code=code.replace(/\bisNew\b/g,"(idParam === '_new' && !savedId)");
 const c={initialId:id,console,toast:{success:x=>events.success.push(x),error:x=>events.error.push(x)},goto:async x=>events.goto.push(x),confirm:()=>c.confirmed,safeRandomString:()=> 'synthetic-new',confirmed:true};
 vm.createContext(c);vm.runInContext(code+`\nthis.api={load:loadData,save:saveNote,del:deleteNote,setDb:x=>dbInstance=x,set:(a,b)=>{asunto=a;contenido=b},state:()=>({asunto,contenido,loadedDoc,savedId})};`,c);
 c.api.setDb(db);return {...c.api,events,c};
}
(async()=>{
 for(const encrypted of [false,true]) for(const flat of [false,true]) {
  const raw=new PouchDB('synthetic-'+encrypted+'-'+flat,{adapter:'memory'});
  const rawGet=raw.get.bind(raw);
  const db=context.wrap(raw, encrypted?'fixture':'');
  const fields={Asunto:'old',Contenido:'old body',Autor:'ana',Extra:{keep:42}};
  const seed={_id:'notas:fixture',ExtraTop:'keep',...(flat?fields:{data:fields}),_attachments:{'qa.txt':{content_type:'text/plain',data:Buffer.from('synthetic bytes').toString('base64')}}};
  await db.put(seed);
  const persisted=await rawGet(seed._id);
  if(encrypted) assert.match(flat?persisted.Asunto:persisted.data,/^RSA\{/);
  assert.equal(typeof persisted._attachments,'object');
  const before=await db.get(seed._id);const bytes=Buffer.from(await db.getAttachment(seed._id,'qa.txt'));
  const ui=editorFor(db,'fixture');await ui.load('fixture');ui.set('edited','body');await ui.save({preventDefault(){}});
  assert.equal(ui.events.error.length,0);
  const after=await new Promise((resolve,reject)=>db.get(seed._id,(e,v)=>e?reject(e):resolve(v)));
  assert.equal((flat?after:after.data).Asunto,'edited');assert.equal((flat?after:after.data).Extra.keep,42);assert.equal(after.ExtraTop,'keep');
  assert.equal(after._attachments['qa.txt'].digest,before._attachments['qa.txt'].digest);assert.equal(after._attachments['qa.txt'].content_type,'text/plain');assert.deepEqual(Buffer.from(await db.getAttachment(seed._id,'qa.txt')),bytes);assert.equal('_encrypted' in after,false);
  if(flat) assert.equal('data' in after,false);
  // The stale editor must not overwrite an external revision.
  await db.put({...after,ExtraTop:'external'});ui.set('stale','bad');await ui.save({preventDefault(){}});assert.equal(ui.events.error.length,1);assert.equal((await db.get(seed._id)).ExtraTop,'external');
  // Delete uses the loaded revision, so stale delete also conflicts.
  await ui.del();assert.equal(ui.events.error.length,2);await db.get(seed._id);
  const del=editorFor(db,'fixture');await del.load('fixture');del.c.confirmed=false;await del.del();await db.get(seed._id);del.c.confirmed=true;await del.del();await assert.rejects(db.get(seed._id),e=>e.status===404);
  const fresh=editorFor(db,'_new');await fresh.load('_new');fresh.set('draft','text');await fresh.save({preventDefault(){}});assert.equal(fresh.state().asunto,'draft');fresh.set('second','text2');await fresh.save({preventDefault(){}});assert.equal((await db.get('notas:synthetic-new')).data.Asunto,'second');assert.equal((await db.allDocs()).rows.length,1);
  const failure=editorFor({put:async()=>{throw Error('synthetic failure')}},'_new');failure.set('keep draft','keep body');await failure.save({preventDefault(){}});assert.equal(failure.state().asunto,'keep draft');assert.equal(failure.events.success.length,0);
  await raw.destroy();console.log('PASS', {encrypted,flat});
 }
 assert.match(editor,/\{#if !isNew && loadedDoc \}/);
 const home=fs.readFileSync(path.join(root,'src/routes/+page.svelte'),'utf8');compile(home,{filename:'home.svelte',generate:'client'});
 for(const [,route] of home.matchAll(/href="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(root,'src/routes',route,'+page.svelte')),route);
 console.log('PASS Svelte compilation, delete visibility and home routes');
})().catch(e=>{console.error(e);process.exitCode=1});
