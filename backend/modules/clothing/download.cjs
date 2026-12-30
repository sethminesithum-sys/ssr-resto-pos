'use strict';
const fs=require('node:fs'),path=require('node:path');
const localFile=path.resolve(__dirname,'../../clothing-desktop/dist/test/Clothing-POS-Test-Setup.exe');
function source(env=process.env,file=localFile){
 if(env.NODE_ENV==='test'){
  try{
   const stat=fs.statSync(file),meta=JSON.parse(fs.readFileSync(path.join(path.dirname(file),'release.json'),'utf8'));
   if(stat.isFile()&&stat.size>1024&&meta.bytes===stat.size&&meta.name==='Clothing-POS-Test-Setup.exe'&&meta.test===true&&meta.url==='http://127.0.0.1:5001/clothing/'&&/^[a-f0-9]{64}$/.test(meta.sha256)){
    const fd=fs.openSync(file,'r'),head=Buffer.alloc(2);try{fs.readSync(fd,head,0,2,0)}finally{fs.closeSync(fd)}
    if(head.toString()==='MZ')return {kind:'local',file,name:meta.name,bytes:stat.size,sha256:meta.sha256,test:true};
   }
  }catch{}
  return null;
 }
 try{
  const raw=env.CLOTHING_WINDOWS_DOWNLOAD_URL;
  if(!raw)return null;
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.hash||!u.pathname.toLowerCase().endsWith('.exe'))return null;
  if(!/^[a-f0-9]{64}$/i.test(env.CLOTHING_WINDOWS_SHA256||''))return null;
  return {kind:'remote',url:u.href,name:'Clothing-POS-Setup.exe',sha256:env.CLOTHING_WINDOWS_SHA256.toLowerCase(),test:false};
 }catch{return null}
}
function info(req,res){
 res.set('Cache-Control','no-store');
 const d=source();return res.json({success:true,available:!!d,...(d?{name:d.name,bytes:d.bytes,sha256:d.sha256,test:d.test}:{test:process.env.NODE_ENV==='test'})});
}
function download(req,res){
 res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff');
 const d=source();if(!d)return res.status(503).send('The Windows installer has not been published. Please use the browser version.');
 if(d.kind==='local')return res.download(d.file,d.name);
 return res.redirect(302,d.url);
}
module.exports={source,info,download};
