'use strict';
const {app,BrowserWindow,session}=require('electron');
const path=require('node:path');
const config=require('./config.json');
const target=new URL(config.url);
const local=config.test===true&&target.protocol==='http:'&&target.hostname==='127.0.0.1'&&target.port==='5001';
if((target.protocol!=='https:'&&!local)||target.username||target.password||target.pathname!=='/clothing/'||target.search||target.hash)throw Error('Configure a verified Clothing POS URL');
if(config.test===true&&!local)throw Error('Test build must use local backend');
if(config.test!==true&&target.protocol!=='https:')throw Error('Production must use HTTPS');
target.searchParams.set('desktop','1');
const allow=url=>{try{const u=new URL(url);return u.origin===target.origin&&u.pathname==='/clothing/'}catch{return false}};
function create(){
 const win=new BrowserWindow({width:1440,height:900,minWidth:880,minHeight:620,title:config.test?'Clothing POS (local test)':'Clothing POS',autoHideMenuBar:true,icon:path.join(__dirname,'icon.png'),webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,webviewTag:false,allowRunningInsecureContent:false}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',(e,url)=>{if(!allow(url))e.preventDefault()});
 win.webContents.on('will-redirect',(e,url)=>{if(!allow(url))e.preventDefault()});
 win.webContents.on('will-attach-webview',e=>e.preventDefault());
 win.loadURL(target.href).catch(()=>win.loadFile(path.join(__dirname,'offline.html')));
}
app.whenReady().then(()=>{
 session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
 session.defaultSession.setPermissionCheckHandler(()=>false);
 create();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)create()});
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
