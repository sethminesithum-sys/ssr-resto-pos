'use strict';
// Local-only account setup. Run from backend, in NODE_ENV=test.
const fs=require('node:fs'),path=require('node:path'),bcrypt=require('bcryptjs');
const {adminFile,validate}=require('../modules/clothing/admin-credentials.cjs');
async function main(){
 if(process.env.NODE_ENV!=='test')throw Error('Local setup requires NODE_ENV=test. Production uses private Railway environment variables.');
 if(process.env.CLOTHING_ADMIN_USERNAME||process.env.CLOTHING_ADMIN_PASSWORD_HASH)throw Error('Admin environment variables override local setup. Remove the test overrides first.');
 const username=(process.argv[2]||'clothing-admin').trim().toLowerCase();
 const password=process.env.CLOTHING_ADMIN_TEMP_PASSWORD;
 if(!/^[a-z0-9._-]{3,40}$/.test(username)||typeof password!=='string'||password.length<12||Buffer.byteLength(password)>72)throw Error('Username 3–40 characters; password 12–72 bytes.');
 const hash=await bcrypt.hash(password,12);
 const record=validate({username,hash});if(!record)throw Error('Unable to create account');
 const file=adminFile();fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
 const tmp=file+'.'+process.pid+'.tmp';
 try{fs.writeFileSync(tmp,JSON.stringify(record),{encoding:'utf8',mode:0o600,flag:'wx'});fs.renameSync(tmp,file)}finally{if(fs.existsSync(tmp))fs.rmSync(tmp)}
 console.log('Local clothing admin configured. Username: '+username+'. Restart test server. Password not printed or stored in plaintext.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
