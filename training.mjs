// Node.js 20+. Register once, then stream a package into an unrestricted local program.
import * as c from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const dir=path.join(os.homedir(),'.fieldwork-demo'), file=path.join(dir,'training-key.pem');
const arg=process.argv[2],register=arg==='--register';
if(!arg)throw Error('Supply --register or a .fieldpack path.');
if(register&&!fs.existsSync(file)){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  fs.writeFileSync(file,c.generateKeyPairSync('rsa',{modulusLength:3072}).privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600,flag:'wx'});
}
const key=fs.readFileSync(file),spki=c.createPublicKey(key).export({format:'der',type:'spki'}).toString('base64');
if(register)console.log(spki);
else{
  const p=JSON.parse(fs.readFileSync(arg)),r=await fetch((process.env.FIELDWORK_PORTAL||'http://127.0.0.1:8764')+'/unlock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lic:p.lic,sig:p.sig,spki})});
  const result=await r.json();if(!r.ok)throw Error(result.error);
  const raw=c.privateDecrypt({key,oaepHash:'sha256'},Buffer.from(result.wrapped,'base64')),m=JSON.parse(Buffer.from(p.lic,'base64'));
  const aes=c.createDecipheriv('aes-256-gcm',raw,Buffer.from(m.iv,'base64'));aes.setAuthTag(Buffer.from(m.tag,'base64'));
  const plain=Buffer.concat([aes.update(Buffer.from(p.data,'base64')),aes.final()]);process.stdout.write(plain);raw.fill(0);
}
