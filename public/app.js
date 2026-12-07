const $=s=>document.querySelector(s), subtle=crypto.subtle;
const b64=b=>btoa(Array.from(new Uint8Array(b),v=>String.fromCharCode(v)).join(''));
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const decode=b=>new TextDecoder().decode(b);
const groups={Images:'jpg jpeg png gif bmp tif tiff webp svg',Documents:'pdf docx pptx txt html',Data:'csv json xml npy npz xlsx log zip',Media:'wav mp3 flac mp4 avi mkv','CAD and 3D':'obj stl dxf'};
async function post(url,body){
  const reply=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const obj=await reply.json();if(!reply.ok)throw Object.assign(new Error(obj.error),{code:obj.code});return obj;
}
async function profile(){
  const db=await new Promise((yes,no)=>{const r=indexedDB.open('fieldwork-profile',1);r.onupgradeneeded=()=>r.result.createObjectStore('keys');r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error)});
  const candidate=await subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['encrypt','decrypt']);
  return new Promise((yes,no)=>{const tx=db.transaction('keys','readwrite'),s=tx.objectStore('keys'),r=s.get('local');let pair;
    r.onsuccess=()=>{pair=r.result||candidate;if(!r.result)s.put(pair,'local')};tx.oncomplete=()=>{db.close();yes(pair)};tx.onabort=()=>no(tx.error)});
}
let identity,clearNotice;
function keys(){return identity??=profile()}
async function browserKey(){return b64(await subtle.exportKey('spki',(await keys()).publicKey))}
function notice(msg){$('#notice').textContent=msg;clearTimeout(clearNotice);clearNotice=setTimeout(()=>$('#notice').textContent='',7000)}
async function download(name){
  const mode=$('#mode').value;
  const publicKeyFile=mode==='desktop'?$('#viewer-key').files[0]:undefined;
  if(publicKeyFile?.size>1500)throw Error('Choose the public key text file exported by the viewer.');
  const spki=mode==='desktop'?(await publicKeyFile?.text())?.trim():mode==='browser'?await browserKey():$('#spki').value.trim();
  if(publicKeyFile&&!spki)throw Error('The viewer public key file is empty.');
  if(mode!=='desktop'&&!spki)throw Error('Paste the public key from your local helper in device settings.');
  const request={spki,name,desktop:mode==='desktop',term:$('#term').value};
  let pkg, browserBound=mode==='browser';
  try{
    pkg=await post('/issue',request);
  }catch(error){
    if(mode!=='desktop'||error.code!=='VIEWER_NOT_REGISTERED')throw error;
    pkg=await post('/issue',{...request,desktop:false,spki:await browserKey()});
    browserBound=true;
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(pkg)],{type:'application/octet-stream'}));a.download=name+'.fieldpack';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);notice(browserBound?'Downloaded '+a.download+'. Open it in this browser using Choose package.':'Downloaded '+a.download);
}
const files=(await (await fetch('/catalogue')).json()).files;
for(const g of Object.keys(groups))$('#group').add(new Option(g));
function catalogue(){
  const query=$('#search').value.trim().toLowerCase(),group=$('#group').value;
  $('#list').replaceChildren();let count=0;
  for(const [category,exts] of Object.entries(groups))for(const ext of exts.split(' ')){
    if(group!=='All formats'&&group!==category)continue;
    const samples=files.filter(f=>f.endsWith('.'+ext)&&(f+' '+category).toLowerCase().includes(query));if(!samples.length)continue;
    const card=document.createElement('article'),label=document.createElement('small'),title=document.createElement('h2'),row=document.createElement('div');row.className='samples';
    label.textContent=category;title.textContent='.'+ext;card.append(label,title,row);
    for(const f of samples){const b=document.createElement('button');b.textContent=f.startsWith('north')?'North Ridge':'Tidal Basin';b.title='Download '+f;b.onclick=()=>download(f).catch(e=>notice(e.message));row.append(b);count++}
    $('#list').append(card);
  }$('#count').textContent=count+' samples · '+$('#list').childElementCount+' formats';
}
$('#search').oninput=catalogue;$('#group').onchange=catalogue;catalogue();
$('#mode').onchange=()=>{
  $('#tpm').hidden=['browser','desktop'].includes($('#mode').value);
  $('#desktop-key').hidden=$('#mode').value!=='desktop';
};
let currentURL,timer,sequence=0;
function reset(){sequence++;clearTimeout(timer);$('#preview').replaceChildren();if(currentURL)URL.revokeObjectURL(currentURL);currentURL=null;$('#result').hidden=true}
$('#close').onclick=reset;
const mime={png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',gif:'image/gif',bmp:'image/bmp',webp:'image/webp',svg:'image/svg+xml',mp3:'audio/mpeg',wav:'audio/wav',flac:'audio/flac',mp4:'video/mp4',pdf:'application/pdf'};
function display(name,data){
  const ext=name.split('.').pop(),type=mime[ext];let el;
  if(type){
    const media=type.startsWith('image')?'img':type.startsWith('audio')?'audio':ext==='pdf'?'iframe':'video';
    el=document.createElement(media);el.title=name;el.alt=name;el.controls=true;currentURL=URL.createObjectURL(new Blob([data],{type}));el.src=currentURL;
  }else{el=document.createElement('pre');el.textContent=['txt','log','csv','json','xml','html','obj','stl','dxf'].includes(ext)?decode(data):'File unlocked · '+data.byteLength+' bytes\nBinary preview (first 32 bytes)\n'+Array.from(new Uint8Array(data).slice(0,32),v=>v.toString(16).padStart(2,'0')).join(' ')}
  $('#preview').append(el);
}
$('#open').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';reset();const seq=sequence;if(!file)return;
  $('#result').hidden=false;$('#status').textContent='Checking licence…';
  try{
    if(file.size>8e6)throw Error('Package exceeds demo size limit');
    const p=JSON.parse(await file.text()),spki=await browserKey(),token=await post('/unlock',{lic:p.lic,sig:p.sig,spki});
    const m=JSON.parse(decode(bytes(p.lic))),key=await subtle.decrypt('RSA-OAEP',(await keys()).privateKey,bytes(token.wrapped));
    const aes=await subtle.importKey('raw',key,'AES-GCM',false,['decrypt']),ct=bytes(p.data),tag=bytes(m.tag),combined=new Uint8Array(ct.length+tag.length);combined.set(ct);combined.set(tag,ct.length);
    const data=await subtle.decrypt({name:'AES-GCM',iv:bytes(m.iv)},aes,combined);
    if(seq!==sequence)return;if(Date.now()>=m.expires)throw Error('Licence expired');
    $('#status').textContent='Unlocked · '+m.name;display(m.name,data);
    function check(){const left=m.expires-Date.now();if(left<=0){reset();$('#result').hidden=false;$('#status').textContent='Licence expired'}else timer=setTimeout(check,Math.min(left,3600000))}check();
  }catch(err){if(seq===sequence)$('#status').textContent='Access denied · '+(err.message||'Damaged package')}
};

const nativeSample=$('#native-sample'), nativeDownload=$('#native-download');
for(const name of files)nativeSample.add(new Option(name,name));
const system=$('#native-os');
system.value=/Windows/i.test(navigator.userAgent)?'windows':/Macintosh/i.test(navigator.userAgent)?'macos':'linux';
let lookup=0;
async function configureDesktop(){
  const request=++lookup, url='/desktop-files/'+system.value;
  nativeDownload.disabled=true;
  $('#native-status').textContent='Checking available files…';
  try{
    const response=await fetch(url);if(!response.ok)throw Error();
    const options=await response.json();if(request!==lookup)return;
    const show=()=>{
      const viewer=options[nativeSample.value];
      nativeDownload.disabled=!viewer;
      $('#native-status').textContent=viewer?'Use any reader compatible with this file’s DRM. Tested reader: '+viewer+'.':'No tested DRM-protected download for this sample on '+system.selectedOptions[0].text+'.';
    };
    nativeSample.onchange=show;show();
    nativeDownload.onclick=()=>{location.href=url+'/'+encodeURIComponent(nativeSample.value)};
  }catch{if(request===lookup)$('#native-status').textContent='Could not load protected download availability.'}
}
system.onchange=()=>{nativeSample.onchange=null;configureDesktop()};configureDesktop();
