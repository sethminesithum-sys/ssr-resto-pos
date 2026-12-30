'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../clothing-desktop');
function main(){
 if(process.platform!=='win32')throw Error('Run this build on your Windows development PC.');
 const mode=process.argv[2];
 if(!['test','production'].includes(mode))throw Error('Usage: node scripts/buildClothingWindows.cjs test|production [https://.../clothing/]');
 const test=mode==='test',url=new URL(test?'http://127.0.0.1:5001/clothing/':process.argv[3]||'https://exquisite-adaptation-production-05de0707.up.railway.app/clothing/');
 if(url.pathname!=='/clothing/'||url.search||url.hash||url.username||url.password||(!test&&url.protocol!=='https:'))throw Error('Invalid target Clothing POS URL');
 const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json')));
 const name=test?'Clothing POS Test':'Clothing POS',artifact=test?'Clothing-POS-Test-Setup.exe':'Clothing-POS-Setup.exe';
 const output='dist/build-'+mode+'-'+process.pid,releaseDir=path.join(root,'dist',mode);
 const config={appId:test?'lk.ssrtech.clothingpos.test':'lk.ssrtech.clothingpos',productName:name,artifactName:artifact,files:['main.cjs','config.json','offline.html','package.json','icon.png'],directories:{output},win:{target:'nsis',icon:'icon.png'},nsis:{oneClick:false,perMachine:false,allowElevation:false,allowToChangeInstallationDirectory:true,createDesktopShortcut:true,createStartMenuShortcut:true}};
 const oldCfg=fs.readFileSync(path.join(root,'config.json'));
 try{
  fs.writeFileSync(path.join(root,'config.json'),JSON.stringify({url:url.href,test})+'\n');
  fs.writeFileSync(path.join(root,'build-config.json'),JSON.stringify(config,null,2)+'\n');
  const npm=(cmd)=>{const result=spawnSync('cmd.exe',['/d','/s','/c',cmd],{cwd:root,stdio:'inherit',windowsHide:false});if(result.status!==0)throw Error('Windows build command failed: '+cmd)};
  if(!pkg.devDependencies?.electron||!pkg.devDependencies?.['electron-builder']||!fs.existsSync(path.join(root,'package-lock.json'))){
    npm('npm install --save-dev --save-exact electron@latest electron-builder@latest');
  }else npm('npm ci');
  npm('npm run dist');
  const built=path.join(root,output,artifact);
  if(!fs.existsSync(built)||fs.statSync(built).size<1024)throw Error('Installer not created');
  const fd=fs.openSync(built,'r'),magic=Buffer.alloc(2);try{fs.readSync(fd,magic,0,2,0)}finally{fs.closeSync(fd)}
  if(magic.toString()!=='MZ')throw Error('Output is not a Windows executable');
  const sha=crypto.createHash('sha256').update(fs.readFileSync(built)).digest('hex');
  fs.mkdirSync(releaseDir,{recursive:true});
  const file=path.join(releaseDir,artifact),marker=path.join(releaseDir,'release.json');
  fs.rmSync(marker,{force:true});
  // Publish the download only after a successful build and checksum.
  fs.renameSync(built,file);
  fs.writeFileSync(marker,JSON.stringify({name:artifact,sha256:sha,bytes:fs.statSync(file).size,test,url:url.href})+'\n');
  console.log('Windows installer: '+file);console.log('SHA-256: '+sha);console.log(test?'Local download is now available.':'Upload this production installer to your approved HTTPS file host; set CLOTHING_WINDOWS_DOWNLOAD_URL and CLOTHING_WINDOWS_SHA256 in Railway.');
  fs.rmSync(path.join(root,output),{recursive:true,force:true});
 }finally{fs.writeFileSync(path.join(root,'config.json'),oldCfg);fs.rmSync(path.join(root,'build-config.json'),{force:true})}
}
try{main()}catch(e){console.error(e.message);process.exitCode=1}
