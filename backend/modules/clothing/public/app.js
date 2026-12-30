'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>'Rs. '+(Number(n||0)/100).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const dec=n=>n==null?'':(n/100).toFixed(2);
const date=t=>new Date(t).toLocaleString('en-LK',{timeZone:'Asia/Colombo',dateStyle:'medium',timeStyle:'short'});
const num=v=>Number(v);
const groupKey=p=>JSON.stringify([String(p.brand||'').trim().toLowerCase(),String(p.name).trim().toLowerCase()]);
const productTitle=p=>p.brand?p.brand+' · '+p.name:p.name;
const owner=()=>state?.user.role==='owner';
const value=(form,name)=>new FormData(form).get(name);
let filters={brand:'',size:'',colour:''};
let reportPeriod='day',reportKey='',cashReceived='',paymentMethod='cash';
let token=sessionStorage.getItem('ssr-clothing-token')||'',state=null,page='billing',cart=[],searchTerm='',pending=null,busy=false;
const navs=[['dashboard','▥','Overview'],['billing','◫','New sale'],['products','▦','Products & stock'],['sales','▤','Sales history'],['returns','↻','Returns & exchanges'],['expenses','▧','Expenses'],['reports','▥','Reports & PDF'],['staff','♙','Staff accounts'],['profile','⚙','Shop settings']];
const allowed=()=>navs.filter(([key])=>owner()||['billing','products','sales'].includes(key));
async function req(url,options={}){
 const headers={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};
 let res,data;try{res=await fetch('/api/clothing'+url,{...options,headers});data=await res.json()}catch{throw Error('Connection interrupted. Check your internet and refresh before trying again.')}
 if(!res.ok||!data.success){if((res.status===401&&url!=='/login')||(res.status===403&&String(data.error).startsWith('Shop access suspended')))clearSession(data.error);throw Error(data.error||'Request failed')}
 return data.data;
}
async function refresh(){state=await req('/state');if(!allowed().some(x=>x[0]===page))page=owner()?'dashboard':'billing';render()}
function message(s,bad=false){let n=$('#notice');n.textContent=s;n.className=bad?'bad':'';n.hidden=!s;}
function clearSession(reason=''){token='';state=null;cart=[];pending=null;cashReceived='';paymentMethod='cash';reportKey='';searchTerm='';filters={brand:'',size:'',colour:''};sessionStorage.removeItem('ssr-clothing-token');$('#shell').hidden=true;$('#login').hidden=false;$('#content').innerHTML='';$('#print-area').innerHTML='';if($('#modal').open)$('#modal').close();document.title='Clothing POS';$('#login-error').textContent=reason;}
async function logout(){if(busy)return;try{if(token)await req('/logout',{method:'POST',body:'{}'})}catch{}finally{clearSession()}}
$('#logout').onclick=logout;
$('#switch-account').onclick=()=>switchAccount();
$('#register-open').onclick=()=>registerShop();
const desktop=new URLSearchParams(location.search||'').get('desktop')==='1';
async function downloadOptions(registered=null){
 const intro=registered?'<div class="notice"><strong>Shop registered successfully</strong><p>Shop code: <b>'+esc(registered.shop)+'</b> · Username: <b>'+esc(registered.username)+'</b></p></div>':'';
 openModal(registered?'Your shop is ready':'Download Clothing POS',intro+'<div id="desktop-download-state"><p>Checking Windows installer…</p></div><p class="muted">The Windows app connects to this online Clothing POS. Use your email or username and password. Enter the shop code if needed. No offline sales.</p><div class="form-actions"><button type="button" class="secondary" id="continue-browser">'+(registered?'Sign in in browser':'Continue in browser')+'</button></div>');
 $('#continue-browser').onclick=()=>{$('#modal').close();if(!state)$('#signin').elements.username.focus()};
 try{
  const res=await fetch('/clothing/download-info',{cache:'no-store'}),d=await res.json();
  const target=$('#desktop-download-state');if(!target)return;
  if(d.available)target.innerHTML='<a class="primary download-exe" href="/clothing/download/windows" download>Download '+(d.test?'local test ':'')+'Windows setup (.exe)</a>'+(d.test?'<p class="notice">This test installer connects only to your local server, not the public hosted system.</p>':'')+(d.sha256?'<small>SHA-256: <span class="file-hash">'+esc(d.sha256)+'</span></small>':'');
  else target.innerHTML='<p class="notice">Windows installer is not published yet. You can sign in and work in your browser.</p>';
 }catch{const target=$('#desktop-download-state');if(target)target.textContent='Download is currently unavailable. Continue in browser.'}
}
document.querySelectorAll('.install-app').forEach(el=>{el.textContent='Download Windows app';el.hidden=desktop;el.onclick=()=>downloadOptions()});
if(desktop)$('#register-open').hidden=true;
if('serviceWorker' in navigator)navigator.serviceWorker.register('/clothing/sw.js',{scope:'/clothing/'}).catch(()=>{});

$('#signin').onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,btn=f.querySelector('button');btn.disabled=true;$('#login-error').textContent='';try{
 const r=await req('/login',{method:'POST',body:JSON.stringify({shop:value(f,'shop'),username:value(f,'username'),password:value(f,'password')})});
 token=r.token;sessionStorage.setItem('ssr-clothing-token',token);page=r.user.role==='owner'?'dashboard':'billing';await refresh();f.reset();
 }catch(e){$('#login-error').textContent=e.message;if(e.message.includes('shop code'))$('.shop-code-details').open=true}finally{btn.disabled=false}};
$('#reload').onclick=async()=>{try{await refresh();message('Updated.')}catch(e){message(e.message,true)}};
function render(){
 $('#login').hidden=true;$('#shell').hidden=false;
 $('#shop-name').textContent=state.shop.name;$('#sidebar-brand').textContent=state.shop.name;$('#shop-mark').textContent=state.shop.name.slice(0,1).toUpperCase();document.title=state.shop.name+' | Clothing POS';const display=state.user.displayName||state.user.username;$('#username').textContent=display;$('#initial').textContent=display[0].toUpperCase();$('#role').textContent=state.user.role;
 $('#trial').textContent=state.expired?'Access suspended':state.license?.plan==='lifetime'?'Lifetime access':state.license?.plan==='monthly'?'Monthly access':'Active access';
 $('#date').textContent=new Date().toLocaleDateString('en-LK',{timeZone:'Asia/Colombo',dateStyle:'full'});
 $('#nav').innerHTML=allowed().map(([k,ic,name])=>'<button data-page="'+k+'" class="'+(k===page?'active':'')+'"><span class="nav-icon">'+ic+'</span>'+name+'</button>').join('');
 $('#page-title').textContent=allowed().find(x=>x[0]===page)?.[2]||'Overview';
 const views={dashboard:dashboard,billing:billing,products:products,sales:sales,returns:returns,expenses:expenses,reports:reports,staff:staff,profile:profile};
 $('#content').innerHTML=views[page]();
 if(page==='billing')updateCheckout();
 if(state.expired)$('#content').querySelectorAll('[data-write],button[type=submit]').forEach(b=>b.disabled=true);
}
const stat=(label,amount,sub='')=>'<div class="stat"><span>'+label+'</span><strong>'+amount+'</strong><small>'+sub+'</small></div>';
function panel(title,body,action=''){return '<section class="panel"><div class="panel-head"><h2>'+title+'</h2>'+action+'</div>'+body+'</section>'}
const empty=t=>'<div class="empty">'+esc(t)+'</div>';
const table=(heads,rows)=>'<div class="table-wrap"><table><thead><tr>'+heads.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const cell=t=>'<td>'+t+'</td>';
const btn=(action,label,id='',cls='secondary',write=false)=>'<button class="'+cls+'" data-action="'+action+'" data-id="'+esc(id)+'" '+(write?'data-write':'')+'>'+label+'</button>';
const pill=(text,style='')=>'<span class="pill '+style+'">'+esc(text)+'</span>';
function dashboard(){
 const {today,week,month,year}=state.reports,pending=state.products.filter(p=>!p.approved).length,low=state.products.filter(p=>p.stock<=5).length;
 const detail=(name,r)=>panel(name,'<div class="details">'+[['Sales',r.sales],['Returns / refunds',r.refunds],['Net sales',r.net],['Cost of goods sold',r.cost],['Gross profit',r.gross],['Expenses',r.expenses],['Profit after recorded expenses',r.afterExpenses]].map(([l,v])=>'<div class="total-row"><span>'+l+'</span><strong>'+fmt(v)+'</strong></div>').join('')+'</div>');
 return '<div class="cards">'+stat('Today • net sales',fmt(today.net),today.bills+' sales')+stat('This week • net sales',fmt(week.net),'Monday to today')+stat('Today • expenses',fmt(today.expenses),'Recorded expenses')+stat('Today • profit',fmt(today.afterExpenses),'After recorded expenses')+'</div><div class="report-row">'+detail('Today',today)+detail('This week',week)+(month?detail('This month',month):'')+(year?detail('This year',year):'')+'</div><br>'+panel('Inventory status','<div class="cards">'+stat('Clothing variants',state.products.length)+stat('Units in stock',state.products.reduce((n,p)=>n+p.stock,0))+stat('Low stock (≤5)',low)+stat('Awaiting prices',pending)+'</div>',btn('export','Export records'));
}
const norm=v=>String(v||'').trim().toLocaleLowerCase();
function matches(p){
 const words=norm(searchTerm).split(/\s+/).filter(Boolean);
 const hay=norm([p.name,p.brand,p.size,p.color].join(' '));
 return words.every(w=>hay.includes(w))&&(!filters.brand||norm(p.brand)===norm(filters.brand))&&(!filters.size||norm(p.size)===norm(filters.size))&&(!filters.colour||norm(p.color)===norm(filters.colour));
}
function filterBar(){
 const list=state.products;
 const options=(key,values,label)=>'<label>'+label+'<select id="filter-'+key+'" data-filter="'+key+'"><option value="">All</option>'+[...new Map(values.filter(Boolean).map(v=>[norm(v),v])).values()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(v=>'<option value="'+esc(v)+'" '+(norm(filters[key])===norm(v)?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
 return '<div class="quick-filters"><label class="quick-search">Search products<input id="search" value="'+esc(searchTerm)+'" placeholder="Name, brand, size or colour" autocomplete="off"></label><div class="quick-selects">'+options('brand',list.map(p=>p.brand),'Brand')+options('size',list.map(p=>p.size),'Size')+options('colour',list.map(p=>p.color),'Colour')+btn('clear-filters','Clear')+'</div></div>';
}
function inventoryResults(){
 const items=state.products.filter(matches);
 const rows=items.map(p=>'<tr>'+cell('<strong>'+esc(p.name)+'</strong>'+(p.brand?'<br><small>'+esc(p.brand)+'</small>':''))+cell(esc(p.size))+cell(esc(p.color))+cell(pill(p.stock,p.stock<=5?'low':''))+(owner()?cell(p.cost==null?'—':fmt(p.cost)):'')+cell(p.approved?fmt(p.price):'—')+cell(p.approved?fmt(p.min):'—')+cell(p.approved?pill('Active'):pill('Pending price','wait'))+cell('<div class="actions">'+btn('receive','+ Stock',p.id,'secondary',true)+btn('add-sizes','+ Sizes / colours',p.id,'secondary',true)+(owner()?btn('price',p.approved?'Edit price':'Set price',p.id,'secondary',true)+btn('adjust','Adjust stock',p.id,'secondary',true):'')+'</div>')+'</tr>');
 const heads=['Product','Size','Colour','Stock',...(owner()?['Cost']:[]),'Selling','Minimum','Status','Actions'];
 return '<small>'+items.length+' matching variants</small>'+(rows.length?table(heads,rows):empty(state.products.length?'No matching products. Clear filters or search again.':'No products yet. Add a product to start stocking your shop.'));
}
function products(){
 return panel('Clothing inventory',filterBar()+'<div id="product-results">'+inventoryResults()+'</div>', '<div class="actions">'+btn('quick-add','+ Add product','','primary',true)+btn('add-product','Bulk sizes / colours','','secondary',true)+'</div>');
}
function sellable(p){return p.approved===true&&Number.isFinite(p.price)&&Number.isFinite(p.min)&&p.price>0&&p.min>0&&p.min<=p.price&&p.stock>0}
function catalogResults(){
 const all=state.products.filter(matches),ps=all.filter(sellable),unavailable=all.filter(p=>!sellable(p));
 if(!state.products.length)return '<div class="catalog-empty"><strong>No products in this shop yet</strong><p>'+ (owner()?'Add your first product with stock and prices, then click Add to bill.':'Add a product or ask the owner to add approved stock. Cashiers cannot set selling prices.')+'</p>'+btn('quick-add','+ Add first product','','primary',true)+'</div>';
 const list=ps.slice(0,100).map(p=>'<button type="button" class="variant-result" data-action="cart-add" data-id="'+esc(p.id)+'" data-write><div class="variant-name"><strong>'+esc(p.name)+'</strong><small>'+esc(p.brand||'No brand')+'</small></div><div class="variant-tags"><span class="size-tag">'+esc(p.size)+'</span><span>'+esc(p.color)+'</span><small>'+p.stock+' available</small></div><div class="variant-price"><strong>'+fmt(p.price)+'</strong><small>Min '+fmt(p.min)+'</small></div><span class="add-icon" aria-label="Add to bill">+</span></button>').join('');
 const issues=unavailable.slice(0,50).map(p=>'<div class="variant-result unavailable"><div class="variant-name"><strong>'+esc(productTitle(p))+'</strong><small>'+esc(p.size)+' · '+esc(p.color)+'</small></div><div><span class="pill wait">'+(!p.approved?'Pending price':'Out of stock')+'</span><small>'+p.stock+' units</small></div><div class="actions">'+(!p.approved&&owner()?btn('price','Approve price',p.id,'secondary',true):p.stock<=0?btn('receive','+ Stock',p.id,'secondary',true):'<small>Owner approval needed</small>')+'</div></div>').join('');
 return '<div class="catalog-count"><strong>'+ps.length+' ready to sell</strong><small>'+unavailable.length+' unavailable'+(ps.length>100?' · showing first 100, refine search':'')+'</small></div><div class="quick-catalog">'+(list||empty(all.length?'No ready-to-sell variants. Check the status below.':'No matching products. Try clearing filters.'))+'</div>'+(unavailable.length?'<details class="unavailable-list" '+(!ps.length?'open':'')+'><summary>'+unavailable.length+' pending / out of stock'+(unavailable.length>50?' (showing first 50)':'')+'</summary>'+issues+'</details>':'');
}
function billing(){
 const catalog=catalogResults();
 const lines=cart.length?cart.map((l,i)=>{
   const p=state.products.find(p=>p.id===l.variantId);if(!p)return '<p class="error">Product unavailable. Clear this bill.</p>';
   const discount=l.discount??'0',maxOff=p.price-p.min;
   return '<div class="bill-item"><div class="bill-item-head"><div><strong>'+esc(productTitle(p))+'</strong><small>'+esc(p.color)+' / '+esc(p.size)+' · '+p.stock+' available</small></div><button class="remove" data-action="cart-remove" data-id="'+i+'" aria-label="Remove">×</button></div><div class="bill-price-info"><span>Price <strong>'+fmt(p.price)+'</strong></span><span>Minimum <strong>'+fmt(p.min)+'</strong></span><span>Max discount <strong>'+fmt(maxOff)+' ('+(p.price?((maxOff/p.price)*100).toFixed(1):'0')+'%)</strong></span></div><div class="bill-edit"><label>Quantity<input aria-label="Quantity" data-cart="'+i+'" data-field="qty" type="number" min="1" max="'+p.stock+'" value="'+esc(l.qty)+'"></label><label>Discount / item (Rs.)<input aria-label="Discount per item" data-cart="'+i+'" data-field="discount" type="number" min="0" max="'+dec(maxOff)+'" step=".01" value="'+esc(discount)+'"></label><div><small>Final unit price</small><strong id="final-unit-'+i+'">'+fmt(p.price-Math.round(Number(discount)*100))+'</strong><button type="button" class="secondary max-discount" data-action="max-discount" data-id="'+i+'">Max discount</button></div></div></div>';
 }).join(''):empty('Select products to start a bill.');
 const mySales=state.sales.filter(s=>s.by===state.user.id&&new Date(s.ts).toLocaleDateString('en-CA',{timeZone:'Asia/Colombo'})===new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Colombo'}));
 return (!owner()?'<div class="cashier-strip"><span>Today <b>'+fmt(mySales.reduce((n,s)=>n+s.total,0))+'</b> · '+mySales.length+' bills</span><span>All sales <b>'+fmt(state.sales.reduce((n,s)=>n+s.total,0))+'</b> · '+state.sales.length+' bills</span></div>':'')+'<div class="split fast-billing">'+panel('Find products',filterBar()+'<div id="catalog-results">'+catalog+'</div>',btn('quick-add','+ Product','','secondary',true))+panel('Current sale','<div class="checkout-stack"><div class="cart-lines">'+lines+'</div>'+'<div class="totals" id="cart-totals">'+cartTotals()+'</div><form id="checkout"><label>Payment method<select name="method" id="payment-method">'+[['cash','Cash'],['card','Card'],['transfer','Bank transfer']].map(([k,v])=>'<option value="'+k+'" '+(paymentMethod===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label><div id="cash-fields" '+(paymentMethod!=='cash'?'hidden':'')+'><label>Cash received (Rs., optional)<input name="cashReceived" id="cash-received" type="number" step=".01" min="0" value="'+esc(cashReceived)+'" placeholder="Exact amount if blank"></label><div id="change-preview">'+changePreview()+'</div></div><button class="primary full complete-button" type="submit" '+(!cart.length||state.expired||!cartMath().valid?'disabled':'')+'>Complete sale</button></form></div>',cart.length?btn('clear-cart','Clear','','secondary'):'')+'</div>';
}
function cartMath(){
 let list=0,net=0,maximum=0,valid=cart.length>0;
 const lines=[];
 for(const l of cart){
   const p=state.products.find(p=>p.id===l.variantId),q=Number(l.qty),d=String(l.discount??'0'),off=/^\d{1,8}(\.\d{1,2})?$/.test(d)?Math.round(Number(d)*100):NaN;
   if(!p||!p.approved||!Number.isInteger(q)||q<1||q>p.stock||q>1000||!Number.isFinite(off)||off<0||off>p.price-p.min){valid=false;continue}
   list+=p.price*q;net+=(p.price-off)*q;maximum+=(p.price-p.min)*q;lines.push({variantId:p.id,qty:q,unit:dec(p.price-off)});
 }
 return {list,net,maximum,valid,lines};
}
function cartTotals(){
 const m=cartMath(),row=(k,v)=>'<div class="total-row"><span>'+k+'</span><strong>'+fmt(v)+'</strong></div>';
 if(!m.valid&&cart.length)return '<div class="error">Enter a valid quantity and discount within the displayed limit.</div>';
 return row('Subtotal',m.list)+row('Maximum allowed discount',m.maximum)+row('Discount applied',m.list-m.net)+'<div class="total-row grand"><span>Total</span><span>'+fmt(m.net)+'</span></div>';
}
function changePreview(){
 if(paymentMethod!=='cash'||cashReceived==='')return '';
 const m=cartMath(),amount=Math.round(Number(cashReceived)*100);
 return m.valid&&Number.isFinite(amount)?'<div class="total-row change-row"><span>'+(amount>=m.net?'Change':'Cash still due')+'</span><strong>'+fmt(Math.abs(amount-m.net))+'</strong></div>':'';
}
function updateCheckout(){
 const m=cartMath();
 $('#cart-totals').innerHTML=cartTotals();
 $('#change-preview').innerHTML=changePreview();
 $('#checkout button[type=submit]').disabled=!m.valid||state.expired||(paymentMethod==='cash'&&cashReceived!==''&&(!/^\d{1,8}(\.\d{1,2})?$/.test(cashReceived)||Math.round(Number(cashReceived)*100)<m.net));
 cart.forEach((l,i)=>{const p=state.products.find(x=>x.id===l.variantId),el=$('#final-unit-'+i),d=String(l.discount??'0'),off=/^\d{1,8}(\.\d{1,2})?$/.test(d)?Math.round(Number(d)*100):NaN;if(el)el.textContent=p&&Number.isFinite(off)&&off>=0&&off<=p.price-p.min?fmt(p.price-off):'Invalid discount'});
}
function saleMatches(s){
 const q=searchTerm.trim().toLocaleLowerCase();
 return !q||[s.number,s.byName,date(s.ts),...s.lines.flatMap(l=>[l.name,l.brand,l.size,l.color])].some(x=>String(x||'').toLocaleLowerCase().includes(q));
}
const saleItems=s=>s.lines.map(l=>'<div><strong>'+esc(productTitle(l))+'</strong> <small>'+esc(l.size)+' / '+esc(l.color)+' × '+l.qty+'</small></div>').join('');
function searchableReceipts(forReturn=false){
 const rows=state.sales.filter(saleMatches).filter(s=>!forReturn||s.lines.some(l=>l.returned<l.qty)).map(s=>'<tr>'+cell('<strong>'+esc(s.number)+'</strong><br><small>'+date(s.ts)+'</small>')+cell(saleItems(s))+cell(fmt(s.total))+cell('<div class="actions">'+btn('receipt','View receipt',s.id)+(owner()&&s.lines.some(l=>l.returned<l.qty)?btn('return','Return / exchange',s.id,'secondary',true):'')+'</div>')+'</tr>');
 return '<div class="toolbar"><input id="search" value="'+esc(searchTerm)+'" placeholder="Search item name, brand or receipt number"></div><br>'+(rows.length?table(['Receipt','Items','Total',''],rows):empty('No matching receipts.'));
}
function sales(){return panel('Sales history',searchableReceipts())}
function returns(){
 let rows=state.returns.map(r=>'<tr>'+cell(esc(r.number))+cell(esc(r.saleNumber))+cell(date(r.ts))+cell(r.lines.map(l=>esc(productTitle(l))+' / '+esc(l.size)+' × '+l.qty).join('<br>'))+cell(fmt(r.refund))+cell(fmt(r.replacementTotal))+cell(fmt(r.difference))+cell(esc(r.reason))+'</tr>');
 return panel('Find a sold item to return or exchange',searchableReceipts(true))+panel('Return history',rows.length?table(['Return','Original bill','Date','Items','Returned value','Replacement','Net due / refund','Reason'],rows):empty('No returns or exchanges.'));
}
function expenses(){
 let rows=state.expenses.map(e=>'<tr>'+cell(date(e.ts))+cell(esc(e.title))+cell(fmt(e.amount))+'</tr>');
 return panel('Recorded expenses',rows.length?table(['Date','Expense','Amount'],rows):empty('No expenses recorded.'),btn('expense','+ Add expense','','primary',true));
}
const periodNames={day:'Daily',week:'Weekly',month:'Monthly',year:'Yearly'};
function reportLabel(row){
 if(reportPeriod==='week'){const end=new Date(row.key+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+6);return row.key+' – '+end.toISOString().slice(0,10)}
 return row.key;
}
function reportTable(rows){
 return table(['Period','Bills','Sold units','Returned units','Sales before discounts','Discounts','Sales after discounts','Refunds','Net sales','Cost of goods sold','Gross profit','Expenses','Profit after expenses'],rows.map(r=>'<tr>'+cell('<strong>'+esc(reportLabel(r))+'</strong>')+cell(r.bills)+cell(r.units)+cell(r.returnedUnits)+[r.listSales,r.discounts,r.sales,r.refunds,r.net,r.cost,r.gross,r.expenses,r.afterExpenses].map(n=>cell(fmt(n))).join('')+'</tr>'));
}
function reportRows(){return (state.reportHistory?.[reportPeriod]||[]).filter(r=>!reportKey||r.key===reportKey)}
function reportSummary(r){return '<div class="report-summary">'+[['Bills',r.bills],['Units sold',r.units],['Units returned',r.returnedUnits],['Sales before discounts',fmt(r.listSales)],['Discounts',fmt(r.discounts)],['Sales after discounts',fmt(r.sales)],['Refunds',fmt(r.refunds)],['Net sales',fmt(r.net)],['Cost of goods sold',fmt(r.cost)],['Gross profit',fmt(r.gross)],['Recorded expenses',fmt(r.expenses)],['Profit after expenses',fmt(r.afterExpenses)]].map(([k,v])=>'<div class="total-row"><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+'</div>'}
function sumReports(rows){return rows.reduce((a,r)=>{for(const k of Object.keys(a))a[k]+=r[k]||0;return a},{bills:0,units:0,returnedUnits:0,listSales:0,discounts:0,sales:0,refunds:0,net:0,cost:0,gross:0,expenses:0,afterExpenses:0})}
function reports(){
 const all=state.reportHistory?.[reportPeriod]||[],rows=reportRows(),tot=sumReports(rows);
 return panel('Sales & profit reports','<div class="report-filters"><label>Frequency<select id="report-period">'+Object.entries(periodNames).map(([k,v])=>'<option value="'+k+'" '+(reportPeriod===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label><label>Period<select id="report-key"><option value="">All recorded periods</option>'+all.map(r=>'<option value="'+esc(r.key)+'" '+(r.key===reportKey?'selected':'')+'>'+esc(reportLabel(r))+'</option>').join('')+'</select></label>'+btn('report-pdf','Print / Save PDF','','primary')+'</div><p class="muted">Sri Lanka dates · weeks start on Monday. Profit reflects recorded expenses and cost of sold goods.</p><br><div class="cards">'+stat('Net sales',fmt(tot.net))+stat('Expenses',fmt(tot.expenses))+stat('Profit after expenses',fmt(tot.afterExpenses))+stat('Units sold',tot.units)+'</div>'+reportSummary(tot)+'<br>'+reportTable(rows));
}
function printReport(){
 if(!owner())return;
 const rows=reportRows(),tot=sumReports(rows);
 const html='<div class="report-print-page"><h1>'+esc(state.shop.name)+'</h1><h2>'+periodNames[reportPeriod]+' sales & profit report</h2><p>'+esc(reportKey&&rows.length?reportLabel(rows[0]):'All recorded periods')+' · Generated '+date(Date.now())+'</p><hr>'+reportSummary(tot)+'<h3>Period breakdown</h3>'+reportTable(rows)+'<p>Amounts in LKR. Sales after discounts, less returns and cost of goods sold, less recorded expenses. Weeks start Monday (Sri Lanka).</p></div>';
 setPrint('report-print',html);window.print();
}
function staff(){
 const rows=state.staff.map(u=>'<tr>'+cell('<strong>'+esc(u.displayName||u.username)+'</strong><br><small>'+esc(u.username)+'</small>')+cell(esc(u.role))+cell(pill(u.enabled?'Active':'Disabled',u.enabled?'':'low'))+cell(u.todayBills)+cell(fmt(u.todaySales))+cell(u.bills)+cell(fmt(u.sales))+cell(fmt(u.net))+cell(u.role==='cashier'?'<div class="actions">'+btn('staff-name','Edit name',u.id,'secondary',true)+btn('staff-status',u.enabled?'Disable':'Enable',u.id,'secondary',true)+'</div>':'')+'</tr>');
 return panel('Staff performance','<p class="muted">Sales are recorded against the signed-in account. Net sales subtract refunds from that cashier’s original bills.</p><br>'+table(['Name / login','Role','Status','Bills today','Sales today','All bills','All sales','Net sales',''],rows),btn('add-staff','+ Add cashier','','primary',true));
}
function profileFields(shop={}){
 return input('name','Shop name','text',shop.name||'','maxlength="100"')+input('phone','Shop telephone','tel',shop.phone||'','maxlength="30"')+input('address','Shop address','text',shop.address||'','maxlength="200"')+input('ownerName','Owner full name','text',shop.ownerName||'','maxlength="100"')+input('ownerPhone','Owner phone','tel',shop.ownerPhone||'','maxlength="30"')+input('ownerEmail','Owner email','email',shop.ownerEmail||'','maxlength="120"');
}
function profile(){
 return panel('Shop details','<div class="profile-display"><span class="shop-avatar">'+esc(state.shop.name.slice(0,1).toUpperCase())+'</span><div><h2>'+esc(state.shop.name)+'</h2><p class="muted">'+esc(state.shop.code)+'</p></div></div><div class="form-grid"><div><label>Shop phone</label><p>'+esc(state.shop.phone||'Not set')+'</p></div><div><label>Address</label><p>'+esc(state.shop.address||'Not set')+'</p></div><div><label>Owner</label><p>'+esc(state.shop.ownerName||'Not set')+'</p></div><div><label>Owner phone</label><p>'+esc(state.shop.ownerPhone||'Not set')+'</p></div><div><label>Owner email</label><p>'+esc(state.shop.ownerEmail||'Not set')+'</p></div></div>',btn('edit-profile','Edit shop details','','primary',true))+panel('Account access','<strong>'+esc(state.license?.plan||'manual')+'</strong><p class="muted">Access is managed by the platform administrator.</p>');
}
function registerShop(){
 openModal('Register your shop',form(profileFields()+input('shop','Unique shop code','text','','minlength="3" maxlength="40"')+input('username','Owner login username','text','','minlength="3" maxlength="40"')+input('password','Owner password (12+ characters)','password','','minlength="12" maxlength="72" autocomplete="new-password"'),'Create shop'),async f=>{
  const data=fields(f);await req('/register',{method:'POST',body:JSON.stringify(data)});
  $('#signin').elements.shop.value=data.shop;$('#signin').elements.username.value=data.ownerEmail||data.username;$('#login-error').textContent='Shop created. Sign in with your owner password.';
  setTimeout(()=>downloadOptions({shop:data.shop,username:data.username}),0);
 });
}
function switchAccount(){
 if(busy)return;if(cart.length&&!confirm('Discard the unfinished bill and switch account?'))return;
 openModal('Switch account',form(input('username','Account username','text','','minlength="3" maxlength="40" autocomplete="username"')+input('password','Account password','password','','maxlength="72" autocomplete="current-password"'),'Switch account'),async f=>{
  const r=await req('/switch',{method:'POST',body:JSON.stringify(fields(f))});
  token=r.token;sessionStorage.setItem('ssr-clothing-token',token);
  state=null;cart=[];pending=null;cashReceived='';paymentMethod='cash';searchTerm='';filters={brand:'',size:'',colour:''};reportKey='';$('#content').innerHTML='';$('#print-area').innerHTML='';page=r.user.role==='owner'?'dashboard':'billing';
  try{await refresh();message('Switched to '+(r.user.displayName||r.user.username))}catch(e){clearSession('Account switched, but could not load. Sign in again.');throw e}
 });
}
function navigate(next){page=next;searchTerm='';filters={brand:'',size:'',colour:''};message('');render()}
function openModal(title,html,onSubmit){$('#modal-title').textContent=title;$('#modal-content').innerHTML=html;$('#modal').showModal();const f=$('#modal-content form');if(f)f.onsubmit=async ev=>{ev.preventDefault();if(busy)return;const b=f.querySelector('button[type=submit]');if(b)b.disabled=true;try{await onSubmit(f);$('#modal').close()}catch(e){const box=f.querySelector('.form-error');if(box)box.textContent=e.message;else message(e.message,true)}finally{if(b)b.disabled=false}}}
$('#close-modal').onclick=()=>$('#modal').close();
 $('#modal').addEventListener('close',()=>{$('#modal-content').querySelectorAll('input[type=password]').forEach(el=>{el.value=''})});
function input(name,title,type='text',v='',extra=''){return '<label>'+title+'<input name="'+name+'" type="'+type+'" value="'+esc(v)+'" required '+extra+'></label>'}
const priceFields=p=>input('cost','Cost price (Rs.)','number',dec(p?.cost),'min="0" step=".01"')+input('price','Selling price (Rs.)','number',dec(p?.price),'min=".01" step=".01"')+input('min','Minimum price (Rs.)','number',dec(p?.min),'min=".01" step=".01"');
const form=(body,label='Save')=>'<form><div class="form-grid">'+body+'</div><p class="error form-error" role="alert"></p><div class="form-actions"><button class="primary" type="submit">'+label+'</button></div></form>';
function fields(f){return Object.fromEntries(new FormData(f))}
async function mutate(action,data){
 if(busy)throw Error('Please wait for the current request.');busy=true;
 const key=JSON.stringify([action,data]);const opId=pending?.key===key?pending.opId:crypto.randomUUID();pending={key,opId};
 try{const result=await req('/action/'+action,{method:'POST',body:JSON.stringify({...data,opId})});pending=null;try{await refresh();message('Saved successfully.')}catch(e){message('Saved, but unable to refresh. '+e.message,true)}return result}
 finally{busy=false}
}
function setPrint(kind,html){const area=$('#print-area');area.className=kind;area.innerHTML=html}
function receipt(s){
 if(!s)return;
 const original=s.lines.reduce((n,l)=>n+l.qty*l.list,0),discount=original-s.total;
 const row=(label,val,cls='')=>'<div class="receipt-total '+cls+'"><span>'+label+'</span><strong>'+val+'</strong></div>';
 const shop=s.shop||state.shop;
 const html='<div class="receipt receipt-slip"><div class="receipt-store">'+esc(shop.name)+'</div>'+(shop.address?'<small>'+esc(shop.address)+'</small>':'')+(shop.phone?'<small>Tel: '+esc(shop.phone)+'</small>':'')+'<div class="receipt-caption">SALES RECEIPT</div><hr><div class="receipt-meta"><span>Receipt: '+esc(s.number)+'</span><span>'+date(s.ts)+'</span><span>Cashier: '+esc(s.byName)+'</span></div><hr><table class="receipt-items"><thead><tr><th>Item / Qty × Price</th><th>Amount</th></tr></thead><tbody>'+s.lines.map(l=>'<tr><td><strong>'+esc(productTitle(l))+'</strong><small>'+esc(l.size)+' / '+esc(l.color)+'</small><small>'+l.qty+' × '+fmt(l.unit)+(l.list>l.unit?' (less '+fmt(l.list-l.unit)+' / unit)':'')+'</small></td><td>'+fmt(l.qty*l.unit)+'</td></tr>').join('')+'</tbody></table><hr>'+row('Subtotal',fmt(original))+row('Discount',fmt(discount))+row('TOTAL',fmt(s.total),'receipt-grand')+row('Payment',esc(s.method.toUpperCase()))+(s.cashReceived!=null?row('Cash received',fmt(s.cashReceived))+row('Change',fmt(s.change)):'')+'<hr><p>Total items: '+s.lines.reduce((n,l)=>n+l.qty,0)+'</p><p><strong>Thank you for shopping!</strong></p><small>Keep this receipt for returns / exchanges.</small><small>SSR Tech Solutions</small></div>';
 openModal('Sales receipt',html+'<br><button class="primary full" data-action="print">Print / Save PDF</button><p class="muted print-help">For a receipt printer choose 80 mm paper and turn off browser headers and footers.</p>');setPrint('receipt-print',html)
}
function returnModal(s){
 const available=s.lines.filter(l=>l.qty>l.returned);if(!available.length){message('All items on this receipt have been returned.',true);return}
 const replacements=state.products.filter(p=>p.approved&&p.stock>0);
 let html='<form><p class="muted">Refund value is calculated from the original receipt price.</p><br>'+available.map((l,i)=>'<div class="return-row"><div><strong>'+esc(productTitle(l))+'</strong><small> '+esc(l.size)+' / '+esc(l.color)+'<br>'+fmt(l.unit)+' • '+(l.qty-l.returned)+' available</small></div><label>Return qty<input type="number" name="q'+i+'" min="0" max="'+(l.qty-l.returned)+'" value="0"></label><label>Restock<input type="checkbox" name="r'+i+'" checked></label></div>').join('')+'<br><div class="form-grid"><label class="wide">Exchange for (optional)<select name="replacement"><option value="">No replacement • refund</option>'+replacements.map(p=>'<option value="'+esc(p.id)+'">'+esc(productTitle(p))+' / '+esc(p.size)+' / '+esc(p.color)+' · '+fmt(p.price)+'</option>').join('')+'</select></label><label>Replacement qty<input name="replacementQty" type="number" min="1" value="1"></label><label>Replacement unit price<input name="replacementUnit" type="number" min=".01" step=".01"></label><label class="wide">Reason<input name="reason" required maxlength="200"></label><label>Payment / refund method<select name="method"><option value="cash">Cash</option><option value="card">Card</option><option value="transfer">Transfer</option></select></label></div><div class="totals" id="return-preview"></div><p class="error form-error"></p><div class="form-actions"><button type="submit" class="primary">Confirm return / exchange</button></div></form>';
 openModal('Return / exchange • '+s.number,html,async f=>{
   const lines=available.map((l,i)=>({lineId:l.id,qty:num(value(f,'q'+i)),restock:f.elements['r'+i].checked})).filter(l=>l.qty>0);
   const rid=value(f,'replacement'),replacements=rid?[{variantId:rid,qty:num(value(f,'replacementQty')),unit:value(f,'replacementUnit')}]:[];
   const result=await mutate('return',{saleId:s.id,lines,replacements,reason:value(f,'reason'),method:value(f,'method')});
   message(result?.difference!=null?(result.difference>=0?'Saved. Collect '+fmt(result.difference):'Saved. Refund '+fmt(-result.difference)):'Return saved.');
 });
 const f=$('#modal-content form');
 const preview=()=>{let refunded=available.reduce((n,l,i)=>n+l.unit*(Number(f.elements['q'+i].value)||0),0);let replacement=f.elements.replacement.value?Math.round(Number(f.elements.replacementUnit.value)*100)*(Number(f.elements.replacementQty.value)||0):0;let diff=replacement-refunded;$('#return-preview').innerHTML='<div class="total-row"><span>Return value</span><strong>'+fmt(refunded)+'</strong></div><div class="total-row"><span>Replacement</span><strong>'+fmt(replacement)+'</strong></div><div class="total-row grand"><span>'+(diff>=0?'Collect':'Refund')+'</span><strong>'+fmt(Math.abs(diff))+'</strong></div>'};
 f.elements.replacement.onchange=()=>{const p=state.products.find(p=>p.id===f.elements.replacement.value);f.elements.replacementUnit.value=p?dec(p.price):'';f.elements.replacementUnit.min=p?dec(p.min):'.01';f.elements.replacementUnit.max=p?dec(p.price):'';preview()};f.addEventListener('input',preview);preview();
}
function exportRecords(){
 if(!owner())return;const payload={shop:state.shop,exportedAt:new Date().toISOString(),products:state.products,sales:state.sales,returns:state.returns,expenses:state.expenses};
 const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='SSR-Clothing-Records-'+state.shop.code+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function addToCart(p){
 if(!p||!sellable(p))throw Error('This variant is not ready to sell. Check stock and price approval.');
 const oldScroll=$('.quick-catalog')?.scrollTop||0;
 const line=cart.find(l=>l.variantId===p.id);
 if(line){if(Number(line.qty)>=p.stock)throw Error('No more stock available');line.qty=Number(line.qty)+1}
 else cart.push({variantId:p.id,qty:1,discount:'0'});
 render();const list=$('.quick-catalog');if(list)list.scrollTop=oldScroll;
}
function pickVariant(p){
 const items=state.products.filter(x=>groupKey(x)===groupKey(p)&&x.approved&&x.stock>0&&matches(x));
 if(items.length===1){addToCart(items[0]);return}
 const sizes=[...new Set(items.map(x=>x.size))];
 openModal('Choose size & colour • '+productTitle(p),form('<label>Size<select name="size">'+sizes.map(size=>'<option value="'+esc(size)+'">'+esc(size)+'</option>').join('')+'</select></label><label>Colour<select name="colour"></select></label><div class="wide notice" id="variant-info"></div>','Add to bill'),f=>{
   const chosen=items.find(x=>x.size===value(f,'size')&&x.color===value(f,'colour'));
   if(!chosen)throw Error('Variant not available');
   addToCart(chosen);
 });
 const f=$('#modal-content form');
 const update=()=>{const sel=f.elements.colour;let prev=sel.value;const colors=items.filter(x=>x.size===f.elements.size.value);sel.innerHTML=colors.map(x=>'<option value="'+esc(x.color)+'">'+esc(x.color)+'</option>').join('');if(colors.some(x=>x.color===prev))sel.value=prev;show()};
 const show=()=>{let x=items.find(x=>x.size===f.elements.size.value&&x.color===f.elements.colour.value);$('#variant-info').textContent=x?fmt(x.price)+' • '+x.stock+' in stock • Minimum '+fmt(x.min):'Unavailable'};
 f.elements.size.onchange=update;f.elements.colour.onchange=show;update();
}
function quickAdd(){
 const body=input('name','Product name','text','','maxlength="100" placeholder="e.g. Shirt"')+'<label>Brand (optional)<input name="brand" maxlength="60" placeholder="e.g. Unicon"></label>'+input('size','Size','text','','maxlength="30" placeholder="e.g. M"')+input('color','Colour','text','','maxlength="40" placeholder="e.g. Black"')+input('stock','Quantity in stock','number','1','min="0" max="100000" step="1"')+(owner()?priceFields(null):'<p class="notice wide">Your owner must approve the selling price before this new variant can be sold.</p>');
 openModal('Quick add product',form(body,'Save product'),async f=>{
   const data=fields(f);if(/[\/,;|]/.test(data.size))throw Error('Enter one size only. Use Bulk sizes / colours for several sizes.');
   await mutate('add-product',data);
   searchTerm=data.name;filters={brand:'',size:'',colour:''};render();
   message(owner()?(page==='billing'?'Product saved. Click its variant to add to the bill.':'Product saved. Open New sale to bill it.'):'Product saved. Awaiting owner price approval.');
 });
}
function addVariants(p=null){
 const existing=p?state.products.filter(x=>groupKey(x)===groupKey(p)):[];
 const key=(c,z)=>JSON.stringify([c.trim().toLowerCase(),z.trim().toLowerCase()]);
 const saved=new Map(existing.map(x=>[key(x.color,x.size),x]));
 const sizes=['XS','S','M','L','XL','XXL','XXXL'];
 const selected=new Set(['S','M','L']);
 for(const x of existing)if(!/[\/,;|]/.test(x.size)){if(!sizes.some(z=>z.toLowerCase()===x.size.toLowerCase()))sizes.push(x.size);selected.add(sizes.find(z=>z.toLowerCase()===x.size.toLowerCase()))}
 const colours=[...new Map(existing.map(x=>[x.color.toLowerCase(),x.color])).values()];
 if(!colours.length)colours.push('Black');
 const quantities=new Map();
 const common='<label>Product name<input name="name" required maxlength="100" value="'+esc(p?.name||'')+'" '+(p?'readonly':'')+' placeholder="e.g. Classic shirt"></label><label>Brand (optional)<input name="brand" maxlength="60" value="'+esc(p?.brand||'')+'" '+(p?'readonly':'')+' placeholder="e.g. Fashion label"></label>';
 const legacy=existing.some(x=>/[\/,;|]/.test(x.size));
 const legacyNote=legacy?'<p class="notice">An older variant combines multiple sizes in one stock record. Add separate size quantities below, then manually adjust the old stock to avoid double counting. No stock is split automatically.</p>':'';
 const price=owner()?'<div class="price-common"><h3>Prices for these new variants</h3><div class="form-grid three">'+priceFields(p?.approved?p:null)+'</div><small>Set a different price for any size later using Edit price.</small></div>':'<p class="muted">New variants need owner price approval before sale.</p>';
 const body='<form id="variant-form"><div class="form-grid">'+common+'</div>'+legacyNote+price+'<div class="variant-heading"><h3>1. Select sizes</h3></div><div id="size-chips" class="size-chips"></div><div class="matrix-add"><input id="custom-size" maxlength="30" placeholder="Custom size e.g. 32"><button class="secondary" type="button" id="add-custom-size">+ Size</button></div><div class="variant-heading"><h3>2. Enter stock by colour and size</h3><strong id="matrix-total"></strong></div><p class="muted">Each cell is one size + colour. Leave blank to skip; enter 0 to create an out-of-stock variant. Existing stock is locked here.</p><div class="matrix-add"><input id="custom-colour" maxlength="40" placeholder="Colour e.g. White"><button type="button" class="secondary" id="add-colour">+ Colour</button></div><div id="stock-matrix"></div><p class="error form-error" role="alert"></p><div class="form-actions"><button class="primary" type="submit">Save product variants</button></div></form>';
 openModal(p?'Add sizes / colours • '+productTitle(p):'Add product',body,async f=>{
   const variants=[];
   for(const colour of colours)for(const size of selected){
     const k=key(colour,size),stock=quantities.get(k);
     if(saved.has(k)||stock==null||stock==='')continue;
     const row={size,color:colour,stock};
     if(owner())Object.assign(row,{cost:value(f,'cost'),price:value(f,'price'),min:value(f,'min')});
     variants.push(row);
   }
   if(!variants.length)throw Error('Enter stock for at least one new size / colour.');
   if(variants.length>50)throw Error('Save up to 50 new combinations at a time.');
   await mutate('add-variants',{name:value(f,'name'),brand:value(f,'brand').trim(),variants});
   searchTerm='';filters={brand:'',size:'',colour:''};render();message(variants.length+' size / colour variants saved.');
 });
 const error=t=>$('#variant-form .form-error').textContent=t;
 function total(){let n=0,units=0;for(const c of colours)for(const z of selected){const k=key(c,z),v=quantities.get(k);if(!saved.has(k)&&v!=null&&v!==''){n++;units+=Number(v)||0}}$('#matrix-total').textContent=n+' new variants · '+units+' units'}
 function draw(){
   $('#size-chips').innerHTML=sizes.map((z,i)=>'<label class="size-chip"><input type="checkbox" data-size-index="'+i+'" '+(selected.has(z)?'checked':'')+'><span>'+esc(z)+'</span></label>').join('');
   const columns=sizes.filter(z=>selected.has(z));
   $('#stock-matrix').innerHTML=columns.length?'<div class="table-wrap"><table class="stock-matrix"><thead><tr><th>Colour</th>'+columns.map(z=>'<th>'+esc(z)+'</th>').join('')+'<th></th></tr></thead><tbody>'+colours.map((c,i)=>'<tr><th>'+esc(c)+'</th>'+columns.map(z=>{let k=key(c,z),old=saved.get(k);return '<td>'+(old?'<span class="locked-stock" title="Existing variant — use + Stock or Adjust stock">'+old.stock+'<small>existing</small></span>':'<input aria-label="'+esc(c+' '+z+' quantity')+'" data-matrix-key="'+esc(k)+'" type="number" min="0" max="100000" step="1" placeholder="—" value="'+esc(quantities.get(k)||'')+'">')+'</td>'}).join('')+'<td><button type="button" class="secondary" data-remove-colour="'+i+'" aria-label="Remove colour '+esc(c)+'">×</button></td></tr>').join('')+'</tbody></table></div>':empty('Select at least one size.');
   $('#size-chips').querySelectorAll('input').forEach(el=>el.onchange=()=>{const z=sizes[Number(el.dataset.sizeIndex)];if(el.checked)selected.add(z);else selected.delete(z);draw()});
   $('#stock-matrix').querySelectorAll('[data-matrix-key]').forEach(el=>el.oninput=()=>{quantities.set(el.dataset.matrixKey,el.value);total()});
   $('#stock-matrix').querySelectorAll('[data-remove-colour]').forEach(el=>el.onclick=()=>{colours.splice(Number(el.dataset.removeColour),1);draw()});
   total();
 }
 function addSize(){const el=$('#custom-size'),z=el.value.trim().toUpperCase();if(!z||/[\/,;|]/.test(z)){error('Enter one size only, e.g. 32.');return}const found=sizes.find(x=>x.toLowerCase()===z.toLowerCase());if(!found)sizes.push(z);selected.add(found||z);el.value='';error('');draw()}
 function addColour(){const el=$('#custom-colour'),c=el.value.trim();if(!c||/[\/,;|]/.test(c)){error('Enter one colour at a time.');return}if(!colours.some(x=>x.toLowerCase()===c.toLowerCase()))colours.push(c);el.value='';error('');draw()}
 $('#add-custom-size').onclick=addSize;$('#add-colour').onclick=addColour;
 for(const [id,fn] of [['#custom-size',addSize],['#custom-colour',addColour]])$(id).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();fn()}};
 draw();
}
document.addEventListener('click',async ev=>{
 const el=ev.target.closest('button');if(!el||!state)return;
 if(el.dataset.page){navigate(el.dataset.page);return}
 const action=el.dataset.action,id=el.dataset.id;if(!action)return;
 if(el.hasAttribute('data-write')&&state.expired){message('Access suspended.',true);return}
 try{
 const p=state.products.find(p=>p.id===id);
 switch(action){
 case 'clear-filters':searchTerm='';filters={brand:'',size:'',colour:''};render();break;
 case 'quick-add':quickAdd();break;
 case 'add-product':addVariants();break;
 case 'add-sizes':addVariants(p);break;
 case 'pick-variant':pickVariant(p);break;
 case 'price':openModal('Set prices • '+p.name,form(priceFields(p)),f=>mutate('set-price',{id,...fields(f)}));break;
 case 'receive':openModal('Receive stock • '+p.name,form(input('qty','Quantity received','number','1','min="1" step="1"')),f=>mutate('receive-stock',{id,...fields(f)}));break;
 case 'adjust':openModal('Adjust stock • '+p.name,form(input('stock','Correct stock quantity','number',p.stock,'min="0" step="1"')),f=>mutate('adjust-stock',{id,...fields(f)}));break;
 case 'cart-add':addToCart(p);break
 case 'cart-remove':cart.splice(Number(id),1);render();break;
 case 'clear-cart':cart=[];cashReceived='';render();break;
 case 'max-discount':{const l=cart[Number(id)],p=state.products.find(x=>x.id===l?.variantId);if(p){l.discount=dec(p.price-p.min);render();updateCheckout()}break}
 case 'receipt':receipt(state.sales.find(s=>s.id===id));break;
 case 'print':window.print();break;
 case 'report-pdf':printReport();break;
 case 'return':returnModal(state.sales.find(s=>s.id===id));break;
 case 'go-sales':navigate('sales');break;
 case 'expense':openModal('Add expense',form(input('title','Expense description')+input('amount','Amount (Rs.)','number','','min=".01" step=".01"')),f=>mutate('expense',fields(f)));break;
 case 'add-staff':openModal('Create cashier',form(input('displayName','Cashier full name','text','','maxlength="100"')+input('username','Username','text','','minlength="3" maxlength="40"')+input('password','Temporary password','password','','minlength="12" maxlength="72" autocomplete="new-password"')),f=>mutate('add-staff',fields(f)));break;
 case 'edit-profile':openModal('Shop details',form(profileFields(state.shop)),f=>mutate('shop-profile',fields(f)));break;
 case 'staff-name':{const u=state.staff.find(x=>x.id===id);openModal('Edit cashier name',form(input('displayName','Full name','text',u.displayName,'maxlength="100"')),f=>mutate('staff-name',{id,...fields(f)}));break}
 case 'staff-status':{const u=state.staff.find(u=>u.id===id);if(confirm((u.enabled?'Disable':'Enable')+' '+u.username+'?'))await mutate('staff-status',{id,enabled:!u.enabled});break}
 case 'export':exportRecords();break;
 }
 }catch(e){message(e.message,true)}
});
document.addEventListener('change',ev=>{
 if(ev.target.dataset.filter){filters[ev.target.dataset.filter]=ev.target.value;updateSearchResults()}
 if(ev.target.id==='payment-method'){paymentMethod=ev.target.value;$('#cash-fields').hidden=paymentMethod!=='cash';updateCheckout()}
 if(ev.target.id==='report-period'){reportPeriod=ev.target.value;reportKey='';render()}
 if(ev.target.id==='report-key'){reportKey=ev.target.value;render()}
});
function updateSearchResults(){
 if(page==='billing')$('#catalog-results').innerHTML=catalogResults();
 else if(page==='products')$('#product-results').innerHTML=inventoryResults();
}
document.addEventListener('input',ev=>{
 const el=ev.target;
 if(el.id==='search'||el.dataset.filter){
   if(el.dataset.filter)filters[el.dataset.filter]=el.value;else searchTerm=el.value;
   if(page==='billing'||page==='products')updateSearchResults();
   else{const current=el.selectionStart;render();const next=$('#search');if(next){next.focus();next.setSelectionRange(current,current)}}
 }
 if(el.dataset.cart!==undefined&&cart[Number(el.dataset.cart)]){cart[Number(el.dataset.cart)][el.dataset.field]=el.value;updateCheckout()}
 if(el.id==='cash-received'){cashReceived=el.value;updateCheckout()}
});
document.addEventListener('keydown',ev=>{
 if(!state||page!=='billing'||$('#modal').open)return;
 if(ev.key==='F2'){ev.preventDefault();$('#search').focus();$('#search').select()}
 if(ev.key==='F4'){ev.preventDefault();$('#checkout button[type=submit]').focus()}
 if(ev.key==='Enter'&&ev.target.id==='search'){const choices=state.products.filter(p=>sellable(p)&&matches(p));if(choices.length===1&&!busy){ev.preventDefault();try{addToCart(choices[0]);$('#search').focus();$('#search').select()}catch(e){message(e.message,true)}}}
});
document.addEventListener('submit',async ev=>{
 if(ev.target.id!=='checkout')return;ev.preventDefault();if(!cart.length||busy)return;
 const f=ev.target,button=f.querySelector('button');button.disabled=true;
 try{const m=cartMath();if(!m.valid)throw Error('Check quantities and discount limits.');const method=value(f,'method');const s=await mutate('sale',{lines:m.lines,method,...(method==='cash'&&cashReceived!==''?{cashReceived}:{})});cart=[];cashReceived='';paymentMethod='cash';render();const saved=state.sales.find(x=>x.id===s.id);if(saved||s.lines)receipt(saved||s);else message('Sale saved. Refresh Sales history to view the receipt.')}catch(e){message(e.message,true)}finally{button.disabled=false}
});
if(token)refresh().then(()=>{if(location.hash==='#download'&&!desktop)downloadOptions()}).catch(e=>clearSession(e.message));else if(location.hash==='#register'&&!desktop)registerShop();else if(location.hash==='#download'&&!desktop)downloadOptions();
setInterval(()=>{if(token&&state&&!busy&&!$('#modal').open)req('/access').catch(()=>{})},30000);
