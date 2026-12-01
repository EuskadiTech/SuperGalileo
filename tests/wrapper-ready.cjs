// Regression derived from Vera's qa-ready.cjs: never await info before first operation.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const http=require('node:http'),https=require('node:https'),net=require('node:net');
for(const mod of [http,https]) for(const key of ['get','request']) mod[key]=()=>{throw Error('Network forbidden')};
net.connect=net.createConnection=global.fetch=()=>{throw Error('Network forbidden')};
const PouchDB=require('pouchdb-core').plugin(require('pouchdb-adapter-memory'));
const CryptoJS=require('crypto-js');
const c={browser:true,console,CryptoJS,localStorage:{getItem:()=>JSON.stringify([{localDatabase:'fixture',encryptionKey:'synthetic-ready-key'}])}};
vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/lib/db.js'),'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'')+'\nthis.wrap=wrapPouchDBWithEncryption;this.encrypt=encryptDoc;',c);
async function invoke(db,method,args,callback,expectedError){
 let count=0,notify;
 const notified=new Promise(resolve=>notify=resolve);
 const returned=db[method](...args,...(callback?[(error,value)=>{count++;notify({error,value});}]:[]));
 assert.equal(typeof returned?.then,'function','callback calls must return a promise too');
 let value,error;try{value=await returned;}catch(e){error=e;}
 if(expectedError){assert.equal(error?.status,expectedError);assert.equal(value,undefined);}else {assert.equal(error,undefined);assert.notEqual(value,undefined);}
 if(callback){const received=await notified;assert.equal(received.error||undefined,error);assert.equal(received.value,value);}
 await new Promise(resolve=>setImmediate(resolve));assert.equal(count,callback?1:0,'exactly one callback notification');
 return value;
}
(async()=>{
 let serial=0;
 for(const encrypted of [false,true])for(const callback of [false,true])for(const operation of ['existing','missing','bulk','bad-bulk']){
  const name='synthetic-ready-'+(++serial),key=encrypted?'fixture':'';
  if(operation==='existing'){
   const seed=new PouchDB(name,{adapter:'memory'});
   await seed.put(c.encrypt({_id:'notas:fixture',data:{Asunto:'existing note'}},encrypted?'synthetic-ready-key':''));
   await seed.close();
  }
  const raw=new PouchDB(name,{adapter:'memory'});
  assert.equal(raw.taskqueue.isReady,false,'must exercise a newly opened handle');
  const db=c.wrap(raw,key);
  if(operation==='existing'){
   const doc=await invoke(db,'get',['notas:fixture'],callback);assert.equal(doc.data.Asunto,'existing note');assert.ok(doc._rev);
  }else if(operation==='missing') await invoke(db,'get',['notas:missing'],callback,404);
  else if(operation==='bad-bulk') await invoke(db,'bulkDocs',[{docs:'invalid'}],callback,400);
  else{
   const result=await invoke(db,'bulkDocs',[[{_id:'notas:bulk',data:{Asunto:'bulk note'}}]],callback);
   assert.equal(result.length,1);assert.equal(result[0].ok,true);assert.equal(result[0].id,'notas:bulk');assert.ok(result[0].rev);
   assert.equal((await db.get('notas:bulk')).data.Asunto,'bulk note');
  }
  await raw.destroy();console.log('PASS ready',JSON.stringify({encrypted,callback,operation}));
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
