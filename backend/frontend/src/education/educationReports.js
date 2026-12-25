export const money = cents => 'LKR '+(Number(cents)/100).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
export const currentMonth = () => {
  const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit'}).formatToParts(new Date());
  return p.find(x=>x.type==='year').value+'-'+p.find(x=>x.type==='month').value;
};
export const monthLabel = value => {
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(value||''))return value||'—';
  return new Date(value+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
};
export function reportError(e) {
  if(e.response?.data?.error && typeof e.response.data.error==='string') return e.response.data.error;
  if(e.response?.status===404) return 'Fee API route not found. Install the latest backend monthlyFeeRoutes.cjs and restart the test backend. Check for SSR EDUCATION FEES V3 READY.';
  return e.message||'Request failed.';
}
// Build PDF print views using textContent. No untrusted HTML insertion.
export function openReport(title,subtitle,makeContent,landscape=false) {
  const w=window.open('','_blank');
  if(!w)throw new Error('Allow popups to print the report.');
  w.opener=null;
  const doc=w.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title>SSR Tech Solutions Report</title><style>@page{size:A4 '+(landscape?'landscape':'portrait')+';margin:13mm}body{font:12px Arial,"Nirmala UI","Iskoola Pota",sans-serif;color:#172033;margin:0}h1{font-size:20px;margin:0 0 8px}h2{font-size:15px;margin:12px 0 6px}p{margin:5px 0}table{width:100%;border-collapse:collapse;margin:10px 0}td,th{border:1px solid #cbd5e1;padding:7px;text-align:left;overflow-wrap:anywhere}th{background:#edf2f7}thead{display:table-header-group}tr{break-inside:avoid}.profile{border:1px solid #cbd5e1;padding:10px;margin:10px 0;break-inside:avoid}.detail{display:grid;grid-template-columns:1fr 1fr;gap:5px 16px}.detail div{overflow-wrap:anywhere}footer{margin-top:14px;color:#64748b;font-size:11px}</style></head><body></body></html>');
  doc.close();
  function append(tag,value,parent=doc.body) {const el=doc.createElement(tag);if(value!==undefined)el.textContent=String(value??'');parent.appendChild(el);return el;}
  function table(headers,rows) {const t=append('table'),head=append('thead',undefined,t),tr=append('tr',undefined,head);headers.forEach(x=>append('th',x,tr));const body=append('tbody',undefined,t);rows.forEach(row=>{const r=append('tr',undefined,body);row.forEach(x=>append('td',x,r));});}
  append('h1',title);append('p',subtitle);append('p','Generated: '+new Date().toLocaleDateString('en-GB',{timeZone:'Asia/Colombo'}));
  makeContent({append,table,doc});
  append('footer','SSR Tech Solutions · Confidential student records · Authorized staff only');
  w.focus();w.print();
}
