import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as c from 'node:crypto';
const base='http://127.0.0.1:'+(process.env.PORT||8764);
const request=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return [r.status,await r.json()]};
const {publicKey,privateKey}=c.generateKeyPairSync('rsa',{modulusLength:2048});
const spki=publicKey.export({format:'der',type:'spki'}).toString('base64');
const files=(await(await fetch(base+'/catalogue')).json()).files;
const groups=Object.groupBy(files,f=>f.split('.').pop());assert(Object.values(groups).every(g=>g.length===2));
const [,exp]=await request('/issue',{name:files[0],term:'test',spki});
for(const name of files){
 const [s,p]=await request('/issue',{name,term:'standard',spki});assert.equal(s,200);
 const [status,t]=await request('/unlock',{lic:p.lic,sig:p.sig,spki});assert.equal(status,200);
 const m=JSON.parse(Buffer.from(p.lic,'base64')),raw=c.privateDecrypt({key:privateKey,oaepHash:'sha256'},Buffer.from(t.wrapped,'base64'));
 function decrypt(body){const d=c.createDecipheriv('aes-256-gcm',raw,Buffer.from(m.iv,'base64'));d.setAuthTag(Buffer.from(m.tag,'base64'));return Buffer.concat([d.update(body),d.final()])}
 const data=Buffer.from(p.data,'base64');assert.deepEqual(decrypt(data),fs.readFileSync(new URL('./samples/'+name,import.meta.url)));data[0]^=1;assert.throws(()=>decrypt(data));
}
assert.equal((await request('/unlock',{lic:exp.lic,sig:exp.sig,spki:'different'}))[0],403);
const changed=JSON.parse(Buffer.from(exp.lic,'base64'));changed.expires+=86400000;
assert.equal((await request('/unlock',{lic:Buffer.from(JSON.stringify(changed)).toString('base64'),sig:exp.sig,spki}))[0],403);
assert.equal((await fetch(base+'/samples/'+files[0])).status,404);
console.log(files.length+' samples, two per format: right key, wrong key, signed licence, altered data and raw route checks passed.');
await new Promise(r=>setTimeout(r,Math.max(0,JSON.parse(Buffer.from(exp.lic,'base64')).expires-Date.now()+100)));
assert.equal((await request('/unlock',{lic:exp.lic,sig:exp.sig,spki}))[0],403);console.log('Real-time expiry rejected.');
