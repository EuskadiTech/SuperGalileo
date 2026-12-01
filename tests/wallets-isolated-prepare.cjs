const fs=require('fs');const path=require('path');
let s=fs.readFileSync('SuperGalileo/tests/wallets.test.js','utf8');
s=s.replace("import PouchDB from 'pouchdb';", "import PouchDBCore from 'pouchdb-core';\nimport memory from 'pouchdb-adapter-memory';\nconst PouchDB = PouchDBCore.plugin(memory);");
s=s.replaceAll("'../src/lib/", "'"+path.resolve('SuperGalileo/src/lib')+'/');
s=s.replace("const folder = await mkdtemp(join(tmpdir(), 'galileo-wallet-test-'));\n\tconst db = new PouchDB(join(folder, 'database'));", "const db = new PouchDB('synthetic-wallet-' + Math.random(), {adapter:'memory'});");
s=s.replace("\n\t\tawait rm(folder, { force: true, recursive: true });",'');
s="import http from 'node:http';\nimport https from 'node:https';\nimport net from 'node:net';\nfor (const mod of [http, https]) for (const name of ['request','get']) mod[name]=()=>{throw Error('Network forbidden')};\nnet.connect=net.createConnection=globalThis.fetch=()=>{throw Error('Network forbidden')};\n"+s;
fs.writeFileSync('harness/wallets-isolated.mjs',s);
