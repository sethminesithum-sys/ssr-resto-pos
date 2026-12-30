'use strict';
const {randomUUID}=require('node:crypto');
const platform=require('./platform.cjs');
const MAX_VARIANTS=2500, MAX_SALES=5000, MAX_RETURNS=3000, MAX_EXPENSES=3000;
class PosError extends Error { constructor(message,status=400){super(message);this.status=status;} }
const fail=(message,status)=>{throw new PosError(message,status)};
const str=(v,label,max=100)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail('Invalid '+label);return v.trim()};
const qty=(v,label='quantity',allowZero=false)=>{if(typeof v==='string'&&/^\d{1,6}$/.test(v))v=Number(v);if(!Number.isSafeInteger(v)||v<(allowZero?0:1)||v>100000)fail('Invalid '+label);return v};
const money=(v,label='price')=>{let s=String(v);if(!/^\d{1,8}(\.\d{1,2})?$/.test(s))fail('Invalid '+label);let [a,b='']=s.split('.');return Number(a)*100+Number(b.padEnd(2,'0'))};
const norm=v=>String(v??'').trim().toLocaleLowerCase('en');
const brandName=v=>v==null||v===''?'':str(v,'brand',60);
const id=()=>randomUUID();
function role(user,...roles){if(!roles.includes(user.role))fail('Owner permission required',403)}
function active(shop,now=Date.now()){if(!platform.access(shop,now).allowed)fail('Shop access suspended or expired. Contact SSR Tech Solutions. Your data is retained.',403)}
const payment=v=>{if(!['cash','card','transfer'].includes(v))fail('Select a payment method');return v};
function variant(shop,variantId){let p=shop.products.find(p=>p.id===variantId);if(!p)fail('Product not found',404);return p}
function prices(b){const cost=money(b.cost,'cost price'),price=money(b.price,'selling price'),min=money(b.min,'minimum price');if(price<=0||min>price||min<=0)fail('Minimum price must be positive and not above selling price');return{cost,price,min,approved:true}}
function findSale(shop,saleId){const s=shop.sales.find(x=>x.id===saleId);if(!s)fail('Sale not found',404);return s}
function saleLines(shop,lines){
  if(!Array.isArray(lines)||!lines.length||lines.length>50)fail('Select 1–50 bill lines');
  const used=new Set();
  return lines.map(l=>{
    const p=variant(shop,l.variantId);if(used.has(p.id))fail('Duplicate item');used.add(p.id);
    const count=qty(l.qty),unit=money(l.unit,'final unit price');if(count>1000)fail('Maximum 1000 items per bill line');
    if(!p.approved||p.price==null)fail(p.name+' is awaiting price approval');
    if(unit<p.min||unit>p.price)fail(p.name+' price must be within the approved range');
    if(count>p.stock)fail('Insufficient stock: '+p.name+' '+p.size+' '+p.color,409);
    return {id:id(),variantId:p.id,name:p.name,brand:p.brand||'',size:p.size,color:p.color,qty:count,unit,list:p.price,cost:p.cost,returned:0};
  });
}
function total(lines){const n=lines.reduce((n,l)=>n+l.qty*l.unit,0);if(!Number.isSafeInteger(n)||n>1000000000)fail('Bill total exceeds trial limit');return n}
function stockOut(shop,lines){for(const l of lines)variant(shop,l.variantId).stock-=l.qty}
function makeSale(shop,user,lines,method,now,exchangeFrom=null){
  if(shop.sales.length>=MAX_SALES)fail('Trial sales capacity reached. Contact support.',409);
  const s={id:id(),number:'S-'+String(++shop.sequence).padStart(6,'0'),ts:now,by:user.id,byName:platform.displayName(user),shop:platform.shopPublic(shop,false),method:payment(method),lines,total:total(lines),exchangeFrom};
  stockOut(shop,lines);shop.sales.unshift(s);return s;
}
function publicSale(s,owner){return {...s,lines:s.lines.map(l=>{let {cost,...safe}=l;return owner?l:safe})}}
function apply(shop,user,action,b,now=Date.now()){
  role(user,'owner','cashier');active(shop,now);b=b||{};
  switch(action){
    case 'add-variants':{
      if(!Array.isArray(b.variants)||!b.variants.length||b.variants.length>50)fail('Add between 1 and 50 size / colour combinations');
      if(shop.products.length+b.variants.length>MAX_VARIANTS)fail('Trial product capacity reached',409);
      const name=str(b.name,'product name'),brand=brandName(b.brand);
      if(user.role==='cashier'&&['cost','price','min','approved'].some(k=>Object.hasOwn(b,k)))fail('Cashiers cannot set prices',403);
      // Stage all additions. Duplicate or invalid rows reject the entire batch.
      const draft={...shop,products:shop.products.slice()};
      const result=b.variants.map(row=>{
        if(!row||typeof row!=='object'||Array.isArray(row))fail('Invalid variant');
        if(typeof row.size==='string'&&/[\/,;|]/.test(row.size))fail('Enter one size per variant');
        return apply(draft,user,'add-product',{size:row.size,color:row.color,stock:row.stock,name,brand,...(user.role==='owner'?{cost:row.cost,price:row.price,min:row.min}: {}) ,...(user.role==='cashier'?Object.fromEntries(['cost','price','min','approved'].filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]])): {})},now);
      });
      shop.products=draft.products;return {id:result[0].id,count:result.length,ids:result.map(x=>x.id)};
    }
    case 'add-product':{
      if(typeof b.size==='string'&&/[\/,;|]/.test(b.size))fail('Enter one size per variant');
      if(shop.products.length>=MAX_VARIANTS)fail('Trial product capacity reached',409);
      const p={id:id(),name:str(b.name,'product name'),brand:brandName(b.brand),size:str(b.size,'size',30),color:str(b.color,'colour',40),stock:qty(b.stock,'stock',true),approved:false,cost:null,price:null,min:null,createdBy:user.id};
      if(shop.products.some(x=>norm(x.name)===norm(p.name)&&norm(x.brand)===norm(p.brand)&&norm(x.size)===norm(p.size)&&norm(x.color)===norm(p.color)))fail('This size and colour already exists. Add stock instead.',409);
      if(user.role==='owner')Object.assign(p,prices(b));
      else if(['cost','price','min','approved'].some(k=>Object.hasOwn(b,k)))fail('Cashiers cannot set prices',403);
      shop.products.unshift(p);return {id:p.id,approved:p.approved};
    }
    case 'set-price':{
      role(user,'owner');let p=variant(shop,b.id);Object.assign(p,prices(b));return {id:p.id};
    }
    case 'receive-stock':{
      const p=variant(shop,b.id),n=qty(b.qty);if(p.stock+n>100000)fail('Stock limit exceeded');p.stock+=n;return{id:p.id,stock:p.stock};
    }
    case 'adjust-stock':{
      role(user,'owner');let p=variant(shop,b.id);p.stock=qty(b.stock,'stock',true);return{id:p.id,stock:p.stock};
    }
    case 'sale':{
      const lines=saleLines(shop,b.lines);
      const due=total(lines);let received=null;
      if(b.cashReceived!==undefined&&b.cashReceived!==null&&b.cashReceived!==''){
        if(b.method!=='cash')fail('Cash received applies only to cash payments');
        received=money(b.cashReceived,'cash received');if(received<due)fail('Cash received must cover the total');
      }
      const s=makeSale(shop,user,lines,b.method,now);
      if(b.method==='cash'){s.cashReceived=received??due;s.change=s.cashReceived-due}
      return publicSale(s,user.role==='owner');
    }
    case 'return':{
      role(user,'owner');
      if(shop.returns.length>=MAX_RETURNS)fail('Trial returns capacity reached',409);
      const original=findSale(shop,b.saleId);
      if(!Array.isArray(b.lines)||!b.lines.length||b.lines.length>50)fail('Select returned items');
      let seen=new Set(),refund=0,costCredit=0;
      const lines=b.lines.map(x=>{
        const line=original.lines.find(l=>l.id===x.lineId);if(!line||seen.has(line.id))fail('Invalid return item');seen.add(line.id);
        const count=qty(x.qty);if(count>line.qty-line.returned)fail('Quantity exceeds unreturned items',409);
        const restock=x.restock===true;
        line.returned+=count;refund+=count*line.unit;
        if(restock){const p=variant(shop,line.variantId);if(p.stock+count>100000)fail('Stock limit exceeded');p.stock+=count;costCredit+=count*line.cost;}
        return{lineId:line.id,name:line.name,brand:line.brand||'',size:line.size,color:line.color,qty:count,unit:line.unit,restock};
      });
      const replacement=Array.isArray(b.replacements)&&b.replacements.length?saleLines(shop,b.replacements):[];
      const r={id:id(),number:'R-'+String(++shop.sequence).padStart(6,'0'),ts:now,by:user.id,saleId:original.id,saleNumber:original.number,lines,refund,costCredit,method:payment(b.method),reason:str(b.reason,'reason',200),replacementSaleId:null,replacementTotal:0};
      if(replacement.length){const s=makeSale(shop,user,replacement,b.method,now,r.id);r.replacementSaleId=s.id;r.replacementTotal=s.total;}
      r.difference=r.replacementTotal-r.refund;shop.returns.unshift(r);return r;
    }
    case 'shop-profile':{
      role(user,'owner');let v;try{v=platform.details(b)}catch(e){fail(e.message)}
      Object.assign(shop,v);user.displayName=v.ownerName;
      // API actor refers to the shop user; also update by id for pure calls.
      const actual=shop.users.find(x=>x.id===user.id);if(actual)actual.displayName=v.ownerName;
      return {id:user.id};
    }
    case 'staff-name':{
      role(user,'owner');const target=shop.users.find(x=>x.id===b.id&&x.role==='cashier');if(!target)fail('Cashier not found',404);
      target.displayName=str(b.displayName,'cashier name',100);return {id:target.id};
    }
    case 'expense':{
      role(user,'owner');if(shop.expenses.length>=MAX_EXPENSES)fail('Trial expenses capacity reached',409);
      let amount=money(b.amount,'amount');if(!amount)fail('Amount must be positive');
      const exp={id:id(),ts:now,by:user.id,title:str(b.title,'expense description',160),amount};shop.expenses.unshift(exp);return exp;
    }
    default:fail('Unknown action',404);
  }
}
function dayKey(t){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(t)}
function weekStart(t){let d=new Date(dayKey(t)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)}
function calc(shop,filter){
  const sales=shop.sales.filter(x=>filter(x.ts)),returns=shop.returns.filter(x=>filter(x.ts)),expenses=shop.expenses.filter(x=>filter(x.ts));
  const salesAmount=sales.reduce((n,s)=>n+s.total,0),refunds=returns.reduce((n,r)=>n+r.refund,0);
  const cost=sales.reduce((n,s)=>n+s.lines.reduce((a,l)=>a+l.qty*l.cost,0),0)-returns.reduce((n,r)=>n+r.costCredit,0);
  const expense=expenses.reduce((n,e)=>n+e.amount,0),net=salesAmount-refunds;
  const units=sales.reduce((n,s)=>n+s.lines.reduce((a,l)=>a+l.qty,0),0);
  const returnedUnits=returns.reduce((n,r)=>n+r.lines.reduce((a,l)=>a+l.qty,0),0);
  const discounts=sales.reduce((n,s)=>n+s.lines.reduce((a,l)=>a+(l.list-l.unit)*l.qty,0),0);
  return{sales:salesAmount,refunds,net,cost,gross:net-cost,expenses:expense,afterExpenses:net-cost-expense,bills:sales.length,units,returnedUnits,discounts,listSales:salesAmount+discounts};
}
function periodKey(t,period){
  const day=dayKey(t);
  if(period==='day')return day;
  if(period==='week')return weekStart(t);
  if(period==='month')return day.slice(0,7);
  if(period==='year')return day.slice(0,4);
  fail('Invalid report period');
}
function reportHistory(shop,now){
  const output={};
  for(const period of ['day','week','month','year']){
    const groups=new Map();
    const get=key=>{if(!groups.has(key))groups.set(key,{sales:[],returns:[],expenses:[]});return groups.get(key)};
    get(periodKey(now,period));
    for(const type of ['sales','returns','expenses'])for(const record of shop[type])get(periodKey(record.ts,period))[type].push(record);
    output[period]=[...groups.entries()].sort(([a],[b])=>b.localeCompare(a)).map(([key,records])=>({key,...calc(records,()=>true)}));
  }
  return output;
}
function snapshot(shop,user,now=Date.now()){
 const owner=user.role==='owner',today=dayKey(now),week=weekStart(now);
 const license=platform.access(shop,now);
 const result={shop:platform.shopPublic(shop,owner),license,user:{id:user.id,role:user.role,username:user.username,displayName:platform.displayName(user)},expired:!license.allowed,
 products:shop.products.map(p=>{const{cost,createdBy,...safe}=p;return owner?{...safe,cost}:safe}),
 sales:shop.sales.filter(s=>owner||s.by===user.id).map(s=>publicSale(s,owner))};
 if(owner){
   result.returns=shop.returns;result.expenses=shop.expenses;
   result.staff=platform.staffSummary(shop,dayKey,now);
   result.reports={today:calc(shop,t=>dayKey(t)===today),week:calc(shop,t=>dayKey(t)>=week&&dayKey(t)<=today),month:calc(shop,t=>dayKey(t).slice(0,7)===today.slice(0,7)),year:calc(shop,t=>dayKey(t).slice(0,4)===today.slice(0,4))};
   result.reportHistory=reportHistory(shop,now);
 }
 return result;
}
function newShop(code,name,owner,now=Date.now()){return {code,name,createdAt:now,license:{plan:'manual',blocked:false,endsAt:null,updatedAt:now},rev:0,sequence:0,users:[owner],products:[],sales:[],returns:[],expenses:[],ops:[]}}
module.exports={PosError,fail,str,qty,money,role,active,apply,snapshot,newShop,norm,id,dayKey,weekStart};
