'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const adminFile=()=>path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.config'),'SSR-Clothing-POS','test-admin.json');
function validate(data){
 const username=String(data?.username||'').trim().toLowerCase(),hash=String(data?.hash||'');
 if(!/^[a-z0-9._-]{3,40}$/.test(username)||!/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(hash))return null;
 return {username,hash};
}
function credentials(){
 if(process.env.CLOTHING_ADMIN_USERNAME||process.env.CLOTHING_ADMIN_PASSWORD_HASH)return validate({username:process.env.CLOTHING_ADMIN_USERNAME,hash:process.env.CLOTHING_ADMIN_PASSWORD_HASH});
 if(process.env.NODE_ENV!=='test')return null;
 try{return validate(JSON.parse(fs.readFileSync(adminFile(),'utf8')))}catch{return null}
}
function key(secret,c){
 if(!c||typeof secret!=='string'||secret.length<32)return null;
 return crypto.createHmac('sha256',secret).update('ssr-clothing-admin-v1\0'+c.username+'\0'+c.hash).digest('hex');
}
module.exports={adminFile,validate,credentials,key};
