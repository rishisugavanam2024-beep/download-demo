import os from 'node:os';
import http from 'node:http';
import * as c from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)), port=Number(process.env.PORT || 8764);
let origin='http://127.0.0.1:'+port;
const state=process.env.FIELDWORK_ISSUER_STATE||path.join(root,'.local-state');
fs.mkdirSync(state,{recursive:true,mode:0o700});
const secretPath=path.join(state,'issuer.json');
if(!fs.existsSync(secretPath)){
  const expiry=new Date(); expiry.setUTCFullYear(expiry.getUTCFullYear()+3);
  fs.writeFileSync(secretPath,JSON.stringify({master:c.randomBytes(32).toString('base64'), signing:c.generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'}),expiry:expiry.getTime()}),{flag:'wx',mode:0o600});
}
const issuer=JSON.parse(fs.readFileSync(secretPath)), master=Buffer.from(issuer.master,'base64');
const catalogue=fs.readdirSync(path.join(root,'samples')).filter(f=>/^[a-z-]+\.[a-z0-9]+$/.test(f)).sort();
const b64=b=>Buffer.from(b).toString('base64');
const keyFor=id=>c.createHmac('sha256',master).update(id).digest();
const hash=b=>c.createHash('sha256').update(b).digest('hex');
const nativeDir=path.join(state,'native');
function nativeEntry(name, entries, platform="macos"){
  const record=entries[name];
  if(!(record?.platforms??["macos"]).includes(platform))return null;
  if(!record || !/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+$/.test(record.file) ||
     typeof record.viewer!=='string' || !record.viewer.trim() || !/^[a-f0-9]{64}$/.test(record.sha256))return null;
  const target=path.join(nativeDir,record.file);
  if(!fs.lstatSync(target,{throwIfNoEntry:false})?.isFile())return null;
  const data=fs.readFileSync(target);
  if(hash(data)!==record.sha256 || data.equals(fs.readFileSync(path.join(root,'samples',name))))return null;
  return {data,file:record.file,viewer:record.viewer};
}
function nativeRecords(){
  const manifest=path.join(nativeDir,'approved.json');
  return fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest,'utf8')):{};
}
function recipient(spki){
  if(typeof spki!=='string'||spki.length>1500)throw Error('Invalid recipient key');
  const key=c.createPublicKey({key:Buffer.from(spki,'base64'),type:'spki',format:'der'});
  if(key.asymmetricKeyType!=='rsa'||![2048,3072,4096].includes(key.asymmetricKeyDetails.modulusLength))throw Error('Unsupported key');
  return key;
}
const assets={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css'],'/windows-tpm.ps1':['windows-tpm.ps1','text/plain']};
const server=http.createServer(async(req,res)=>{
  function send(status,body,type='application/json'){
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; object-src 'none'; img-src 'self' blob:; frame-src blob:; media-src blob:; frame-ancestors 'none'; base-uri 'none'"});res.end(type==='application/json'?JSON.stringify(body):body);
  }
  try{
    if(req.headers.host!==new URL(origin).host || (req.headers.origin && req.headers.origin!==origin))return send(403,{error:'Local origin required'});
    const release=/^\/runner-download\/(windows-x64|linux-x64|mac-arm64)$/.exec(req.url);
    if(req.method==='GET'&&release){
      const name='Fieldwork-Viewer-'+release[1]+'.zip',file=path.join(root,'releases',name);
      if(!fs.existsSync(file))return send(404,{error:'This desktop build is unavailable on this issuer.'});
      res.writeHead(200,{'Content-Type':'application/zip','Content-Length':fs.statSync(file).size,'Content-Disposition':'attachment; filename="'+name+'"','X-Content-Type-Options':'nosniff'});
      const stream=fs.createReadStream(file);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);return;
    }
    const readiumSample=/^\/readium\/(moby-dick|the-waste-land)\.lcpl$/.exec(req.url);
    if(req.method==='GET'&&readiumSample){
      const file=readiumSample[1]+'.lcpl';
      res.setHeader('Content-Disposition','attachment; filename="'+file+'"');
      return send(200,fs.readFileSync(path.join(root,'native-test',file)),'application/vnd.readium.lcp.license.v1.0+json');
    }
    if(req.method==='GET' && req.url==='/windows-linux-reader-test.zip'){
      res.setHeader('Content-Disposition','attachment; filename="windows-linux-reader-test.zip"');
      return send(200,fs.readFileSync(path.join(root,'native-test','windows-linux-reader-test.zip')),'application/zip');
    }
    // These operator-provisioned files retain the issuer's embedded access policy.
    if(req.method==='GET' && ['/native/north-ridge.pjpg','/native/tidal-basin.pjpg'].includes(req.url)){
      const name=path.basename(req.url), target=path.join(state,'purview',name);
      if(!fs.existsSync(target))return send(503,{error:'This sample is awaiting a Purview-protected image from the issuer.'});
      res.setHeader('Content-Disposition','attachment; filename="'+name+'"');
      return send(200,fs.readFileSync(target),'application/octet-stream');
    }
    const desktopRoute=/^\/desktop-files\/(windows|linux|macos)(?:\/([a-z-]+\.[a-z0-9]+))?$/.exec(req.url);
    if(req.method==='GET'&&desktopRoute){
      const [,platform,name]=desktopRoute, records=nativeRecords();
      if(!name)return send(200,Object.fromEntries(catalogue.map(file=>[file,nativeEntry(file,records,platform)?.viewer??null])));
      if(!catalogue.includes(name))return send(404,{error:'Unknown sample'});
      const entry=nativeEntry(name,records,platform);
      if(!entry)return send(503,{error:'No tested DRM artifact for this platform and format'});
      res.setHeader('Content-Disposition','attachment; filename="'+entry.file+'"');
      return send(200,entry.data,'application/octet-stream');
    }
    if(req.method==='GET'&&req.url==='/native-options'){
      const records=nativeRecords();
      return send(200,Object.fromEntries(catalogue.map(name=>[name,nativeEntry(name,records)?.viewer??null])));
    }
    if(req.method==='GET'&&req.url.startsWith('/finder/')){
      const name=req.url.slice('/finder/'.length);
      if(!catalogue.includes(name))return send(404,{error:'Unknown sample'});
      const entry=nativeEntry(name,nativeRecords());
      if(!entry)return send(503,{error:'No approved protected download for this sample'});
      res.setHeader('Content-Disposition','attachment; filename="'+entry.file+'"');
      return send(200,entry.data,'application/octet-stream');
    }
    if(req.method==='GET'&&req.url==='/catalogue')return send(200,{files:catalogue,expiry:issuer.expiry});
    if(req.method==='GET'&&Object.hasOwn(assets,req.url)){
      const [file,type]=assets[req.url];return send(200,fs.readFileSync(path.join(root,'public',file)),type);
    }
    if(req.method!=='POST'||!['/issue','/unlock'].includes(req.url))return send(404,{error:'Not found'});
    if(!req.headers['content-type']?.startsWith('application/json'))return send(415,{error:'JSON required'});
    let bytes=0,chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>16000)return send(413,{error:'Request too large'});chunks.push(chunk);}
    const body=JSON.parse(Buffer.concat(chunks));
    if(req.url==='/issue'){
      if(!catalogue.includes(body.name)||!['standard','test'].includes(body.term))return send(400,{error:'Unknown sample or term'});
      if(body.desktop===true && !body.spki){
        const publicKey=path.join(os.homedir(),'Library','Application Support','Fieldwork Viewer','viewer-public.txt');
        try { body.spki=fs.readFileSync(publicKey,'utf8').trim(); }
        catch(error){
          if(error.code!=='ENOENT')throw error;
          return send(409,{code:'VIEWER_NOT_REGISTERED',error:'Fieldwork Viewer has no registered key.'});
        }
      }
      recipient(body.spki);
      const id=c.randomUUID(),iv=c.randomBytes(12),cipher=c.createCipheriv('aes-256-gcm',keyFor(id),iv);
      let content=fs.readFileSync(path.join(root,'samples',body.name));
      let display=body.name.split('.').pop();
      if(body.runner===true || body.desktop===true){
        for(const ext of ['txt','png','webm']){
          const preview=path.join(root,'runner-previews',body.name+'.'+ext);
          if(fs.existsSync(preview)){content=fs.readFileSync(preview);display=ext;break}
        }
      }
      const data=Buffer.concat([cipher.update(content),cipher.final()]);
      const expires=Math.min(issuer.expiry,body.term==='test'?Date.now()+60000:Infinity);
      if(Date.now()>=expires)return send(403,{error:'Dataset licence expired'});
      const wrapped=body.desktop===true?b64(c.publicEncrypt({key:recipient(body.spki),oaepHash:'sha256'},keyFor(id))):undefined;
      const lic=b64(JSON.stringify({version:1,id,wrapped,display,name:body.name,spki:body.spki,expires,iv:b64(iv),tag:b64(cipher.getAuthTag()),digest:hash(data)}));
      return send(200,{lic,sig:b64(c.sign(null,Buffer.from(lic),issuer.signing)),data:b64(data)});
    }
    if(typeof body.lic!=='string'||!c.verify(null,Buffer.from(body.lic),c.createPublicKey(issuer.signing),Buffer.from(body.sig,'base64')))return send(403,{error:'Licence signature rejected'});
    const lic=JSON.parse(Buffer.from(body.lic,'base64'));
    if(Date.now()>=lic.expires)return send(403,{error:'Licence expired'});
    if(body.spki!==lic.spki)return send(403,{error:'This package belongs to another key'});
    return send(200,{wrapped:b64(c.publicEncrypt({key:recipient(lic.spki),oaepHash:'sha256'},keyFor(lic.id)))});
  }catch{return send(400,{error:'Invalid request or damaged package'});}
});
server.listen(port,'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port;
  process.parentPort?.postMessage(origin);
  console.log('Sample library running at '+origin);
});
