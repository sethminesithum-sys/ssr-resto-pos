'use strict';
const fail=(msg,status=400)=>{const e=new Error(msg);e.status=status;throw e};
const clean=(v,label,max,optional=false)=>{if(optional&&(v==null||v===''))return '';if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail('Invalid '+label);return v.trim()};
const phone=v=>{const s=clean(v,'phone number',30);if(!/^[+0-9 ()-]{7,30}$/.test(s)||s.replace(/\D/g,'').length<7)fail('Invalid phone number');return s};
const email=v=>{const s=clean(v,'email',120);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))fail('Invalid email');return s.toLowerCase()};
const displayName=(u)=>u.displayName||u.username;
function details(b){
 return {name:clean(b.name,'shop name',100),phone:phone(b.phone),address:clean(b.address,'shop address',200),ownerName:clean(b.ownerName,'owner name',100),ownerPhone:phone(b.ownerPhone),ownerEmail:email(b.ownerEmail)};
}
function access(shop,now=Date.now()){
 const l=shop.license||{plan:'manual',blocked:false,endsAt:null};
 if(!['manual','monthly','lifetime'].includes(l.plan))return {...l,allowed:false,status:'blocked'};
 const expired=l.plan==='monthly'&&(!Number.isFinite(l.endsAt)||l.endsAt<=now);
 return {plan:l.plan,blocked:l.blocked===true,endsAt:l.plan==='monthly'?l.endsAt:null,allowed:l.blocked!==true&&!expired,status:l.blocked===true?'blocked':expired?'expired':'active'};
}
function licenseInput(b,now=Date.now()){
 if(!['manual','monthly','lifetime'].includes(b.plan)||typeof b.blocked!=='boolean')fail('Invalid package or status');
 let endsAt=null;
 if(b.plan==='monthly'){
  if(typeof b.endDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.endDate))fail('Select a monthly access end date');
  const utc=Date.parse(b.endDate+'T00:00:00Z');
  if(!Number.isFinite(utc)||new Date(utc).toISOString().slice(0,10)!==b.endDate)fail('Invalid end date');
  // Included through the chosen calendar day in Sri Lanka.
  endsAt=Date.parse(b.endDate+'T00:00:00+05:30')+86400000;
  if(!b.blocked&&endsAt<=now)fail('Choose a current or future end date');
 }
 return {plan:b.plan,blocked:b.blocked,endsAt,updatedAt:now};
}
function shopPublic(s,owner){
 return {code:s.code,name:s.name,phone:s.phone||'',address:s.address||'',...(owner?{ownerName:s.ownerName||'',ownerPhone:s.ownerPhone||'',ownerEmail:s.ownerEmail||''}:{})};
}
function staffSummary(shop,dayKey,now=Date.now()){
 const today=dayKey(now),returns=new Map();
 for(const r of shop.returns||[])returns.set(r.saleId,(returns.get(r.saleId)||0)+r.refund);
 return shop.users.map(u=>{
  const sales=shop.sales.filter(s=>s.by===u.id),t=sales.filter(s=>dayKey(s.ts)===today);
  return {id:u.id,username:u.username,displayName:displayName(u),role:u.role,enabled:u.enabled!==false,bills:sales.length,sales:sales.reduce((n,s)=>n+s.total,0),net:sales.reduce((n,s)=>n+s.total-(returns.get(s.id)||0),0),todayBills:t.length,todaySales:t.reduce((n,s)=>n+s.total,0)};
 });
}
function adminSummary(s,now=Date.now()){
 return {...shopPublic(s,true),createdAt:s.createdAt,license:access(s,now),staffCount:s.users?.length||0,saleCount:s.sales?.length||0};
}
module.exports={clean,phone,email,displayName,details,access,licenseInput,shopPublic,staffSummary,adminSummary};
