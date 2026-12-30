'use strict';
const express=require('express'),jwt=require('jsonwebtoken'),bcrypt=require('bcryptjs'),{rateLimit}=require('express-rate-limit'),p=require('./platform.cjs'),creds=require('./admin-credentials.cjs');
const issuer='ssr-clothing-admin',audience='ssr-clothing-admin-api';
module.exports=function clothingAdmin(col,secret){
 const r=express.Router();
 const noStore=(req,res,next)=>{res.set('Cache-Control','no-store');next()};
 r.use(noStore);
 const auth=(req,res,next)=>{
  try{
   const cfg=creds.credentials(),key=creds.key(secret,cfg);
   if(!key)return res.status(503).json({success:false,error:'Clothing admin account is not configured'});
   const a=req.get('authorization')||'';if(!a.startsWith('Bearer '))throw Error();
   const c=jwt.verify(a.slice(7),key,{algorithms:['HS256'],issuer,audience});
   if(c.role!=='clothing_admin'||c.sub!==cfg.username)return res.status(403).json({success:false,error:'Clothing admin access required'});
   req.clothingAdmin=c;next();
  }catch{return res.status(401).json({success:false,error:'Admin login required'})}
 };
 const limiter=rateLimit({windowMs:15*60*1000,limit:15,standardHeaders:'draft-7',legacyHeaders:false,message:{success:false,error:'Too many admin login attempts. Try again later.'},validate:{xForwardedForHeader:false}});
 r.post('/login',limiter,async(req,res)=>{
  if(!req.is('application/json'))return res.status(415).json({success:false,error:'JSON required'});
  const cfg=creds.credentials(),key=creds.key(secret,cfg);
  if(!key)return res.status(503).json({success:false,error:'Clothing admin account is not configured. Contact the system owner.'});
  const username=typeof req.body?.username==='string'?req.body.username.trim().toLowerCase():'',password=req.body?.password;
  try{
   if(typeof password!=='string'||Buffer.byteLength(password)>72||!await bcrypt.compare(password,cfg.hash)||username!==cfg.username)return res.status(401).json({success:false,error:'Invalid admin username or password'});
   const token=jwt.sign({role:'clothing_admin'},key,{algorithm:'HS256',subject:cfg.username,issuer,audience,expiresIn:'1h'});
   res.json({success:true,data:{token}});
  }catch{res.status(503).json({success:false,error:'Unable to verify admin account'})}
 });
 const guard=fn=>async(req,res)=>{try{res.json({success:true,data:await fn(req)})}catch(e){const status=[400,403,404,409].includes(e.status)?e.status:500;res.status(status).json({success:false,error:status===500?'Unable to complete admin request':e.message})}};
 r.get('/shops',auth,guard(async req=>{
   const page=Math.max(1,Math.min(10000,parseInt(req.query.page)||1)),q=String(req.query.q||'').trim().slice(0,100);
   const pattern=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
   const filter=q?{$or:['name','code','ownerName','ownerEmail'].map(k=>({[k]:{$regex:pattern,$options:'i'}}))}:{};
   const total=await col.countDocuments(filter);
   const shops=await col.aggregate([{$match:filter},{$sort:{createdAt:-1}},{$skip:(page-1)*50},{$limit:50},{$project:{_id:0,code:1,name:1,phone:1,address:1,ownerName:1,ownerPhone:1,ownerEmail:1,createdAt:1,license:1,staffCount:{$size:{$ifNull:['$users',[]]}},saleCount:{$size:{$ifNull:['$sales',[]]}}}}]).toArray();
   return {total,page,shops:shops.map(s=>({...s,license:p.access(s)}))};
 }));
 r.patch('/shops/:code/license',auth,guard(async req=>{
   if(!req.is('application/json'))throw Object.assign(Error('JSON required'),{status:400});
   if(!/^[a-z0-9-]{3,40}$/.test(req.params.code))throw Object.assign(Error('Invalid shop code'),{status:400});
   const license=p.licenseInput(req.body||{});license.updatedBy=req.clothingAdmin.sub;
   const result=await col.updateOne({code:req.params.code},{$set:{license},$inc:{rev:1},$push:{licenseAudit:{$each:[license],$slice:-50}}});
   if(!result.matchedCount)throw Object.assign(Error('Shop not found'),{status:404});
   return {code:req.params.code,license:p.access({license})};
 }));
 return r;
};
