import * as c from 'node:crypto';import assert from 'node:assert/strict';import fs from 'node:fs';
const url='http://127.0.0.1:8764',generate=()=>c.generateKeyPairSync('rsa',{modulusLength:2048}),a=generate(),b=generate();
const spki=k=>k.publicKey.export({type:'spki',format:'der'}).toString('base64');
const post=(path,obj)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)});
const {files}=await(await fetch(url+'/catalogue')).json();
for(const name of files){
 const pack=await(await post('/issue',{spki:spki(a),name,term:'standard',runner:true})).json(),m=JSON.parse(Buffer.from(pack.lic,'base64'));
 const payload={lic:pack.lic,sig:pack.sig,spki:spki(a)};
 const t=await(await post('/unlock',payload)).json();const raw=c.privateDecrypt({key:a.privateKey,oaepHash:'sha256'},Buffer.from(t.wrapped,'base64')),aes=c.createDecipheriv('aes-256-gcm',raw,Buffer.from(m.iv,'base64'));aes.setAuthTag(Buffer.from(m.tag,'base64'));
 const out=Buffer.concat([aes.update(Buffer.from(pack.data,'base64')),aes.final()]);const preview='runner-previews/'+name+'.'+m.display;
 assert.deepEqual(out,fs.readFileSync(fs.existsSync(preview)?preview:'samples/'+name));
 assert.equal((await post('/unlock',{...payload,spki:spki(b)})).status,403);
}
console.log(files.length+' runner downloads verified, all rejected for second key');
