'use strict';
const express=require('express');
const mongoose=require('mongoose');
const bcrypt=require('bcryptjs');
const jwt=require('jsonwebtoken');
const {rateLimit}=require('express-rate-limit');
const path=require('node:path');
const d=require('./domain.cjs');
const platform=require('./platform.cjs');
const ISS='ssr-clothing',AUD='ssr-clothing-api';
const username=v=>{v=d.str(v,'username',40).toLowerCase();if(!/^[a-z0-9._-]{3,40}$/.test(v))d.fail('Username: 3–40 letters, digits, dots or dashes');return v};
const shopCode=v=>{v=d.str(v,'shop code',40).toLowerCase();if(!/^[a-z0-9-]{3,40}$/.test(v))d.fail('Shop code: 3–40 letters, digits or dashes');return v};
const password=v=>{if(typeof v!=='string'||v.length<12||Buffer.byteLength(v)>72)d.fail('Password must be 12–72 bytes');return v};
const safeUser=u=>({id:u.id,username:u.username,role:u.role,displayName:platform.displayName(u)});
function actor(shop,claims){const u=shop.users.find(x=>x.id===claims.sub&&x.enabled);if(!u||u.authVersion!==claims.ver)d.fail('Session expired. Sign in again.',401);return u}
async function startSession(sessions,u,shop,secret){
 const sid=d.id(),expiresAt=new Date(Date.now()+8*3600000);
 await sessions.insertOne({_id:sid,shop:shop.code,user:u.id,expiresAt});
 return {sid,token:jwt.sign({shop:shop.code,ver:u.authVersion},secret,{algorithm:'HS256',subject:u.id,jwtid:sid,issuer:ISS,audience:AUD,expiresIn:'8h'})};
}
function config(){
 if(process.env.CLOTHING_ENABLED!=='true')return null;
 const test=process.env.NODE_ENV==='test';
 const dbName=test?'ssr_clothing_security_test':'ssr_clothing_trial';
 const uri=process.env.CLOTHING_DB_URI,secret=process.env.CLOTHING_JWT_SECRET;
 if(!uri||!secret||secret.length<32||secret===process.env.JWT_SECRET)d.fail('Clothing requires separate database URI and JWT secret');
 if(test&&uri!=='mongodb://127.0.0.1:27017/ssr_clothing_security_test')d.fail('Unsafe clothing test database');
 return{uri,secret,dbName};
}
async function bootstrap(col){
 const code=process.env.CLOTHING_BOOTSTRAP_SHOP;
 if(!code)return;
 const normalized=shopCode(code);
 if(await col.findOne({code:normalized},{projection:{_id:1}}))return;
 const name=d.str(process.env.CLOTHING_BOOTSTRAP_NAME,'shop name');
 const user={id:d.id(),username:username(process.env.CLOTHING_BOOTSTRAP_USER),role:'owner',enabled:true,authVersion:1,hash:await bcrypt.hash(password(process.env.CLOTHING_BOOTSTRAP_PASSWORD),12)};
 try{await col.insertOne(d.newShop(normalized,name,user));}catch(e){if(e.code!==11000)throw e}
 console.log('Clothing account created:',normalized);
}
function router(col,secret,sessions){
 const r=express.Router();
 r.use((req,res,next)=>{res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff');next()});
 const guard=fn=>async(req,res)=>{try{const value=await fn(req,res);if(!res.headersSent)res.json({success:true,data:value})}catch(e){if(!(e instanceof d.PosError)&&!Number.isInteger(e.status))console.error('Clothing API failure:',e.name);const status=e instanceof d.PosError||[400,401,403,404,409,415,429,503].includes(e.status)?e.status:500;res.status(status).json({success:false,error:status===500?'Unable to complete request. Please try again.':e.message})}};
 const limiter=rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false,message:{success:false,error:'Too many attempts. Try again later.'},validate:{xForwardedForHeader:false}});
 const claimsFor=async req=>{
   let c;try{const h=req.get('authorization')||'';if(!h.startsWith('Bearer '))throw Error();c=jwt.verify(h.slice(7),secret,{algorithms:['HS256'],issuer:ISS,audience:AUD});}catch{d.fail('Sign in required',401)}
   if(typeof c.jti!=='string'||!await sessions.findOne({_id:c.jti,shop:c.shop,user:c.sub,expiresAt:{$gt:new Date()}}))d.fail('Sign in required',401);
   return c;
 };
 const load=async req=>{
   const c=await claimsFor(req);
   const shop=await col.findOne({code:shopCode(c.shop)});if(!shop)d.fail('Sign in required',401);
   const user=actor(shop,c);d.active(shop);return {claims:c,shop,user};
 };
 r.post('/login',limiter,guard(async req=>{
   const b=req.body||{};
   // Shop code is optional for a unique owner email or username; it disambiguates shared names.
   const ident=typeof b.username==='string'?b.username.trim().toLowerCase():'';
   const isEmail=ident.includes('@');
   const invalid=()=>d.fail('Invalid email, username or password. If you have more than one shop or share a username, enter your shop code.',401);
   if(!ident||ident.length>120||(isEmail?!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ident):!/^[a-z0-9._-]{3,40}$/.test(ident))||typeof b.password!=='string'||Buffer.byteLength(b.password)>72)invalid();
   const hasCode=typeof b.shop==='string'&&b.shop.trim()!=='';
   const query=isEmail?{ownerEmail:ident,users:{$elemMatch:{role:'owner',enabled:true}}}:{users:{$elemMatch:{username:ident,enabled:true}}};
   const shops=hasCode?[await col.findOne({code:shopCode(b.shop)})]:await col.find(query).limit(2).toArray();
   if(shops.length!==1||!shops[0])invalid();
   const shop=shops[0],u=shop.users.find(x=>x.enabled&&(isEmail?x.role==='owner'&&String(shop.ownerEmail||'').trim().toLowerCase()===ident:x.username===ident));
   if(!u||!(await bcrypt.compare(b.password,u.hash)))invalid();
   d.active(shop);
   const session=await startSession(sessions,u,shop,secret);
   return {token:session.token,user:safeUser(u),shopCode:shop.code};
 }));
 r.post('/register',limiter,guard(async req=>{
   if(process.env.NODE_ENV!=='test'&&process.env.CLOTHING_PUBLIC_REGISTER!=='true')d.fail('Registration is not enabled yet. Contact support.',403);
   if(!req.is('application/json'))d.fail('JSON required',415);
   const b=req.body||{},code=shopCode(b.shop),name=username(b.username),profile=platform.details(b);
   password(b.password);
   if(await col.countDocuments({})>=1000)d.fail('Registration capacity reached. Contact support.',409);
   const u={id:d.id(),username:name,displayName:profile.ownerName,role:'owner',enabled:true,authVersion:1,hash:await bcrypt.hash(b.password,12)};
   const shop=Object.assign(d.newShop(code,profile.name,u),profile);
   try{await col.insertOne(shop)}catch(e){if(e.code===11000)d.fail('Shop code already exists. Choose another.',409);throw e}
   return {code,username:name};
 }));
 r.post('/switch',limiter,guard(async req=>{
   const {claims,shop}=await load(req),b=req.body||{};
   const name=username(b.username);
   if(typeof b.password!=='string'||Buffer.byteLength(b.password)>72)d.fail('Invalid credentials',401);
   const target=shop.users.find(x=>x.username===name&&x.enabled);
   if(!target||!await bcrypt.compare(b.password,target.hash))d.fail('Invalid account or password',403);
   const session=await startSession(sessions,target,shop,secret);
   const revoked=await sessions.deleteOne({_id:claims.jti,shop:shop.code,user:claims.sub});
   if(revoked.deletedCount!==1){await sessions.deleteOne({_id:session.sid});d.fail('Session changed. Sign in again.',401)}
   return {token:session.token,user:safeUser(target)};
 }));
 r.post('/logout',guard(async req=>{
   const c=await claimsFor(req);await sessions.deleteOne({_id:c.jti,shop:c.shop,user:c.sub});return {loggedOut:true};
 }));
 r.get('/state',guard(async req=>{const{shop,user}=await load(req);return d.snapshot(shop,user)}));
 r.get('/access',guard(async req=>{const{shop,user}=await load(req);return {license:platform.access(shop),user:safeUser(user)}}));
 r.post('/action/:action',guard(async req=>{
   if(!req.is('application/json'))d.fail('JSON required',415);
   const {claims}=await load(req),b=req.body||{},action=req.params.action;
   if(typeof b.opId!=='string'||!/^[a-f0-9-]{36}$/i.test(b.opId))d.fail('Missing operation id');
   if(action==='add-staff'&&typeof b.password!=='string')d.fail('Password required');
   for(let attempt=0;attempt<5;attempt++){
     await claimsFor(req);
     const shop=await col.findOne({code:claims.shop});if(!shop)d.fail('Sign in required',401);
     const user=actor(shop,claims),rev=shop.rev;
     const found=shop.ops.find(o=>o.key===b.opId&&o.by===user.id);
     if(found){if(found.action!==action)d.fail('Operation conflict',409);return{alreadyApplied:true,id:found.id};}
     d.active(shop);
     let result;
     if(action==='add-staff'){
       d.role(user,'owner');if(shop.users.length>=15)d.fail('Staff account limit reached');
       const name=username(b.username);if(shop.users.some(u=>u.username===name))d.fail('Username already exists',409);
       const u={id:d.id(),username:name,displayName:d.str(b.displayName||name,'cashier name',100),role:'cashier',enabled:true,authVersion:1,hash:await bcrypt.hash(password(b.password),12)};
       shop.users.push(u);result=safeUser(u);
     }else if(action==='staff-status'){
       d.role(user,'owner');const u=shop.users.find(u=>u.id===b.id&&u.role==='cashier');if(!u)d.fail('Cashier not found',404);
       if(typeof b.enabled!=='boolean')d.fail('Invalid status');u.enabled=b.enabled;u.authVersion++;result=safeUser(u);
     }else{result=d.apply(shop,user,action,b)}
     if(shop.ops.length>=20000)d.fail('Trial capacity reached. Contact support.',409);
     shop.ops.push({key:b.opId,by:user.id,action,ts:Date.now(),id:result?.id||null});shop.rev=rev+1;
     // Small, bounded trial aggregate: a single compare-and-swap commits stock and receipt together.
     if(Buffer.byteLength(JSON.stringify(shop))>6*1024*1024)d.fail('Trial data capacity reached. Contact support. Data remains available.',409);
     await claimsFor(req);
     const saved=await col.replaceOne({_id:shop._id,rev},shop);
     if(saved.modifiedCount===1)return result;
   }
   d.fail('Another cashier changed stock. Refresh and try again.',409);
 }));
 return r;
}
async function install(app){
 const c=config();if(!c)return false;
 const conn=mongoose.createConnection(c.uri,{dbName:c.dbName,serverSelectionTimeoutMS:6000,maxPoolSize:5});
 try{
   await conn.asPromise();if(conn.name!==c.dbName)throw Error('Unexpected clothing database');
   const col=conn.db.collection('shops'),sessions=conn.db.collection('sessions');await col.createIndex({code:1},{unique:true});await col.createIndex({ownerEmail:1});await col.createIndex({'users.username':1});await sessions.createIndex({expiresAt:1},{expireAfterSeconds:0});await bootstrap(col);
   app.use('/api/clothing',router(col,c.secret,sessions));
   app.use('/api/clothing-admin',require('./admin.cjs')(col,c.secret));
   const downloads=require('./download.cjs');
   app.get('/clothing/download-info',downloads.info);
   app.get('/clothing/download/windows',downloads.download);
   app.get('/clothing',(req,res,next)=>req.path==='/clothing'?res.redirect(302,'/clothing/'):next());
   app.use('/clothing/',(req,res,next)=>{
     res.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
     res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','no-referrer');res.set('Cache-Control','no-store');next();
   },express.static(path.join(__dirname,'public'),{index:'index.html',dotfiles:'deny'}));
   console.log('SSR CLOTHING POS READY: /clothing/');return true;
 }catch(e){await conn.close().catch(()=>{});throw e}
}
module.exports=install;
module.exports.router=router;
